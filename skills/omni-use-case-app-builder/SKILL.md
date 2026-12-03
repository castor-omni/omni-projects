---
name: omni-use-case-app-builder
description: Build branded Omni demo apps for business use cases from synthetic data using the Omni CLI. Reuses existing shared-model topics or generates CSVs, builds a topic on a branch, proposes app designs for approval, then creates Omni Apps themed with the customer's website colors (never their name), each with CSV writeback. Use when someone wants to demo, prototype, POC, or "spin up" a use case in Omni, needs synthetic data for a prospect, or wants an Omni app themed to a customer's brand.
---

# Omni Use-Case App Builder

Turns use cases into branded Omni Apps. Reuses topics already in the shared model, builds new ones from synthetic CSVs when missing. Runs through the Omni CLI (`omni`).

```
intake --> audit shared model --> (topic missing?) CSVs --> upload --> view/relationship/topic on a branch
   --> brand colors --> propose apps --> USER APPROVES --> merge branch --> build apps (+ writeback)
```

## Hard rules

1. **Never write to the shared model directly.** Model changes go on a branch; merge only after approval in Step 7.
2. **No app before approval** (Step 7). Uploading CSVs and writing to a branch beforehand is fine.
3. **No real customer, prospect, or company names anywhere generated**: CSV values, labels, topic/view/branch/folder/file names, app titles, copy, comments. Branding = colors, type feel, corner radius only; no logos. Generic titles ("Revenue Operations Overview"); entities are IDs or descriptors ("Region West", "Account A-0042"); never real people's names.
4. **Synthetic data only.** Never pull real customer data.
5. **Never print tokens or secrets.** Use the CLI profile.
6. **YAML writes overwrite whole files.** Read the current file, merge, write back. Touch only files you created, except to add to them.
7. **Every app has CSV writeback** (Step 8b, `references/app-design.md` "Writeback"): a chart or table whose detail rows open a modal that saves a row with `omni.csv(table).upsert([...])`. The Step 7 proposal must describe it; Step 8 isn't done until it is built and verified.
8. **Keep output small.** Never print whole YAML files, full result sets, or full `--help` trees; pipe through `head`/`jq`/`python3 -c` and show only what you need.
9. **CLI flags:** use the commands in `references/cli.md` as written. Run `--help`/`--schema` only when one errors or isn't listed there.

## Step 0: Preflight

```bash
omni --version && omni config list      # CLI installed, profile exists (else: omni config init)
omni models list --compact              # confirms auth, finds the shared model (modelKind SHARED)
```
Only if something fails or behaves oddly: `omni agent-help`. Tell the user plainly (each needs an Org Admin) if **Upload data** (Settings > Content permissions) or **Apps** (Settings > General) is off, or if `omni whoami whoami --model-id <id>` lacks `QUERY_FULL_MODEL` (can't branch: stop and explain).

If Omni's `omni-model-explorer`, `omni-model-builder`, `omni-content-builder` skills are installed, prefer them for model and content detail; this skill adds orchestration, synthetic data, branding, and gates. Work in `./omni-demo-build/<use-case-slug>/` (slugs never contain the customer's name).

## Step 1: Intake (one plain-text message, then wait)

Do **not** use AskUserQuestion for intake: it can't take free text. Send this fill-in template as a normal message and wait. Accept anything: filled fields, a rough paragraph, or just names. Infer the rest.

```
Use case 1
  Name:
  Primary persona and decision (who uses it, what it helps them decide):
  3 to 5 questions it should answer:
  Writeback action (optional):
(add more use cases the same way)

Customer website URL (required, or describe the look instead):
  If there's no URL, describe colors, type feel, and corner style (e.g. "deep green + gold, serif headings, sharp corners").
Look (optional): Classic, Soft, Modern or Executive (see below); or just describe the feel
Shared model / existing topics to reuse or avoid (optional):
```

