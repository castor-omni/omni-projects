#!/usr/bin/env python3
"""Validate synthetic CSVs for Omni upload and scan generated files for forbidden names.

Usage:
  validate_csvs.py <dir> [--forbid "term1,term2"] [--scan-only]

Checks (CSV mode, default):
  - header is lowercase snake_case, unique, non-empty
  - rows are rectangular, UTF-8, not empty, at most 500,000 rows
  - dim_* files: first column (the key) is unique and never blank
  - fact_* files: any column that matches a dim key name has no orphans
  - columns named *_date / *_at / *_month hold ISO dates or timestamps
  - key columns (*_id) are never blank in facts
Forbidden-name scan (always, when --forbid is given):
  - case-insensitive search of every .csv/.html/.json/.yaml/.yml/.md/.py/.txt under <dir>
  - the "customer name" must never appear in anything generated

--scan-only skips the CSV checks (use it for app HTML after building).
Exit code is 1 if any ERROR was found.
"""
import argparse
import csv
import datetime as dt
import re
import sys
from pathlib import Path

SNAKE = re.compile(r"^[a-z][a-z0-9_]*$")
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_TS = re.compile(r"^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$")
MAX_ROWS = 500_000
SCAN_EXT = {".csv", ".html", ".htm", ".json", ".yaml", ".yml", ".md", ".py", ".txt", ".css", ".js"}

errors = []
warnings = []


def valid_iso(v):
    """True only for real calendar dates / timestamps in ISO form (not just the right shape)."""
    try:
        if ISO_DATE.match(v):
            dt.date.fromisoformat(v)
            return True
        if ISO_TS.match(v):
            dt.datetime.fromisoformat(v.replace("Z", "+00:00"))
            return True
    except ValueError:
        return False
    return False


def err(msg):
    errors.append(msg)
    print(f"ERROR  {msg}")


def warn(msg):
    warnings.append(msg)
    print(f"WARN   {msg}")


def read_csv(path):
    try:
        with open(path, newline="", encoding="utf-8") as f:
            rows = list(csv.reader(f))
    except UnicodeDecodeError:
        err(f"{path.name}: not valid UTF-8")
        return None
    if not rows:
        err(f"{path.name}: file is empty")
        return None
    return rows


def check_csvs(root):
    files = sorted(p for p in root.rglob("*.csv"))
    if not files:
        err(f"no .csv files found under {root}")
        return
    tables = {}
    for p in files:
        rows = read_csv(p)
        if rows is None:
            continue
        header, body = rows[0], rows[1:]
        name = p.stem
        if len(set(header)) != len(header):
            err(f"{p.name}: duplicate column names")
        for h in header:
            if not SNAKE.match(h):
                err(f"{p.name}: header '{h}' is not lowercase snake_case")
        if not body:
            err(f"{p.name}: has a header but no rows")
        if len(body) > MAX_ROWS:
            err(f"{p.name}: {len(body)} rows exceeds Omni's {MAX_ROWS} limit")
        bad_width = [i for i, r in enumerate(body, start=2) if len(r) != len(header)]
        if bad_width:
            err(f"{p.name}: {len(bad_width)} rows have the wrong column count (first at line {bad_width[0]})")
            continue
        tables[name] = (header, body)
        print(f"INFO   {p.name}: {len(body)} rows, {len(header)} columns")

        for ci, col in enumerate(header):
            vals = [r[ci] for r in body]
            if col.endswith(("_date", "_at", "_month", "_day")):
                bad = [v for v in vals if v != "" and not valid_iso(v)]
                if bad:
                    err(f"{p.name}.{col}: {len(bad)} values are not ISO dates (e.g. '{bad[0]}')")
            if col.endswith("_id") and name.startswith("fact_"):
                if any(v == "" for v in vals):
                    err(f"{p.name}.{col}: blank key values")

    dim_keys = {}
    for name, (header, body) in tables.items():
        if name.startswith("dim_") or "_dim_" in name:
            key = header[0]
            vals = [r[0] for r in body]
            if any(v == "" for v in vals):
                err(f"{name}.csv: blank values in key column '{key}'")
            if len(set(vals)) != len(vals):
                err(f"{name}.csv: key column '{key}' is not unique")
            dim_keys.setdefault(key, set()).update(vals)
            if len(header) < 4:
                warn(f"{name}.csv: only {len(header)} columns; dimensions usually want 3+ attributes plus the key")

    for name, (header, body) in tables.items():
        if name.startswith("fact_") or "_fact_" in name:
            matched = 0
            for ci, col in enumerate(header):
                if col in dim_keys:
                    matched += 1
                    missing = {r[ci] for r in body if r[ci] != ""} - dim_keys[col]
                    if missing:
                        sample = sorted(missing)[:3]
                        err(f"{name}.csv.{col}: {len(missing)} values have no matching dimension row (e.g. {sample})")
            if matched == 0 and dim_keys:
                warn(f"{name}.csv: no column matches a dimension key name; relationships won't be obvious")
            if len(body) < 1000:
                warn(f"{name}.csv: only {len(body)} rows; charts may look sparse")


def scan_forbidden(root, terms):
    hits = 0
    for p in sorted(root.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in SCAN_EXT:
            continue
        # file names count too
        for t in terms:
            if t in p.name.lower():
                err(f"forbidden term '{t}' appears in file name {p.relative_to(root)}")
                hits += 1
        try:
            text = p.read_text(encoding="utf-8", errors="ignore").lower()
        except OSError:
            continue
        for t in terms:
            n = text.count(t)
            if n:
                err(f"forbidden term '{t}' appears {n}x in {p.relative_to(root)}")
                hits += 1
    if hits == 0:
        print(f"INFO   forbidden-name scan clean ({len(terms)} terms)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dir")
    ap.add_argument("--forbid", default="", help="comma-separated names that must not appear anywhere")
    ap.add_argument("--scan-only", action="store_true", help="skip CSV checks, only run the forbidden-name scan")
    args = ap.parse_args()

    root = Path(args.dir)
    if not root.is_dir():
        print(f"ERROR  {root} is not a directory")
        return 1

    if not args.scan_only:
        check_csvs(root)

    terms = [t.strip().lower() for t in args.forbid.split(",") if t.strip()]
    if terms:
        scan_forbidden(root, terms)
    elif args.scan_only:
        print("WARN   --scan-only without --forbid does nothing")

    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
