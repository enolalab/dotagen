package mcp

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/enolalabs/dotagen/v2/internal/agent"
	"github.com/enolalabs/dotagen/v2/internal/config"
	"github.com/enolalabs/dotagen/v2/internal/engine"
	"github.com/enolalabs/dotagen/v2/internal/platform"
	"github.com/enolalabs/dotagen/v2/internal/skill"
)

const (
	protocolVersion    = "2024-11-05"
	maxSearchLimit     = 20
	defSearchLimit     = 8
	serverInstructions = `dotagen provides lazy access to 847 local coding skills and 203 specialist sub-agents without bloating your system prompt.

Automatic usage:
1. For trivial questions, skip dotagen tools.
2. For non-trivial tasks (planning, debugging, security audit, UI/design, Cloud/DB, testing, docs, game dev), call search_skills (and search_agents if delegating) with short keywords first.
3. Pick the smallest effective set: at most 1 process skill + 1-2 domain skills (+ 1 specialist sub-agent when helpful).
4. Call get_skill(id) or get_agent(id) to read and follow the instructions immediately in the current session — no symlink activation required.
5. Call enable_item(id, platform, type) only when the user asks to keep a skill/agent enabled permanently on a platform.`
)

var (
	validIDRe = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_-]*$`)
	sepRe     = regexp.MustCompile(`[-_:/]+`)
)

// Server serves dotagen skills and sub-agents over MCP stdio (JSON-RPC 2.0).
type Server struct {
	dotgenDir  string
	projectDir string
	version    string
	registry   *platform.Registry
}

// NewServer constructs an MCP stdio server backed by dotgenDir and projectDir.
func NewServer(dotgenDir, projectDir, version string) *Server {
	return &Server{
		dotgenDir:  dotgenDir,
		projectDir: projectDir,
		version:    version,
		registry:   platform.NewRegistry(),
	}
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type toolCallParams struct {
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments,omitempty"`
}

type toolDef struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

// Serve processes newline-delimited JSON-RPC 2.0 messages until EOF.
func (s *Server) Serve(in io.Reader, out io.Writer) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
	enc := json.NewEncoder(out)

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var req rpcRequest
		if err := json.Unmarshal([]byte(line), &req); err != nil {
			_ = enc.Encode(rpcResponse{
				JSONRPC: "2.0",
				Error:   &rpcError{Code: -32700, Message: "parse error"},
			})
			continue
		}
		// Notifications have no id and expect no response.
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}
		resp := s.handleRequest(req)
		if err := enc.Encode(resp); err != nil {
			return err
		}
	}
	return scanner.Err()
}

func (s *Server) handleRequest(req rpcRequest) rpcResponse {
	switch req.Method {
	case "initialize":
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"protocolVersion": protocolVersion,
				"capabilities": map[string]any{
					"tools": map[string]any{},
				},
				"serverInfo": map[string]any{
					"name":    "dotagen",
					"version": s.version,
				},
				"instructions": serverInstructions,
			},
		}
	case "ping":
		return rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: map[string]any{}}
	case "tools/list":
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result:  map[string]any{"tools": toolDefinitions()},
		}
	case "tools/call":
		var params toolCallParams
		if err := json.Unmarshal(req.Params, &params); err != nil {
			return rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &rpcError{Code: -32602, Message: "invalid params"},
			}
		}
		text, isErr := s.callTool(params.Name, params.Arguments)
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"content": []map[string]any{{"type": "text", "text": text}},
				"isError": isErr,
			},
		}
	default:
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &rpcError{Code: -32601, Message: "method not found: " + req.Method},
		}
	}
}

