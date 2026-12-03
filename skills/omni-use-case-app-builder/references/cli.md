# Verified CLI commands (omni 1.6.x)

Always add `--compact`. Pipe output through `head -c`, `jq`, or `python3 -c`; don't dump it.

```bash
omni models list --compact                                   # find modelKind SHARED
omni models create-branch <shared-id> --name "demo-<slug>-<yyyymmdd>"   # use returned model.id as the branch model id
omni models yaml-get <model-id>                              # {files:{"x.view": "...yaml..."}}; read before any write
omni models yaml-create <model-id> --body @f.json            # {fileName, yaml, mode:"combined"}; overwrites the whole file
omni models validate <branch-model-id>
omni models merge-branch <branch-model-id>
omni uploads create --model-id <model-id> --file x.csv --view-name <name>   # branch id for data; workbook model id for writeback CSV
omni uploads delete <upload-id>        omni uploads list --search-term "<slug>"
omni query run --body @q.json --compact   # {"query":{"modelId","table","join_paths_from_topic_name","fields","sorts","limit"},"resultType":"json"}
omni documents v2-create --body @doc.json                    # built by scripts/build_app.py
omni documents v2-get <id>                                   # includes workbookModelId (rotates on every publish)
omni documents v2-patch-draft <id> --body @p.json            # returns draftIdentifier
omni documents put-app <id> <draft> --body '{"html": "..."}' # replace app HTML on a draft
omni documents v2-publish-draft <id>                         # identifier only
omni documents get-app <id>                                  # read published HTML back
omni whoami whoami --model-id <id>                           # permissions; need QUERY_FULL_MODEL to branch
```
Notes: a guessed filter shape in `query run` JSON gives "Unable to parse data stream": group instead and filter client-side. Without `resultType: json` the CLI streams newline-delimited output.
