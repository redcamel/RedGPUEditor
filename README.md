<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="88" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>Browser-based WebGPU 3D/2D Scene Authoring &amp; Publishing Studio</strong><br />
  Powered by <a href="https://github.com/redcamel/RedGPU">RedGPU</a> (<code>v4.7.1</code>) · <a href="https://www.npmjs.com/package/reddokia">RedDokia</a> (<code>v1.0.2</code>)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.39--alpha-e03e52" alt="Version 0.0.39-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="https://www.npmjs.com/package/redgpu-editor-mcp"><img src="https://img.shields.io/badge/MCP-redgpu--editor--mcp-22c55e" alt="redgpu-editor-mcp on npm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/"><strong>Launch Live Editor</strong></a> · <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

<!--
<p align="center">
  <img src="docs/images/editor-hero.png" alt="RedGPU Editor Workspace" width="960" />
</p>
-->

---

Open **[https://redcamel.github.io/RedGPUEditor/](https://redcamel.github.io/RedGPUEditor/)** directly in a WebGPU browser (Chrome 113+, Edge 113+, or WebGPU-enabled Safari) — no installation required.

> **Status (`v0.0.39-alpha`)**: Early alpha — core 3D/2D authoring, standalone web export, and the 38-tool MCP bridge are live. APIs and `.redgpu` schema may evolve before `v1.0.0`.

## Highlights

- **Dockable WebGPU Studio**: RedDokia multi-panel workspace, perspective/ortho viewports, Camera PiP, and `Translate / Rotate / Scale` gizmos with snapping.
- **LookDev & Materials**: Full PBR slots (including transmission/IOR & clearcoat), shared material library, `SkyAtmosphere`/IBL/shadows, post-effects, and an integrated WGSL shader editor.
- **3D, 2D & Animation**: glTF/GLB, `TextField3D`, `Sprite3D`, GPU `ParticleEmitter`, 2D HUD overlays (`UI 2D`), and a keyframe Timeline + Curve Editor.
- **Undoable & Exportable**: Full command-based Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), `.redgpu` project save/reload, and lightweight standalone web export.
- **AI MCP Bridge (38 Tools)**: Control the live scene directly from **Antigravity, Claude, Codex, or Cursor** with batch node creation, viewport screenshots, and full Undo support.

---

## AI Agent MCP Setup (No Clone Required)

Requires Node.js `20+`. Add `redgpu-editor` to your MCP config:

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

**Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

Reload MCP servers (**`... > MCP Servers`** in Antigravity), open the editor, and click **`MCP`** on the TopBar (`ws://127.0.0.1:41937`). Details & env vars: [mcp/README.md](mcp/README.md).

---

## Essential Shortcuts

| Action | Shortcut |
| :--- | :--- |
| Fly Camera / Focus | `Hold RMB + WASD` / `F` |
| Select / Move / Rotate / Scale | `Q` / `W` / `E` / `R` |
| Undo / Redo / Save | `Ctrl+Z` / `Ctrl+Y` / `Ctrl+S` |
| Play–Pause Timeline / All Shortcuts | `Space` / `?` |

---

<details>
<summary><strong>Local Development &amp; Contributors</strong></summary>

Requires Node.js `20+`:

```bash
npm install
npm run dev      # http://localhost:5173
npm run verify   # typecheck + runtime build + unit/architecture guards + prod build
```

```text
src/editor/   # Engine-decoupled core (Commands, Viewport, Gizmo, Serialization, Assets, MCP)
src/ui/       # React 19 + RedDokia dockable panels & design tokens
src/runtime/  # Standalone runtime loader & appliers for web export
mcp/          # npm package: redgpu-editor-mcp (stdio <-> WebSocket bridge)
tests/        # Vitest unit, architecture DAG & MCP contract guards
```

| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check and build production bundle |
| `npm run build:runtime` | Build standalone runtime loaders (`public/runtime/`) |
| `npm run version:sync` | Sync root `package.json` version to `mcp/` & READMEs |
| `npm run verify` | Run full verification gate |

</details>

---

[MIT License](LICENSE) · Engine: [RedGPU](https://github.com/redcamel/RedGPU) · Docking UI: [RedDokia](https://www.npmjs.com/package/reddokia)
