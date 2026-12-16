import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';

export const GIZMO_ICON_KIND = Object.freeze({
  PARTICLE: 'particle',
  POINT_LIGHT: 'pointLight',
  SPOT_LIGHT: 'spotLight',
  DIRECTIONAL_LIGHT: 'directionalLight',
  CAMERA: 'camera',
} as const);

export type GizmoIconKind = (typeof GIZMO_ICON_KIND)[keyof typeof GIZMO_ICON_KIND];

const GIZMO_ICON_TEXTURE_SIZE = 128;
const GIZMO_ICON_TARGET_PX = 38;
const GIZMO_GLYPH_BOX_SIZE = 48;
const GIZMO_GLYPH_SCALE = GIZMO_GLYPH_BOX_SIZE / 24;
const GIZMO_ICON_MIN_WORLD_SIZE = 0.14;
const GIZMO_ICON_MAX_WORLD_SIZE = 7.0;
const DEG_TO_HALF_RAD = (0.5 * Math.PI) / 180;

const materialCacheByCtx = new WeakMap<
  RedGPU.Context.RedGPUContext,
  Map<GizmoIconKind, RedGPU.Material.BitmapMaterial>
>();

function drawDarkGlassPlate(g: CanvasRenderingContext2D, size: number): void {
  g.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const radius = 56;

  g.beginPath();
  g.arc(cx, cy, radius, 0, Math.PI * 2);

  const grad = g.createLinearGradient(0, cy - radius, 0, cy + radius);
  grad.addColorStop(0, 'rgba(27, 32, 43, 0.88)');
  grad.addColorStop(1, 'rgba(13, 16, 23, 0.90)');
  g.fillStyle = grad;
  g.fill();
}

function drawParticleGlyph(g: CanvasRenderingContext2D): void {
  const opticalScale = GIZMO_GLYPH_SCALE * 1.14;
  const center = GIZMO_ICON_TEXTURE_SIZE * 0.5;
  g.save();
  // Optical centering (-0.6) & 1.14 scale so mist fan matches light/camera visual weight
  g.translate(center - 12.6 * opticalScale, center - 12 * opticalScale);
  g.scale(opticalScale, opticalScale);
  const dots: Array<[number, number, number, string]> = [
    [4, 12, 2.35, '#ffffff'],
    [10, 9, 1.75, '#eef2f7'],
    [10, 15, 1.75, '#eef2f7'],
    [15.5, 6, 1.55, '#dbe3ee'],
    [15.5, 12, 1.85, '#ffffff'],
    [15.5, 18, 1.55, '#dbe3ee'],
    [20.5, 4, 1.2, '#cbd5e1'],
    [20.5, 9, 1.3, '#e2e8f0'],
    [20.5, 15, 1.3, '#e2e8f0'],
    [20.5, 20, 1.2, '#cbd5e1'],
  ];
  for (let i = 0; i < dots.length; i += 1) {
    const [cx, cy, r, color] = dots[i];
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  g.restore();
}

function drawLucidePaths(
  g: CanvasRenderingContext2D,
  paths: string[],
  options?: {
    circles?: Array<[number, number, number]>;
    rects?: Array<[number, number, number, number, number]>;
    opticalScale?: number;
    lineWidth?: number;
  }
): void {
  const scale = GIZMO_GLYPH_SCALE * (options?.opticalScale ?? 1);
  const center = GIZMO_ICON_TEXTURE_SIZE * 0.5;
  g.save();
  g.translate(center - 12 * scale, center - 12 * scale);
  g.scale(scale, scale);
  g.strokeStyle = '#eef2f7';
  g.lineWidth = options?.lineWidth ?? 1.8;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (let i = 0; i < paths.length; i += 1) {
    g.stroke(new Path2D(paths[i]));
  }
  const circles = options?.circles;
  if (circles) {
    for (let i = 0; i < circles.length; i += 1) {
      const [cx, cy, r] = circles[i];
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }
  }
  const rects = options?.rects;
  if (rects) {
    for (let i = 0; i < rects.length; i += 1) {
      const [x, y, w, h, r] = rects[i];
      g.beginPath();
      g.moveTo(x + r, y);
      g.lineTo(x + w - r, y);
      g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r);
      g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r);
      g.quadraticCurveTo(x, y, x + r, y);
      g.closePath();
      g.stroke();
    }
  }
  g.restore();
}

// Exact Lucide icon paths matching HierarchyPanel with optical density balancing
function drawPointLightGlyph(g: CanvasRenderingContext2D): void {
  drawLucidePaths(
    g,
    [
      'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5',
      'M9 18h6',
      'M10 22h4',
    ],
    { opticalScale: 1.08, lineWidth: 1.85 }
  );
}

function drawSpotLightGlyph(g: CanvasRenderingContext2D): void {
  drawLucidePaths(
    g,
    [
      'M12 13v1',
      'M17 2a1 1 0 0 1 1 1v4a3 3 0 0 1-.6 1.8l-.6.8A4 4 0 0 0 16 12v8a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2v-8a4 4 0 0 0-.8-2.4l-.6-.8A3 3 0 0 1 6 7V3a1 1 0 0 1 1-1z',
      'M6 6h12',
    ],
    { opticalScale: 1.08, lineWidth: 1.85 }
  );
}

function drawDirectionalLightGlyph(g: CanvasRenderingContext2D): void {
  drawLucidePaths(
    g,
    [
      'M12 2v2',
      'M12 20v2',
      'm4.93 4.93 1.41 1.41',
      'm17.66 17.66 1.41 1.41',
      'M2 12h2',
      'M20 12h2',
      'm6.34 17.66-1.41 1.41',
      'm19.07 4.93-1.41 1.41',
    ],
    { circles: [[12, 12, 4]], opticalScale: 1.12, lineWidth: 1.85 }
  );
}

