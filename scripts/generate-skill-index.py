#!/usr/bin/env python3
"""Generate a compact category-grouped skill index for dotagent-enolalabs-skill-router."""

from __future__ import annotations

import pathlib
import re
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKILLS_DIR = ROOT / "skillsrc" / "data"
AGENTS_DIR = ROOT / "internal" / "builtin" / "agents"
ROUTER_REFS_DIR = SKILLS_DIR / "dotagent-enolalabs-skill-router" / "references"
OUT_PATH = ROUTER_REFS_DIR / "index.md"
AGENTS_OUT_PATH = ROUTER_REFS_DIR / "agents-index.md"
MAX_DESC_LEN = 96


def parse_frontmatter(text: str) -> dict[str, str]:
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end == -1:
        return {}
    fm: dict[str, str] = {}
    for raw_line in text[3:end].splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, val = line.split(":", 1)
        key = key.strip()
        val = val.strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        fm[key] = val
    return fm


def clean_desc(desc: str) -> str:
    desc = re.sub(r"\s+", " ", desc).strip()
    desc = desc.replace("|", "/")
    if len(desc) <= MAX_DESC_LEN:
        return desc
    cut = desc[: MAX_DESC_LEN - 1].rsplit(" ", 1)[0]
    return (cut if len(cut) >= 40 else desc[: MAX_DESC_LEN - 1]).rstrip(" ,.;:-") + "…"


def main() -> None:
    by_category: dict[str, list[tuple[str, str, str]]] = defaultdict(list)

    for skill_dir in sorted(SKILLS_DIR.iterdir()):
        if not skill_dir.is_dir():
            continue
        if skill_dir.name == "dotagent-enolalabs-skill-router":
            continue
        skill_md = skill_dir / "SKILL.md"
        if not skill_md.is_file():
            continue
        fm = parse_frontmatter(skill_md.read_text(encoding="utf-8", errors="replace"))
        name = fm.get("name") or skill_dir.name
        category = fm.get("category") or "Uncategorized"
        if "," in category:
            category = category.split(",", 1)[0].strip() or "Uncategorized"
        vendor = fm.get("vendor") or ""
        desc = clean_desc(fm.get("description", ""))
        canonical = name.replace(":", "-")
        entry = desc if canonical == skill_dir.name else (f"{name} — {desc}" if desc else name)
        by_category[category].append((skill_dir.name, vendor, entry))

    total = sum(len(items) for items in by_category.values())
    lines = [
        "# dotagen Skill Index",
        "",
        f"Auto-generated catalog of **{total} built-in skills** across **{len(by_category)} categories**. Do not edit manually; regenerate with `python3 scripts/generate-skill-index.py`.",
        "",
        "## Category Summary",
        "",
        "| Category | Count |",
        "|---|---|",
    ]
    for cat in sorted(by_category, key=lambda c: (-len(by_category[c]), c)):
        lines.append(f"| {cat} | {len(by_category[cat])} |")

    for cat in sorted(by_category, key=lambda c: (-len(by_category[c]), c)):
        lines.extend(["", f"## {cat}", ""])
        for dir_name, vendor, body in sorted(by_category[cat], key=lambda item: item[0]):
            vtag = f" [{vendor}]" if vendor else ""
            lines.append(f"- `{dir_name}`{vtag}: {body}")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({total} skills, {len(by_category)} categories, {OUT_PATH.stat().st_size} bytes)")

    generate_agents_index()


def generate_agents_index() -> None:
    by_category: dict[str, list[tuple[str, str]]] = defaultdict(list)

    for agent_file in sorted(AGENTS_DIR.glob("*.md")):
        fm = parse_frontmatter(agent_file.read_text(encoding="utf-8", errors="replace"))
        stem = agent_file.stem
        category = fm.get("category") or "uncategorized"
        if "," in category:
            category = category.split(",", 1)[0].strip() or "uncategorized"
        desc = clean_desc(fm.get("description", ""))
        by_category[category].append((stem, desc))

    total = sum(len(items) for items in by_category.values())
    lines = [
        "# dotagen Sub-Agent Index",
        "",
        f"Auto-generated catalog of **{total} built-in sub-agents** across **{len(by_category)} categories**. Do not edit manually; regenerate with `python3 scripts/generate-skill-index.py`.",
        "",
        "## Category Summary",
        "",
        "| Category | Count |",
        "|---|---|",
    ]
    for cat in sorted(by_category, key=lambda c: (-len(by_category[c]), c)):
        lines.append(f"| {cat} | {len(by_category[cat])} |")

    for cat in sorted(by_category, key=lambda c: (-len(by_category[c]), c)):
        lines.extend(["", f"## {cat}", ""])
        for stem, desc in sorted(by_category[cat], key=lambda item: item[0]):
            lines.append(f"- `{stem}`: {desc}" if desc else f"- `{stem}`")

    AGENTS_OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    AGENTS_OUT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {AGENTS_OUT_PATH} ({total} agents, {len(by_category)} categories, {AGENTS_OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
