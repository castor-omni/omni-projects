# Skills

Claude Code skills, one folder per skill. Each folder has a `SKILL.md` and may include `references/`, `scripts/` and `assets/`.

| Skill | What it does |
|---|---|
| [`omni-use-case-app-builder`](omni-use-case-app-builder/SKILL.md) | Builds branded Omni demo apps for business use cases from synthetic data, using the Omni CLI. Reuses existing shared-model topics or generates CSVs, builds a topic on a branch, asks for approval, then publishes Omni Apps themed with a prospect's website colors (never their name), each with CSV writeback. Intake asks for use cases (persona and decision, optional writeback intent), the website URL, and optionally the shared model and topics. Requires the Omni CLI and Python 3. |

## Installing a skill

Copy its folder into `~/.claude/skills/` (or a project's `.claude/skills/`), then invoke it by name (for example `/omni-use-case-app-builder`) or describe the task.

## Adding a skill

Create `skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter, then add a row to the table above.
