#!/usr/bin/env python3
"""Local preview: runs each backing query against the model and injects a mock `omni` object into a copy of app.html.
Open the output file:// in a browser to check layout and the writeback modal without signing in (the save is mocked: window.__saved).

Usage: python3 preview_app.py <dir with app.html + queries.json> <model_id>   -> <dir>/preview.html
"""
import json, subprocess, sys
from pathlib import Path
MON = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
def raw(field, v):
    if field.endswith('[month]') and isinstance(v, str):
        try: mo, y = v.split(); return f"{y}-{MON[mo]:02d}-01"
        except Exception: return v
    return v
d, model = Path(sys.argv[1]), sys.argv[2]
out = {}
for q in json.loads((d / 'queries.json').read_text()):
    qq = {k: v for k, v in q['query'].items() if k != 'branch_id'}   # <model_id> may itself be the branch model; nested branch_id is rejected by `query run`
    body = {"query": dict(qq, modelId=model), "resultType": "json"}
    o = subprocess.run(['omni', 'query', 'run', '--body', json.dumps(body), '--compact'], capture_output=True, text=True)
    try: data = json.loads(o.stdout)
    except Exception: print(q['name'], 'ERR', (o.stdout or o.stderr)[:200]); data = []
    fields = q['query']['fields']
    out[q['name']] = {"status": "complete", "rows": [{f: raw(f, v) for f, v in zip(fields, r.values())} for r in data], "formattedRows": [dict(zip(fields, r.values())) for r in data]}
    print(q['name'], len(data), 'rows')
mock = "<script>window.__saved=[];const __D=%s;window.omni={currentUser:{email:'preview@example.com',name:'Preview'},theme:{isDark:false},queries:Object.keys(__D),onThemeChange(){},runQueries(){},ready:Promise.resolve(),csv:t=>({upsert:async r=>{window.__saved.push(...r)},settled:async()=>({settled:true})}),query(n){const f={};return{filters:f,setFilter(k,v){f[k]=v},removeFilter(k){delete f[k]},onData(cb){const x=n==='Follow-ups'?{status:'complete',rows:[],formattedRows:[]}:__D[n];setTimeout(()=>cb(x),0)},run:async()=>({})}}};</script>" % json.dumps(out)
html = (d / 'app.html').read_text().replace('<script>\nconst CFG', mock + '\n<script>\nconst CFG', 1)
assert mock in html
(d / 'preview.html').write_text(html); print('wrote', d / 'preview.html')
