#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { WebSocketServer } from 'ws';

const WS_HOST = '127.0.0.1';
const WS_PORT = Number(process.env.REDGPU_MCP_PORT || 41937);
const SERVER_VERSION = (() => {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
})();
const CALL_TIMEOUT_MS = 15000;
const BATCH_CALL_TIMEOUT_MS = 45000;
const LONG_CALL_TOOLS = new Set([
  'batch_create_nodes',
  'batch_update_nodes',
  'manage_scene',
  'manage_timeline',
]);

const EXTRA_ORIGINS = (process.env.REDGPU_MCP_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (EXTRA_ORIGINS.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    ) {
      return true;
    }
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.github.io')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

const FALLBACK_TOOLS = [
  {
    name: 'get_scene_summary',
    description:
      'Returns the current 3D/2D scene summary with optional filtering (parentId, nameContains, kind, includeTransform=false, maxNodes) plus compact environment/post-effects.',
    inputSchema: {
      type: 'object',
      properties: {
        parentId: { type: 'string' },
        nameContains: { type: 'string' },
        kind: { type: 'string' },
        includeTransform: { type: 'boolean' },
        maxNodes: { type: 'number' },
        includeFullEnv: { type: 'boolean' },
      },
    },
  },
  {
    name: 'get_node_detail',
    description:
      'Returns full component state and worldBounds (AABB) for one node (nodeId), or compact worldBounds+transform for up to 50 nodes (nodeIds).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: 'Single target node ID.' },
        nodeIds: { type: 'array', items: { type: 'string' }, description: 'Up to 50 node IDs for batch worldBounds.' },
      },
    },
  },
  {
    name: 'list_assets',
    description:
      'Lists user assets (textures, glTF, HDR, shared materials) with totalCount/byKind summary; pass kind or includeInternal=true for all.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['all', 'texture', 'gltf', 'hdr', 'material', 'geometry'] },
        includeInternal: { type: 'boolean' },
      },
    },
  },
  {
    name: 'list_presets',
    description: 'Lists built-in Environment, Rendering, and PBR material preset IDs and node kinds.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'capture_viewport_screenshot',
    description:
      'Captures a JPEG screenshot of the live 3D WebGPU viewport, optionally snapping cameraPose immediately before capture.',
    inputSchema: {
      type: 'object',
      properties: {
        maxWidth: { type: 'number', description: 'Optional max width in pixels (160..1280, default 640).' },
        cameraPose: { type: 'object', description: 'Optional { centerX, centerY, centerZ, pan, tilt, distance }.' },
      },
    },
  },
  {
    name: 'create_node',
    description:
      'Creates a new 3D primitive (box, roundedBox, sphere, cylinder, cone, capsule, torus, plane, ground), light, camera, group, sprite, text, or particle emitter node.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'Node kind (box, roundedBox, sphere, cylinder, cone, capsule, torus, plane, ground, group, pointLight, spotLight, directionalLight, camera, sprite3D, textField3D, particleEmitter, gltfModel).' },
        assetId: { type: 'string', description: 'Optional GLTF asset ID from list_assets when kind is "gltfModel".' },
        name: { type: 'string', description: 'Optional display name.' },
        parentId: { type: 'string', description: 'Optional parent node ID.' },
        position: { type: 'array', items: { type: 'number' }, description: '[x, y, z] in meters.' },
        rotation: { type: 'array', items: { type: 'number' }, description: '[rx, ry, rz] in degrees.' },
        scale: { type: 'array', items: { type: 'number' }, description: '[sx, sy, sz].' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'batch_create_nodes',
    description:
      'Creates multiple scene nodes (up to 100) in a single MCP call with optional refId/parentRef hierarchy linking, transform, inline PBR (including pbrPatch), and meshRenderState.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'Ordered list of node specs (max 100).',
          items: {
            type: 'object',
            properties: {
              refId: { type: 'string' },
              parentRef: { type: 'string' },
              parentId: { type: 'string' },
              kind: { type: 'string' },
              assetId: { type: 'string' },
              name: { type: 'string' },
              position: { type: 'array', items: { type: 'number' } },
              rotation: { type: 'array', items: { type: 'number' } },
              scale: { type: 'array', items: { type: 'number' } },
              baseColorHex: { type: 'string' },
              metallic: { type: 'number' },
              roughness: { type: 'number' },
              opacity: { type: 'number' },
              emissiveColorHex: { type: 'string' },
              emissiveStrength: { type: 'number' },
              baseColorTextureId: { type: 'string' },
              baseColorTextureUrl: { type: 'string' },
              baseColorTextureName: { type: 'string' },
              textureScaleU: { type: 'number' },
              textureScaleV: { type: 'number' },
              pbrPatch: { type: 'object' },
              meshRenderState: { type: 'object' },
            },
            required: ['kind'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'batch_update_nodes',
    description:
      'Updates heterogeneous properties (name, transform, visibility, PBR/pbrPatch, meshRenderState, sharedMaterialId) across up to 100 existing scene nodes in a single MCP call (Undoable).',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'List of per-node update specs (max 100). Each item requires nodeId.',
          items: {
            type: 'object',
            properties: {
              nodeId: { type: 'string' },
              name: { type: 'string' },
              position: { type: 'array', items: { type: 'number' } },
              rotation: { type: 'array', items: { type: 'number' } },
              scale: { type: 'array', items: { type: 'number' } },
              visible: { type: 'boolean' },
              sharedMaterialId: { type: 'string' },
              pbrPatch: { type: 'object' },
              meshRenderState: { type: 'object' },
            },
            required: ['nodeId'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'delete_nodes',
    description: 'Deletes one or more scene nodes by ID (Undoable).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeIds: { type: 'array', items: { type: 'string' }, description: 'Node IDs to delete.' },
      },
      required: ['nodeIds'],
    },
  },
  {
    name: 'select_nodes',
    description: 'Selects the specified node IDs in the viewport.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeIds: { type: 'array', items: { type: 'string' }, description: 'Node IDs to select.' },
      },
      required: ['nodeIds'],
    },
  },
  {
    name: 'set_transform',
    description: 'Updates position, rotation (degrees), and/or scale of a 3D node (Undoable).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: 'Target node ID.' },
        position: { type: 'array', items: { type: 'number' } },
        rotation: { type: 'array', items: { type: 'number' } },
        scale: { type: 'array', items: { type: 'number' } },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'reparent_node',
    description: 'Reparents a node in the hierarchy.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        targetId: { type: 'string' },
        placement: { type: 'string', enum: ['inside', 'before', 'after'] },
        keepWorldTransform: { type: 'boolean' },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'set_node_visibility',
    description: 'Shows or hides a scene node (Undoable).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        visible: { type: 'boolean' },
      },
      required: ['nodeId', 'visible'],
    },
  },
  {
    name: 'set_pbr_material',
    description: 'Updates PBR material properties (baseColorHex, metallic, roughness, opacity, emissive).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        baseColorHex: { type: 'string' },
        metallic: { type: 'number' },
        roughness: { type: 'number' },
        opacity: { type: 'number' },
        emissiveColorHex: { type: 'string' },
        emissiveStrength: { type: 'number' },
        baseColorTextureId: { type: 'string' },
        baseColorTextureUrl: { type: 'string' },
        baseColorTextureName: { type: 'string' },
        textureScaleU: { type: 'number' },
        textureScaleV: { type: 'number' },
        includeFull: { type: 'boolean' },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'apply_pbr_preset',
    description: 'Applies a built-in PBR preset (call list_presets first).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        presetId: { type: 'string' },
      },
      required: ['nodeId', 'presetId'],
    },
  },
  {
    name: 'set_light',
    description: 'Updates Directional, Point, or Spot light properties.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        colorHex: { type: 'string' },
        intensity: {
          type: 'number',
          description:
            'Physical units: DirectionalLight uses Lux (daylight 55,000..100,000); Point/Spot use Lumen (500..5,000).',
        },
        radius: { type: 'number' },
        elevation: { type: 'number' },
        azimuth: { type: 'number' },
        innerCutoff: { type: 'number' },
        outerCutoff: { type: 'number' },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'apply_environment',
    description: 'Applies a built-in Environment preset or patches background/sky/ambient.',
    inputSchema: {
      type: 'object',
      properties: {
        presetId: { type: 'string' },
        backgroundColorHex: { type: 'string' },
        useSkyAtmosphere: { type: 'boolean' },
        ambientLux: { type: 'number' },
      },
    },
  },
  {
    name: 'apply_rendering',
    description: 'Applies a built-in Rendering preset or patches Bloom/SSAO/SSR/Vignette.',
    inputSchema: {
      type: 'object',
      properties: {
        presetId: { type: 'string' },
        bloomEnabled: { type: 'boolean' },
        bloomStrength: { type: 'number' },
        ssaoEnabled: { type: 'boolean' },
        ssrEnabled: { type: 'boolean' },
        vignetteEnabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'set_shading_mode',
    description: 'Changes the 3D viewport shading mode.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string' },
      },
      required: ['mode'],
    },
  },
  {
    name: 'undo_or_redo',
    description: 'Executes Undo or Redo on the editor HistoryManager.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['undo', 'redo'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_scene',
    description: 'Manages scene-level operations: get_info, set_name, new_scene, export_json, or import_json.',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'manage_nodes',
    description: 'Node operations: rename, duplicate, group, set_locked, set_scale_locked, or reset_transform.',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'set_camera',
    description: 'Updates a scene Camera node (projection, fov, near, far, orthoZoom, enableDebugger, setAsPip).',
    inputSchema: { type: 'object', properties: { nodeId: { type: 'string' } }, required: ['nodeId'] },
  },
  {
    name: 'set_editor_camera',
    description: 'Controls editor viewport camera orbit pose, selection framing, or standard preset views.',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'set_viewport_options',
    description: 'Reads or updates viewport display and gizmo options (grid, axis, viewCube, layout, gizmoMode, snap).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_viewport_diagnostics',
    description: 'Returns live WebGPU viewport performance metrics (FPS, drawCalls, triangles, VRAM).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'set_mesh_render_state',
    description: 'Updates mesh renderer flags (transparent, castShadow, receiveShadow, cullMode, ignoreFrustumCulling).',
    inputSchema: { type: 'object', properties: { nodeId: { type: 'string' } } },
  },
  {
    name: 'manage_shared_material',
    description: 'Manages shared material assets (list, create, duplicate, assign, update_pbr, save_from_node, compile_shader).',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'set_custom_shader',
    description: 'Reads, applies presets, compiles custom WGSL fragment shaders, or updates shader uniforms.',
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string' }, nodeId: { type: 'string' } },
      required: ['action', 'nodeId'],
    },
  },
  {
    name: 'manage_post_effect',
    description: 'Manages the 17-kind general post-effect stack (list, add, remove, toggle, set_param, move, reset).',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'set_wind',
    description: 'Reads or updates scene wind simulation (enabled, directionAngle, speed, strength).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'manage_assets',
    description: 'Manages AssetRegistry items (import_url, rename, find_references, select_references, delete_unused, purge_unused).',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'set_text_field_3d',
    description: 'Updates a 3D TextField3D node (text, font, color, background, border, billboard, worldSize, tint).',
    inputSchema: {
      type: 'object',
      properties: { nodeId: { type: 'string' }, patch: { type: 'object' } },
      required: ['nodeId', 'patch'],
    },
  },
  {
    name: 'set_sprite_3d',
    description: 'Updates a 3D Sprite3D or SpriteSheet3D node properties and playback.',
    inputSchema: { type: 'object', properties: { nodeId: { type: 'string' } }, required: ['nodeId'] },
  },
  {
    name: 'set_particle_emitter',
    description: 'Controls a ParticleEmitter node (get, update, apply_preset, playback, burst).',
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string' }, nodeId: { type: 'string' } },
      required: ['action', 'nodeId'],
    },
  },
  {
    name: 'control_gltf',
    description: 'Inspects or controls a glTF model or subnode (inspect, inspect_subnode, select_root, set_variant, play_animation).',
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string' }, nodeId: { type: 'string' } },
      required: ['action', 'nodeId'],
    },
  },
  {
    name: 'manage_ui2d',
    description: 'Controls 2D UI Overlay (overlay visibility, Transform2D, Sprite2D, SpriteSheet2D, TextField2D, reorder, playback).',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
  {
    name: 'manage_timeline',
    description:
      'Controls keyframe animation timeline (clips, delete_clip, tracks, keyframes, batch_upsert_keyframes, bezier tangents, easing, playback).',
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  },
];

