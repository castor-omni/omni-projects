# Skills

Claude Code skills, one folder per skill. Each folder has a `SKILL.md` and may include `references/`, `scripts/` and `assets/`.

| Skill | What it does |
|---|---|
| [`omni-use-case-app-builder`](omni-use-case-app-builder/SKILL.md) | Turns business use cases into branded Omni Apps backed by synthetic data, using the Omni CLI. Reuses existing shared-model topics or builds new ones from generated CSVs on a branch, proposes the design for approval, then publishes apps themed from the prospect's website (or a written description of their look), never using their name. Every app has CSV writeback and clickable KPI drilldowns, with four look presets (Classic, Soft, Modern, Executive). The branch can be merged into the shared model, or the app built on the branch without merging. Requires the Omni CLI (logged in), Python 3, and Upload data and Apps enabled in the instance. |

## Installing a skill

Copy its folder into `~/.claude/skills/` (or a project's `.claude/skills/`), then invoke it by name (for example `/omni-use-case-app-builder`) or describe the task.

## Adding a skill

Create `skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter, then add a row to the table above.
