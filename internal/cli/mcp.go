package cli

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/enolalabs/dotagen/v2/internal/config"
	"github.com/enolalabs/dotagen/v2/internal/mcp"
	"github.com/spf13/cobra"
)

const defaultMCPPort = 7891

var (
	mcpPort   int
	mcpDaemon bool
)

type mcpState struct {
	PID  int `json:"pid"`
	Port int `json:"port"`
}

var mcpCmd = &cobra.Command{
	Use:   "mcp",
	Short: "Run dotagen as an MCP server (stdio or background HTTP daemon)",
	Long: `Expose dotagen's 847 skills and 203 sub-agents over MCP on demand:
  - dotagen mcp                Run in stdio mode (for direct IDE/agent config)
  - dotagen mcp start -d       Run HTTP MCP server in background & show setup guide
  - dotagen mcp status         Check background MCP server status
  - dotagen mcp stop           Stop background MCP server`,
	RunE: func(cmd *cobra.Command, args []string) error {
		dotgenDir, err := config.FindDotgenDir()
		if err != nil {
			return fmt.Errorf("dotagen directory not found: %w (run 'dotagen init' first)", err)
		}
		projectDir, err := os.UserHomeDir()
		if err != nil {
			return fmt.Errorf("failed to resolve home directory: %w", err)
		}
		srv := mcp.NewServer(dotgenDir, projectDir, normalizeVersion(version))
		return srv.Serve(os.Stdin, os.Stdout)
	},
}

var mcpStartCmd = &cobra.Command{
	Use:   "start",
	Short: "Start the dotagen MCP HTTP server (add -d for background)",
	RunE: func(cmd *cobra.Command, args []string) error {
		dotgenDir, err := config.FindDotgenDir()
		if err != nil {
			return fmt.Errorf("dotagen directory not found: %w (run 'dotagen init' first)", err)
		}
		projectDir, err := os.UserHomeDir()
		if err != nil {
			return fmt.Errorf("failed to resolve home directory: %w", err)
		}

		if mcpDaemon {
			return startMCPDaemon(dotgenDir, mcpPort)
		}

		addr := fmt.Sprintf("127.0.0.1:%d", mcpPort)
		srv := mcp.NewServer(dotgenDir, projectDir, normalizeVersion(version))
		_ = saveMCPState(dotgenDir, mcpState{PID: os.Getpid(), Port: mcpPort})
		defer os.Remove(mcpStateFile(dotgenDir))

		fmt.Printf("dotagen MCP server listening on http://%s/mcp (Ctrl+C to stop)\n\n", addr)
		printMCPIntegrationGuide(mcpPort)
		return http.ListenAndServe(addr, srv.Handler())
	},
}

var mcpStopCmd = &cobra.Command{
	Use:   "stop",
	Short: "Stop the background dotagen MCP server",
	RunE: func(cmd *cobra.Command, args []string) error {
		dotgenDir, err := config.FindDotgenDir()
		if err != nil {
			return fmt.Errorf("dotagen directory not found: %w", err)
		}
		st, err := loadMCPState(dotgenDir)
		if err != nil {
			fmt.Println("dotagen MCP server is not running.")
			return nil
		}
		if err := terminateProcess(st.PID); err != nil && isProcessAlive(st.PID) {
			return fmt.Errorf("failed to stop MCP server (pid %d): %w", st.PID, err)
		}
		_ = os.Remove(mcpStateFile(dotgenDir))
		fmt.Printf("Stopped dotagen MCP server (pid %d, port %d).\n", st.PID, st.Port)
		return nil
	},
}

var mcpStatusCmd = &cobra.Command{
	Use:   "status",
	Short: "Show status of the background dotagen MCP server",
	RunE: func(cmd *cobra.Command, args []string) error {
		dotgenDir, err := config.FindDotgenDir()
		if err != nil {
			return fmt.Errorf("dotagen directory not found: %w", err)
		}
		st, err := loadMCPState(dotgenDir)
		if err != nil || !isProcessAlive(st.PID) {
			fmt.Println("dotagen MCP server: stopped")
			fmt.Println("Run: dotagen mcp start -d")
			return nil
		}
		healthy := checkMCPHealth(st.Port)
		healthStr := "unhealthy"
		if healthy {
			healthStr = "healthy"
		}
		fmt.Printf("dotagen MCP server: running (%s)\n", healthStr)
		fmt.Printf("  pid:  %d\n", st.PID)
		fmt.Printf("  url:  http://127.0.0.1:%d/mcp\n", st.Port)
		fmt.Printf("  log:  %s\n\n", mcpLogFile(dotgenDir))
		printMCPIntegrationGuide(st.Port)
		return nil
	},
}

