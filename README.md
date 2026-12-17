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
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

<!--
<p align="center">
  <img src="docs/images/editor-hero.png" alt="RedGPU Editor Workspace" width="960" />
</p>
-->

---

**RedGPU Editor** is a browser-based WebGPU 3D/2D scene authoring studio for assembling scenes, authoring PBR materials & custom WGSL shaders, lighting & post-processing, keyframe animation, AI-assisted scene construction via MCP, and publishing standalone web builds — while keeping the runtime engine (`redgpu`) strictly decoupled as an npm dependency.

> **Status (`v0.0.39-alpha`)**: Core authoring workflow, runtime export, and the 38-tool MCP bridge are functional and continuously verified via `npm run verify` (type check, runtime build, unit/architecture/contract guards, and production build). APIs and `.redgpu` schema details may evolve before `v1.0.0`.

---

## AI-Assisted 3D Authoring (MCP Bridge)

RedGPU Editor ships with a built-in local **Model Context Protocol (MCP)** bridge (`mcp/redgpu-editor-mcp.mjs`) exposing **38 live editor tools** to **Antigravity, Claude, Codex, and Cursor**:

- **Natural-Language Scene Construction**: Create hierarchies, batch-spawn dozens of nodes in a single coalesced transaction (`batch_create_nodes` / `batch_update_nodes`), apply PBR presets & textures, tune `SkyAtmosphere` / shadows / post-effects, and animate tracks directly from chat.
- **Visual Feedback Loop**: Agents can capture live WebGPU viewport screenshots (`capture_viewport_screenshot`) to inspect framing, lighting, and alignment in real time.
- **100% Undoable**: Every MCP mutation goes through `HistoryManager` (`Ctrl+Z` / `Ctrl+Y`), with a live `Working` status indicator in the TopBar.

```text
Example prompt:
"Create a daylight architectural courtyard with directional shadows,
 glass windows with transmission, warm interior lights, and subtle dust particles."
```

See [mcp/README.md](mcp/README.md) for the 2-step setup.

---

## Key Features

### Workspace & Viewport
- **Dockable RedDokia Workspace**: Multi-panel layout presets, floating/docked tabs, and dark/light studio themes.
- **WebGPU 3D/2D Viewport**: Perspective & orthographic navigation, multi-viewport / Camera PiP preview, shading & wireframe/diagnostics modes, and interactive `Translate / Rotate / Scale` transform gizmos with snapping.
- **Full Command-Based Undo/Redo**: Every scene mutation goes through `HistoryManager` (`Ctrl+Z` / `Ctrl+Y`) with drag-scrub command merging.

### Scene Authoring & LookDev
- **3D & 2D Objects**: Primitives, glTF/GLB models, Group hierarchies, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, and 2D HUD overlay layers (`UI 2D`).
- **PBR Materials & Custom WGSL**: Full PBR slot editing (albedo, normal, metallic/roughness, AO, emissive, transmission/IOR, clearcoat), shared material library, PBR presets, and an integrated CodeMirror WGSL custom shader editor.
- **Environment, Shadows & Post-Effects**: `SkyAtmosphere` / IBL / Solid / Gradient environments, directional/point/spot lights, directional cascade shadow controls (`bias`, `maxDistance`, `strength`), tone mapping (`ACES Filmic`, `Khronos PBR Neutral`, `Linear`), anti-aliasing (`MSAA`, `FXAA`, `TAA`), and post-processing stacks.
- **Timeline & Curve Editor**: Keyframe animation tracks, easing curves, loop playback, and isolated runtime preview mode (automatically pauses the editor viewport while previewing).

### Project Persistence & Publishing
- **Round-Trip Serialization**: Save and reload scenes (`scene.redgpu.json` / `.redgpu` packages) with UUID asset references, local File System Access API integration, and IndexedDB auto-save recovery.
- **Web & Standalone Runtime Export**: Bundle scenes with lightweight runtime loaders (`redgpu-scene-loader.js` / `redgpu-standalone-bundle.js`) for immediate web deployment.

---

## Core Shortcuts

| Category | Shortcut | Action |
| :--- | :--- | :--- |
| **Camera** | `Hold RMB` + `W A S D` | Fly camera |
| **Camera** | `F` | Focus selection |
| **Gizmo** | `Q` / `W` / `E` / `R` | Select / Translate / Rotate / Scale |
| **Gizmo** | `X` / `G` | World–Local space / Toggle grid snap |
| **Edit** | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| **Edit** | `Ctrl+D` / `Ctrl+G` / `Del` | Duplicate / Group / Delete |
| **File** | `Ctrl+O` / `Ctrl+S` | Open / Save scene |
| **Timeline** | `Space` / `,` `.` | Play–Pause / Prev–Next keyframe |
| **Help** | `?` | Open Keyboard Shortcuts dialog |

---

## Requirements

- **Node.js**: `20+` (ESM)
- **Browser**: WebGPU-enabled browser (Chrome 113+, Edge 113+, or WebGPU-enabled Safari)

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev
```

Open the local Vite URL (default `http://localhost:5173`) in a WebGPU-capable browser.

### Full Integrity Verification

```bash
npm run verify
```

Runs `typecheck` (`tsc --noEmit`), MCP bridge syntax check, runtime & standalone bundle builds, all Vitest unit, architecture & MCP contract guard suites, and the production Vite build.

---

## MCP Bridge Quick Setup (No Clone Required)

No repository clone or local build is required to connect AI agents to RedGPU Editor (including GitHub Pages). Add `redgpu-editor` to your MCP client config:

- **Antigravity**: `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<user>\.gemini\config\mcp_config.json`)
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

For **Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

Reload MCP servers in your client (in Antigravity: **`... > MCP Servers`** refresh or restart), then click the **`MCP`** button on the right side of the editor TopBar to connect (`ws://127.0.0.1:41937`). For environment variables and local contributor setup, see [mcp/README.md](mcp/README.md).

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
- **License**: [MIT License](LICENSE)
