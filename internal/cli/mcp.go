package cli

import (
	"fmt"
	"os"

	"github.com/enolalabs/dotagen/v2/internal/config"
	"github.com/enolalabs/dotagen/v2/internal/mcp"
	"github.com/spf13/cobra"
)

var mcpCmd = &cobra.Command{
	Use:   "mcp",
	Short: "Run dotagen as a stdio MCP server",
	Long: `Start a lightweight stdio Model Context Protocol (MCP) server exposing:
  - search_skills / get_skill
  - search_agents / get_agent
  - enable_item

This lets coding agents discover and load skills/agents on demand without
loading all 847 skills and 203 agents into the system prompt.`,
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

func init() {
	rootCmd.AddCommand(mcpCmd)
}
