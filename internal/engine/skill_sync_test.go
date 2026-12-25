package engine

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"github.com/enolalabs/dotagen/v2/internal/config"
	"github.com/enolalabs/dotagen/v2/internal/platform"
	"github.com/enolalabs/dotagen/v2/internal/skill"
	"github.com/enolalabs/dotagen/v2/skillsrc"
	"github.com/stretchr/testify/require"
)

func TestRenderAllSkillsDeploysAnswerMeWithHtml(t *testing.T) {
	const name = "dotagent-qingyuna-answer-me-with-html"
	root := t.TempDir()
	dotgenDir := filepath.Join(root, ".dotagen")
	projectDir := filepath.Join(root, "project")

	// Stage the embedded skill on disk as `dotagen init` would.
	skillsDir := filepath.Join(dotgenDir, "skills")
	for _, rel := range skillsrc.ListSkillFiles(name) {
		data, err := skillsrc.ReadSkillFile(name + "/" + rel)
		require.NoError(t, err)
		out := filepath.Join(skillsDir, name, rel)
		require.NoError(t, os.MkdirAll(filepath.Dir(out), 0o755))
		require.NoError(t, os.WriteFile(out, data, 0o644))
	}
	sk, err := skill.ParseSkillDir(filepath.Join(skillsDir, name))
	require.NoError(t, err)
	require.NotNil(t, sk)

	cfg := &config.Config{
		Targets: []string{"claude-code", "cursor"},
		Skills: map[string]config.SkillConfig{
			name: {Targets: config.StringOrSlice{"all"}},
		},
	}
	renderer := NewRenderer(platform.NewRegistry())
	results, err := renderer.RenderAllSkills([]skill.Skill{*sk}, cfg, dotgenDir, projectDir)
	require.NoError(t, err)
	require.Len(t, results, 2)

	for _, res := range results {
		rendered, err := os.ReadFile(filepath.Join(res.GeneratedPath, "SKILL.md"))
		require.NoError(t, err, res.Target)
		require.Contains(t, string(rendered), "Answer me with HTML", res.Target)
		for _, rel := range []string{"references/settings.md", "references/video.md", "scripts/am.mjs", "SOURCE.md"} {
			want, err := skillsrc.ReadSkillFile(name + "/" + rel)
			require.NoError(t, err, res.Target)
			got, err := os.ReadFile(filepath.Join(res.GeneratedPath, rel))
			require.NoError(t, err, res.Target)
			require.Equal(t, want, got, "%s %s", res.Target, rel)
		}
		if runtime.GOOS == "windows" {
			continue // Windows installs copy instead of symlinking
		}
		linkTarget, err := os.Readlink(res.SymlinkPath)
		require.NoError(t, err, res.Target)
		wantAbs, err := filepath.EvalSymlinks(res.GeneratedPath)
		require.NoError(t, err, res.Target)
		gotAbs, err := filepath.EvalSymlinks(linkTarget)
		require.NoError(t, err, res.Target)
		require.Equal(t, wantAbs, gotAbs, res.Target)
	}
}

func TestRenderAllSkillsDeploysMotionGraphics(t *testing.T) {
	cases := []struct {
		name   string
		marker string
		refs   []string
	}{
		{
			name:   "dotagent-haidrrrry-remotion-motion-graphics",
			marker: "motion design craft",
			refs:   []string{"references/design-rules.md", "references/motion-patterns.md", "assets/theme.ts", "SOURCE.md"},
		},
		{
			name:   "dotagent-fernandokaraka-remotion-motion-graphics",
			marker: "Diagnose before you decorate",
			refs:   []string{"references/patterns.md", "references/polish.md", "references/scaffold.md", "references/traps.md", "SOURCE.md"},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			name := tc.name
			root := t.TempDir()
			dotgenDir := filepath.Join(root, ".dotagen")
			projectDir := filepath.Join(root, "project")

			// Stage the embedded skill on disk as `dotagen init` would.
			skillsDir := filepath.Join(dotgenDir, "skills")
			for _, rel := range skillsrc.ListSkillFiles(name) {
				data, err := skillsrc.ReadSkillFile(name + "/" + rel)
				require.NoError(t, err)
				out := filepath.Join(skillsDir, name, rel)
				require.NoError(t, os.MkdirAll(filepath.Dir(out), 0o755))
				require.NoError(t, os.WriteFile(out, data, 0o644))
			}
			sk, err := skill.ParseSkillDir(filepath.Join(skillsDir, name))
			require.NoError(t, err)
			require.NotNil(t, sk)

			cfg := &config.Config{
				Targets: []string{"claude-code", "cursor"},
				Skills: map[string]config.SkillConfig{
					name: {Targets: config.StringOrSlice{"all"}},
				},
			}
			renderer := NewRenderer(platform.NewRegistry())
			results, err := renderer.RenderAllSkills([]skill.Skill{*sk}, cfg, dotgenDir, projectDir)
			require.NoError(t, err)
			require.Len(t, results, 2)

			for _, res := range results {
				rendered, err := os.ReadFile(filepath.Join(res.GeneratedPath, "SKILL.md"))
				require.NoError(t, err, res.Target)
				require.Contains(t, string(rendered), tc.marker, res.Target)
				for _, rel := range tc.refs {
					want, err := skillsrc.ReadSkillFile(name + "/" + rel)
					require.NoError(t, err, res.Target)
					got, err := os.ReadFile(filepath.Join(res.GeneratedPath, rel))
					require.NoError(t, err, res.Target)
					require.Equal(t, want, got, "%s %s", res.Target, rel)
				}
				if runtime.GOOS == "windows" {
					continue // Windows installs copy instead of symlinking
				}
				linkTarget, err := os.Readlink(res.SymlinkPath)
				require.NoError(t, err, res.Target)
				wantAbs, err := filepath.EvalSymlinks(res.GeneratedPath)
				require.NoError(t, err, res.Target)
				gotAbs, err := filepath.EvalSymlinks(linkTarget)
				require.NoError(t, err, res.Target)
				require.Equal(t, wantAbs, gotAbs, res.Target)
			}
		})
	}
}