function drawCameraGlyph(g: CanvasRenderingContext2D): void {
  drawLucidePaths(
    g,
    ['m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5'],
    { rects: [[2, 6, 14, 12, 2]], opticalScale: 1.1, lineWidth: 1.85 }
  );
}

function getGizmoIconMaterial(
  ctx: RedGPU.Context.RedGPUContext,
  kind: GizmoIconKind
): RedGPU.Material.BitmapMaterial | null {
  let ctxMap = materialCacheByCtx.get(ctx);
  if (!ctxMap) {
    ctxMap = new Map();
    materialCacheByCtx.set(ctx, ctxMap);
  }
  const existing = ctxMap.get(kind);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const size = GIZMO_ICON_TEXTURE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;

  drawDarkGlassPlate(g, size);
  if (kind === GIZMO_ICON_KIND.PARTICLE) {
    drawParticleGlyph(g);
  } else if (kind === GIZMO_ICON_KIND.POINT_LIGHT) {
    drawPointLightGlyph(g);
  } else if (kind === GIZMO_ICON_KIND.SPOT_LIGHT) {
    drawSpotLightGlyph(g);
  } else if (kind === GIZMO_ICON_KIND.DIRECTIONAL_LIGHT) {
    drawDirectionalLightGlyph(g);
  } else {
    drawCameraGlyph(g);
  }

  const rgba = new Uint8Array(g.getImageData(0, 0, size, size).data);
  const texture = new RedGPU.Resource.DataTexture(ctx, rgba, size, size, {
    format: 'rgba8unorm-srgb',
    useMipmap: true,
    label: `EDITOR_GIZMO_ICON_${kind.toUpperCase()}`,
  });
  const material = new RedGPU.Material.BitmapMaterial(ctx, texture);
  ctxMap.set(kind, material);
  return material;
}

interface AttachedGizmoIcon {
  sprite: RedGPU.Display.Sprite3D;
  hideWhenSelected: boolean;
}

export class ViewportGizmoIconManager {
  #icons: Map<RedGPU.Display.Mesh, AttachedGizmoIcon> = new Map();

  attachIcon(
    ctx: RedGPU.Context.RedGPUContext,
    hostNode: RedGPU.Display.Mesh,
    hostId: string,
    kind: GizmoIconKind,
    attachClickPicking: (mesh: RedGPU.Display.Mesh, id: string, lockTarget?: object) => void
  ): void {
    const material = getGizmoIconMaterial(ctx, kind);
    if (!material) return;

    const sprite = markEditorInternal(new RedGPU.Display.Sprite3D(ctx, material));
    sprite.name = `EditorGizmoIcon_${kind}`;
    sprite.useBillboard = true;
    sprite.usePixelSize = false;
    sprite.worldSize = 0.55;
    sprite.castShadow = false;
    sprite.receiveShadow = false;
    sprite.ignoreFrustumCulling = true;
    sprite.depthStencilState.depthCompare = 'always';
    sprite.depthStencilState.depthWriteEnabled = false;
    hostNode.addChild(sprite);
    this.#icons.set(hostNode, {
      sprite,
      hideWhenSelected: kind !== GIZMO_ICON_KIND.DIRECTIONAL_LIGHT,
    });
    attachClickPicking(sprite, hostId, hostNode);
  }

  detachIcon(hostNode: object): void {
    this.#icons.delete(hostNode as RedGPU.Display.Mesh);
  }

  syncVisibility(selectedMeshes: Set<object>): void {
    for (const [host, entry] of this.#icons) {
      entry.sprite.visible = entry.hideWhenSelected ? !selectedMeshes.has(host) : true;
    }
  }

  syncScales(
    camX: number,
    camY: number,
    camZ: number,
    fovDeg: number,
    viewportHeightPx: number
  ): void {
    if (this.#icons.size === 0 || viewportHeightPx <= 0) return;
    const safeFov = Number.isFinite(fovDeg) && fovDeg > 1 ? fovDeg : 60;
    const pixelToWorldFactor =
      (2 * Math.tan(safeFov * DEG_TO_HALF_RAD) * GIZMO_ICON_TARGET_PX) / viewportHeightPx;

    for (const [host, entry] of this.#icons) {
      const icon = entry.sprite;
      if (!icon.visible) continue;
      const mat = host.modelMatrix;
      let wx = host.x;
      let wy = host.y;
      let wz = host.z;
      let parentScale = 1;
      if (mat && mat.length >= 16) {
        wx = mat[12];
        wy = mat[13];
        wz = mat[14];
        const sx = Math.hypot(mat[0], mat[1], mat[2]);
        const sy = Math.hypot(mat[4], mat[5], mat[6]);
        const sz = Math.hypot(mat[8], mat[9], mat[10]);
        parentScale = Math.max(sx, sy, sz, 1e-4);
      }
      const dist = Math.hypot(wx - camX, wy - camY, wz - camZ);
      const clampedWorld = Math.max(
        GIZMO_ICON_MIN_WORLD_SIZE,
        Math.min(GIZMO_ICON_MAX_WORLD_SIZE, dist * pixelToWorldFactor)
      );
      const nextWorldSize = clampedWorld / parentScale;
      if (Math.abs(icon.worldSize - nextWorldSize) > 1e-3) {
        icon.worldSize = nextWorldSize;
      }
    }
  }

  clear(): void {
    this.#icons.clear();
  }
}
