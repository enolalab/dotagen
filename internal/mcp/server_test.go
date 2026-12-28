package mcp

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/enolalabs/dotagen/v2/internal/config"
	"github.com/stretchr/testify/require"
)

func setupFixture(t *testing.T) (dotgenDir, projectDir string) {
	t.Helper()
	root := t.TempDir()
	dotgenDir = filepath.Join(root, ".dotagen")
	projectDir = filepath.Join(root, "project")

	// Skill 1: exact ID match for "security audit"
	cfDir := filepath.Join(dotgenDir, "skills", "dotagent-cloudflare-security-audit")
	require.NoError(t, os.MkdirAll(filepath.Join(cfDir, "references"), 0o755))
	require.NoError(t, os.WriteFile(filepath.Join(cfDir, "SKILL.md"), []byte(`---
name: "dotagent:cloudflare:security-audit"
description: "Source-first defensive security audit for codebases and APIs."
category: "Security"
vendor: "cloudflare"
---

# Security Audit
Check trust boundaries.
`), 0o644))
	require.NoError(t, os.WriteFile(filepath.Join(cfDir, "references", "checklist.md"), []byte("# Checklist\n"), 0o644))

	// Skill 2: description-only match for "security"
	otherDir := filepath.Join(dotgenDir, "skills", "dotagent-example-web")
	require.NoError(t, os.MkdirAll(otherDir, 0o755))
	require.NoError(t, os.WriteFile(filepath.Join(otherDir, "SKILL.md"), []byte(`---
name: "dotagent:example:web"
description: "Web helper with basic security headers."
category: "Frontend & UI"
vendor: "example"
---

# Web Helper
`), 0o644))

	// Agent 1
	agentsDir := filepath.Join(dotgenDir, "agents")
	require.NoError(t, os.MkdirAll(agentsDir, 0o755))
	require.NoError(t, os.WriteFile(filepath.Join(agentsDir, "dotagent-voltagent-golang-pro.md"), []byte(`---
name: dotagent-voltagent-golang-pro
description: "Senior Go developer specializing in concurrent microservices and CLI tools."
category: language-specialists
---

You are a Go expert.
`), 0o644))

	cfg := &config.Config{
		Targets: []string{"claude-code"},
		Agents:  map[string]config.AgentConfig{},
		Skills: map[string]config.SkillConfig{
			"dotagent-cloudflare-security-audit": {Targets: config.StringOrSlice{}},
			"dotagent-example-web":               {Targets: config.StringOrSlice{"cursor"}},
		},
	}
	require.NoError(t, config.SaveConfig(dotgenDir, cfg))
	return dotgenDir, projectDir
}

func runRPC(t *testing.T, srv *Server, lines ...string) []rpcResponse {
	t.Helper()
	var in bytes.Buffer
	for _, l := range lines {
		in.WriteString(l + "\n")
	}
	var out bytes.Buffer
	require.NoError(t, srv.Serve(&in, &out))

	var resps []rpcResponse
	for _, line := range strings.Split(strings.TrimSpace(out.String()), "\n") {
		if line == "" {
			continue
		}
		var r rpcResponse
		require.NoError(t, json.Unmarshal([]byte(line), &r), "line=%s", line)
		resps = append(resps, r)
	}
	return resps
}

func callText(t *testing.T, r rpcResponse) (string, bool) {
	t.Helper()
	require.Nil(t, r.Error)
	m, ok := r.Result.(map[string]any)
	require.True(t, ok)
	isErr, _ := m["isError"].(bool)
	content, ok := m["content"].([]any)
	require.True(t, ok)
	require.Len(t, content, 1)
	item := content[0].(map[string]any)
	return item["text"].(string), isErr
}

func TestStdioHandshakeAndErrors(t *testing.T) {
	dotgenDir, projectDir := setupFixture(t)
	srv := NewServer(dotgenDir, projectDir, "2.14.1")

	resps := runRPC(t, srv,
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"ping"}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/list"}`,
		`{"jsonrpc":"2.0","id":4,"method":"unknown/method"}`,
		`not-json`,
	)
	// Notification produces no response -> 5 responses total.
	require.Len(t, resps, 5)

	initRes := resps[0].Result.(map[string]any)
	require.Equal(t, protocolVersion, initRes["protocolVersion"])
	require.Equal(t, "dotagen", initRes["serverInfo"].(map[string]any)["name"])
	inst, ok := initRes["instructions"].(string)
	require.True(t, ok)
	require.NotEmpty(t, inst)
	require.Less(t, len(inst), 1024)
	for _, needle := range []string{"search_skills", "search_agents", "get_skill", "get_agent", "enable_item"} {
		require.Contains(t, inst, needle)
	}

	require.Nil(t, resps[1].Error)

	tools := resps[2].Result.(map[string]any)["tools"].([]any)
	require.Len(t, tools, 5)

	require.NotNil(t, resps[3].Error)
	require.Equal(t, -32601, resps[3].Error.Code)

	require.NotNil(t, resps[4].Error)
	require.Equal(t, -32700, resps[4].Error.Code)
}