func startMCPDaemon(dotgenDir string, port int) error {
	if st, err := loadMCPState(dotgenDir); err == nil && isProcessAlive(st.PID) && checkMCPHealth(st.Port) {
		fmt.Printf("dotagen MCP server is already running (pid %d, http://127.0.0.1:%d/mcp).\n\n", st.PID, st.Port)
		printMCPIntegrationGuide(st.Port)
		return nil
	}

	exe, err := os.Executable()
	if err != nil {
		return fmt.Errorf("failed to locate dotagen binary: %w", err)
	}
	logPath := mcpLogFile(dotgenDir)
	logFile, err := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return fmt.Errorf("failed to open log file %s: %w", logPath, err)
	}
	defer logFile.Close()

	child := exec.Command(exe, "mcp", "start", "--port", strconv.Itoa(port))
	child.Stdout = logFile
	child.Stderr = logFile
	child.Stdin = nil
	setDaemonSysProcAttr(child)

	if err := child.Start(); err != nil {
		return fmt.Errorf("failed to start background MCP server: %w", err)
	}

	st := mcpState{PID: child.Process.Pid, Port: port}
	if err := saveMCPState(dotgenDir, st); err != nil {
		return fmt.Errorf("failed to write MCP state: %w", err)
	}
	_ = child.Process.Release()

	ready := false
	for i := 0; i < 20; i++ {
		if checkMCPHealth(port) {
			ready = true
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if !ready {
		return fmt.Errorf("MCP server started (pid %d) but health check failed on port %d (see %s)", st.PID, port, logPath)
	}

	fmt.Printf("dotagen MCP server started in background!\n")
	fmt.Printf("  pid:  %d\n", st.PID)
	fmt.Printf("  url:  http://127.0.0.1:%d/mcp\n", port)
	fmt.Printf("  log:  %s\n\n", logPath)
	printMCPIntegrationGuide(port)
	return nil
}

func mcpStateFile(dotgenDir string) string {
	return filepath.Join(dotgenDir, "mcp.pid")
}

func mcpLogFile(dotgenDir string) string {
	return filepath.Join(dotgenDir, "mcp.log")
}

func saveMCPState(dotgenDir string, st mcpState) error {
	b, err := json.Marshal(st)
	if err != nil {
		return err
	}
	return os.WriteFile(mcpStateFile(dotgenDir), b, 0o644)
}

func loadMCPState(dotgenDir string) (mcpState, error) {
	b, err := os.ReadFile(mcpStateFile(dotgenDir))
	if err != nil {
		return mcpState{}, err
	}
	var st mcpState
	if err := json.Unmarshal(b, &st); err != nil {
		// Fallback for plain integer PID files.
		pid, perr := strconv.Atoi(strings.TrimSpace(string(b)))
		if perr != nil {
			return mcpState{}, err
		}
		return mcpState{PID: pid, Port: defaultMCPPort}, nil
	}
	return st, nil
}

func checkMCPHealth(port int) bool {
	client := http.Client{Timeout: 500 * time.Millisecond}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d/health", port))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func printMCPIntegrationGuide(port int) {
	url := fmt.Sprintf("http://127.0.0.1:%d/mcp", port)
	fmt.Printf(`── Integrate dotagen MCP into your agents ──────────────────────────

Endpoint: %s
Health:   http://127.0.0.1:%d/health
Tools:    search_skills, get_skill, search_agents, get_agent, enable_item

1) Claude Code (CLI):
   claude mcp add --transport http dotagen %s
   (or stdio: claude mcp add dotagen -- dotagen mcp)

2) Cursor / Windsurf / Antigravity / GitHub Copilot (mcp.json):
   {
     "mcpServers": {
       "dotagen": {
         "url": "%s"
       }
     }
   }

3) OpenAI Codex (~/.codex/config.toml):
   [mcp_servers.dotagen]
   url = "%s"

4) Gemini CLI (~/.gemini/settings.json):
   {
     "mcpServers": {
       "dotagen": {
         "httpUrl": "%s"
       }
     }
   }

5) OpenCode (opencode.json):
   {
     "mcp": {
       "dotagen": {
         "type": "remote",
         "url": "%s"
       }
     }
   }

Tip: If an agent only supports stdio, use:
   { "mcpServers": { "dotagen": { "command": "dotagen", "args": ["mcp"] } } }

Manage daemon: dotagen mcp status | dotagen mcp stop
────────────────────────────────────────────────────────────────────
`, url, port, url, url, url, url, url)
}

func init() {
	mcpStartCmd.Flags().IntVar(&mcpPort, "port", defaultMCPPort, "Port for the MCP HTTP server")
	mcpStartCmd.Flags().BoolVarP(&mcpDaemon, "daemon", "d", false, "Run the MCP server in the background")

	mcpCmd.AddCommand(mcpStartCmd)
	mcpCmd.AddCommand(mcpStopCmd)
	mcpCmd.AddCommand(mcpStatusCmd)
	rootCmd.AddCommand(mcpCmd)
}
