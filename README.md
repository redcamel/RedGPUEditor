<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="84" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>WebGPU 3D Studio built for Humans &amp; AI Agents</strong><br />
  Assemble 3D/2D scenes, author PBR &amp; WGSL shaders, animate timelines, and publish directly from your browser.
</p>

<p align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/">
    <img src="https://img.shields.io/badge/Launch_Live_Editor-Open_in_Browser-e03e52?style=for-the-badge" alt="Launch Live Editor" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.39--alpha-242b38" alt="Version 0.0.39-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="https://www.npmjs.com/package/redgpu-editor-mcp"><img src="https://img.shields.io/badge/MCP-redgpu--editor--mcp-22c55e" alt="redgpu-editor-mcp on npm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="docs/images/editor-hero.jpg" alt="RedGPU Editor Workspace" width="960" />
</p>

---

## Why RedGPU Editor

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Native WebGPU Workspace</strong><br />
      Dockable <a href="https://www.npmjs.com/package/reddokia">RedDokia</a> studio with perspective/ortho viewports, Camera PiP, and snapping <code>Translate / Rotate / Scale</code> gizmos.
    </td>
    <td width="50%" valign="top">
      <strong>LookDev, PBR &amp; WGSL</strong><br />
      Full PBR slots (transmission, IOR, clearcoat), <code>SkyAtmosphere</code>, cascade shadows, post-effects, and a built-in WGSL shader editor.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3D, 2D HUD &amp; Animation</strong><br />
      glTF/GLB, <code>TextField3D</code>, <code>Sprite3D</code>, GPU particles, 2D UI overlays, keyframe Timeline &amp; Curve Editor, plus standalone web export.
    </td>
    <td width="50%" valign="top">
      <strong>AI Agent Control (38 MCP Tools)</strong><br />
      Build and iterate scenes from <strong>Antigravity, Claude, Codex, or Cursor</strong> with batch spawning, viewport screenshots, and full <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo.
    </td>
  </tr>
</table>

> **Status (`v0.0.39-alpha`)**: Runs in any WebGPU browser (Chrome 113+, Edge 113+, or WebGPU-enabled Safari). APIs and `.redgpu` schema may evolve before `v1.0.0`.

---

## Connect an AI Agent (MCP)

Add `redgpu-editor` to your MCP client config (requires Node.js `20+`):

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

Reload MCP servers, open the editor, and click **`MCP`** on the TopBar (`ws://127.0.0.1:41937`).

<details>
<summary>Client config paths &amp; Codex TOML</summary>

- **Antigravity**: `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<user>\.gemini\config\mcp_config.json`) ➔ refresh **`... > MCP Servers`**
- **Claude / Cursor**: `claude_desktop_config.json` · `.mcp.json` · `.cursor/mcp.json`
- **Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]
```

Environment variables &amp; local bridge options: [mcp/README.md](mcp/README.md).

</details>

---

## Essential Shortcuts

| Action | Shortcut |
| :--- | :--- |
| Fly Camera / Focus | <kbd>Hold RMB</kbd> + <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>F</kbd> |
| Select / Move / Rotate / Scale | <kbd>Q</kbd> / <kbd>W</kbd> / <kbd>E</kbd> / <kbd>R</kbd> |
| Undo / Redo / Save | <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd> |
| Play–Pause / All Shortcuts | <kbd>Space</kbd> / <kbd>?</kbd> |

---

<details>
<summary><strong>Local Development &amp; Contributors</strong></summary>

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
| `npm run version:sync` | Sync root `package.json` version to `mcp/` &amp; READMEs |
| `npm run verify` | Run full verification gate |

</details>

---

<p align="center">
  <a href="LICENSE">MIT License</a> · Engine: <a href="https://github.com/redcamel/RedGPU">RedGPU</a> · Docking UI: <a href="https://www.npmjs.com/package/reddokia">RedDokia</a>
</p>
