# Building the app

## What an app is
Custom HTML/JS in a sandboxed iframe, powered by live queries from its paired workbook. No warehouse access; no external scripts, fonts, or images (inline SVG only). Omni injects design-system and org-theme CSS variables; brand variables here are namespaced `--demo-*`. Apps are in beta: confirm against https://docs.omni.co/visualize-present/apps if something fails.

## Binding API (verified)
Inside `omni.ready.then(...)`: `omni.query('<tab>').onData(res => ...)` with `res.status` (`running|complete|error`), `res.rows[i]['view.field']` raw, `res.formattedRows[i]['view.field']` formatted; `omni.queries` (tab names); `omni.runQueries(omni.queries)`; `omni.query(n).setFilter(field, v)` / `.removeFilter(field)` (persist in URL); `omni.currentUser` (`name`, `email`); `omni.onThemeChange(th => th.isDark)`; `omni.setParams` / `omni.params`; `omni.csv(table).upsert(rows)` / `.settled()`.

## Workflow
1. Create `omni-demo-build/<slug>/spec.json` and `app.js`. Copy `assets/example/` for the format (`spec.json` keys are listed at the top of `scripts/build_app.py`). `app.js` holds only the app-specific parts: `Object.assign(CFG, {queries, filters, render, ...})`, field map `F`, `render()`, KPI/chart/table functions. The shell (`assets/shell.js`) already provides `lineChart`, `hbarChart`, `pairBars`, `tile`/`delta`, `renderTable`, `openFollowup`/`saveFollowup`/`renderLog`, filters and `boot()`. Don't re-write them; edit the shell only when the shell itself is wrong.
2. `python3 <skill-dir>/scripts/build_app.py spec.json` writes `app.html`, `doc_body.json`, `queries.json`, `<fu_table>.csv`.
3. Optional: `scripts/preview_app.py <dir> <model-id>` then open `preview.html` (mock `omni` fed real results; the save is mocked).
4. `scripts/publish_app.py <dir> <fu_table>` creates the document, handles the whole writeback wiring below, publishes, and prints the identifier. App URL: `<base>/apps/<identifier>`.
5. Later HTML edits: `omni documents v2-patch-draft` to get a draft, `put-app <id> <draft>`, `v2-publish-draft <id>`, then `publish_app.py <dir> <fu_table> --fix-model <id>`.

Look: `spec.style` = `classic` (default) | `soft` | `modern` | `executive` (see `references/palette-and-proposal.md`).

Palette: `spec.palette` is **required** (there are no built-in colors; `build_app.py` exits if keys are missing; the full key list is at the top of that script). Set (e.g. `--demo-primary`, `--demo-accent`, `--demo-text`, `--demo-bg`, `--demo-radius`, `--demo-heading`, `--demo-body`, chart colors `--s1..--s5`) from the chosen palette; series colors in `app.js` should be the chosen hexes. Fonts are system stacks only.

## KPI drilldown (default for every KPI tile)
`tile(id, label, value, delta, extra, detail)`: pass a `detail` function and the tile becomes a button that opens the detail modal (`#kd`, built by `build_app.py`). `detail()` returns `{title, subtitle, breakdown:{title, cols, rows}, records:{title, cols, rows, ctx}}`: a breakdown table (reuse an existing by-dimension tab) plus the underlying records, top 100, 10 per page with Previous/Next. `records.ctx(row)` adds a Follow up button per record that opens the writeback modal. `omni query run` filters can't be guessed, so for record tabs add hidden 0/1 sort-helper dimensions in the model (e.g. `rec_churned`), query the helper plus the row fields sorted helper-desc then by size, `limit: 100`, and filter client-side by outcome. See `assets/example/` and the retention app pattern in `app.js`.

## Building on an unmerged branch (no-merge option)
Set `spec.branch_id` (branch model ID) and keep `spec.model_id` as the SHARED model ID. `build_app.py` adds `query.branch_id` to every data tab; the writeback CSV tabs stay on the workbook model. `omni query run` rejects a nested `branch_id`: pass it as top-level `branchId` when re-running a tab. The app depends on the branch continuing to exist; merging later makes it permanent.

## Writeback (required)
Every app lets a viewer act on a detail row and saves it to a CSV table. The action and fields come from the persona/decision (or the user's writeback intent), not a generic form: tailor `spec.actions`, the modal's context line, and which metric is recorded.

- **Where:** a "Follow up" button on each row of the main table, plus clickable chart bars (`role="button"`, `tabindex="0"`, Enter support, `aria-label`) that open the same native `<dialog>` modal (`showModal()`; leave `allowModals` off). The shell implements this; your `app.js` supplies `ctx` (type, name, region, label, value, fmt) per row/bar.
- **CSV:** `<use_case>_actions.csv`, first column `followup_id` (upsert key), then `created_at`, `created_by_email`, `entity_type`, `entity_name`, `region`, `action`, `priority`, `note`, `metric_label`, `metric_value`, `status`; one typed seed row (`status=Seed`, hidden in the app). `build_app.py` writes it.
- **Wiring (done by `publish_app.py`):** upload the CSV to the app's **workbook model** (never the shared model); `primary_key: true` on `followup_id`; `Uploaded CSVs/<name>.topic` (`base_view: <name>`, `group_label: Uploaded CSVs`, empty grants, `joins: {}`); a `csv` tab (`fileUploadId`) plus a read-back `Follow-ups` query tab sorted by `created_at[second]` desc.
- **Rotation:** workbook model IDs change on every draft publish; the view and topic must exist on the *current* one. `publish_app.py` handles it at the end; after any later publish use `--fix-model`. Check with `omni query run` on the Follow-ups tab.
- **Save:** `await omni.csv('<name>').upsert([row])` (throws on failure: shown in the modal), then `.settled()` refreshes the log. The end-to-end save can only be exercised signed in; if you couldn't, say the path is built from the verified pattern but unexercised.

## Verification checklist
- [ ] Every proposed element exists (or the user was told what changed); every query returns rows; KPIs plausible
- [ ] Contrast ≥ 4.5:1 on primary and surface; no external network references
- [ ] No customer name, domain, logo, or tagline anywhere (`--forbid` scan)
- [ ] Palette matches the proposal
- [ ] Writeback: a chart or table opens the modal; save uses `omni.csv(...).upsert`; read-back tab queries on the current workbook model; log renders; `.view` has `primary_key: true` and the topic exists
