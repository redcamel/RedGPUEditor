<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="96" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>WebGPU 3D/2D Scene Authoring &amp; Publishing Studio</strong><br />
  Built on <a href="https://github.com/redcamel/RedGPU">RedGPU</a> (<code>v4.7.1</code>) and <a href="https://www.npmjs.com/package/reddokia">RedDokia</a> (<code>v1.0.2</code>)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.39--alpha-e03e52" alt="Version 0.0.39-alpha" />
  <img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" />
  <img src="https://img.shields.io/badge/WebGPU-Native-22c55e" alt="WebGPU Native" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178c6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

---

**RedGPU Editor** is a browser-based WebGPU 3D/2D scene authoring studio designed for assembling scenes, authoring PBR materials & custom WGSL shaders, lighting & post-processing, keyframe animation, AI-assisted scene construction via MCP, and publishing standalone web builds — while keeping the runtime engine (`redgpu`) strictly decoupled as an npm dependency.

> **Status (`v0.0.39-alpha`)**: Core authoring workflow, runtime export, and MCP bridge are functional and verified by automated unit & architecture guard tests (`100` suites / `399` tests). APIs and `.redgpu` schema details may evolve before `v1.0.0`.

---

## Key Features

### Workspace & Viewport
- **Dockable RedDokia Workspace**: Multi-panel layout presets, floating/docked tabs, and dark/light studio themes.
- **WebGPU 3D/2D Viewport**: Perspective & orthographic navigation, multi-viewport / Camera PiP preview, shading & wireframe/diagnostics modes, and interactive `Translate / Rotate / Scale` transform gizmos with snapping.
- **Full Command-Based Undo/Redo**: Every scene mutation (transform, hierarchy, material, lighting, timeline, UI 2D, and MCP edits) goes through `HistoryManager` (`Ctrl+Z` / `Ctrl+Y`) with drag-scrub command merging.

### Scene Authoring & LookDev
- **3D & 2D Objects**: Primitives, glTF/GLB models, Instanced/Group hierarchies, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, and 2D HUD overlay layers (`UI 2D`).
- **PBR Materials & Custom WGSL**: Full PBR slot editing (albedo, normal, metallic/roughness, AO, emissive, transmission/IOR, clearcoat), shared material library, PBR presets, and an integrated CodeMirror WGSL custom shader editor.
- **Environment, Shadows & Post-Effects**: `SkyAtmosphere` / IBL / Solid / Gradient environments, directional/point/spot lights, directional cascade shadow controls (`bias`, `maxDistance`, `strength`), tone mapping (`ACES Filmic`, `Khronos PBR Neutral`, `Linear`), anti-aliasing (`MSAA`, `FXAA`, `TAA`), and post-processing stacks.
- **Timeline & Curve Editor**: Keyframe animation tracks, easing curves, loop playback, and isolated runtime preview mode (automatically pauses the editor viewport while previewing).

### Project Persistence & Publishing
- **Round-Trip Serialization**: Save and reload scenes (`scene.redgpu.json` / `.redgpu` packages) with UUID asset references, local File System Access API integration, and IndexedDB auto-save recovery.
- **Web & Standalone Runtime Export**: Bundle scenes with lightweight runtime loaders (`redgpu-scene-loader.js` / `redgpu-standalone-bundle.js`) for immediate web deployment.

### AI Agent MCP Bridge (38 Tools)
- Built-in local **Model Context Protocol (MCP)** bridge (`mcp/redgpu-editor-mcp.mjs`) enabling **Antigravity, Claude, Codex, and Cursor** to inspect and manipulate the live 3D/2D scene directly from natural language.
- Supports batch node creation/updates with event coalescing (`batch_create_nodes`, `batch_update_nodes`), viewport screenshot capture, material/lighting/environment/timeline/UI2D control, and live `Working` status indicators in the TopBar.
- Every MCP edit participates in the editor's Undo/Redo stack. See [mcp/README.md](mcp/README.md) for setup instructions.

---

## Requirements

- **Node.js**: `20+` (ESM)
- **Browser**: WebGPU-enabled browser (Chrome 113+, Edge 113+, or Safari 26+ on macOS/iOS)

---

## Quick Start

```bash
# 1. Install editor dependencies
npm install

# 2. Start the development server
npm run dev
```

Open the local Vite URL (default `http://localhost:5173`) in a WebGPU-capable browser.

### Full Integrity Verification

```bash
npm run verify
```

Runs `typecheck` (`tsc --noEmit`), MCP bridge syntax check, runtime & standalone bundle builds, all `100` Vitest unit & architecture guard suites (`399` tests), and the production Vite build.

---

## MCP Bridge Quick Setup

```bash
cd mcp
npm install
```

Register `redgpu-editor` in your MCP client config (e.g. Antigravity `mcp_config.json`):

```json
{
  "mcpServers": {
    "redgpu-editor": {
      "command": "node",
      "args": ["<absolute-path-to-repo>/mcp/redgpu-editor-mcp.mjs"]
    }
  }
}
```

Then click the **`MCP`** button on the right side of the editor TopBar to connect (`ws://127.0.0.1:41937` by default). For environment variables and details, see [mcp/README.md](mcp/README.md).

---

## Architecture & Directory Structure

RedGPU Editor strictly separates **runtime engine**, **editor core**, **UI panels**, and **standalone runtime export**:

```text
RedGPUEditor/
├── src/
│   ├── editor/             # Engine-decoupled editor core
│   │   ├── core/           # EditorApp, HistoryManager, Commands, EventBus, Presets
│   │   ├── viewport/       # ViewportBridge, Camera, Gizmo, Interaction, Visualizers
│   │   ├── serialization/  # scene.redgpu.json serializer, project packager, exporters
│   │   ├── assets/         # AssetRegistry, glTF/HDR/ZIP importers, BlobStore
│   │   └── mcp/            # 38 MCP tool handlers & WebSocket bridge client
│   ├── ui/                 # React 19 + RedDokia dockable panels & design system
│   │   ├── panels/         # Viewport, Hierarchy, Inspector, Assets, Timeline, etc.
│   │   ├── components/     # Dialogs, inputs, lighting controls, overlays, previews
│   │   └── tokens.css      # Studio dark/light CSS tokens
│   └── runtime/            # Lightweight standalone runtime loader & appliers
├── mcp/                    # Local Node.js MCP stdio-to-WebSocket bridge server
├── tests/                  # Vitest unit tests + Architecture & MCP contract guards
└── public/                 # Static icons, presets, and built runtime bundles
```

---

## NPM Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle |
| `npm run build:runtime` | Build `redgpu-scene-loader.js` and `redgpu-standalone-bundle.js` |
| `npm run preview` | Preview production build locally |
| `npm run typecheck` | Run TypeScript type check |
| `npm run test:unit` | Run all Vitest unit & architecture guard tests |
| `npm run test:unit:watch` | Run Vitest in watch mode |
| `npm run verify` | Full CI-equivalent verification gate |

---

## Related Projects & License

- **Engine**: [RedGPU](https://github.com/redcamel/RedGPU) — WebGPU 3D/2D Rendering Engine
- **Docking UI**: [RedDokia](https://www.npmjs.com/package/reddokia) — Dockable Workspace Framework
- **License**: MIT License
