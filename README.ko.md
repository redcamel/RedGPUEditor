<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="96" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>WebGPU 3D/2D 씬 저작 및 웹 퍼블리싱 스튜디오</strong><br />
  <a href="https://github.com/redcamel/RedGPU">RedGPU</a> (<code>v4.7.1</code>) · <a href="https://www.npmjs.com/package/reddokia">RedDokia</a> (<code>v1.0.2</code>) 기반
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.39--alpha-e03e52" alt="Version 0.0.39-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>한국어</strong>
</p>

<!--
<p align="center">
  <img src="docs/images/editor-hero.png" alt="RedGPU Editor Workspace" width="960" />
</p>
-->

---

**RedGPU Editor**는 브라우저에서 바로 동작하는 WebGPU 3D/2D 씬 에디터입니다. 씬 조립, PBR 머티리얼 및 커스텀 WGSL 셰이더 저작, 라이팅·포스트 이펙트, 키프레임 애니메이션, MCP 기반 AI 에이전트 실시간 제어, 독립 웹 퍼블리싱까지 일괄 지원하며, 런타임 엔진(`redgpu`)은 npm 패키지로만 소비해 엔진과 에디터 레이어를 완전히 분리합니다.

> **현재 상태 (`v0.0.39-alpha`)**: 핵심 저작 워크플로우, 런타임 Export, 38개 MCP 브리지가 구현되어 있으며 `npm run verify`(타입 체크, 런타임 빌드, 단위·아키텍처·계약 가드 테스트, 프로덕션 빌드)로 상시 검증됩니다. `v1.0.0` 이전까지 일부 API 및 `.redgpu` 스키마가 변경될 수 있습니다.

---

## AI 에이전트 기반 3D 저작 (MCP 브리지)

로컬 **Model Context Protocol (MCP)** 브리지(`mcp/redgpu-editor-mcp.mjs`)를 통해 **Antigravity · Claude · Codex · Cursor**에서 **38개 실시간 에디터 도구**로 3D/2D 씬을 직접 제어할 수 있습니다.

- **자연어 씬 조립**: 계층 생성, 이벤트 병합 기반 대량 일괄 생성·수정(`batch_create_nodes` / `batch_update_nodes`), PBR 프리셋·텍스처 적용, `SkyAtmosphere`·그림자·포스트 이펙트 튜닝, 타임라인 애니메이션까지 채팅으로 즉시 실행.
- **시각 피드백 루프**: 에이전트가 WebGPU 뷰포트 스크린샷(`capture_viewport_screenshot`)을 직접 캡처해 구도·조명·정렬 상태를 확인하며 반복 개선.
- **100% Undo/Redo 연동**: 모든 MCP 편집은 `HistoryManager`(`Ctrl+Z` / `Ctrl+Y`)에 기록되며, TopBar에 실시간 `Working` 상태가 표시됩니다.

```text
프롬프트 예시:
"자연광과 방향성 그림자가 있는 건축 안뜰을 만들고,
 투과 유리창, 따뜻한 실내 조명, 은은한 먼지 파티클을 배치해줘."
```

설치 및 연동 방법은 [mcp/README.md](mcp/README.md)를 참고하세요.

---

## 주요 기능

### 워크스페이스 & 뷰포트
- **RedDokia 도킹 워크스페이스**: 자유로운 패널 도킹/분할, 레이아웃 프리셋, 다크/라이트 스튜디오 테마 지원.
- **WebGPU 3D/2D 뷰포트**: Perspective/Orthographic 카메라 제어, 멀티 뷰포트 및 Camera PiP 프리뷰, 셰이딩·와이어프레임 진단 모드, 스냅을 지원하는 `Translate / Rotate / Scale` 트랜스폼 기즈모.
- **Command 기반 Undo/Redo**: 모든 씬 변경이 `HistoryManager`를 경유해 `Ctrl+Z` / `Ctrl+Y`로 복원되며 드래그 편집은 자동 병합됩니다.

### 씬 저작 & LookDev
- **3D/2D 오브젝트**: 기본 프리미티브, glTF/GLB 모델, 그룹 계층, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, 2D HUD 오버레이(`UI 2D`).
- **PBR 머티리얼 & 커스텀 WGSL**: Albedo/Normal/Metallic/Roughness/AO/Emissive/Transmission/IOR/Clearcoat 편집, 공유 머티리얼 라이브러리, PBR 프리셋, CodeMirror 기반 WGSL 커스텀 셰이더 에디터 내장.
- **환경·그림자·포스트 이펙트**: `SkyAtmosphere` / IBL / Solid / Gradient 환경, Directional/Point/Spot 라이트, 캐스케이드 그림자 제어(`bias`, `maxDistance`, `strength`), 톤 매핑(`ACES Filmic`, `Khronos PBR Neutral`, `Linear`), 안티앨리어싱(`MSAA`, `FXAA`, `TAA`), 포스트 프로세싱 스택.
- **타임라인 & 커브 에디터**: 키프레임 트랙 편집, 이징 커브, 루프 재생, 독립 런타임 프리뷰(프리뷰 실행 중 에디터 뷰포트 렌더링 자동 일시정지).

### 프로젝트 저장 & 웹 퍼블리싱
- **무손실 직렬화 (Round-Trip)**: UUID 에셋 참조 기반 `scene.redgpu.json` / `.redgpu` 패키지 저장·복원, 로컬 File System Access API 연동, IndexedDB 자동 저장 복구.
- **웹 & 스탠드얼론 Export**: 경량 런타임 로더(`redgpu-scene-loader.js` / `redgpu-standalone-bundle.js`)와 함께 웹 배포용 번들로 즉시 내보내기.

