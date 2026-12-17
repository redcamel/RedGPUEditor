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
  <img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" />
  <img src="https://img.shields.io/badge/WebGPU-Native-22c55e" alt="WebGPU Native" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178c6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>한국어</strong>
</p>

---

**RedGPU Editor**는 브라우저에서 바로 동작하는 WebGPU 3D/2D 씬 에디터입니다. 씬 조립, PBR 머티리얼 및 커스텀 WGSL 셰이더 저작, 라이팅·포스트 이펙트, 키프레임 애니메이션, MCP 기반 AI 에이전트 실시간 제어, 독립 웹 퍼블리싱까지 일괄 지원하며, 런타임 엔진(`redgpu`)은 npm 패키지로만 소비해 엔진과 에디터 레이어를 완전히 분리합니다.

> **현재 상태 (`v0.0.39-alpha`)**: 핵심 저작 워크플로우, 런타임 Export, 38개 MCP 브리지가 구현되어 있으며 자동 단위·아키텍처 가드 테스트(`100`개 스위트 / `399`개 테스트)로 검증됩니다. `v1.0.0` 이전까지 일부 API 및 `.redgpu` 스키마가 변경될 수 있습니다.

---

## 주요 기능

### 워크스페이스 & 뷰포트
- **RedDokia 도킹 워크스페이스**: 자유로운 패널 도킹/분할, 레이아웃 프리셋, 다크/라이트 스튜디오 테마 지원.
- **WebGPU 3D/2D 뷰포트**: Perspective/Orthographic 카메라 제어, 멀티 뷰포트 및 Camera PiP 프리뷰, 셰이딩·와이어프레임 진단 모드, 스냅을 지원하는 `Translate / Rotate / Scale` 트랜스폼 기즈모.
- **Command 기반 Undo/Redo**: 트랜스폼, 계층 구조, 머티리얼, 라이팅, 타임라인, UI 2D 및 MCP 편집까지 모든 변경이 `HistoryManager`를 경유해 `Ctrl+Z` / `Ctrl+Y`로 복원되며 드래그 편집은 자동 병합됩니다.

### 씬 저작 & LookDev
- **3D/2D 오브젝트**: 기본 프리미티브, glTF/GLB 모델, 그룹 계층, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, 2D HUD 오버레이(`UI 2D`).
- **PBR 머티리얼 & 커스텀 WGSL**: Albedo/Normal/Metallic/Roughness/AO/Emissive/Transmission/IOR/Clearcoat 편집, 공유 머티리얼 라이브러리, PBR 프리셋, CodeMirror 기반 WGSL 커스텀 셰이더 에디터 내장.
- **환경·그림자·포스트 이펙트**: `SkyAtmosphere` / IBL / Solid / Gradient 환경, Directional/Point/Spot 라이트, 캐스케이드 그림자 제어(`bias`, `maxDistance`, `strength`), 톤 매핑(`ACES Filmic`, `Khronos PBR Neutral`, `Linear`), 안티앨리어싱(`MSAA`, `FXAA`, `TAA`), 포스트 프로세싱 스택.
- **타임라인 & 커브 에디터**: 키프레임 트랙 편집, 이징 커브, 루프 재생, 독립 런타임 프리뷰(프리뷰 실행 중 에디터 뷰포트 렌더링 자동 일시정지).

### 프로젝트 저장 & 웹 퍼블리싱
- **무손실 직렬화 (Round-Trip)**: UUID 에셋 참조 기반 `scene.redgpu.json` / `.redgpu` 패키지 저장·복원, 로컬 File System Access API 연동, IndexedDB 자동 저장 복구.
- **웹 & 스탠드얼론 Export**: 경량 런타임 로더(`redgpu-scene-loader.js` / `redgpu-standalone-bundle.js`)와 함께 웹 배포용 번들로 즉시 내보내기.

### AI 에이전트 MCP 브리지 (38개 툴)
- 로컬 **Model Context Protocol (MCP)** 브리지(`mcp/redgpu-editor-mcp.mjs`)를 통해 **Antigravity · Claude · Codex · Cursor**에서 자연어로 라이브 3D/2D 씬을 직접 조회·편집할 수 있습니다.
- 이벤트 병합이 적용된 대량 일괄 생성/수정(`batch_create_nodes`, `batch_update_nodes`), 뷰포트 스크린샷 캡처, 머티리얼·라이팅·환경·타임라인·UI2D 제어 및 TopBar 실시간 `Working` 상태 표시를 지원합니다.
- 모든 MCP 편집은 에디터 Undo/Redo 스택에 기록됩니다. 상세 설정은 [mcp/README.md](mcp/README.md)를 참고하세요.

---

## 요구 사항

- **Node.js**: `20+` (ESM)
- **브라우저**: WebGPU 지원 브라우저 (Chrome 113+, Edge 113+, Safari 26+)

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

타입 체크(`tsc --noEmit`), MCP 브리지 문법 검사, 런타임/스탠드얼론 번들 빌드, 전체 `100`개 Vitest 단위·아키텍처 가드 테스트(`399`개), 프로덕션 Vite 빌드를 한 번에 검증합니다.

---

## MCP 브리지 빠른 설정

```bash
cd mcp
npm install
```

사용 중인 MCP 클라이언트 설정 파일(예: Antigravity `mcp_config.json`)에 `redgpu-editor`를 등록합니다:

```json
{
  "mcpServers": {
    "redgpu-editor": {
      "command": "node",
      "args": ["<저장소-절대경로>/mcp/redgpu-editor-mcp.mjs"]
    }
  }
}
```

에디터 상단 TopBar 우측의 **`MCP`** 버튼을 클릭해 연결(기본 `ws://127.0.0.1:41937`)하면 즉시 사용할 수 있습니다. 환경 변수 및 상세 안내는 [mcp/README.md](mcp/README.md)를 참고하세요.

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
- **라이선스**: MIT License
