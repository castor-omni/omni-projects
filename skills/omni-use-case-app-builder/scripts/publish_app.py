#!/usr/bin/env python3
"""Create the document, wire the writeback CSV, publish, and fix the writeback view/topic on the CURRENT workbook model.

Usage: python3 publish_app.py <dir with doc_body.json + <fu_table>.csv> <fu_table>
Prints the app identifier (also written to <dir>/identifier.txt). App URL: <base>/apps/<identifier>.
With --hold: create the document and wire the writeback tabs but do NOT publish; prints the identifier. Publish later with
`omni documents v2-publish-draft <id>` then `--fix-model <id>`. (--hold path is untested end to end.)
Re-run only the model-fix part after later publishes with: python3 publish_app.py <dir> <fu_table> --fix-model <identifier>
"""
import json, subprocess, sys, tempfile, os
from pathlib import Path

FU_FIELDS = ["followup_id","created_by_email","entity_type","entity_name","region","action","priority","note","metric_label","metric_value","status"]

def omni(*args, body=None):
    cmd = ['omni', *args, '--compact']
    if body is not None:
        f = Path(tempfile.gettempdir()) / f'_omni_body_{os.getpid()}.json'; f.write_text(json.dumps(body)); cmd += ['--body', f'@{f}']
    o = subprocess.run(cmd, capture_output=True, text=True)
    try: return json.loads(o.stdout)
    except Exception: raise SystemExit(f"FAILED omni {' '.join(args[:3])}: {(o.stdout or o.stderr)[:600]}")

def fix_model(ident, table):
    cur = omni('documents', 'v2-get', ident)['workbookModelId']
    v = omni('models', 'yaml-get', cur)['files'][f'{table}.view']
    if 'primary_key: true' not in v:
        v = v.replace("  followup_id:\n    display_order: 0\n", "  followup_id:\n    display_order: 0\n    primary_key: true\n")
    assert 'primary_key: true' in v, 'could not add primary_key to followup_id; edit the view by hand'
    omni('models', 'yaml-create', cur, body={'fileName': f'{table}.view', 'yaml': v, 'mode': 'combined'})
    omni('models', 'yaml-create', cur, body={'fileName': f'Uploaded CSVs/{table}.topic', 'mode': 'combined',
         'yaml': f"base_view: {table}\ngroup_label: Uploaded CSVs\n\nrequired_access_grants: []\nhidden_unless_access_grants: []\n\njoins: {{}}\n"})
    return cur

def main():
    d, table = Path(sys.argv[1]), sys.argv[2]
    if '--fix-model' in sys.argv:
        print('workbook model', fix_model(sys.argv[sys.argv.index('--fix-model') + 1], table)); return
    body = json.loads((d / 'doc_body.json').read_text())
    ident = omni('documents', 'v2-create', body=body)['identifier']
    w0 = omni('documents', 'v2-get', ident)['workbookModelId']
    up = omni('uploads', 'create', '--model-id', w0, '--file', str(d / f'{table}.csv'), '--view-name', table)
    assert up.get('viewCreated'), up
    n = len(body['queryPresentations']['data'])
    csvq = {k: v for k, v in body['queryPresentations']['data']['1']['query'].items() if k != 'branch_id'}   # writeback tabs never run against a branch
    csvq.update(fields=[], table='', sorts=[], limit=1000)
    rq = dict(csvq, fields=[f'{table}.{c}' for c in FU_FIELDS] + [f'{table}.created_at[second]'], table=table, join_paths_from_topic_name=table, limit=500,
              sorts=[{"column_name": f'{table}.created_at[second]', "sort_descending": True}])
    omni('documents', 'v2-patch-draft', ident, body={"queryPresentations": {"data": {
        str(n + 1): {"name": table, "type": "csv", "fileUploadId": up['id'], "query": csvq},
        str(n + 2): {"name": "Follow-ups", "type": "query", "topicName": table, "query": rq}}}})
    if '--hold' in sys.argv:
        (d / 'identifier.txt').write_text(ident); print(ident, '| left unpublished (--hold)'); return
    omni('documents', 'v2-publish-draft', ident)
    cur = fix_model(ident, table)   # model IDs rotate on publish: write view/topic to the current one
    (d / 'identifier.txt').write_text(ident)
    print(ident, '| workbook model', cur)

if __name__ == '__main__':
    main()