func TestSearchAndGetSkillsAndAgents(t *testing.T) {
	dotgenDir, projectDir := setupFixture(t)
	srv := NewServer(dotgenDir, projectDir, "2.14.1")

	resps := runRPC(t, srv,
		`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_skills","arguments":{"query":"security audit"}}}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_skills","arguments":{"query":"security"}}}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_skill","arguments":{"id":"dotagent-cloudflare-security-audit"}}}`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_skill","arguments":{"id":"../secret"}}}`,
		`{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"search_agents","arguments":{"query":"golang concurrent"}}}`,
		`{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"get_agent","arguments":{"id":"dotagent-voltagent-golang-pro"}}}`,
		`{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"get_agent","arguments":{"id":"../../etc/passwd"}}}`,
	)
	require.Len(t, resps, 7)

	// 1. Multi-token search hits dotagent-cloudflare-security-audit.
	txt, isErr := callText(t, resps[0])
	require.False(t, isErr)
	var s1 struct {
		Total   int              `json:"total"`
		Results []map[string]any `json:"results"`
	}
	require.NoError(t, json.Unmarshal([]byte(txt), &s1))
	require.Equal(t, 1, s1.Total)
	require.Equal(t, "dotagent-cloudflare-security-audit", s1.Results[0]["id"])
	require.Equal(t, false, s1.Results[0]["enabled"])

	// 2. Ranking: ID/name match ranks above description-only match.
	txt, isErr = callText(t, resps[1])
	require.False(t, isErr)
	var s2 struct {
		Total   int              `json:"total"`
		Results []map[string]any `json:"results"`
	}
	require.NoError(t, json.Unmarshal([]byte(txt), &s2))
	require.Equal(t, 2, s2.Total)
	require.Equal(t, "dotagent-cloudflare-security-audit", s2.Results[0]["id"])

	// 3. get_skill returns SKILL.md + references.
	txt, isErr = callText(t, resps[2])
	require.False(t, isErr)
	require.Contains(t, txt, "Check trust boundaries.")
	require.Contains(t, txt, "references/checklist.md")

	// 4. get_skill rejects path traversal.
	_, isErr = callText(t, resps[3])
	require.True(t, isErr)

	// 5. search_agents finds golang-pro.
	txt, isErr = callText(t, resps[4])
	require.False(t, isErr)
	require.Contains(t, txt, "dotagent-voltagent-golang-pro")

	// 6. get_agent returns full body.
	txt, isErr = callText(t, resps[5])
	require.False(t, isErr)
	require.Contains(t, txt, "You are a Go expert.")

	// 7. get_agent rejects path traversal.
	_, isErr = callText(t, resps[6])
	require.True(t, isErr)
}

func TestEnableItemCreatesConfigAndSymlink(t *testing.T) {
	dotgenDir, projectDir := setupFixture(t)
	srv := NewServer(dotgenDir, projectDir, "2.14.1")

	resps := runRPC(t, srv,
		`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"enable_item","arguments":{"id":"dotagent-cloudflare-security-audit","type":"skill","platform":"claude-code"}}}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"enable_item","arguments":{"id":"dotagent-voltagent-golang-pro","type":"agent","platform":"claude-code"}}}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"enable_item","arguments":{"id":"dotagent-cloudflare-security-audit","platform":"invalid-platform"}}}`,
	)
	require.Len(t, resps, 3)

	txt, isErr := callText(t, resps[0])
	require.False(t, isErr, txt)
	txt, isErr = callText(t, resps[1])
	require.False(t, isErr, txt)
	_, isErr = callText(t, resps[2])
	require.True(t, isErr)

	cfg, err := config.LoadConfig(dotgenDir)
	require.NoError(t, err)
	require.Contains(t, []string(cfg.Skills["dotagent-cloudflare-security-audit"].Targets), "claude-code")
	require.Contains(t, []string(cfg.Agents["dotagent-voltagent-golang-pro"].Targets), "claude-code")

	if runtime.GOOS != "windows" {
		skillLink := filepath.Join(projectDir, config.ClaudeCodeSkillPath, "dotagent-cloudflare-security-audit")
		fi, err := os.Lstat(skillLink)
		require.NoError(t, err)
		require.NotZero(t, fi.Mode()&os.ModeSymlink)

		agentLink := filepath.Join(projectDir, config.ClaudeCodeRootPath, "dotagent-voltagent-golang-pro.md")
		fi, err = os.Lstat(agentLink)
		require.NoError(t, err)
		require.NotZero(t, fi.Mode()&os.ModeSymlink)
	}
}

func TestToolsListTokenBudget(t *testing.T) {
	b, err := json.Marshal(map[string]any{"tools": toolDefinitions()})
	require.NoError(t, err)
	approxTokens := len(b) / 4
	t.Logf("MCP tools/list schema size: %d bytes (~%d tokens)", len(b), approxTokens)
	// Keep upfront MCP schema compact (< 2.5 KB / ~625 tokens).
	require.Less(t, len(b), 2500)
}