func TestRenderAllSkillsDeploysCloudflareSecurityAudit(t *testing.T) {
	const name = "dotagent-cloudflare-security-audit"
	refs := []string{
		"ATTACK-CLASSES.md",
		"DIFF-REVIEW.md",
		"UNIT-REVIEW.md",
		"advise.cjs",
		"diff-review/gate.cjs",
		"unit-review/plan-units.cjs",
		"SOURCE.md",
	}

	root := t.TempDir()
	dotgenDir := filepath.Join(root, ".dotagen")
	projectDir := filepath.Join(root, "project")

	skillsDir := filepath.Join(dotgenDir, "skills")
	for _, rel := range skillsrc.ListSkillFiles(name) {
		data, err := skillsrc.ReadSkillFile(name + "/" + rel)
		require.NoError(t, err)
		out := filepath.Join(skillsDir, name, rel)
		require.NoError(t, os.MkdirAll(filepath.Dir(out), 0o755))
		require.NoError(t, os.WriteFile(out, data, 0o644))
	}
	sk, err := skill.ParseSkillDir(filepath.Join(skillsDir, name))
	require.NoError(t, err)
	require.NotNil(t, sk)

	cfg := &config.Config{
		Targets: []string{"claude-code", "cursor"},
		Skills: map[string]config.SkillConfig{
			name: {Targets: config.StringOrSlice{"all"}},
		},
	}
	renderer := NewRenderer(platform.NewRegistry())
	results, err := renderer.RenderAllSkills([]skill.Skill{*sk}, cfg, dotgenDir, projectDir)
	require.NoError(t, err)
	require.Len(t, results, 2)

	for _, res := range results {
		rendered, err := os.ReadFile(filepath.Join(res.GeneratedPath, "SKILL.md"))
		require.NoError(t, err, res.Target)
		require.Contains(t, string(rendered), "Find vulnerabilities that violate a real trust boundary", res.Target)
		for _, rel := range refs {
			want, err := skillsrc.ReadSkillFile(name + "/" + rel)
			require.NoError(t, err, res.Target)
			got, err := os.ReadFile(filepath.Join(res.GeneratedPath, rel))
			require.NoError(t, err, res.Target)
			require.Equal(t, want, got, "%s %s", res.Target, rel)
		}
		if runtime.GOOS == "windows" {
			continue
		}
		linkTarget, err := os.Readlink(res.SymlinkPath)
		require.NoError(t, err, res.Target)
		wantAbs, err := filepath.EvalSymlinks(res.GeneratedPath)
		require.NoError(t, err, res.Target)
		gotAbs, err := filepath.EvalSymlinks(linkTarget)
		require.NoError(t, err, res.Target)
		require.Equal(t, wantAbs, gotAbs, res.Target)
	}
}

func TestFindDotagenSkillSymlinksDetectsDirectorySymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlink discovery test targets POSIX mode bits")
	}

	root := t.TempDir()
	dotgenDir := filepath.Join(root, ".dotagen")
	projectDir := filepath.Join(root, "project")
	targetDir := filepath.Join(dotgenDir, ".generated", "claude-code", "skills", "dotagent-demo-skill")
	require.NoError(t, os.MkdirAll(targetDir, 0o755))

	skillsDir := filepath.Join(projectDir, config.ClaudeCodeSkillPath)
	require.NoError(t, os.MkdirAll(skillsDir, 0o755))

	linkPath := filepath.Join(skillsDir, "dotagent-demo-skill")
	require.NoError(t, os.Symlink(targetDir, linkPath))

	brokenPath := filepath.Join(skillsDir, "dotagent-broken-skill")
	require.NoError(t, os.Symlink(filepath.Join(dotgenDir, "missing-target"), brokenPath))

	links, err := FindDotagenSkillSymlinks(projectDir, dotgenDir)
	require.NoError(t, err)
	require.Len(t, links, 2)

	byName := map[string]SymlinkInfo{}
	for _, l := range links {
		byName[l.Agent] = l
	}
	require.Contains(t, byName, "dotagent-demo-skill")
	require.False(t, byName["dotagent-demo-skill"].Broken)
	require.Contains(t, byName, "dotagent-broken-skill")
	require.True(t, byName["dotagent-broken-skill"].Broken)
}