/** @type {Map<string, { ws: import('ws').WebSocket, clientId: string, sceneName: string, tools: any[] }>} */
const clients = new Map();
let activeClientId = null;
let callSeq = 1;

/** @type {Map<string, { resolve: (v: any) => void, reject: (e: Error) => void, timer: NodeJS.Timeout }>} */
const pendingCalls = new Map();

let wsBindError = null;

const wss = new WebSocketServer({
  host: WS_HOST,
  port: WS_PORT,
  verifyClient: (info) => isAllowedOrigin(info.origin),
});

wss.on('error', (err) => {
  wsBindError = err instanceof Error ? err.message : String(err);
});

wss.on('connection', (ws) => {
  let boundClientId = null;

  ws.on('message', (rawBuf) => {
    let msg;
    try {
      msg = JSON.parse(rawBuf.toString('utf8'));
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'hello' && typeof msg.clientId === 'string') {
      boundClientId = msg.clientId;
      const mappedTools = Array.isArray(msg.tools)
        ? msg.tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.parameters ?? { type: 'object', properties: {} },
          }))
        : FALLBACK_TOOLS;
      clients.set(boundClientId, {
        ws,
        clientId: boundClientId,
        sceneName: typeof msg.sceneName === 'string' ? msg.sceneName : 'Untitled Scene',
        tools: mappedTools,
      });
      activeClientId = boundClientId;
      try {
        ws.send(buildBridgeInfoPayload());
      } catch {
        // Ignore closed socket
      }
      if (isServerConnected) {
        server.sendToolListChanged().catch(() => {});
      }
      return;
    }

    if (msg.type === 'focus' && typeof msg.clientId === 'string') {
      const existing = clients.get(msg.clientId);
      if (existing) {
        if (typeof msg.sceneName === 'string') existing.sceneName = msg.sceneName;
        activeClientId = msg.clientId;
      }
      return;
    }

    if (msg.type === 'result' && typeof msg.id === 'string') {
      const pending = pendingCalls.get(msg.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingCalls.delete(msg.id);
      pending.resolve(msg);
    }
  });

  ws.on('close', () => {
    if (boundClientId) {
      clients.delete(boundClientId);
      if (activeClientId === boundClientId) {
        const remaining = Array.from(clients.keys());
        activeClientId = remaining.length > 0 ? remaining[remaining.length - 1] : null;
      }
    }
  });
});

