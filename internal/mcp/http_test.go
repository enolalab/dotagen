package mcp

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestHTTPHandlerHealthAndMCP(t *testing.T) {
	dotgenDir, projectDir := setupFixture(t)
	srv := NewServer(dotgenDir, projectDir, "2.15.0")
	h := srv.Handler()

	// 1. /health
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	require.Equal(t, http.StatusOK, rec.Code)
	require.Contains(t, rec.Body.String(), `"status":"ok"`)
	require.Contains(t, rec.Body.String(), `"dotagen"`)

	// 2. initialize
	postMCP := func(body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}

	rec = postMCP(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`)
	require.Equal(t, http.StatusOK, rec.Code)
	var initResp rpcResponse
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &initResp))
	require.Nil(t, initResp.Error)
	require.Equal(t, protocolVersion, initResp.Result.(map[string]any)["protocolVersion"])

	// 3. notification -> 202 Accepted
	rec = postMCP(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	require.Equal(t, http.StatusAccepted, rec.Code)

	// 4. search_skills via HTTP
	rec = postMCP(`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_skills","arguments":{"query":"security audit"}}}`)
	require.Equal(t, http.StatusOK, rec.Code)
	var searchResp rpcResponse
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &searchResp))
	txt, isErr := callText(t, searchResp)
	require.False(t, isErr)
	require.Contains(t, txt, "dotagent-cloudflare-security-audit")

	// 5. parse error
	rec = postMCP(`{bad`)
	require.Equal(t, http.StatusOK, rec.Code)
	var errResp rpcResponse
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &errResp))
	require.NotNil(t, errResp.Error)
	require.Equal(t, -32700, errResp.Error.Code)
}
