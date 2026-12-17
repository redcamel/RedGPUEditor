<p align="center">
  <img src="public/icons/logo-512.webp" alt="RedGPU Editor" width="84" />
</p>

<h1 align="center">RedGPU Editor</h1>

<p align="center">
  <strong>WebGPU 3D Studio built for Humans &amp; AI Agents</strong><br />
  Assemble 3D/2D scenes, author PBR &amp; WGSL shaders, animate timelines, and publish directly from your browser.
</p>

<h3 align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/">&#9654; Open RedGPU Editor — https://redcamel.github.io/RedGPUEditor/</a>
</h3>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.0.40--alpha-242b38" alt="Version 0.0.40-alpha" />
  <a href="https://github.com/redcamel/RedGPU"><img src="https://img.shields.io/badge/RedGPU-4.7.1-5b8af0" alt="RedGPU 4.7.1" /></a>
  <a href="https://www.npmjs.com/package/redgpu-editor-mcp"><img src="https://img.shields.io/badge/MCP-redgpu--editor--mcp-22c55e" alt="redgpu-editor-mcp on npm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://redcamel.github.io/RedGPUEditor/">
    <img src="public/images/editor-hero.jpg" alt="RedGPU Editor Workspace — Click to open live editor" width="960" />
  </a>
</p>

---

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Built on Native WebGPU</h3>
      <p>A full dockable studio right in your browser — instant startup, multi-viewport framing, and responsive gizmos.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Real-Time LookDev &amp; WGSL</h3>
      <p>Craft PBR materials, atmospheric lighting, cascade shadows, post-effects, and custom WGSL shaders live.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Animate &amp; Publish Anywhere</h3>
      <p>Compose glTF scenes, GPU particles, 2D HUDs, and keyframe timelines — then ship as a standalone web bundle.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Native AI Agent Control</h3>
      <p>Direct the live scene from Antigravity, Claude, Codex, or Cursor via 38 MCP tools — every action undoable.</p>
    </td>
  </tr>
</table>

> **Status (`v0.0.40-alpha`)**: Runs in any WebGPU browser (Chrome 113+, Edge 113+, or WebGPU-enabled Safari). APIs and `.redgpu` schema may evolve before `v1.0.0`.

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

Reload MCP servers in your client, open the editor, click **`MCP`** in the top-right corner, and click **`Connect`**.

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
