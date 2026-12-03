#!/usr/bin/env python3
"""Assemble an Omni App from a small spec. Replaces hand-writing the HTML shell, modal, writeback and chart helpers.

Usage: python3 build_app.py <spec.json> [--out DIR]

spec.json keys:
  slug, title, subtitle            generic text (never a customer name)
  model_id                         the SHARED model id the document is created on (documents can't be built on a branch model id)
  branch_id                        optional: branch model id. Every query tab gets query.branch_id so the app runs against the unmerged branch
  fu_table                         writeback CSV table name, e.g. "marketing_actions"
  actions                          list of strings for the modal's Action select
  kpis                             number of KPI tiles (ids k0..kN)
  filters_html                     header filter controls (use <label>Name<select id="f-<id>">..</select></label>)
  cards_html                       <section class="grid2"><div class="card"><h2>..</h2><div class="chart" id=".."></div></div>..</section>
  table_html                       left side of the table bar (title or view toggle buttons)
  js_file                          path (relative to spec) of the app-specific JS: defines CFG fields, render(), charts, table()
  queries                          [{name, table, topic, fields[], sorts[{column_name,sort_descending}], limit}]
  palette                          REQUIRED CSS vars from the palette you chose for THIS customer (no defaults exist):
                                   --demo-primary --demo-primary-text --demo-accent --demo-highlight --demo-surface --demo-bg
                                   --demo-text --demo-muted --demo-border --demo-good --demo-bad --demo-radius
                                   --demo-heading --demo-body --s1 ... --s5
  style                            optional look preset: classic (default) | soft | modern | executive
  palette_dark                     optional overrides applied when the viewer is in dark mode
Outputs in --out (default: spec dir): app.html, doc_body.json, queries.json, <fu_table>.csv
"""
import json, sys, argparse
from pathlib import Path

A = Path(__file__).resolve().parent.parent / 'assets'
REQ = {"calculations": [], "column_totals": {}, "fill_fields": [], "filters": {}, "pivots": [], "row_totals": {}, "userEditedSQL": ""}
REQUIRED_VARS = ['--demo-primary','--demo-primary-text','--demo-accent','--demo-highlight','--demo-surface','--demo-bg','--demo-text','--demo-muted','--demo-border','--demo-good','--demo-bad','--demo-radius','--demo-heading','--demo-body','--s1','--s2','--s3','--s4','--s5']
CSV_HEADER = 'followup_id,created_at,created_by_email,entity_type,entity_name,region,action,priority,note,metric_label,metric_value,status'

def query_tab(q, branch_id=None):
    qq = dict(REQ, table=q["table"], join_paths_from_topic_name=q["topic"], fields=q["fields"], sorts=q.get("sorts", []), limit=q.get("limit", 500))
    if branch_id: qq["branch_id"] = branch_id   # run against an unmerged branch
    return {"name": q["name"], "type": "query", "query": qq}

def build(spec, base):
    css = (A / 'shell.css').read_text()
    pal = spec.get('palette') or {}
    missing = [k for k in REQUIRED_VARS if k not in pal]
    if missing:
        sys.exit('spec.palette is required and has no defaults. Missing: ' + ', '.join(missing))
    css += '\n:root{' + ';'.join(f'{k}:{v}' for k, v in pal.items()) + '}\n'
    if spec.get('palette_dark'):
        css += 'body.prefers-dark{' + ';'.join(f'{k}:{v}' for k, v in spec['palette_dark'].items()) + '}\n'
    lib = (A / 'shell.js').read_text()
    app_js = (base / spec['js_file']).read_text()
    kp = ''.join(f'<div class="card kpi" id="k{i}"></div>' for i in range(spec['kpis']))
    opts = ''.join(f'<option>{a}</option>' for a in spec['actions'])
    t = spec['title']
    if spec.get('style', 'classic') not in ('classic', 'soft', 'modern', 'executive'):
        sys.exit('spec.style must be classic, soft, modern or executive')
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>{css}</style>
</head>
<body class="look-{spec.get('style','classic')}">
<div class="page">
  <header class="top">
    <div><h1>{t}</h1><div class="sub">{spec['subtitle']}</div></div>
    <div class="filters">{spec['filters_html']}</div>
  </header>
  <section class="kpis" aria-label="Key metrics">{kp}</section>
  {spec['cards_html']}
  <section class="card">
    <div class="tablebar">
      {spec['table_html']}
      <input type="search" id="q" placeholder="Search…" aria-label="Search table">
    </div>
    <div class="tablewrap"><table id="tbl"><thead></thead><tbody></tbody></table></div>
    <div class="note" id="tnote"></div>
  </section>
  <section class="card" style="margin-top:12px">
    <h2>Follow-up log</h2>
    <div class="hint">Actions saved from this app. They are written to a CSV in the app’s workbook and read back here.</div>
    <ul class="log" id="log"><li class="state">Loading…</li></ul>
  </section>
</div>

<dialog id="kd" aria-labelledby="kd-title"><div class="kd-body"></div></dialog>

<dialog id="fu" aria-labelledby="fu-title">
  <form method="dialog" id="fu-form">
    <h2 id="fu-title">Log a follow-up</h2>
    <div class="ctx" id="fu-ctx"></div>
    <div class="row2">
      <label>Action<select id="fu-action" required>{opts}</select></label>
      <label>Priority<select id="fu-pri"><option>High</option><option selected>Medium</option><option>Low</option></select></label>
    </div>
    <label>Note<textarea id="fu-note" placeholder="Context for whoever picks this up (optional)"></textarea></label>
    <div class="msg" id="fu-msg" role="status" aria-live="polite"></div>
    <div class="actions"><button type="button" class="btn ghost" id="fu-cancel">Cancel</button><button type="submit" class="btn" id="fu-save">Save follow-up</button></div>
  </form>
</dialog>

<script>
const CFG = {{ fuTable:'{spec['fu_table']}' }};
{lib}
{app_js}
</script>
</body>
</html>
"""

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('spec'); ap.add_argument('--out')
    a = ap.parse_args(); sp = Path(a.spec).resolve(); spec = json.loads(sp.read_text())
    out = Path(a.out).resolve() if a.out else sp.parent; out.mkdir(parents=True, exist_ok=True)
    html = build(spec, sp.parent); tabs = [query_tab(q, spec.get('branch_id')) for q in spec['queries']]
    (out / 'app.html').write_text(html)
    (out / 'queries.json').write_text(json.dumps(tabs))
    body = {"modelId": spec['model_id'], "name": spec['title'], "description": "Synthetic demo. " + spec['subtitle'] + ".",
            "queryPresentations": {"data": {str(i + 1): q for i, q in enumerate(tabs)}}, "app": {"html": html}}
    (out / 'doc_body.json').write_text(json.dumps(body))
    (out / f"{spec['fu_table']}.csv").write_text(CSV_HEADER + '\nseed-0,2026-01-01 00:00:00,seed@example.com,Seed,Seed Row,All regions,Seed,Low,Placeholder row so column types infer; hidden in the app,Seed,0,Seed\n')
    print(f"{spec['slug']}: app.html {len(html)} bytes, {len(tabs)} queries, writeback table {spec['fu_table']}")

if __name__ == '__main__':
    main()
