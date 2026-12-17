# RedGPUEditor MCP Bridge (`v0.0.39-alpha`)

**Antigravity · Claude · Codex · Cursor**에서 브라우저의 [RedGPU Editor](https://redcamel.github.io/RedGPUEditor/) 3D/2D 씬을 실시간 제어하는 로컬 stdio ↔ WebSocket 브리지(`redgpu-editor-mcp`)입니다.

## 1. MCP 클라이언트 등록 (`npx` — 별도 설치 불필요)

- **Antigravity**: `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<사용자>\.gemini\config\mcp_config.json`)
- **Claude / Cursor**: `claude_desktop_config.json` / `.mcp.json` / `.cursor/mcp.json`

```json
{
  "mcpServers": {
    "redgpu-editor": {
      "command": "npx",
      "args": ["-y", "redgpu-editor-mcp@latest"]
    }
  }
}
```

**Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

## 2. 연결 및 사용
1. 클라이언트에서 MCP 서버를 새로고침합니다 (Antigravity: **`... > MCP Servers`** 새로고침 또는 재시작).
2. 브라우저에서 [https://redcamel.github.io/RedGPUEditor/](https://redcamel.github.io/RedGPUEditor/) (또는 `http://localhost:5173`)를 열고 TopBar 우측 **`MCP`** 버튼을 켭니다.
3. 자연어로 씬을 조작합니다. **38개 MCP 도구**가 노출되며 모든 편집은 `Ctrl+Z`로 되돌릴 수 있습니다.

## 3. 환경 변수 (선택)
- `REDGPU_MCP_PORT`: 기본값 `41937`
- `REDGPU_MCP_ALLOWED_ORIGINS`: 기본 허용(`localhost`, `127.0.0.1`, `https://*.github.io`) 외 추가 Origin 콤마 구분 목록

## 4. 로컬 개발자용
`cd mcp && npm install` 후 `mcp_config.json`에 `"command": "node"`, `"args": ["<저장소-절대경로>/mcp/redgpu-editor-mcp.mjs"]`로 연결할 수 있습니다.
