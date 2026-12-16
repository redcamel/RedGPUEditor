# RedGPUEditor MCP Bridge (`v0.0.39-alpha`)

WebStorm·터미널 창 없이 **Antigravity + 단독 Chrome(`localhost` 또는 `gh-pages`)** 두 창만으로 RedGPUEditor 3D 씬을 실시간 제어하기 위한 초경량 로컬 MCP 브리지입니다.

## 1. 최초 1회 의존성 설치
```powershell
cd mcp
npm install
```

## 2. Antigravity MCP 등록 (`C:\Users\<사용자>\.gemini\config\mcp_config.json`)
```json
{
  "mcpServers": {
    "redgpu-editor": {
      "command": "node",
      "args": ["D:/github/RedGPUEditor/mcp/redgpu-editor-mcp.mjs"]
    }
  }
}
```

## 3. 사용 방법
1. Chrome에서 RedGPUEditor(`https://...github.io/...` 또는 `http://localhost:5173`)를 엽니다.
2. 에디터 상단 **TopBar 우측 `MCP` 버튼**을 클릭해 초록색(Connected)으로 켭니다.
3. Antigravity · Claude · Codex · Cursor에서 자연어로 3D/2D 씬을 조작합니다. 에디터 전체 기능을 커버하는 **38개 MCP 도구**(`batch_create_nodes` 일괄 생성 · 비활성 탭 스크린샷 타임아웃 방어 포함)가 동적으로 노출되며, 모든 편집은 `Ctrl+Z`로 되돌릴 수 있습니다.

## 환경 변수 (선택)
- `REDGPU_MCP_PORT`: 기본값 `41937`
- `REDGPU_MCP_ALLOWED_ORIGINS`: 기본 허용(`localhost`, `127.0.0.1`, `https://*.github.io`) 외 추가 Origin 콤마 구분 목록
