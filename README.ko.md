<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="84" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>사람과 AI 에이전트를 위한 브라우저 WebGPU 3D 스튜디오</strong><br />
  3D/2D 씬 조립, PBR·WGSL 셰이더, 타임라인 애니메이션, 독립 웹 퍼블리싱을 브라우저에서 바로 실행합니다.
</p>

<h3 align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/">&#9654; RedGPU Editor 바로 열기 — https://redcamel.github.io/RedGPUEditor/</a>
</h3>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.40--alpha-242b38" alt="Version 0.0.40-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="https://www.npmjs.com/package/redgpu-editor-mcp"><img src="https://img.shields.io/badge/MCP-redgpu--editor--mcp-22c55e" alt="redgpu-editor-mcp on npm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>한국어</strong>
</p>

<p align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/">
    <img src="public/images/editor-hero.jpg" alt="RedGPU Editor Workspace — 클릭하여 에디터 열기" width="960" />
  </a>
</p>

---

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>네이티브 WebGPU 스튜디오</h3>
      <p>브라우저에서 즉시 여는 도킹 워크스페이스, 멀티 뷰포트, 직관적인 트랜스폼 기즈모를 제공합니다.</p>
    </td>
    <td width="50%" valign="top">
      <h3>실시간 LookDev &amp; WGSL</h3>
      <p>PBR 머티리얼, 대기·그림자·포스트 이펙트, 커스텀 WGSL 셰이더를 실시간으로 조율합니다.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>애니메이션부터 웹 배포까지</h3>
      <p>glTF 씬, GPU 파티클, 2D HUD, 키프레임 타임라인을 조합해 독립 웹 번들로 즉시 내보냅니다.</p>
    </td>
    <td width="50%" valign="top">
      <h3>네이티브 AI 에이전트 제어</h3>
      <p>38개 MCP 툴로 Antigravity · Claude · Codex · Cursor에서 씬을 직접 제어하고 <kbd>Ctrl</kbd>+<kbd>Z</kbd>로 복원합니다.</p>
    </td>
  </tr>
</table>

> **현재 상태 (`v0.0.40-alpha`)**: WebGPU 지원 브라우저(Chrome 113+, Edge 113+, WebGPU 지원 Safari)에서 동작합니다. `v1.0.0` 이전까지 일부 API 및 `.redgpu` 스키마가 변경될 수 있습니다.

---

## AI 에이전트 연동 (MCP)

MCP 클라이언트 설정 파일에 아래 블록을 추가합니다 (Node.js `20+` 필요):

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

MCP 서버를 새로고침한 뒤 에디터 우측 상단의 **`MCP`** 버튼을 눌러 **`Connect`**를 클릭하면 연결됩니다.

<details>
<summary>클라이언트별 설정 경로 및 Codex TOML</summary>

- **Antigravity**: `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<사용자>\.gemini\config\mcp_config.json`) ➔ **`... > MCP Servers`** 새로고침
- **Claude / Cursor**: `claude_desktop_config.json` · `.mcp.json` · `.cursor/mcp.json`
- **Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

환경 변수 및 로컬 개발자용 브리지 실행: [mcp/README.md](mcp/README.md).

</details>

---

## 필수 단축키

| 동작 | 단축키 |
| :--- | :--- |
| 비행 카메라 / 포커스 | <kbd>우클릭 유지</kbd> + <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>F</kbd> |
| 선택 / 이동 / 회전 / 스케일 | <kbd>Q</kbd> / <kbd>W</kbd> / <kbd>E</kbd> / <kbd>R</kbd> |
| 실행 취소 / 다시 실행 / 저장 | <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd> |
| 재생·정지 / 전체 단축키 | <kbd>Space</kbd> / <kbd>?</kbd> |

---

<details>
<summary><strong>로컬 개발 및 기여자 안내 (Local Development)</strong></summary>

```bash
npm install
npm run dev      # http://localhost:5173
npm run verify   # 타입체크 + 런타임 빌드 + 단위/아키텍처 가드 + 프로덕션 빌드
```

```text
src/editor/   # 엔진과 분리된 에디터 코어 (Commands, Viewport, Gizmo, Serialization, Assets, MCP)
src/ui/       # React 19 + RedDokia 도킹 패널 & 디자인 토큰
src/runtime/  # 웹 Export용 경량 스탠드얼론 런타임 로더
mcp/          # npm 패키지: redgpu-editor-mcp (stdio <-> WebSocket 브리지)
tests/        # Vitest 단위 · 아키텍처 DAG · MCP 계약 가드 테스트
```

| 스크립트 | 설명 |
| :--- | :--- |
| `npm run dev` | Vite 개발 서버 실행 |
| `npm run build` | 타입 체크 및 프로덕션 빌드 |
| `npm run build:runtime` | 스탠드얼론 런타임 로더 빌드 (`public/runtime/`) |
| `npm run version:sync` | 루트 `package.json` 버전을 `mcp/` 및 README 전체에 동기화 |
| `npm run verify` | 전체 무결성 검증 파이프라인 실행 |

</details>

---

<p align="center">
  <a href="LICENSE">MIT License</a> · 엔진: <a href="https://github.com/redcamel/RedGPU">RedGPU</a> · 도킹 UI: <a href="https://www.npmjs.com/package/reddokia">RedDokia</a>
</p>
