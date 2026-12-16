import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight, PanelBottom, PanelRight } from 'lucide-react';
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import styles from './ShaderEditorPanel.module.css';

interface BuiltinRefItem {
  label: string;
  expr: string;
  wgslType: string;
  desc: string;
}

interface BuiltinRefGroup {
  id: string;
  title: string;
  prefix: string;
  defaultOpen: boolean;
  items: BuiltinRefItem[];
}

const SHADER_BUILTIN_GROUPS: BuiltinRefGroup[] = [
  {
    id: 'inputData',
    title: 'InputData',
    prefix: 'inputData.*',
    defaultOpen: true,
    items: [
      { label: '.uv', expr: 'inputData.uv', wgslType: 'vec2<f32>', desc: 'Interpolated UV coordinates (0..1)' },
      { label: '.vertexNormal', expr: 'inputData.vertexNormal', wgslType: 'vec3<f32>', desc: 'World-space surface normal' },
      { label: '.vertexPosition', expr: 'inputData.vertexPosition', wgslType: 'vec3<f32>', desc: 'World-space vertex position' },
      { label: '.position', expr: 'inputData.position', wgslType: 'vec4<f32>', desc: 'Screen-space fragCoord (@builtin(position))' },
      { label: '.combinedOpacity', expr: 'inputData.combinedOpacity', wgslType: 'f32', desc: 'Inherited hierarchy opacity (0..1)' },
      { label: '.currentClipPos', expr: 'inputData.currentClipPos', wgslType: 'vec4<f32>', desc: 'Current frame clip-space position' },
    ],
  },
  {
    id: 'timeViewport',
    title: 'Time & Viewport',
    prefix: 'systemUniforms.*',
    defaultOpen: true,
    items: [
      { label: 'time.time', expr: 'systemUniforms.time.time', wgslType: 'f32', desc: 'Engine elapsed time (seconds)' },
      { label: 'time.deltaTime', expr: 'systemUniforms.time.deltaTime', wgslType: 'f32', desc: 'Frame delta time (seconds)' },
      { label: 'time.sinTime', expr: 'systemUniforms.time.sinTime', wgslType: 'f32', desc: 'Precomputed sin(time)' },
      { label: 'time.frameIndex', expr: 'systemUniforms.time.frameIndex', wgslType: 'u32', desc: 'Monotonic frame counter' },
      { label: 'resolution', expr: 'systemUniforms.resolution', wgslType: 'vec2<f32>', desc: 'Active viewport pixel resolution' },
      { label: 'preExposure', expr: 'systemUniforms.preExposure', wgslType: 'f32', desc: 'Camera pre-exposure multiplier' },
      { label: 'iblIntensity', expr: 'systemUniforms.iblIntensity', wgslType: 'f32', desc: 'Active IBL intensity' },
    ],
  },
  {
    id: 'directionalLight',
    title: 'DirectionalLight',
    prefix: 'directionalLights[0].*',
    defaultOpen: true,
    items: [
      { label: 'directionalLightCount', expr: 'systemUniforms.directionalLightCount', wgslType: 'u32', desc: 'Active directional light count (0..3)' },
      { label: '.direction', expr: 'systemUniforms.directionalLights[0].direction', wgslType: 'vec3<f32>', desc: 'Primary directional light direction vector' },
      { label: '.color', expr: 'systemUniforms.directionalLights[0].color', wgslType: 'vec3<f32>', desc: 'Primary directional light RGB color' },
      { label: '.intensity', expr: 'systemUniforms.directionalLights[0].intensity', wgslType: 'f32', desc: 'Primary directional light intensity' },
    ],
  },
  {
    id: 'ambientLight',
    title: 'AmbientLight',
    prefix: 'ambientLight.*',
    defaultOpen: true,
    items: [
      { label: '.color', expr: 'systemUniforms.ambientLight.color', wgslType: 'vec3<f32>', desc: 'Scene ambient light RGB color' },
      { label: '.intensity', expr: 'systemUniforms.ambientLight.intensity', wgslType: 'f32', desc: 'Scene ambient light intensity' },
    ],
  },
  {
    id: 'wind',
    title: 'Wind',
    prefix: 'wind.*',
    defaultOpen: true,
    items: [
      { label: '.direction', expr: 'systemUniforms.wind.direction', wgslType: 'vec3<f32>', desc: 'Normalized global wind direction (Y=0)' },
      { label: '.speed', expr: 'systemUniforms.wind.speed', wgslType: 'f32', desc: 'Wind flow speed multiplier' },
      { label: '.strength', expr: 'systemUniforms.wind.strength', wgslType: 'f32', desc: 'Wind force / intensity' },
      { label: '.enabled', expr: 'systemUniforms.wind.enabled', wgslType: 'u32', desc: 'Wind active flag (1 = ON, 0 = OFF)' },
    ],
  },
  {
    id: 'camera',
    title: 'Camera',
    prefix: 'camera.*',
    defaultOpen: false,
    items: [
      { label: '.cameraPosition', expr: 'systemUniforms.camera.cameraPosition', wgslType: 'vec3<f32>', desc: 'Active camera world position' },
      { label: '.viewMatrix', expr: 'systemUniforms.camera.viewMatrix', wgslType: 'mat4x4<f32>', desc: 'Camera view matrix' },
      { label: '.inverseViewMatrix', expr: 'systemUniforms.camera.inverseViewMatrix', wgslType: 'mat4x4<f32>', desc: 'Camera inverse view matrix' },
      { label: '.nearClipping', expr: 'systemUniforms.camera.nearClipping', wgslType: 'f32', desc: 'Camera near clip plane' },
      { label: '.farClipping', expr: 'systemUniforms.camera.farClipping', wgslType: 'f32', desc: 'Camera far clip plane' },
      { label: '.fieldOfView', expr: 'systemUniforms.camera.fieldOfView', wgslType: 'f32', desc: 'Camera vertical FOV' },
      { label: '.ev100', expr: 'systemUniforms.camera.ev100', wgslType: 'f32', desc: 'Physical camera EV100 exposure value' },
      { label: '.aperture', expr: 'systemUniforms.camera.aperture', wgslType: 'f32', desc: 'Physical camera aperture (f-stop)' },
      { label: '.shutterSpeed', expr: 'systemUniforms.camera.shutterSpeed', wgslType: 'f32', desc: 'Physical camera shutter speed (seconds)' },
      { label: '.iso', expr: 'systemUniforms.camera.iso', wgslType: 'f32', desc: 'Physical camera ISO sensitivity' },
    ],
  },
  {
    id: 'projection',
    title: 'Projection',
    prefix: 'projection.*',
    defaultOpen: false,
    items: [
      { label: '.projectionMatrix', expr: 'systemUniforms.projection.projectionMatrix', wgslType: 'mat4x4<f32>', desc: 'Jittered projection matrix' },
      { label: '.projectionViewMatrix', expr: 'systemUniforms.projection.projectionViewMatrix', wgslType: 'mat4x4<f32>', desc: 'Combined Projection * View matrix' },
      { label: '.inverseProjectionMatrix', expr: 'systemUniforms.projection.inverseProjectionMatrix', wgslType: 'mat4x4<f32>', desc: 'Inverse projection matrix' },
      { label: '.inverseProjectionViewMatrix', expr: 'systemUniforms.projection.inverseProjectionViewMatrix', wgslType: 'mat4x4<f32>', desc: 'Inverse Projection * View matrix' },
      { label: '.noneJitterProjectionViewMatrix', expr: 'systemUniforms.projection.noneJitterProjectionViewMatrix', wgslType: 'mat4x4<f32>', desc: 'Non-jittered Projection * View matrix' },
    ],
  },
  {
    id: 'atmosphereShadow',
    title: 'SkyAtmosphere & Shadow',
    prefix: 'skyAtmosphere / shadow',
    defaultOpen: false,
    items: [
      { label: 'sky.sunDirection', expr: 'systemUniforms.skyAtmosphere.sunDirection', wgslType: 'vec3<f32>', desc: 'Atmosphere sun direction vector' },
      { label: 'sky.sunIntensity', expr: 'systemUniforms.skyAtmosphere.sunIntensity', wgslType: 'f32', desc: 'Atmosphere sun intensity' },
      { label: 'sky.cameraHeight', expr: 'systemUniforms.skyAtmosphere.cameraHeight', wgslType: 'f32', desc: 'Camera altitude above ground' },
      { label: 'sky.cloudTime', expr: 'systemUniforms.skyAtmosphere.cloudTime', wgslType: 'f32', desc: 'Cloud animation elapsed time' },
      { label: 'sky.cloudCoverage', expr: 'systemUniforms.skyAtmosphere.cloudCoverage', wgslType: 'f32', desc: 'Cloud coverage (0..1)' },
      { label: 'sky.cloudDensity', expr: 'systemUniforms.skyAtmosphere.cloudDensity', wgslType: 'f32', desc: 'Cloud density multiplier' },
      { label: 'sky.cloudHeight', expr: 'systemUniforms.skyAtmosphere.cloudHeight', wgslType: 'f32', desc: 'Cloud layer height' },
      { label: 'shadow.strength', expr: 'systemUniforms.shadow.directionalShadowStrength', wgslType: 'f32', desc: 'Directional shadow opacity strength' },
      { label: 'shadow.bias', expr: 'systemUniforms.shadow.directionalShadowBias', wgslType: 'f32', desc: 'Directional shadow depth bias' },
      { label: 'shadow.cascadeCount', expr: 'systemUniforms.shadow.cascadeCount', wgslType: 'u32', desc: 'Active CSM cascade count' },
    ],
  },
];