func toolDefinitions() []toolDef {
	return []toolDef{
		{
			Name:        "search_skills",
			Description: "Search dotagen's local skill catalog on demand. Returns compact matches without loading all skills into context.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"query":    map[string]any{"type": "string", "description": "Keywords (e.g. 'security audit', 'cloudflare workers', 'pdf')."},
					"category": map[string]any{"type": "string", "description": "Optional category filter."},
					"limit":    map[string]any{"type": "integer", "description": "Max results (default 8, max 20)."},
				},
			},
		},
		{
			Name:        "get_skill",
			Description: "Load a single dotagen skill's SKILL.md content and list its reference files.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"id"},
				"properties": map[string]any{
					"id": map[string]any{"type": "string", "description": "Skill directory ID (e.g. 'dotagent-cloudflare-security-audit')."},
				},
			},
		},
		{
			Name:        "search_agents",
			Description: "Search dotagen's local sub-agent catalog on demand.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"query":    map[string]any{"type": "string", "description": "Keywords (e.g. 'golang', 'security reviewer', 'game designer')."},
					"category": map[string]any{"type": "string", "description": "Optional category filter."},
					"limit":    map[string]any{"type": "integer", "description": "Max results (default 8, max 20)."},
				},
			},
		},
		{
			Name:        "get_agent",
			Description: "Load a single dotagen sub-agent Markdown definition.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"id"},
				"properties": map[string]any{
					"id": map[string]any{"type": "string", "description": "Agent ID (e.g. 'dotagent-voltagent-golang-pro')."},
				},
			},
		},
		{
			Name:        "enable_item",
			Description: "Enable a dotagen skill or sub-agent on one platform (or 'all') and create its symlink.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"id", "platform"},
				"properties": map[string]any{
					"id":       map[string]any{"type": "string", "description": "Skill or agent ID."},
					"type":     map[string]any{"type": "string", "enum": []string{"skill", "agent"}, "description": "Defaults to 'skill'."},
					"platform": map[string]any{"type": "string", "description": "Target platform ID (e.g. 'claude-code', 'codex', 'antigravity', 'cursor', or 'all')."},
				},
			},
		},
	}
}

