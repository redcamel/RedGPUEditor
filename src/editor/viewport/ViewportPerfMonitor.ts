import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../core/EditorEventBus';
import {
  createEmptyPerformanceMetrics,
  type PerformanceMetricsSnapshot,
} from '../core/RenderDiagnosticsTypes';

export class ViewportPerfMonitor {
  #eventBus: EditorEventBus;
  #frameTimeRing: Float32Array = new Float32Array(60);
  #frameRingCursor: number = 0;
  #frameRingCount: number = 0;
  #lastPerfEmitMs: number = 0;
  #fpsAccumFrames: number = 0;
  #fpsAccumMs: number = 0;
  #lastPerformanceMetrics: PerformanceMetricsSnapshot = createEmptyPerformanceMetrics();

  constructor(eventBus: EditorEventBus) {
    this.#eventBus = eventBus;
  }

  getMetrics(): PerformanceMetricsSnapshot {
    return {
      ...this.#lastPerformanceMetrics,
      vramBreakdown: { ...this.#lastPerformanceMetrics.vramBreakdown },
      frameTimeHistory: this.#lastPerformanceMetrics.frameTimeHistory.slice(),
    };
  }

  reset(): void {
    this.#frameRingCursor = 0;
    this.#frameRingCount = 0;
    this.#fpsAccumFrames = 0;
    this.#fpsAccumMs = 0;
    this.#lastPerfEmitMs = 0;
    this.#lastPerformanceMetrics = createEmptyPerformanceMetrics();
  }

  setLastEmitTime(timeMs: number): void {
    this.#lastPerfEmitMs = timeMs;
  }

  recordFrameSample(
    timeMs: number,
    dtMs: number,
    view: RedGPU.Display.View3D | null,
    ctx: RedGPU.Context.RedGPUContext | null
  ): void {
    this.#frameTimeRing[this.#frameRingCursor] = dtMs;
    this.#frameRingCursor = (this.#frameRingCursor + 1) % 60;
    if (this.#frameRingCount < 60) {
      this.#frameRingCount += 1;
    }

    this.#fpsAccumFrames += 1;
    this.#fpsAccumMs += dtMs;

    if (timeMs - this.#lastPerfEmitMs >= 250) {
      this.#collectAndEmitPerformance(timeMs, view, ctx);
    }
  }

  #collectAndEmitPerformance(
    nowMs: number,
    view: RedGPU.Display.View3D | null,
    ctx: RedGPU.Context.RedGPUContext | null
  ): void {
    if (!view || !ctx) return;

    const avgMs =
      this.#fpsAccumFrames > 0 ? this.#fpsAccumMs / this.#fpsAccumFrames : 16.67;
    const fps = avgMs > 0 ? Math.min(240, Math.round(1000 / avgMs)) : 0;

    this.#lastPerfEmitMs = nowMs;
    this.#fpsAccumFrames = 0;
    this.#fpsAccumMs = 0;

    const stateData = view.renderViewStateData;
    const rr = stateData.renderResults;
    const rm = ctx.resourceManager;

    const texturesBytes =
      (rm.managedBitmapTextureState?.videoMemory ?? 0) +
      (rm.managedTextureArrayState?.videoMemory ?? 0);
    const cubeHdrBytes =
      (rm.managedCubeTextureState?.videoMemory ?? 0) +
      (rm.managedHDRTextureState?.videoMemory ?? 0);
    const geometryBytes =
      (rm.managedVertexBufferState?.videoMemory ?? 0) +
      (rm.managedIndexBufferState?.videoMemory ?? 0);
    const buffersBytes =
      (rm.managedUniformBufferState?.videoMemory ?? 0) +
      (rm.managedStorageBufferState?.videoMemory ?? 0);
    const postEffectBytes = view.builtInEffectManager?.videoMemorySize ?? 0;

    const count = this.#frameRingCount;
    const history: number[] = new Array(count);
    const startIdx =
      count === 60 ? this.#frameRingCursor : (this.#frameRingCursor - count + 60) % 60;
    for (let i = 0; i < count; i += 1) {
      history[i] = this.#frameTimeRing[(startIdx + i) % 60];
    }

    const metrics: PerformanceMetricsSnapshot = {
      fps,
      frameTimeMs: Number(avgMs.toFixed(2)),
      cpuRecordingMs: Number((stateData.viewRenderCPURecordingTime ?? 0).toFixed(2)),
      drawCalls: rr?.numDrawCalls ?? 0,
      triangles: Math.round(rr?.numTriangles ?? 0),
      objects: rr?.num3DObjects ?? 0,
      vramTotalBytes:
        texturesBytes + cubeHdrBytes + geometryBytes + buffersBytes + postEffectBytes,
      vramBreakdown: {
        texturesBytes,
        cubeHdrBytes,
        geometryBytes,
        buffersBytes,
        postEffectBytes,
      },
      frameTimeHistory: history,
    };

    this.#lastPerformanceMetrics = metrics;
    this.#eventBus.emit(EDITOR_EVENT.PERFORMANCE_UPDATED, metrics);
  }
}