function createInitialOpenGroups(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (let i = 0; i < SHADER_BUILTIN_GROUPS.length; i += 1) {
    map[SHADER_BUILTIN_GROUPS[i].id] = SHADER_BUILTIN_GROUPS[i].defaultOpen;
  }
  return map;
}

export interface ShaderBuiltinsReferenceProps {
  placement?: 'side' | 'bottom';
  bottomHeight?: number;
  onStartResizeBottom?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onMoveResizeBottom?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onEndResizeBottom?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onResetBottomHeight?: () => void;
  onTogglePlacement?: () => void;
  onInsertSnippet: (expr: string) => void;
}

export function ShaderBuiltinsReference({
  placement = 'side',
  bottomHeight = 210,
  onStartResizeBottom,
  onMoveResizeBottom,
  onEndResizeBottom,
  onResetBottomHeight,
  onTogglePlacement,
  onInsertSnippet,
}: ShaderBuiltinsReferenceProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(createInitialOpenGroups);
  const isBottom = placement === 'bottom';

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className={isBottom ? styles.builtinsWrapBottom : styles.builtinsWrap}
      data-testid="shader-builtins-reference"
    >
      {isBottom && isOpen && onStartResizeBottom ? (
        <div
          className={styles.hResizer}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize Inputs & System Uniforms height"
          data-testid="shader-builtins-resizer"
          onPointerDown={onStartResizeBottom}
          onPointerMove={onMoveResizeBottom}
          onPointerUp={onEndResizeBottom}
          onPointerCancel={onEndResizeBottom}
          onDoubleClick={onResetBottomHeight}
        />
      ) : null}
      <div className={styles.builtinsHeaderRow}>
        <button
          type="button"
          className={styles.builtinsHeader}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>Inputs &amp; System Uniforms</span>
        </button>
        {onTogglePlacement ? (
          <EditorTooltip content={isBottom ? 'Dock to Right Sidebar' : 'Expand to Bottom Full Width'}>
            <button
              type="button"
              className={styles.builtinsDockBtn}
              data-testid="shader-builtins-dock-toggle"
              aria-label={isBottom ? 'Dock to Right Sidebar' : 'Expand to Bottom Full Width'}
              onClick={onTogglePlacement}
            >
              {isBottom ? <PanelRight size={ICON_SIZE.SM} /> : <PanelBottom size={ICON_SIZE.SM} />}
            </button>
          </EditorTooltip>
        ) : null}
      </div>

      {isOpen ? (
        <div
          className={isBottom ? styles.builtinsScrollBottom : undefined}
          style={isBottom ? { height: bottomHeight } : undefined}
        >
          <div className={isBottom ? styles.builtinsBodyBottom : styles.builtinsBody}>
            {SHADER_BUILTIN_GROUPS.map((group) => {
              const groupOpen = Boolean(openGroups[group.id]);
              return (
                <div
                  key={group.id}
                  className={isBottom ? styles.builtinGroupBottom : styles.builtinGroup}
                >
                  <button
                    type="button"
                    className={styles.builtinGroupHeader}
                    aria-expanded={groupOpen}
                    onClick={() => toggleGroup(group.id)}
                  >
                    {groupOpen ? <ChevronDown size={ICON_SIZE.XS} /> : <ChevronRight size={ICON_SIZE.XS} />}
                    <span>{group.title}</span>
                    <span className={styles.builtinGroupPrefix}>{group.prefix}</span>
                  </button>
                  {groupOpen ? (
                    <div className={styles.builtinGroupItems}>
                      {group.items.map((item) => (
                        <EditorTooltip
                          key={item.expr}
                          content={`${item.expr} — ${item.desc} (Click to insert)`}
                        >
                          <button
                            type="button"
                            className={styles.builtinItem}
                            onClick={() => onInsertSnippet(item.expr)}
                          >
                            <span className={styles.builtinExpr}>{item.label}</span>
                            <span className={styles.builtinType}>{item.wgslType}</span>
                          </button>
                        </EditorTooltip>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
