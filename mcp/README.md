# RedGPUEditor MCP Bridge (`v0.0.39-alpha`)

**Antigravity · Claude · Codex · Cursor**에서 브라우저의 [RedGPU Editor](https://redcamel.github.io/RedGPUEditor/) 3D/2D 씬을 실시간 제어하는 로컬 MCP 브리지(`redgpu-editor-mcp`)입니다.

- **Live Editor**: [https://redcamel.github.io/RedGPUEditor/](https://redcamel.github.io/RedGPUEditor/)
- **Repository**: [https://github.com/redcamel/RedGPUEditor](https://github.com/redcamel/RedGPUEditor)

## 1. MCP 클라이언트 등록

Node.js `20+` 환경에서 사용 중인 클라이언트 설정 파일에 아래 블록을 추가합니다.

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

- **Antigravity**: `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<사용자>\.gemini\config\mcp_config.json`)
- **Claude / Cursor**: `claude_desktop_config.json` · `.mcp.json` · `.cursor/mcp.json`
- **Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

## 2. 연결 및 사용

1. 클라이언트에서 MCP 서버를 새로고침합니다 (Antigravity: **`... > MCP Servers`**).
2. 브라우저에서 [https://redcamel.github.io/RedGPUEditor/](https://redcamel.github.io/RedGPUEditor/)를 열고 우측 상단 **`MCP`** ➔ **`Connect`**를 클릭합니다.
3. 자연어로 씬을 제어합니다. **38개 MCP 도구**가 노출되며 모든 편집은 `Ctrl+Z`로 되돌릴 수 있습니다.

## 3. 환경 변수 & 로컬 실행 (선택)

- `REDGPU_MCP_PORT`: 기본값 `41937`
- `REDGPU_MCP_ALLOWED_ORIGINS`: 기본 허용(`localhost`, `127.0.0.1`, `https://*.github.io`) 외 추가 Origin 콤마 구분 목록
- 로컬 개발 시: `cd mcp && npm install` 후 `command: "node"`, `args: ["<저장소-절대경로>/mcp/redgpu-editor-mcp.mjs"]`로 실행
