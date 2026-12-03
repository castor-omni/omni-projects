# Palette, proposal, and design guidelines

## Turning brand.json (or a written description) into a palette

`scripts/extract_brand.py` gives you candidate chromatic colors with counts, neutrals, a `theme_color` if the site declares one, CSS variables whose names look like brand tokens, font stacks, a typical corner radius, and the contrast ratio of white and black text on the top color.

If the user gave a description instead of a URL, derive each item below from their words. Pick, in this order of trust:

1. **primary**: a brand-named CSS variable, else `theme_color`, else the most frequent saturated color.
2. **accent**: the next most prominent chromatic color that differs from primary by at least ~40° of hue or is clearly lighter or darker. If the brand is monochrome, derive an accent by shifting primary's lightness.
3. **surface / background / text**: a near-white and near-black from the site's neutrals when they exist. Otherwise pick a neutral near-white surface, a slightly tinted background, and a near-black text that suits the brand's temperature.
4. **chart series**: 6 to 8 colors. Start with primary and accent, then add tints and shades and a few harmonious hues. Neighbors in the series must be visibly different, and every one must be readable on the surface color.
5. **sequential ramp** (for heatmaps and intensity): white or surface to primary, 5 stops.
6. **semantic**: positive, negative, and warning colors. Use conventional green, red, and amber, nudged toward the brand's temperature. Don't use the brand primary for "bad".

Adjust for legibility. If white text on primary is under 4.5:1, darken primary slightly (and say so) or use dark text, whichever extract_brand recommends. Very vivid brand colors (highlighter yellow, hot pink) usually need darkening for text and fills.

Brand feel, from radius and density:
- radius 0 to 3px: sharp, serious; use thin borders, tight density.
- radius 6 to 10px: modern SaaS; the default.
- radius 14px+: friendly, consumer; roomier padding, pill buttons.

Fonts: apps are sandboxed and external hosts are blocked by default, so use a system stack that matches the feel (`ui-sans-serif, system-ui, ...` for sans; add `Georgia, serif` for headings if the brand is serif-led). Mention in your report that the brand font itself wasn't embedded. Don't loosen the sandbox settings unless the user asks.

**No logos, no company name, no tagline.** Only color, type feel, and radius carry the brand.

## Proposal template

Present one block per app, all together, before building anything.

```
### App <n>: <Generic title>          (use case: <name>)
Data: topic `<topic_name>` (<new, built from synthetic CSVs | existing>)
  Key fields: <view.field>, <view.field>, ...

Layout
  +--------------------------------------------------+
  | Title                          [Region v][Date v]|
  +--------------------------------------------------+
  | KPI | KPI | KPI | KPI                            |
  +------------------------+-------------------------+
  | Trend over time        | Breakdown by segment    |
  +------------------------+-------------------------+
  | Detail table (sortable, searchable)              |
  +--------------------------------------------------+

Persona / decision: <who, and the decision it supports>
Writeback: <which chart bars / table rows open the modal>; modal asks <fields tied to the decision>; saves to CSV table `<name>`; log card reads it back
KPIs: <name = measure, with comparison to prior period>, ...
Visuals: <chart type, measure by dimension, why>, ...
Interactions: <filters, drill-down, hover, table sort, ...>
Look and feel: primary #XXXXXX, accent #XXXXXX, surface #XXXXXX, text #XXXXXX,
               radius Npx, <density>, <font stack>; light mode (dark mode: yes/no)
Questions it answers: <the use case's questions, one line each>
```

Keep wireframes simple and honest to what you can actually build. After all blocks, ask for approval (SKILL.md Step 7).

**Compact form (three or more apps):** one table row per app with columns: title, persona / decision, topic, KPIs, visuals, writeback (rows/bars, modal fields, CSV table), palette hexes. Add one line of questions answered under the table.

## Design guidelines

- **Title and copy are generic.** "Revenue Operations Overview", not "<Customer> Revenue Dashboard". Section labels describe the metric, not the company.
- **Lead with answers.** KPI row first, then trend, then breakdown, then detail. Each visual answers one question.
- **Format numbers**: thousands separators, currency or percent where relevant, compact notation (`1.2M`) in KPI tiles, full values in tooltips and tables.
- **Show comparisons**: change vs. prior period with arrow and color, using the semantic colors.
- **Empty and loading states**: a quiet skeleton or "No data for these filters", never a blank box.
- **Responsive**: grid collapses to one column under ~720px.
- **Accessibility**: text contrast of at least 4.5:1, don't rely on color alone for status (add icon or label), visible focus outlines, buttons are real `<button>`s.
- **Restraint**: one primary color doing the work, accent used sparingly for highlights.

## Look presets (`spec.style`)

Offer these four instead of individual settings. Each is a bundle of card style, corner radius, bar shape, spacing, header and KPI style, implemented as `body.look-<name>` rules in `assets/shell.css`. A preset sets the corner radius itself (the brand's radius in `--demo-radius` is overridden for Soft, Modern and Executive).

| Preset | Look | Fits |
| --- | --- | --- |
| **classic** (default) | Bordered cards, sharp 2px corners from the palette's radius, square bars, underline header | Finance, enterprise, traditional brands |
| **soft** | 14px rounded cards, light shadow, no hard borders, rounded bars, roomy spacing, pill buttons | Consumer, hospitality, wellness, friendly brands |
| **modern** | 8px corners, borderless cards, colored left edge on KPI tiles, hairline header rule | SaaS, tech, product teams |
| **executive** | Filled brand-color header band, large borderless KPI numbers, wide spacing | Leadership and board views |

Choosing: honor a named preset; else infer from the brand description ("friendly" leans soft, "sharp/serious" classic, "clean/product" modern, "leadership/board" executive); else classic. Presets change styling only, not which cards exist.
