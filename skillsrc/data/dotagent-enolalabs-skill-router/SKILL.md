---
name: "dotagent:enolalabs:skill-router"
description: "Select the smallest right set of dotagen skills and sub-agents for a session. Use when a user asks which skill or agent to use, starts a multi-step engineering/design/security task, or wants to discover relevant entries from the dotagen catalog."
category: "Developer Tools"
vendor: "enolalabs"
license: "MIT"
---

# Skill & Agent Router

Choose the **smallest effective set** of `dotagen` skills and sub-agents for the current session: typically **0** for trivial questions, or **at most 1 process skill + 1–2 domain skills** (plus **1 specialist sub-agent** when delegation helps).

If `dotagent-superpowers-using-superpowers` is also enabled, it governs *when* to invoke skills; this skill governs *which* skills and sub-agents to pick from the `dotagen` catalog.

## Fast Routing Table

Pick from this table first before opening the catalog index:

| Task | Process Skill (optional, first) | Domain / Specialist Skills |
|---|---|---|
| New feature / unclear design | `dotagent-superpowers-brainstorming` | `dotagent-superpowers-writing-plans`, `dotagent-enolalabs-spec-review` |
| Review an implementation plan | `dotagent-enolalabs-plan-review` | — |
| Execute a written plan | `dotagent-superpowers-executing-plans` | `dotagent-superpowers-subagent-driven-development`, `dotagent-superpowers-verification-before-completion` |
| Bug / test failure / unexpected behavior | `dotagent-superpowers-systematic-debugging` | `dotagent-superpowers-test-driven-development` |
| Security audit / threat model / diff review | `dotagent-cloudflare-security-audit` | Trail of Bits skills (`Security` category) |
| Branch done / PR / code review | `dotagent-superpowers-requesting-code-review` | `dotagent-superpowers-finishing-a-development-branch` |
| Cloudflare Workers / Durable Objects / Wrangler | — | `dotagent-cloudflare-workers-best-practices`, `dotagent-cloudflare-wrangler`, `dotagent-cloudflare-agents-sdk` |
| Frontend / UI polish / HTML answers | — | `dotagent-nutlope-hallmark`, `dotagent-qingyuna-answer-me-with-html`, `dotagent-figma-figma-use` |
| Video / motion graphics | — | `dotagent-remotion-dev-remotion`, `dotagent-haidrrrry-remotion-motion-graphics`, `dotagent-fernandokaraka-remotion-motion-graphics` |
| PDF / Office docs / spreadsheets | — | `dotagent-anthropics-pdf`, `dotagent-anthropics-docx`, `dotagent-anthropics-xlsx` |
| Game development | — | `dotagent-game-studios-*` (search `Game Development`) |

## Dynamic Discovery (When the Table Isn't Enough)

Do **not** load the entire `references/index.md` into context. Always filter it first:

1. **Search the compact indexes** (relative to this skill directory, or under `~/.dotagen/skills/dotagent-enolalabs-skill-router/references/`) using **single keywords or alternation** — avoid rigid multi-word phrases because IDs use hyphens:
   ```bash
   rg -i "keyword1|keyword2" references/index.md | head -n 20         # 846 skills
   rg -i "keyword1|keyword2" references/agents-index.md | head -n 15  # 203 sub-agents
   ```
   *(If `rg` is unavailable, use `grep -iE`.)* Or read only one `## <Category>` section:
   - **Skills (`index.md`)**: `Developer Tools`, `Product & Strategy`, `AI & Machine Learning`, `Game Development`, `Testing & QA`, `Cloud & Infrastructure`, `Backend & APIs`, `DevOps & Monitoring`, `Productivity & Collaboration`, `Frontend & UI`, `Databases & Data`, `Security`, `Documents & Content`, `Search & Web`, `Mobile & Desktop`.
   - **Sub-agents (`agents-index.md`)**: `game-development`, `language-specialists`, `quality-security`, `business-product`, `infrastructure`, `developer-experience`, `specialized-domains`, `data-ai`, `core-development`, `meta-orchestration`, `research-analysis`.
2. **Check what is currently enabled** in `~/.dotagen/config.yaml` (or via `dotagen skill list`) before assuming a skill is active on the user's platform:
   ```bash
   grep -n -A1 "dotagent-<candidate>" ~/.dotagen/config.yaml
   ```
   - Empty `targets: []` means **disabled** (available locally, needs enabling).
   - Missing from `~/.dotagen/skills/` means the local catalog is behind (suggest `dotagen update` / `dotagen init`).

## Selection Rules

1. **Trivial questions → 0 skills.** Don't force a workflow onto a quick lookup or one-line answer.
2. **Process before domain.** If both apply, run the process skill (e.g., debugging or brainstorming) before the technology-specific skill.
3. **Hard cap: 1 process + 1–2 domain skills (+ 1 specialist sub-agent).** If more seem relevant, list the runners-up in one line and let the user opt in.
4. **Be transparent about activation.** When recommending a disabled skill, tell the user its exact ID and where to enable it (Web Dashboard `dotagen serve` or `~/.dotagen/config.yaml`).
5. **Respect user intent.** If the user explicitly names a skill, prefer it unless it clearly mismatches the task.

## Output Format

When recommending skills, keep it brief:

- **Use now:** `<skill-id>` — *1-line reason* (enabled / disabled)
- **Skip / optional:** `<skill-id>` — *why it's deferred*
