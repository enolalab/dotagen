package skillsrc

import (
	"strings"
	"testing"

	"github.com/adrg/frontmatter"
)

func TestSkillRouterIsLeanAndHasIndex(t *testing.T) {
	t.Parallel()

	const skillName = "dotagent-enolalabs-skill-router"
	raw, err := ReadSkillFile(skillName + "/SKILL.md")
	if err != nil {
		t.Fatal(err)
	}
	if len(raw) > 6144 {
		t.Fatalf("SKILL.md is %d bytes; keep router skill lean (<= 6144 bytes)", len(raw))
	}

	var meta map[string]string
	if _, err := frontmatter.Parse(strings.NewReader(string(raw)), &meta); err != nil {
		t.Fatal(err)
	}
	for k, want := range map[string]string{
		"name":     "dotagent:enolalabs:skill-router",
		"vendor":   "enolalabs",
		"category": "Developer Tools",
		"license":  "MIT",
	} {
		if got := meta[k]; got != want {
			t.Errorf("%s = %q, want %q", k, got, want)
		}
	}
	if meta["description"] == "" {
		t.Error("description is empty")
	}

	content := string(raw)
	for _, required := range []string{
		"Fast Routing Table",
		"references/index.md",
		"references/agents-index.md",
		"~/.dotagen/config.yaml",
		"1 process + 1–2 domain",
	} {
		if !strings.Contains(content, required) {
			t.Errorf("SKILL.md missing required guidance %q", required)
		}
	}

	idx, err := ReadSkillFile(skillName + "/references/index.md")
	if err != nil {
		t.Fatal(err)
	}
	idxText := string(idx)
	if !strings.Contains(idxText, "dotagent-cloudflare-security-audit") {
		t.Error("references/index.md missing dotagent-cloudflare-security-audit")
	}
	if !strings.Contains(idxText, "## Category Summary") {
		t.Error("references/index.md missing Category Summary section")
	}

	agentIdx, err := ReadSkillFile(skillName + "/references/agents-index.md")
	if err != nil {
		t.Fatal(err)
	}
	agentIdxText := string(agentIdx)
	if !strings.Contains(agentIdxText, "dotagent-voltagent-golang-pro") {
		t.Error("references/agents-index.md missing dotagent-voltagent-golang-pro")
	}
	if !strings.Contains(agentIdxText, "dotagent-game-studios-game-designer") {
		t.Error("references/agents-index.md missing dotagent-game-studios-game-designer")
	}
}
