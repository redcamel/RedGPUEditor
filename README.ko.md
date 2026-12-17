<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="88" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>브라우저 기반 WebGPU 3D/2D 씬 저작 및 웹 퍼블리싱 스튜디오</strong><br />
  <a href="https://github.com/redcamel/RedGPU">RedGPU</a> (<code>v4.7.1</code>) · <a href="https://www.npmjs.com/package/reddokia">RedDokia</a> (<code>v1.0.2</code>) 기반
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.39--alpha-e03e52" alt="Version 0.0.39-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="https://www.npmjs.com/package/redgpu-editor-mcp"><img src="https://img.shields.io/badge/MCP-redgpu--editor--mcp-22c55e" alt="redgpu-editor-mcp on npm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/"><strong>웹 에디터 바로 열기</strong></a> · <a href="README.md">English</a> · <strong>한국어</strong>
</p>

<!--
<p align="center">
  <img src="docs/images/editor-hero.png" alt="RedGPU Editor Workspace" width="960" />
</p>
-->

---

WebGPU 지원 브라우저(Chrome 113+, Edge 113+, WebGPU 지원 Safari)에서 **[https://redcamel.github.io/RedGPUEditor/](https://redcamel.github.io/RedGPUEditor/)**로 접속하면 설치 없이 바로 사용할 수 있습니다.

> **현재 상태 (`v0.0.39-alpha`)**: 초기 알파 — 핵심 3D/2D 저작, 독립 웹 Export, 38개 MCP 브리지가 동작합니다. `v1.0.0` 이전까지 일부 API 및 `.redgpu` 스키마가 변경될 수 있습니다.

## 핵심 특징

- **RedDokia 도킹 WebGPU 스튜디오**: 멀티 패널 레이아웃, Perspective/Ortho 뷰포트, Camera PiP, 스냅 지원 `이동·회전·스케일` 기즈모.
- **LookDev & 머티리얼**: 전체 PBR 슬롯(Transmission/IOR · Clearcoat 포함), 공유 머티리얼 라이브러리, `SkyAtmosphere`·IBL·그림자·포스트 이펙트, WGSL 셰이더 에디터 내장.
- **3D · 2D · 애니메이션**: glTF/GLB, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, 2D HUD(`UI 2D`), 타임라인 & 커브 에디터.
- **Undo/Redo & 웹 퍼블리싱**: Command 기반 전체 `Ctrl+Z`/`Ctrl+Y`, `.redgpu` 프로젝트 저장·복원, 경량 스탠드얼론 웹 Export.
- **AI MCP 브리지 (38개 툴)**: **Antigravity · Claude · Codex · Cursor**에서 대량 노드 생성·스크린샷 확인·실시간 씬 편집 및 `Ctrl+Z` 복원 지원.

---

## AI 에이전트 MCP 연동 (클론 불필요)

Node.js `20+`가 설치되어 있으면 MCP 클라이언트 설정 파일에 아래 블록만 추가하면 됩니다:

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

클라이언트에서 MCP 새로고침(Antigravity: **`... > MCP Servers`**) 후 에디터 상단 우측 **`MCP`** 버튼을 켜면 연결됩니다(`ws://127.0.0.1:41937`). 상세 안내: [mcp/README.md](mcp/README.md).

---

## 필수 단축키

| 동작 | 단축키 |
| :--- | :--- |
| 비행 카메라 / 포커스 | `우클릭 유지 + WASD` / `F` |
| 선택 / 이동 / 회전 / 스케일 | `Q` / `W` / `E` / `R` |
| 실행 취소 / 다시 실행 / 저장 | `Ctrl+Z` / `Ctrl+Y` / `Ctrl+S` |
| 타임라인 재생·정지 / 전체 단축키 | `Space` / `?` |

---

<details>
<summary><strong>로컬 개발 및 기여자 안내 (Local Development)</strong></summary>

Node.js `20+` 환경:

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

[MIT License](LICENSE) · 엔진: [RedGPU](https://github.com/redcamel/RedGPU) · 도킹 UI: [RedDokia](https://www.npmjs.com/package/reddokia)