function getActiveClient() {
  if (activeClientId && clients.has(activeClientId)) {
    return clients.get(activeClientId);
  }
  const first = clients.values().next().value;
  return first ?? null;
}

function callEditorTool(name, args) {
  if (wsBindError) {
    return Promise.resolve({
      ok: false,
      error: `MCP WebSocket 포트(${WS_PORT}) 바인딩 오류: ${wsBindError}. 다른 MCP 인스턴스가 이미 실행 중인지 확인해 주세요.`,
    });
  }
  const client = getActiveClient();
  if (!client || client.ws.readyState !== 1) {
    return Promise.resolve({
      ok: false,
      error:
        '연결된 RedGPU Editor 브라우저 탭이 없습니다. Chrome에서 RedGPU Editor를 열고 상단 TopBar 우측의 "MCP" 버튼을 켜 주세요.',
    });
  }

  const id = `mcp-call-${callSeq++}`;
  const timeoutMs = LONG_CALL_TOOLS.has(name) ? BATCH_CALL_TIMEOUT_MS : CALL_TIMEOUT_MS;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(id);
      resolve({ ok: false, error: `Tool "${name}" timed out after ${timeoutMs / 1000}s.` });
    }, timeoutMs);

    pendingCalls.set(id, { resolve, reject: () => {}, timer });
    try {
      client.ws.send(JSON.stringify({ type: 'call', id, name, args: args ?? {} }));
    } catch (err) {
      clearTimeout(timer);
      pendingCalls.delete(id);
      resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

const server = new Server(
  {
    name: 'redgpu-editor',
    version: SERVER_VERSION,
  },
  {
    capabilities: {
      tools: { listChanged: true },
    },
  }
);

let isServerConnected = false;

function buildBridgeInfoPayload() {
  const peer = typeof server.getClientVersion === 'function' ? server.getClientVersion() : null;
  return JSON.stringify({
    type: 'bridge_info',
    bridgeVersion: SERVER_VERSION,
    clientName: peer && typeof peer.name === 'string' && peer.name.length > 0 ? peer.name : null,
    clientVersion:
      peer && typeof peer.version === 'string' && peer.version.length > 0 ? peer.version : null,
  });
}

function broadcastBridgeInfo() {
  const payload = buildBridgeInfoPayload();
  for (const client of clients.values()) {
    if (client.ws.readyState === 1) {
      try {
        client.ws.send(payload);
      } catch {
        // Ignore closed socket
      }
    }
  }
}

server.oninitialized = () => {
  broadcastBridgeInfo();
};

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const client = getActiveClient();
  return {
    tools: client ? client.tools : FALLBACK_TOOLS,
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const result = await callEditorTool(name, args ?? {});

  if (!result.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: result.error || 'Tool execution failed.' }],
    };
  }

  if (
    name === 'capture_viewport_screenshot' &&
    result.data &&
    typeof result.data.dataUrl === 'string'
  ) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(result.data.dataUrl);
    if (match) {
      return {
        content: [
          {
            type: 'image',
            mimeType: match[1],
            data: match[2],
          },
        ],
      };
    }
  }

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(result.data ?? { ok: true }, null, 2),
      },
    ],
  };
});

function shutdown() {
  for (const [, pending] of pendingCalls) {
    clearTimeout(pending.timer);
  }
  pendingCalls.clear();
  try {
    wss.close();
  } catch {
    // Ignore
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

const transport = new StdioServerTransport();
await server.connect(transport);
isServerConnected = true;
