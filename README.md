# dotagen

> **Define sub-agents and skills once, inject everywhere.**

![Overview](docs/screenshots/overview.png)

`dotagen` is a Go CLI tool that lets you define coding sub-agents and skills **once** in Markdown and automatically distribute them across multiple coding agent platforms (Antigravity, Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode, Windsurf).

Instead of writing and maintaining N sets of configurations for N platforms, you manage **a single source of truth** in `.dotagen/` — dotagen renders each agent/skill to the correct platform format and creates symlinks automatically.

## Why dotagen?

| Problem | Solution |
|---|---|
| Rewrite the same instructions for every agent platform | Define once in Markdown, dotagen renders to each format |
| Maintain N config sets for N platforms | Centralized management in `.dotagen/` |
| Re-setup every time you switch tools | Run `dotagen sync` — all platforms updated |
| No visibility into which agents are active where | `dotagen status` shows detailed sync state |

## Supported Platforms

| Platform | ID | Agent Path | Skill Path |
|---|---|---|---|
| **Antigravity** | `antigravity` | `.agents/{name}.md` | `.agent/skills/{name}/` |
| **Claude Code** | `claude-code` | `.claude/agents/{name}.md` | `.claude/skills/{name}/` |
| **Codex** | `codex` | `.codex/agents/{name}.md` | `.agents/skills/{name}/` |
| **Cursor** | `cursor` | `.cursor/rules/{name}.mdc` | `.cursor/skills/{name}/` |
| **Gemini CLI** | `gemini-cli` | `.gemini/agents/{name}.md` | `.gemini/skills/{name}/` |
| **GitHub Copilot** | `github-copilot` | `.github/agents/{name}.md` | `.github/skills/{name}/` |
| **OpenCode** | `opencode` | `.config/opencode/agents/{name}.md` | `.opencode/skills/{name}/` |
| **Windsurf** | `windsurf` | `.windsurf/rules/{name}.md` | `.windsurf/skills/{name}/` |

## Installation

### One-liner (Linux & macOS)

```bash
curl -fsSL https://raw.githubusercontent.com/enolalab/dotagen/main/install.sh | sh
```

Or with `wget`:

```bash
wget -qO- https://raw.githubusercontent.com/enolalab/dotagen/main/install.sh | sh
```

Supports **Linux** (amd64, arm64) and **macOS** (Intel, Apple Silicon). Automatically detects your OS/arch, downloads the latest release, and installs to `/usr/local/bin` (or `~/.local/bin` as fallback).

### Update

Already installed? Run the same install command again, or use:

```bash
dotagen update
```

Checks for the latest version and self-updates in place.

### Windows (PowerShell)

```powershell
$version = (Invoke-RestMethod "https://api.github.com/repos/enolalab/dotagen/releases/latest").tag_name
$url = "https://github.com/enolalab/dotagen/releases/download/$version/dotagen_$($version.Substring(1))_windows_amd64.exe"
mkdir "$env:USERPROFILE\bin" -Force -ErrorAction SilentlyContinue
Invoke-WebRequest $url -OutFile "$env:USERPROFILE\bin\dotagen.exe"
```

Then add `%USERPROFILE%\bin` to your PATH if not already there.

### Install via `go install`

If you have Go 1.26+:

```bash
go install github.com/enolalabs/dotagen/cmd/dotagen@latest
```

### Build from source

<details>
<summary>Manual build instructions</summary>

#### Linux

```bash
git clone https://github.com/enolalab/dotagen.git
cd dotagen
make build
sudo cp dotagen /usr/local/bin/
dotagen --version
```

#### macOS

```bash
git clone https://github.com/enolalab/dotagen.git
cd dotagen
make build
sudo cp dotagen /usr/local/bin/
# Or: sudo cp dotagen /opt/homebrew/bin/
dotagen --version
```

#### Windows (PowerShell)

```powershell
git clone https://github.com/enolalab/dotagen.git
cd dotagen
go build -ldflags="-X github.com/enolalabs/dotagen/v2/internal/cli.version=dev" -o dotagen.exe .\cmd\dotagen
mkdir "$env:USERPROFILE\bin" -Force -ErrorAction SilentlyContinue
Copy-Item dotagen.exe "$env:USERPROFILE\bin\"
dotagen --version
```