Rules:
- **Brand source is always required: a URL, or a written description of colors / type feel / corners.** Ask every run. Never reuse a previous run's `brand.json` or palette, and never fall back to a built-in palette; there is none. If they give neither, ask again once, then stop.
- Infer anything missing and state it back in one line for correction: persona, decision, and questions from the name; for blank writeback intent, the action that persona would take on the decision (2 to 4 modal fields: tailored action select, priority, note; a `<use-case>_actions` CSV; which chart or table rows open it), shown in the Step 7 proposal.
- **Look:** one of four presets (`spec.style`; definitions in `references/palette-and-proposal.md`). If not named, infer the closest from the brand description; if nothing suggests one, use **Classic**. Name it in the Step 7 proposal.
- No model given: the single SHARED model (ask only if several). No topics given: audit in Step 2.

Save answers to `omni-demo-build/plan.md` (never the customer's name).

## Step 2: Audit the shared model

1. Find the shared model; list its topics (names and descriptions only).
2. **Shortlist 1 to 3 topics per use case** by name/description (plus any the user named), then read only those topics' base-view and joined-view fields. Don't read every topic.
3. Per use case, verdict **Covered / Partial / Missing** from whether fields can answer the questions (entities, measures, a usable date), not from topic names. Show a short table (use case, verdict, topic, evidence fields).
   - Covered: use it, skip to Step 6. Partial: ask extend (on a branch) vs new; default new. Missing: Step 3.
4. Record existing view names; new ones must not collide (prefix with the slug when needed).

## Steps 3 and 4: Design and generate synthetic data (new-topic use cases)

Read `references/data-design.md`. Per use case: one fact + 2 to 5 dimensions; show the schema compactly in chat (no approval needed). Write `omni-demo-build/<slug>/generate_data.py` (stdlib, fixed seed), run it, then:
```bash
python3 <skill-dir>/scripts/validate_csvs.py omni-demo-build/<slug>/ --forbid "<customer name>,<other names>"
```
Fix every ERROR; eyeball 3 to 4 rows for plausibility. Join new facts to existing shared dimensions when they exist (same keys). Use scale hints from intake in the generator so magnitudes look realistic.

For several use cases, run the generators in parallel subagents (one per use case) and have each return only its schema and row counts.

## Step 5: Branch, upload, build the topic

Read `references/omni-modeling.md`.
1. `omni models create-branch <shared-id> --name "demo-<slug>-<yyyymmdd>"`; keep the **branch model's own ID** (`model.id`).
2. `omni uploads create --model-id <branch model id> ...` (dimensions first). Use the returned view name. Uploading with the shared ID + `--branch-id` returns a 500 and orphan rows (delete with `omni uploads delete`); never upload against the shared ID to work around a failure.
3. Fix up views (read, merge, write): `primary_key: true`, labels/descriptions, hidden IDs, formats, date timeframes, the measures needed.
4. Append many-to-one relationships; write `<topic>.topic` (base view, joins, `description`, `ai_context`).
5. `omni models validate <branch model id>`. Known harmless flag: `uploaded_table_in_join` on every uploaded view (queries across the joins still run and the merge succeeds); prove it with step 6, mention it in Step 7. Fix any other error.
6. For each use-case question run an `omni query run` on the branch model (`resultType: json`, `modelId` inside `query`).

## Step 6: Derive the brand (fresh every run)

- **URL given:** `python3 <skill-dir>/scripts/extract_brand.py "<url>" > omni-demo-build/brand.json` (style tokens only). If the fetch is thin or blocked, use web fetch for CSS variables / `theme-color` and say it's best-effort.
- **Description given (no URL):** build the palette directly from the user's words (colors, type feel, corner style); ask for hex values only if a color is too vague to choose.

Either way, choose the palette per `references/palette-and-proposal.md` and pass it in every app's `spec.palette` (`build_app.py` refuses to build without it). Never store the customer's name or URL in generated files.

## Step 7: Propose the apps (hard gate)

Per `references/palette-and-proposal.md`: one block per use case (generic title, persona and decision, topic and key fields, KPIs and what each KPI's drilldown shows, visuals, interactions, hex palette, look preset, questions answered, **Writeback line**). Use the compact table form for three or more apps; add ASCII wireframes if asked or for one to two apps.

Present all together, then ask (AskUserQuestion or text): **Approve all and merge the branch** / **Approve and build on the branch (no merge)** / **Approve with changes** / **Skip some**. State plainly that merging puts branch `<name>` into the shared model, listing new views and topics, and mention the `uploaded_table_in_join` flag. Data/topic changes go on the branch, then re-propose. Silence or ambiguity isn't approval. If the user asks mid-run to build on the branch instead of merging, that is the no-merge path.

## Step 8: Merge (or not) and build

1. **Merge path:** `omni models merge-branch <branch model id>`; confirm the topic exists on the shared model. **No-merge path:** skip the merge; set `spec.branch_id` to the branch model ID and keep `spec.model_id` as the SHARED model ID (documents can't be created on a branch model ID). The app runs against the unmerged branch (or that the app runs on the unmerged branch); tell the user it keeps working only while the branch exists, and offer the merge as a later step.
2. For each approved app, in parallel subagents when there are several (each returns only the app URL and verification results). Follow `references/app-design.md`:
   - Write `spec.json` + `app.js` (app-specific rendering; start from `assets/example/`), then `python3 <skill-dir>/scripts/build_app.py spec.json`.
   - Optional local check: `python3 <skill-dir>/scripts/preview_app.py <dir> <model-id>`, open `preview.html`.
   - **Before publishing, ask the user: publish, or leave as a draft?** Always on the no-merge path; on the merge path the Step 7 approval covers publishing. Draft = add `--hold` to the command below.
   - **8b writeback + publish in one command:** `python3 <skill-dir>/scripts/publish_app.py <dir> <fu_table>` (create doc, upload CSV to the workbook model, csv + read-back tabs, publish, write the view with `primary_key` and the `Uploaded CSVs` topic on the current workbook model).
3. Verify each app: published HTML equals local `app.html` (`omni documents get-app <id>`), every query tab returns rows (including `Follow-ups`; when re-running a tab with `omni query run` on the no-merge path, move `query.branch_id` to a top-level `branchId`), forbidden-name scan: `python3 <skill-dir>/scripts/validate_csvs.py <dir> --forbid "..." --scan-only`.
4. If you can't push or publish programmatically, leave `app.html` and give manual steps; don't claim it's live.

## Step 9: Report

In order: apps (names, URLs); writeback tables (name, columns, which rows/bars open the modal, and that the save wasn't exercised if you couldn't sign in); topics used (new/existing); views and uploads; merged branch (or that the app runs on the unmerged branch); things needing attention (failed checks, guesses, font fallback, synthetic-scale caveats). Cleanup if wanted: `omni uploads list --search-term "<slug>"` then `omni uploads delete`; remove topic/view YAML on a new branch. Don't clean up unasked.

## When things go wrong

| Symptom | Action |
| --- | --- |
| Upload permission error | **Upload data** off, or user below Restricted Querier: tell them what to ask an Org Admin for. |
| Upload view name has `_2` | Name existed; use the returned name everywhere. |
| Validation fails after YAML write | Probably overwrote instead of merging; re-read, rebuild the write. |
| "field not found" | Wrong `view.field`, or topic missing from `join_paths_from_topic_name`. |
| Read-back "No such topic" | View/topic are on a stale workbook model: `python3 <skill-dir>/scripts/publish_app.py <dir> <fu_table> --fix-model <id>`, re-run the query. |
| `v2-create` "expected ... received undefined" | Query tabs need `type:"query"` and the empty keys; `build_app.py` adds them. |
| Apps endpoint 404 / "apps disabled" | Apps off or endpoint changed; manual path (step 8.4). |
| Brand extraction finds no colors | JS-rendered or bot-blocked; use web fetch and say it's best-effort. |

## Files

- `references/cli.md`: verified CLI commands and shapes.
- `references/data-design.md`, `references/omni-modeling.md`: synthetic data rules; YAML patterns and pitfalls.
- `references/palette-and-proposal.md`: palette selection, proposal template, design guidelines.
- `references/app-design.md`: binding API, spec format, writeback, verification checklist.
- `assets/shell.css`, `assets/shell.js`, `assets/example/`: app shell (charts, table, modal, filters, writeback; no built-in colors) and a worked example (placeholder palette).
- `scripts/`: `build_app.py`, `publish_app.py`, `preview_app.py`, `validate_csvs.py`, `extract_brand.py`.
