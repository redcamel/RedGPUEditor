# RedGPUEditor MCP Bridge (`v0.0.39-alpha`)

저장소 클론·IDE 없이 **AI 클라이언트(Antigravity · Claude · Codex · Cursor) + 브라우저(`gh-pages` 또는 `localhost`)**만으로 RedGPUEditor 3D/2D 씬을 실시간 제어하는 초경량 로컬 MCP 브리지(`redgpu-editor-mcp`)입니다.

## 1. MCP 클라이언트 등록 (`npx` — 별도 설치 불필요)

### Antigravity (`~/.gemini/config/mcp_config.json`)
> Windows 경로: `C:\Users\<사용자>\.gemini\config\mcp_config.json`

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

### Claude Desktop / Cursor / Windsurf / VS Code
- Claude: `claude_desktop_config.json` 또는 `.mcp.json`
- Cursor: `.cursor/mcp.json`
- 위 Antigravity JSON 블록을 동일하게 추가합니다.

### Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

> 설정 저장 후 Antigravity에서는 우측 상단 **`... > MCP Servers` 새로고침**(또는 재시작)을 실행하면 `redgpu-editor`가 등록됩니다.

## 2. 사용 방법
1. WebGPU 지원 브라우저에서 RedGPUEditor(`gh-pages` 또는 `http://localhost:5173`)를 엽니다.
2. 에디터 상단 **TopBar 우측 `MCP` 버튼**을 클릭해 브리지를 켭니다(초록색 `Connected` 표시).
3. 자연어로 3D/2D 씬을 조작합니다. 에디터 전체 기능을 커버하는 **38개 MCP 도구**(`batch_create_nodes` 일괄 생성 · 비활성 탭 스크린샷 타임아웃 방어 포함)가 동적으로 노출되며, 모든 편집은 `Ctrl+Z`로 되돌릴 수 있습니다.

## 3. 환경 변수 (선택)
- `REDGPU_MCP_PORT`: 기본값 `41937`
- `REDGPU_MCP_ALLOWED_ORIGINS`: 기본 허용(`localhost`, `127.0.0.1`, `https://*.github.io`) 외 추가 Origin 콤마 구분 목록

## 4. 로컬 개발자용 (저장소 직접 실행)
```powershell
cd mcp
npm install
```
`mcp_config.json`의 `command`를 `"node"`, `args`를 `["<저장소-절대경로>/mcp/redgpu-editor-mcp.mjs"]`로 지정하면 로컬 소스를 바로 실행할 수 있습니다.
