#!/usr/bin/env python3
"""Extract brand style tokens (colors, fonts, corner radius) from a public website.

Usage:
  extract_brand.py <url> [--max-css 6] > brand.json

Standard library only. Prints JSON with:
  theme_color        value of <meta name="theme-color">, if any
  brand_variables    CSS custom properties whose names look like brand tokens
  chromatic          saturated colors ranked by frequency [{hex, count}]
  neutrals           low-saturation colors ranked by frequency
  fonts              most-used font-family stacks
  radius_px          typical border-radius in px (median), or null
  contrast           contrast ratio of white and black text on the top color
  recommended_text_on_primary
  notes              things that limit confidence

The output intentionally contains NO site name, host, URL, logo, or page text:
only style tokens, so nothing customer-identifying flows into generated files.
"""
import argparse
import colorsys
import json
import re
import statistics
import sys
import urllib.parse
import urllib.request
from collections import Counter

UA = "Mozilla/5.0 (compatible; omni-demo-builder/1.0)"
MAX_BYTES = 1_500_000
HEX_RE = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
RGB_RE = re.compile(r"rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})")
VAR_RE = re.compile(r"(--[\w-]+)\s*:\s*([^;}{]+)")
FONT_RE = re.compile(r"font-family\s*:\s*([^;}{]+)", re.I)
RADIUS_RE = re.compile(r"border-radius\s*:\s*([\d.]+)(px|rem|em)", re.I)
BRAND_NAME_RE = re.compile(r"(primary|brand|accent|main|theme|cta|highlight)", re.I)
LINK_RE = re.compile(r"<link[^>]+rel=[\"']?stylesheet[\"']?[^>]*>", re.I)
HREF_RE = re.compile(r"href=[\"']([^\"']+)[\"']", re.I)
THEME_RE = re.compile(r"<meta[^>]+name=[\"']theme-color[\"'][^>]*content=[\"']([^\"']+)[\"']", re.I)
THEME_RE2 = re.compile(r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]*name=[\"']theme-color[\"']", re.I)
STYLE_RE = re.compile(r"<style[^>]*>(.*?)</style>", re.I | re.S)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,text/css,*/*"})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = r.read(MAX_BYTES)
        charset = r.headers.get_content_charset() or "utf-8"
    return data.decode(charset, errors="ignore")


def norm_hex(h):
    h = h.lstrip("#").lower()
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) == 8:
        h = h[:6]
    return "#" + h


def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def hsl(h):
    r, g, b = (c / 255 for c in hex_to_rgb(h))
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    return hh * 360, s, l


def lum(h):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = hex_to_rgb(h)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return round((hi + 0.05) / (lo + 0.05), 2)


def colors_in(text):
    out = []
    for m in HEX_RE.finditer(text):
        out.append(norm_hex(m.group(0)))
    for m in RGB_RE.finditer(text):
        r, g, b = (min(255, int(x)) for x in m.groups())
        out.append("#%02x%02x%02x" % (r, g, b))
    return out


def is_neutral(h):
    _, s, l = hsl(h)
    # very light tints (borders, backgrounds) and very dark shades are not brand colors
    return s < 0.12 or l > 0.97 or l < 0.04 or (l > 0.88 and s < 0.4) or (l < 0.1 and s < 0.4)


def to_px(val, unit):
    v = float(val)
    return v * 16 if unit.lower() in ("rem", "em") else v


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("url")
    ap.add_argument("--max-css", type=int, default=6, help="max linked stylesheets to fetch")
    args = ap.parse_args()

    notes = []
    try:
        html = fetch(args.url)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"error": f"could not fetch the page: {type(e).__name__}", "notes": [
            "Fall back to web fetch/search for brand colors and say the palette is best-effort."]}))
        return 1

    css_chunks = STYLE_RE.findall(html)
    inline_styles = re.findall(r"style=[\"']([^\"']+)[\"']", html, re.I)
    css_chunks += inline_styles

    hrefs = []
    for tag in LINK_RE.findall(html):
        m = HREF_RE.search(tag)
        if m:
            hrefs.append(urllib.parse.urljoin(args.url, m.group(1)))
    fetched = 0
    for href in hrefs[: args.max_css]:
        try:
            css_chunks.append(fetch(href))
            fetched += 1
        except Exception:  # noqa: BLE001
            continue
    if hrefs and fetched == 0:
        notes.append("Linked stylesheets could not be fetched; results come from inline CSS only.")
    if not css_chunks:
        notes.append("No CSS found. The site may be JS-rendered; use web search for brand colors.")

    all_css = "\n".join(css_chunks)

    theme = None
    for rx in (THEME_RE, THEME_RE2):
        m = rx.search(html)
        if m:
            cs = colors_in(m.group(1))
            theme = cs[0] if cs else m.group(1)
            break

    # Brand-named custom properties
    brand_vars = {}
    for name, val in VAR_RE.findall(all_css):
        if BRAND_NAME_RE.search(name):
            cs = colors_in(val)
            if cs:
                brand_vars[name] = cs[0]
    brand_vars = dict(list(brand_vars.items())[:12])

    # Frequency of colors across CSS plus the HTML (SVG fills, inline attributes)
    counter = Counter(colors_in(all_css) + colors_in(html))
    chromatic, neutrals = [], []
    for hexv, n in counter.most_common(80):
        (neutrals if is_neutral(hexv) else chromatic).append({"hex": hexv, "count": n})
    chromatic = chromatic[:8]
    neutrals = neutrals[:5]
    if not chromatic:
        notes.append("No saturated colors found; the brand may be monochrome or the CSS is opaque.")

    fonts = Counter()
    for stack in FONT_RE.findall(all_css):
        s = stack.strip().strip(";").replace("!important", "").strip()
        if s and "var(" not in s and len(s) < 160:
            fonts[s] += 1
    font_list = [f for f, _ in fonts.most_common(4)]

    radii = [to_px(v, u) for v, u in RADIUS_RE.findall(all_css) if to_px(v, u) < 100]
    radius = round(statistics.median(radii), 1) if radii else None

    primary = None
    for cand in ([theme] if theme and theme.startswith("#") else []) + list(brand_vars.values()) + [c["hex"] for c in chromatic]:
        if cand and cand.startswith("#") and not is_neutral(cand):
            primary = cand
            break

    result = {
        "theme_color": theme,
        "brand_variables": brand_vars,
        "chromatic": chromatic,
        "neutrals": neutrals,
        "fonts": font_list,
        "radius_px": radius,
        "suggested_primary": primary,
        "notes": notes,
    }
    if primary:
        cw, cb = contrast(primary, "#ffffff"), contrast(primary, "#000000")
        result["contrast"] = {"white_on_primary": cw, "black_on_primary": cb}
        result["recommended_text_on_primary"] = "#ffffff" if cw >= 4.5 else ("#111827" if cb >= 4.5 else "adjust primary")
        if cw < 4.5 and cb < 4.5:
            notes.append("Neither white nor black text reaches 4.5:1 on the primary; darken or lighten it.")

    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