</details>

## Built-in Skills

dotagen ships with **847 skills** from **62 vendors** and **203 built-in agents**. Most skills are sourced from the [awesome-agent-skills](https://github.com/enolalabs/awesome-agent-skills) registry and [obra/superpowers](https://github.com/obra/superpowers); [Hallmark](https://github.com/Nutlope/hallmark), [answer-me-with-html](https://github.com/QingYunA/answer-me-with-html), [claude-remotion-skill](https://github.com/haidrrrry/claude-remotion-skill), [remotion-motion-graphics-skill](https://github.com/fernandokaraka/remotion-motion-graphics-skill) and [security-audit-skill](https://github.com/cloudflare/security-audit-skill) are separately pinned MIT snapshots from Nutlope, QingYunA, haidrrrry, fernandokaraka and Cloudflare respectively; game-development agents and skills come from [claude-code-game-studios](https://github.com/donchitos/claude-code-game-studios). They are injected automatically when you run `dotagen init`.

📚 Detailed per-agent/per-skill descriptions for the curated bundles (Game Studios, VoltAgent, mattpocock) live in [docs/CATALOG.md](docs/CATALOG.md) ([Tiếng Việt](docs/CATALOG.vi.md)).

All skills are **disabled by default**. You decide which skills to enable and for which platforms.

### Categories

| Category | Count |
|---|---|
| Developer Tools | 192 |
| Product & Strategy | 137 |
| AI & Machine Learning | 87 |
| Game Development | 73 |
| Testing & QA | 60 |
| Cloud & Infrastructure | 56 |
| Backend & APIs | 53 |
| DevOps & Monitoring | 35 |
| Databases & Data | 24 |
| Frontend & UI | 25 |
| Productivity & Collaboration | 32 |
| Security | 22 |
| Documents & Content | 20 |
| Search & Web | 16 |
| Mobile & Desktop | 15 |

### Vendors

<details>
<summary><strong>View all 62 vendors</strong></summary>

| Vendor | Skills | Category |
|---|---|---|
| Microsoft | 132 | Developer Tools |
| Game Studios | 73 | Game Development |
| phuryn | 65 | Product & Strategy |
| testmu-ai | 48 | Testing & QA |
| deanpeters | 46 | Product & Strategy |
| OpenAI | 36 | AI & Machine Learning |
| Sentry | 28 | DevOps & Monitoring |
| Superpowers | 14 | Developer Tools |
| Matt Pocock | 26 | Developer Tools |
| Garry Tan | 27 | Developer Tools |
| Trail of Bits | 21 | Security |
| Google | 19 | Cloud & Infrastructure |
| Venice AI | 19 | AI & Machine Learning |
| Anthropic | 17 | Documents & Content |
| Google Workspace | 17 | Productivity & Collaboration |
| Auth0 | 14 | Backend & APIs |
| Corey Haines | 14 | Product & Strategy |
| Apollo GraphQL | 13 | Backend & APIs |
| WordPress | 13 | Mobile & Desktop |
| Kim Barrett | 12 | Product & Strategy |
| Brave | 11 | Search & Web |
| HashiCorp | 11 | Cloud & Infrastructure |
| Netlify | 11 | Cloud & Infrastructure |
| NVIDIA | 11 | AI & Machine Learning |
| MiniMax AI | 10 | AI & Machine Learning |
| Cloudflare | 9 | Cloud & Infrastructure |
| GreenSock | 8 | Frontend & UI |
| Firebase | 7 | Cloud & Infrastructure |
| Hugging Face | 7 | AI & Machine Learning |
| Addy Osmani | 6 | Frontend & UI |
| Binance | 6 | Backend & APIs |
| Browserbase | 6 | Testing & QA |
| DuckDB | 6 | Databases & Data |
| MongoDB | 6 | Databases & Data |
| Better Auth | 5 | Backend & APIs |
| ClickHouse | 5 | Databases & Data |
| Datadog | 5 | DevOps & Monitoring |
| Firecrawl | 5 | Search & Web |
| Resend | 5 | Backend & APIs |
| Figma | 4 | Frontend & UI |
| Notion | 4 | Productivity & Collaboration |
| Sanity | 4 | Backend & APIs |
| Tinybird | 4 | Databases & Data |
| VoltAgent | 4 | Developer Tools |
| Callstack | 3 | Frontend & UI |
| Cypress | 3 | Testing & QA |
| enolalabs | 3 | Developer Tools |
| Google Gemini | 3 | AI & Machine Learning |
| Neon | 3 | Databases & Data |
| Angular | 2 | Frontend & UI |
| CodeRabbit | 2 | DevOps & Monitoring |
| Expo | 2 | Mobile & Desktop |
| Stripe | 2 | Backend & APIs |
| Zero | 2 | Backend & APIs |
| fal.ai | 1 | AI & Machine Learning |
| Remotion | 1 | Documents & Content |
| Courier | 1 | Backend & APIs |
| Typefully | 1 | Backend & APIs |
| Nutlope | 1 | Frontend & UI |
| QingYunA | 1 | Frontend & UI |
| haidrrrry | 1 | Documents & Content |
| fernandokaraka | 1 | Documents & Content |

</details>

### Skill Naming Convention

Built-in skills use the `dotagent:` prefix:

- **Directory:** `dotagent-{vendor}-{skill-name}/`
- **Frontmatter name:** `dotagent:{vendor}:{skill-name}`
- **Example:** `dotagent-anthropics-pdf/` → `dotagent:anthropics:pdf`

## Quick Start

### 1. Initialize

```bash
dotagen init
```

Creates `.dotagen/` with all 847 built-in skills and a config file where everything is disabled by default:

```
.dotagen/
├── config.yaml       # Configuration — set targets to enable skills
├── agents/           # Your custom agent definitions (*.md)
├── skills/           # 847 built-in skill directories (dotagent-*/SKILL.md)
├── .generated/       # Rendered output (git-ignored)
└── .gitignore
```

### 2. Configure

Edit `.dotagen/config.yaml` to enable skills by setting their `targets`. By default all skills have `targets: []` (disabled):

```yaml
targets:
  - claude-code
  - cursor
  - gemini-cli
  - opencode

agents:
  # Add your own agents here

skills:
  dotagent-anthropics-pdf:
    targets: all                    # Enable for all platforms
  dotagent-openai-doc:
    targets: all
  dotagent-microsoft-csharp:
    targets:
      - claude-code                 # Claude Code only
  # ... all other skills remain disabled (targets: [])
```

**`targets` values:**
- `all` — Apply to all configured platforms
- A specific list, e.g. `[claude-code, gemini-cli]`
- `[]` — Disabled (not synced)

### 3. Sync

```bash
# Sync all platforms
dotagen sync

# Sync a single platform
dotagen sync claude-code
```

Output:

```
✓ Synced 3 skills to 3 platform(s)

  claude-code:
    ✓ .claude/skills/dotagent-anthropics-pdf/SKILL.md → .dotagen/.generated/claude-code/...
    ✓ .claude/skills/dotagent-openai-doc/SKILL.md → .dotagen/.generated/claude-code/...

  gemini-cli:
    ✓ .agents/skills/dotagent-anthropics-pdf/SKILL.md → .dotagen/.generated/gemini-cli/...
    ✓ .agents/skills/dotagent-openai-doc/SKILL.md → .dotagen/.generated/gemini-cli/...

  ...
```

### 4. Check Status

```bash
dotagen status
```

Shows the state of each agent/skill on each platform:

- `✓ synced` — Up to date
- `⚠ out-of-date` — Source has changed, needs re-sync
- `✗ missing` — Not yet created
- `💔 broken` — Symlink is broken

## CLI Commands

| Command | Description |
|---|---|
| `dotagen init` | Initialize `.dotagen/` with 847 built-in skills (all disabled) |
| `dotagen sync [target]` | Render & symlink agents and skills. Optionally specify a target platform |
| `dotagen status` | Show sync status of all agents and skills |
| `dotagen clean` | Remove all generated files and symlinks (agents + skills) |
| `dotagen skill list` | List all skills with categories and targets |
| `dotagen skill create <name>` | Create a new skill directory with scaffold SKILL.md |
| `dotagen skill delete <name>` | Delete a skill directory and config entry |
| `dotagen serve` | Start web dashboard at `http://localhost:7890` |
| `dotagen mcp` | Run stdio MCP server for on-demand skill/agent discovery |
| `dotagen mcp start [-d]` | Start HTTP MCP server (`-d` runs in background and prints integration guide) |
| `dotagen mcp status` | Check background MCP server status and print agent setup guide |
| `dotagen mcp stop` | Stop the background MCP server |
| `dotagen update` | Update dotagen to the latest version |
| `dotagen version` | Print version |

## MCP Server (Lazy Skill & Agent Loading)

Run `dotagen mcp start -d` to launch a local background HTTP MCP server (`http://127.0.0.1:7891/mcp`) instead of loading all 847 skills & 203 agents into the system prompt (~464 tokens for `tools/list` + concise built-in `instructions` sent on `initialize` so agents automatically know when and how to search/load skills & agents on demand):

```bash
dotagen mcp start -d          # Start in background on port 7891 & print setup guide
dotagen mcp status            # Check health, PID, and integration URL
dotagen mcp stop              # Stop background daemon
```

### Connect Your Agent

<details open>
<summary><strong>Claude Code (CLI)</strong></summary>

```bash
# HTTP (background daemon)
claude mcp add --transport http dotagen http://127.0.0.1:7891/mcp

# Or stdio
claude mcp add dotagen -- dotagen mcp
```

</details>

<details>
<summary><strong>Cursor / Windsurf / Antigravity / GitHub Copilot (<code>mcp.json</code>)</strong></summary>

```json
{
  "mcpServers": {
    "dotagen": {
      "url": "http://127.0.0.1:7891/mcp"
    }
  }
}
```

</details>

<details>
<summary><strong>OpenAI Codex (<code>~/.codex/config.toml</code>)</strong></summary>

```toml
[mcp_servers.dotagen]
url = "http://127.0.0.1:7891/mcp"
```

</details>

<details>
<summary><strong>Gemini CLI (<code>~/.gemini/settings.json</code>)</strong></summary>

```json
{
  "mcpServers": {
    "dotagen": {
      "httpUrl": "http://127.0.0.1:7891/mcp"
    }
  }
}
```

</details>

<details>
<summary><strong>OpenCode (<code>opencode.json</code>)</strong></summary>

```json
{
  "mcp": {
    "dotagen": {
      "type": "remote",
      "url": "http://127.0.0.1:7891/mcp"
    }
  }
}
```

</details>

<details>
<summary><strong>Stdio fallback (any MCP client)</strong></summary>

```json
{
  "mcpServers": {
    "dotagen": {
      "command": "dotagen",
      "args": ["mcp"]
    }
  }
}
```

</details>

Tools exposed:
- `search_skills` / `get_skill` — search and load a single `SKILL.md` (with `references/` list) on demand
- `search_agents` / `get_agent` — search and load a single sub-agent definition on demand
- `enable_item` — enable a skill or agent on a platform (or `all`) and create its symlink

## Web Dashboard

```bash
dotagen serve
```

Starts a **Modern Minimal** web dashboard (Light & Dark mode, precompiled static Tailwind CSS — works offline with zero CDN dependency) at `http://localhost:7890` with the following features:

- **Overview** — Enabled vs total KPIs for agents & skills, sync health, 8-platform sync cards, category distribution, recent symlink status, and safely separated actions (`Sync All` / `Fix Broken` vs `Reinit` / `Clean All`)
- **Agent Library** — Scannable rows with `All / Enabled / Disabled` and category filters, 8 toggleable platform chips, and bulk action bar
- **Skill Library** — Browse all 847 skills with normalized multi-token search (`⌘K`), status/category/vendor filters, platform toggle chips, and bulk action bar
- **Detail & Edit Drawer** — Slide-over inspector with target toggles, Markdown source editor, and live per-platform output preview
- **Sync Status** — Filterable symlink table (`All / Synced / Broken`) with one-click path copy, row-level `Fix Link` / `Preview`, and `Fix Broken` / `Clean All`

### Screenshots

<details>
<summary><strong>Overview Dashboard</strong></summary>

![Overview](docs/screenshots/overview.png)

</details>

<details>
<summary><strong>Agent Library</strong></summary>

![Agent Library](docs/screenshots/agent-library.png)

</details>

<details>
<summary><strong>Skill Library</strong></summary>

![Skill Library](docs/screenshots/skill-library.png)

</details>

<details>
<summary><strong>Symlink Status</strong></summary>

![Status](docs/screenshots/status.png)

</details>

### REST API

The dashboard is powered by a REST API you can also call directly:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/config` | Get current config |
| `PUT` | `/api/config` | Update config |
| `GET` | `/api/agents` | List all agents |
| `GET` | `/api/agents/{name}` | Get agent detail |
| `POST` | `/api/agents` | Create a new agent |
| `PUT` | `/api/agents/{name}` | Update an agent |
| `DELETE` | `/api/agents/{name}` | Delete an agent |
| `GET` | `/api/skills` | List all skills |
| `GET` | `/api/skills/{name}` | Get skill detail |
| `POST` | `/api/skills` | Create a new skill |
| `PUT` | `/api/skills/{name}` | Update a skill |
| `DELETE` | `/api/skills/{name}` | Delete a skill |
| `GET` | `/api/targets` | List available targets |
| `GET` | `/api/preview/{agent}/{target}` | Preview rendered output |
| `POST` | `/api/sync` | Trigger full sync |
| `POST` | `/api/sync/{target}` | Trigger sync for one target |
| `POST` | `/api/clean` | Trigger clean |
| `GET` | `/api/status` | Get overall status |

### Options

```bash
dotagen serve --port 8080     # Custom port (default: 7890)
dotagen serve --open=false    # Don't auto-open browser
```

## Config Reference

### `.dotagen/config.yaml`

```yaml
# Platforms to target
targets:
  - claude-code
  - cursor
  - gemini-cli
  - opencode

# Agent-to-target mapping
agents:
  <agent-name>:
    targets: all | [target1, target2, ...]
    disabled: true | false   # (optional) Temporarily disable

# Skill-to-target mapping
skills:
  <skill-name>:
    targets: all | [target1, target2, ...]
    disabled: true | false   # (optional) Temporarily disable
```

### Agent Markdown Format

```markdown
---
description: Short description of the agent
category: classification      # optional
---

# Agent Name

Agent instructions written in Markdown.

## Guidelines

- Rule 1
- Rule 2
```

**Note:** Frontmatter (`---`) is optional. When present, the `description` field is used by some platform adapters when rendering output.

### Skill Format

Skills are directory-based with a `SKILL.md` entry point:

```
skills/
└── my-skill/
    ├── SKILL.md           # Required — skill definition
    ├── references/        # Optional — reference files
    │   └── api-docs.md
    └── examples/          # Optional — example files
        └── demo.md
```

```markdown
---
name: my-skill
description: What this skill does
category: engineering
---

# My Skill

Instructions for the skill...
```

## Architecture

```
.dotagen/agents/*.md  +  .dotagen/skills/dotagent-*/  +  .dotagen/config.yaml
          │                      │
          ▼                      ▼
     Config Parser → Agent Parser / Skill Parser → Renderer
                                                      │
                                            ┌─────────┴─────────┐
                                            ▼                   ▼
                               .generated/{platform}/   Skill dir symlinks
                                            │                   │
                                            ▼                   ▼
                               Symlink → .claude/agents/    .claude/skills/
                                        .agents/            .agents/skills/
```

## Development

### Requirements

- Go 1.26+
- Node.js 22+ (documentation site)

### Documentation Site

The documentation site is built with Docusaurus and deployed to
[dotagen.enolalab.com](https://dotagen.enolalab.com/).

```bash
npm install --prefix website
npm run start --prefix website
```

Build the production site with:

```bash
npm run build --prefix website
```

### Commands

```bash
make build     # Build binary
make test      # Run tests
make lint      # Run linter
make dev       # Run development server
make install   # Install to $GOPATH/bin
make clean     # Remove build artifacts
```

### Project Structure

```
├── cmd/dotagen/main.go          # Entry point
├── internal/
│   ├── agent/                   # Agent markdown parser
│   ├── skill/                   # Skill directory parser
│   ├── builtin/                 # Built-in agents (go:embed)
│   │   ├── embed.go
│   │   └── agents/              # Agent .md files
│   ├── cli/                     # CLI commands (cobra)
│   ├── config/                  # Config parser & validator
│   ├── engine/                  # Renderer & symlink manager
│   │   ├── renderer.go          # Agent renderer
│   │   └── skill_renderer.go    # Skill renderer
│   ├── mcp/                     # Stdio MCP server (lazy skill/agent loading)
│   │   ├── server.go
│   │   └── server_test.go
│   ├── platform/                # Platform adapters
│   │   ├── adapter.go           # Agent adapter interface
│   │   ├── skill_adapter.go     # Skill adapter interface
│   │   ├── antigravity.go
│   │   ├── claude_code.go
│   │   ├── codex.go
│   │   ├── cursor.go
│   │   ├── gemini_cli.go
│   │   ├── github_copilot.go
│   │   ├── opencode.go
│   │   ├── windsurf.go
│   │   └── registry.go
│   └── web/                     # Web dashboard (go:embed)
│       ├── server.go
│       ├── api.go               # Agent API
│       ├── skill_api.go         # Skill API
│       └── static/              # index.html, app.js, style.css, tailwind.css
├── skillsrc/                    # Built-in skills (go:embed)
│   ├── embed.go
│   └── data/                    # 847 skill directories
├── scripts/
│   ├── fetch-official-skills.py # Skill fetcher from awesome-agent-skills
│   ├── generate-skill-index.py  # Index generator for dotagent-enolalabs-skill-router
│   └── import-game-studios.py   # Importer for claude-code-game-studios agents/skills
├── go.mod
├── Makefile
└── README.md
```

### CI/CD

| Workflow | Trigger | What it does |
|---|---|---|
| [`test.yml`](.github/workflows/test.yml) | push to `main`, every PR | `go vet`, `go build`, `go test`, cross-compile all release targets |
| [`release.yml`](.github/workflows/release.yml) | push tag `v*` | test → build `linux/amd64`, `linux/arm64`, `darwin/amd64`, `darwin/arm64`, `windows/amd64` → `checksums_<ver>.txt` → GitHub Release with auto-generated notes |
| [`docs.yml`](.github/workflows/docs.yml) | `website/**` changes | build Docusaurus site to catch broken docs |
| Cloudflare Workers Builds (Git integration, outside this repo) | push to `main` | deploys `website/` to `dotagen.enolalab.com` — shows up as the `Workers Builds: dotagen-docs` check |

**Cutting a release:**

```bash
git tag v2.15.0
git push origin v2.15.0
```

The binaries are named `dotagen_<version>_<os>_<arch>[.exe]`, which is exactly what `install.sh` and `dotagen update` expect.

## Acknowledgments

- The built-in skills are sourced from the [**awesome-agent-skills**](https://github.com/enolalabs/awesome-agent-skills) registry — a curated collection of official vendor skills from 55 organizations including Microsoft, OpenAI, Anthropic, Google, NVIDIA, Stripe, Cloudflare, and many more — plus [**obra/superpowers**](https://github.com/obra/superpowers) and [**mattpocock/skills**](https://github.com/mattpocock/skills); [**Hallmark**](https://github.com/Nutlope/hallmark), [**answer-me-with-html**](https://github.com/QingYunA/answer-me-with-html), [**claude-remotion-skill**](https://github.com/haidrrrry/claude-remotion-skill), [**remotion-motion-graphics-skill**](https://github.com/fernandokaraka/remotion-motion-graphics-skill) and [**security-audit-skill**](https://github.com/cloudflare/security-audit-skill) are separately pinned MIT snapshots from [Nutlope](https://github.com/Nutlope), [QingYunA](https://github.com/QingYunA), [haidrrrry](https://github.com/haidrrrry), [fernandokaraka](https://github.com/fernandokaraka) and [Cloudflare](https://github.com/cloudflare) respectively.
- The 154 `dotagent-voltagent-*` agents come from [**VoltAgent/awesome-claude-code-subagents**](https://github.com/VoltAgent/awesome-claude-code-subagents).
- The 49 `dotagent-game-studios-*` agents and 73 `dotagent:game-studios:*` skills come from [**donchitos/claude-code-game-studios**](https://github.com/donchitos/claude-code-game-studios) (MIT) — a full virtual game studio (Unity, Unreal, Godot specialists, designers, producers, QA, live-ops) with sprint/gate/release workflows.

## License

MIT