---

## 핵심 단축키

| 분류 | 단축키 | 동작 |
| :--- | :--- | :--- |
| **카메라** | `우클릭 유지` + `W A S D` | 자유 비행 카메라 이동 |
| **카메라** | `F` | 선택 오브젝트 포커스 |
| **기즈모** | `Q` / `W` / `E` / `R` | 선택 / 이동 / 회전 / 스케일 |
| **기즈모** | `X` / `G` | World–Local 좌표계 전환 / 그리드 스냅 토글 |
| **편집** | `Ctrl+Z` / `Ctrl+Y` | 실행 취소 / 다시 실행 |
| **편집** | `Ctrl+D` / `Ctrl+G` / `Del` | 복제 / 그룹화 / 삭제 |
| **파일** | `Ctrl+O` / `Ctrl+S` | 씬 열기 / 저장 |
| **타임라인** | `Space` / `,` `.` | 재생–일시정지 / 이전–다음 키프레임 |
| **도움말** | `?` | 단축키 안내 창 열기 |

---

## 요구 사항

- **Node.js**: `20+` (ESM)
- **브라우저**: WebGPU 지원 브라우저 (Chrome 113+, Edge 113+, WebGPU 지원 Safari)

---

## 빠른 시작

```bash
# 1. 의존성 설치
npm install

# 2. 개발 서버 실행
npm run dev
```

WebGPU를 지원하는 브라우저에서 Vite 로컬 주소(기본 `http://localhost:5173`)로 접속합니다.

### 전체 무결성 검증

```bash
npm run verify
```

타입 체크(`tsc --noEmit`), MCP 브리지 문법 검사, 런타임/스탠드얼론 번들 빌드, 전체 Vitest 단위·아키텍처·계약 가드 테스트, 프로덕션 Vite 빌드를 한 번에 검증합니다.

---

## MCP 브리지 빠른 설정 (클론·설치 불필요)

`gh-pages` 등 웹에서 바로 RedGPU Editor를 사용하는 경우에도 저장소 클론 없이 `npx`로 즉시 연결할 수 있습니다. 사용 중인 MCP 클라이언트 설정 파일에 아래 블록을 추가하세요:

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

설정 저장 후 클라이언트에서 MCP 서버를 새로고침(Antigravity: **`... > MCP Servers`** 새로고침 또는 재시작)한 뒤, 에디터 상단 TopBar 우측의 **`MCP`** 버튼을 클릭해 연결(기본 `ws://127.0.0.1:41937`)하면 즉시 사용할 수 있습니다. 환경 변수 및 로컬 개발자용 실행 방법은 [mcp/README.md](mcp/README.md)를 참고하세요.

---

## 아키텍처 및 폴더 구조

RedGPU Editor는 **런타임 엔진**, **에디터 코어**, **UI 패널**, **스탠드얼론 런타임**을 단방향 의존성으로 분리합니다:

```text
RedGPUEditor/
├── src/
│   ├── editor/             # 엔진과 분리된 에디터 코어 레이어
│   │   ├── core/           # EditorApp, HistoryManager, Commands, EventBus, Presets
│   │   ├── viewport/       # ViewportBridge, Camera, Gizmo, Interaction, Visualizers
│   │   ├── serialization/  # scene.redgpu.json 직렬화, 프로젝트 패키징, 웹 Export
│   │   ├── assets/         # AssetRegistry, glTF/HDR/ZIP 임포터, BlobStore
│   │   └── mcp/            # 38개 MCP 툴 핸들러 & WebSocket 브리지 클라이언트
│   ├── ui/                 # React 19 + RedDokia 도킹 패널 & 디자인 시스템
│   │   ├── panels/         # Viewport, Hierarchy, Inspector, Assets, Timeline 등
│   │   ├── components/     # Dialogs, Inputs, Lighting, Overlays, Previews
│   │   └── tokens.css      # 다크/라이트 스튜디오 CSS 디자인 토큰
│   └── runtime/            # 경량 스탠드얼론 런타임 로더 & Applier
├── mcp/                    # 로컬 Node.js MCP stdio ↔ WebSocket 브리지 서버
├── tests/                  # Vitest 단위 테스트 + Architecture & MCP 계약 가드
└── public/                 # 정적 아이콘, 프리셋, 빌드된 런타임 번들
```

---

## NPM 스크립트

| 스크립트 | 설명 |
| :--- | :--- |
| `npm run dev` | Vite 개발 서버 실행 |
| `npm run build` | 타입 체크(`tsc --noEmit`) 및 프로덕션 빌드 |
| `npm run build:runtime` | `redgpu-scene-loader.js` 및 `redgpu-standalone-bundle.js` 빌드 |
| `npm run preview` | 프로덕션 빌드 로컬 프리뷰 |
| `npm run typecheck` | TypeScript 타입 체크 |
| `npm run test:unit` | 전체 Vitest 단위 및 아키텍처 가드 테스트 실행 |
| `npm run test:unit:watch` | Vitest 감시 모드 실행 |
| `npm run verify` | 커밋/릴리스 전 전체 무결성 검증 파이프라인 |

---

## 관련 프로젝트 및 라이선스

- **엔진**: [RedGPU](https://github.com/redcamel/RedGPU) — WebGPU 3D/2D 렌더링 엔진
- **도킹 UI**: [RedDokia](https://www.npmjs.com/package/reddokia) — 도킹 워크스페이스 프레임워크
- **라이선스**: [MIT License](LICENSE)