func (s *Server) callTool(name string, rawArgs json.RawMessage) (string, bool) {
	switch name {
	case "search_skills":
		var args struct {
			Query    string `json:"query"`
			Category string `json:"category"`
			Limit    int    `json:"limit"`
		}
		if len(rawArgs) > 0 {
			if err := json.Unmarshal(rawArgs, &args); err != nil {
				return "invalid arguments: " + err.Error(), true
			}
		}
		return s.searchSkills(args.Query, args.Category, args.Limit)
	case "get_skill":
		var args struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return "invalid arguments: " + err.Error(), true
		}
		return s.getSkill(args.ID)
	case "search_agents":
		var args struct {
			Query    string `json:"query"`
			Category string `json:"category"`
			Limit    int    `json:"limit"`
		}
		if len(rawArgs) > 0 {
			if err := json.Unmarshal(rawArgs, &args); err != nil {
				return "invalid arguments: " + err.Error(), true
			}
		}
		return s.searchAgents(args.Query, args.Category, args.Limit)
	case "get_agent":
		var args struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return "invalid arguments: " + err.Error(), true
		}
		return s.getAgent(args.ID)
	case "enable_item":
		var args struct {
			ID       string `json:"id"`
			Type     string `json:"type"`
			Platform string `json:"platform"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return "invalid arguments: " + err.Error(), true
		}
		if args.Type == "" {
			args.Type = "skill"
		}
		return s.enableItem(args.Type, args.ID, args.Platform)
	default:
		return "unknown tool: " + name, true
	}
}

func normalize(s string) string {
	return strings.TrimSpace(sepRe.ReplaceAllString(strings.ToLower(s), " "))
}

func tokenize(q string) []string {
	nq := normalize(q)
	if nq == "" {
		return nil
	}
	return strings.Fields(nq)
}

func matchScore(tokens []string, id, name, category, vendor, desc string) int {
	if len(tokens) == 0 {
		return 1
	}
	nid := normalize(id)
	nname := normalize(name)
	ncat := normalize(category)
	nvendor := normalize(vendor)
	ndesc := normalize(desc)
	all := strings.Join([]string{nid, nname, ncat, nvendor, ndesc}, " ")

	score := 0
	for _, tok := range tokens {
		if !strings.Contains(all, tok) {
			return 0
		}
		if strings.Contains(nid, tok) || strings.Contains(nname, tok) {
			score += 5
		}
		if strings.Contains(nvendor, tok) || strings.Contains(ncat, tok) {
			score += 3
		}
		if strings.Contains(ndesc, tok) {
			score += 1
		}
	}
	return score
}

func clampLimit(limit int) int {
	if limit <= 0 {
		return defSearchLimit
	}
	if limit > maxSearchLimit {
		return maxSearchLimit
	}
	return limit
}

func toJSON(v any) (string, bool) {
	b, err := json.Marshal(v)
	if err != nil {
		return err.Error(), true
	}
	return string(b), false
}

func (s *Server) searchSkills(query, category string, limit int) (string, bool) {
	limit = clampLimit(limit)
	tokens := tokenize(query)
	catFilter := normalize(category)

	skills, err := skill.ParseSkillsDir(filepath.Join(s.dotgenDir, "skills"))
	if err != nil {
		return "failed to list skills: " + err.Error(), true
	}
	cfg, _ := config.LoadConfig(s.dotgenDir)

	type hit struct {
		ID          string   `json:"id"`
		Name        string   `json:"name"`
		Vendor      string   `json:"vendor,omitempty"`
		Category    string   `json:"category,omitempty"`
		Description string   `json:"description,omitempty"`
		Enabled     bool     `json:"enabled"`
		Targets     []string `json:"targets,omitempty"`
		score       int
	}
	var hits []hit
	for _, sk := range skills {
		cat := sk.Frontmatter["category"]
		if catFilter != "" && !strings.Contains(normalize(cat), catFilter) {
			continue
		}
		name := sk.Frontmatter["name"]
		if name == "" {
			name = sk.Name
		}
		vendor := sk.Frontmatter["vendor"]
		desc := sk.Frontmatter["description"]
		sc := matchScore(tokens, sk.Name, name, cat, vendor, desc)
		if sc == 0 {
			continue
		}
		var targets []string
		enabled := false
		if cfg != nil {
			if e, ok := cfg.Skills[sk.Name]; ok && !e.Disabled && len(e.Targets) > 0 {
				enabled = true
				targets = append([]string(nil), e.Targets...)
			}
		}
		hits = append(hits, hit{
			ID: sk.Name, Name: name, Vendor: vendor, Category: cat,
			Description: desc, Enabled: enabled, Targets: targets, score: sc,
		})
	}
	sort.Slice(hits, func(i, j int) bool {
		if hits[i].score != hits[j].score {
			return hits[i].score > hits[j].score
		}
		return hits[i].ID < hits[j].ID
	})
	total := len(hits)
	if len(hits) > limit {
		hits = hits[:limit]
	}
	return toJSON(map[string]any{"total": total, "results": hits})
}

func (s *Server) getSkill(id string) (string, bool) {
	if !validIDRe.MatchString(id) {
		return "invalid skill id", true
	}
	dir := filepath.Join(s.dotgenDir, "skills", id)
	skillMD := filepath.Join(dir, "SKILL.md")
	data, err := os.ReadFile(skillMD)
	if err != nil {
		return fmt.Sprintf("skill %q not found: %v", id, err), true
	}
	var refs []string
	_ = filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(dir, path)
		if err == nil && rel != "SKILL.md" {
			refs = append(refs, filepath.ToSlash(rel))
		}
		return nil
	})
	sort.Strings(refs)
	return toJSON(map[string]any{
		"id":         id,
		"path":       skillMD,
		"content":    string(data),
		"references": refs,
	})
}

func (s *Server) searchAgents(query, category string, limit int) (string, bool) {
	limit = clampLimit(limit)
	tokens := tokenize(query)
	catFilter := normalize(category)

	agentsDir := filepath.Join(s.dotgenDir, "agents")
	entries, err := os.ReadDir(agentsDir)
	if err != nil {
		return "failed to list agents: " + err.Error(), true
	}
	cfg, _ := config.LoadConfig(s.dotgenDir)

	type hit struct {
		ID          string   `json:"id"`
		Name        string   `json:"name"`
		Category    string   `json:"category,omitempty"`
		Description string   `json:"description,omitempty"`
		Enabled     bool     `json:"enabled"`
		Targets     []string `json:"targets,omitempty"`
		score       int
	}
	var hits []hit
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".md") {
			continue
		}
		ag, err := agent.ParseAgentFile(filepath.Join(agentsDir, entry.Name()))
		if err != nil {
			continue
		}
		cat := ag.Frontmatter["category"]
		desc := ag.Frontmatter["description"]
		if catFilter != "" && !strings.Contains(normalize(cat), catFilter) {
			continue
		}
		sc := matchScore(tokens, ag.Name, ag.Name, cat, "", desc)
		if sc == 0 {
			continue
		}
		var targets []string
		enabled := false
		if cfg != nil {
			if e, ok := cfg.Agents[ag.Name]; ok && !e.Disabled && len(e.Targets) > 0 {
				enabled = true
				targets = append([]string(nil), e.Targets...)
			}
		}
		hits = append(hits, hit{
			ID: ag.Name, Name: ag.Name, Category: cat,
			Description: desc, Enabled: enabled, Targets: targets, score: sc,
		})
	}
	sort.Slice(hits, func(i, j int) bool {
		if hits[i].score != hits[j].score {
			return hits[i].score > hits[j].score
		}
		return hits[i].ID < hits[j].ID
	})
	total := len(hits)
	if len(hits) > limit {
		hits = hits[:limit]
	}
	return toJSON(map[string]any{"total": total, "results": hits})
}

func (s *Server) getAgent(id string) (string, bool) {
	if !validIDRe.MatchString(id) {
		return "invalid agent id", true
	}
	filePath := filepath.Join(s.dotgenDir, "agents", id+".md")
	data, err := os.ReadFile(filePath)
	if err != nil {
		return fmt.Sprintf("agent %q not found: %v", id, err), true
	}
	return toJSON(map[string]any{
		"id":      id,
		"path":    filePath,
		"content": string(data),
	})
}

func (s *Server) enableItem(itemType, id, plat string) (string, bool) {
	if itemType != "skill" && itemType != "agent" {
		return "type must be 'skill' or 'agent'", true
	}
	if !validIDRe.MatchString(id) {
		return "invalid id", true
	}
	var targets []string
	if plat == "all" {
		targets = append(targets, config.ValidTargets...)
	} else {
		valid := false
		for _, t := range config.ValidTargets {
			if t == plat {
				valid = true
				break
			}
		}
		if !valid {
			return fmt.Sprintf("invalid platform %q; valid: %s", plat, strings.Join(config.ValidTargets, ", ")), true
		}
		targets = []string{plat}
	}

	cfg, err := config.LoadConfig(s.dotgenDir)
	if err != nil {
		return "failed to load config: " + err.Error(), true
	}

	if itemType == "skill" {
		sk, err := skill.ParseSkillDir(filepath.Join(s.dotgenDir, "skills", id))
		if err != nil {
			return fmt.Sprintf("skill %q not found: %v", id, err), true
		}
		if cfg.Skills == nil {
			cfg.Skills = make(map[string]config.SkillConfig)
		}
		entry := cfg.Skills[id]
		entry.Disabled = false
		entry.Targets = mergeUnique(entry.Targets, targets)
		cfg.Skills[id] = entry
		if err := config.SaveConfig(s.dotgenDir, cfg); err != nil {
			return "failed to save config: " + err.Error(), true
		}
		renderer := engine.NewRenderer(s.registry)
		results, err := renderer.RenderAllSkills([]skill.Skill{*sk}, cfg, s.dotgenDir, s.projectDir)
		if err != nil {
			return "failed to sync skill: " + err.Error(), true
		}
		return toJSON(map[string]any{"enabled": id, "type": "skill", "targets": entry.Targets, "synced": len(results)})
	}

	ag, err := agent.ParseAgentFile(filepath.Join(s.dotgenDir, "agents", id+".md"))
	if err != nil {
		return fmt.Sprintf("agent %q not found: %v", id, err), true
	}
	if cfg.Agents == nil {
		cfg.Agents = make(map[string]config.AgentConfig)
	}
	entry := cfg.Agents[id]
	entry.Disabled = false
	entry.Targets = mergeUnique(entry.Targets, targets)
	cfg.Agents[id] = entry
	if err := config.SaveConfig(s.dotgenDir, cfg); err != nil {
		return "failed to save config: " + err.Error(), true
	}
	synced := 0
	for _, t := range targets {
		adapter, err := s.registry.Get(t)
		if err != nil {
			continue
		}
		rendered, err := adapter.Render(*ag)
		if err != nil {
			continue
		}
		outPath := filepath.Join(s.dotgenDir, ".generated", adapter.OutputPath(id))
		if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
			continue
		}
		if err := os.WriteFile(outPath, []byte(rendered), 0o644); err != nil {
			continue
		}
		absGen, _ := filepath.Abs(outPath)
		_ = adapter.EnsureDirectories(s.projectDir)
		linkPath := config.ResolvePath(s.projectDir, adapter.SymlinkPath(id))
		if err := engine.CreateSymlink(absGen, linkPath); err == nil {
			synced++
		}
	}
	return toJSON(map[string]any{"enabled": id, "type": "agent", "targets": entry.Targets, "synced": synced})
}

func mergeUnique(base, extra []string) []string {
	seen := make(map[string]bool, len(base)+len(extra))
	var out []string
	for _, s := range append(append([]string(nil), base...), extra...) {
		if s == "" || seen[s] {
			continue
		}
		seen[s] = true
		out = append(out, s)
	}
	sort.Strings(out)
	return out
}
