import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../../core/EditorEventBus';
import type { ParticleEmitterSnapshot } from '../../core/ParticleTypes';
import type { CameraSnapshot } from '../../core/RenderDiagnosticsTypes';
import {
  CameraFrustumVisualizer,
  type CameraFrustumTarget,
} from './CameraFrustumVisualizer';
import { DropPlacementMarker } from './DropPlacementMarker';
import { DropTargetHighlighter } from './DropTargetHighlighter';
import { LightVisualizer, type LightVisualizerTarget } from './LightVisualizer';
import { ParticleShapeVisualizer } from './ParticleShapeVisualizer';
import { SelectionHighlighter } from './SelectionHighlighter';
import { SpriteSelectionOutlineFactory } from './SpriteSelectionOutlineFactory';
import type { LightBinding } from '../ViewportEnvSimBridge';
import type { GizmoTargetEntry } from '../gizmo/TransformGizmo';

export interface ViewportOverlayManagerDeps {
  redGPUContext: RedGPU.Context.RedGPUContext;
  scene: RedGPU.Display.Scene;
  eventBus: EditorEventBus;
  getSelectedTargets: () => GizmoTargetEntry[];
  syncGizmoIconVisibility: (selectedSet: Set<object>) => void;
  getParticleEmitterState: (mesh: RedGPU.Display.Mesh) => ParticleEmitterSnapshot | null;
  getCameraState: (mesh: RedGPU.Display.Mesh) => CameraSnapshot | null;
  getLightBinding: (mesh: RedGPU.Display.Mesh) => LightBinding | null;
  collectPinnedLightTargets: (
    out: LightVisualizerTarget[],
    excludeMesh: RedGPU.Display.Mesh | null
  ) => void;
  collectPinnedCameraTargets: (
    out: CameraFrustumTarget[],
    excludeMesh: RedGPU.Display.Mesh | null
  ) => void;
}

export class ViewportOverlayManager {
  #deps: ViewportOverlayManagerDeps;
  #selectionHighlighter: SelectionHighlighter;
  #dropPlacementMarker: DropPlacementMarker;
  #dropTargetHighlighter: DropTargetHighlighter;
  #particleShapeVisualizer: ParticleShapeVisualizer;
  #lightVisualizer: LightVisualizer;
  #cameraFrustumVisualizer: CameraFrustumVisualizer;
  #unsubscribers: Array<() => void> = [];

  #selectedGizmoSet: Set<object> = new Set();
  #activeLightTargets: LightVisualizerTarget[] = [];
  #activeCameraTargets: CameraFrustumTarget[] = [];

  constructor(deps: ViewportOverlayManagerDeps) {
    this.#deps = deps;
    const { redGPUContext, scene, eventBus } = deps;

    const outlineFactory = new SpriteSelectionOutlineFactory(redGPUContext);
    this.#selectionHighlighter = new SelectionHighlighter(
      eventBus,
      () => deps.getSelectedTargets().map((t) => t.mesh),
      {
        scene,
        createSlot: () => outlineFactory.createSlot(),
        disposeFactory: () => outlineFactory.dispose(),
      }
    );
    this.#dropPlacementMarker = new DropPlacementMarker(redGPUContext, scene);
    this.#dropTargetHighlighter = new DropTargetHighlighter(redGPUContext, scene);
    this.#particleShapeVisualizer = new ParticleShapeVisualizer(redGPUContext, scene);
    this.#lightVisualizer = new LightVisualizer(redGPUContext, scene);
    this.#cameraFrustumVisualizer = new CameraFrustumVisualizer(redGPUContext, scene);

    const sync = () => this.#syncSelectionVisualizers();
    this.#unsubscribers.push(
      eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, sync),
      eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, sync),
      eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
        if (
          payload.property === 'particle' ||
          payload.property === 'light' ||
          payload.property === 'camera' ||
          payload.property === 'environment'
        ) {
          this.#syncSelectionVisualizers();
        }
      })
    );
    this.#syncSelectionVisualizers();
  }

  update(): void {
    this.#selectionHighlighter.update();
    this.#dropTargetHighlighter.update();
    this.#particleShapeVisualizer.update();
    this.#lightVisualizer.update();
    this.#cameraFrustumVisualizer.update();
  }

  syncSelectionHighlight(): void {
    this.#selectionHighlighter.sync();
  }

  setDropPlacementPreview(
    point: { x: number; y: number; z: number } | null,
    snapped: boolean = false
  ): void {
    this.#dropTargetHighlighter.clear();
    if (!point) {
      this.#dropPlacementMarker.hide();
      return;
    }
    this.#dropPlacementMarker.show(point.x, point.y, point.z, snapped);
  }

  setDropHoverTargets(meshes: RedGPU.Display.Mesh[]): void {
    this.#dropPlacementMarker.hide();
    if (meshes.length === 0) {
      this.#dropTargetHighlighter.clear();
      return;
    }
    this.#dropTargetHighlighter.setTargets(meshes);
  }

  clearDropPreviews(): void {
    this.#dropPlacementMarker.hide();
    this.#dropTargetHighlighter.clear();
  }

  dispose(): void {
    for (let i = 0; i < this.#unsubscribers.length; i += 1) {
      this.#unsubscribers[i]();
    }
    this.#unsubscribers.length = 0;
    this.#selectedGizmoSet.clear();
    this.#activeLightTargets.length = 0;
    this.#activeCameraTargets.length = 0;

    this.#selectionHighlighter.dispose();
    this.#dropPlacementMarker.dispose();
    this.#dropTargetHighlighter.dispose();
    this.#particleShapeVisualizer.dispose();
    this.#lightVisualizer.dispose();
    this.#cameraFrustumVisualizer.dispose();
  }

  #syncSelectionVisualizers(): void {
    const targets = this.#deps.getSelectedTargets();
    const selectedGizmoSet = this.#selectedGizmoSet;
    const activeLightTargets = this.#activeLightTargets;
    const activeCameraTargets = this.#activeCameraTargets;

    selectedGizmoSet.clear();
    for (let i = 0; i < targets.length; i += 1) {
      selectedGizmoSet.add(targets[i].mesh);
    }
    this.#deps.syncGizmoIconVisibility(selectedGizmoSet);

    let selectedLightMesh: RedGPU.Display.Mesh | null = null;
    let selectedCameraMesh: RedGPU.Display.Mesh | null = null;
    activeLightTargets.length = 0;
    activeCameraTargets.length = 0;

    if (targets.length === 1) {
      const targetMesh = targets[0].mesh;
      const particleState = this.#deps.getParticleEmitterState(targetMesh);
      if (particleState) {
        this.#particleShapeVisualizer.setTarget(targetMesh, particleState);
      } else {
        this.#particleShapeVisualizer.hide();
      }
      const cameraState = this.#deps.getCameraState(targetMesh);
      if (cameraState) {
        selectedCameraMesh = targetMesh;
        activeCameraTargets.push({ mesh: targetMesh, state: cameraState });
      }
      const binding = this.#deps.getLightBinding(targetMesh);
      if (binding) {
        selectedLightMesh = targetMesh;
        activeLightTargets.push({ mesh: targetMesh, binding });
      }
    } else {
      this.#particleShapeVisualizer.hide();
    }

    this.#deps.collectPinnedLightTargets(activeLightTargets, selectedLightMesh);
    this.#lightVisualizer.setTargets(activeLightTargets);

    this.#deps.collectPinnedCameraTargets(activeCameraTargets, selectedCameraMesh);
    this.#cameraFrustumVisualizer.setTargets(activeCameraTargets);
  }
}
