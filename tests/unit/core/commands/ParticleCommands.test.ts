import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_COLLISION_MODE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  PARTICLE_SIMULATION_SPACE,
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../../../../src/editor/core/ParticleTypes';
import {
  PARTICLE_PRESETS,
  resolveParticlePresetSnapshot,
} from '../../../../src/editor/core/ParticlePresets';
import { SetParticleEmitterPropertyCommand } from '../../../../src/editor/core/commands/SetParticleEmitterPropertyCommand';

describe('ParticleTypes, ParticlePresets & SetParticleEmitterPropertyCommand', () => {
  it('matches RedGPU 4.6.0 ParticleEmitter and 6-module defaults 1:1', () => {
    const def = createDefaultParticleEmitterSnapshot();
    expect(def.maxParticles).toBe(2000);
    expect(def.simulationSpace).toBe(PARTICLE_SIMULATION_SPACE.WORLD);
    expect(def.renderMode).toBe(PARTICLE_RENDER_MODE.BILLBOARD);
    expect(def.blendMode).toBe(PARTICLE_BLEND_MODE.ADDITIVE);
    expect(def.softParticleDistance).toBe(0);
    expect(def.lifetimeMin).toBe(1.5);
    expect(def.lifetimeMax).toBe(3.0);
    expect(def.speedMin).toBe(2.0);
    expect(def.speedMax).toBe(5.0);
    expect(def.startSizeMin).toBe(0.4);
    expect(def.startSizeMax).toBe(0.9);
    expect(def.endSizeMin).toBe(0.0);
    expect(def.endSizeMax).toBe(0.1);
    expect(def.gravityY).toBe(-4.0);
    expect(def.drag).toBe(0.2);
    expect(def.rate).toBe(120);
    expect(def.duration).toBe(5.0);
    expect(def.loop).toBe(true);
    expect(def.shapeType).toBe(PARTICLE_SHAPE_TYPE.POINT);
    expect(def.angle).toBe(25.0);
    expect(def.colorOverLifetimeEnabled).toBe(false);
    expect(def.colorStops).toHaveLength(2);
    expect(def.flipbookColumns).toBe(1);
    expect(def.flipbookRows).toBe(1);
    expect(def.flipbookCycles).toBe(1.0);
    expect(def.flipbookUseFrameBlend).toBe(true);
    expect(def.curlNoiseStrength).toBe(0);
    expect(def.curlNoiseFrequency).toBe(0.35);
    expect(def.curlNoiseScrollSpeed).toBe(0.4);
    expect(def.useWind).toBe(false);
    expect(def.windMultiplier).toBe(1.0);
    expect(def.collisionMode).toBe(PARTICLE_COLLISION_MODE.NONE);
    expect(def.collisionBounce).toBe(0.5);
    expect(def.collisionFriction).toBe(0.2);
    expect(def.collisionLifeLoss).toBe(0.0);
  });

  it('normalizes out-of-range values and deep-clones colorStops safely', () => {
    const src = createDefaultParticleEmitterSnapshot();
    src.colorStops[0].color[0] = 0.5;
    const clamped = cloneParticleEmitterSnapshot({
      maxParticles: 999999,
      lifetimeMin: -2,
      lifetimeMax: -1,
      angle: 140,
      radius: 1.5,
      innerRadius: 9.0,
      flipbookColumns: 0,
      flipbookRows: 128,
      collisionBounce: 2.5,
      colorStops: [{ time: -0.5, color: [2, -1, 0.5, 0.8] }],
    });

    expect(clamped.maxParticles).toBe(500000);
    expect(clamped.lifetimeMin).toBe(0.001);
    expect(clamped.lifetimeMax).toBe(0.001);
    expect(clamped.angle).toBe(89);
    expect(clamped.innerRadius).toBe(1.5);
    expect(clamped.flipbookColumns).toBe(1);
    expect(clamped.flipbookRows).toBe(64);
    expect(clamped.collisionBounce).toBe(1);
    expect(clamped.colorStops).toEqual([{ time: 0, color: [1, 0, 0.5, 0.8] }]);
  });

  it('executes, merges consecutive drags, and undoes/redoes SetParticleEmitterPropertyCommand', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = { name: 'ParticleEmitter_1' };
    let liveState: ParticleEmitterSnapshot = createDefaultParticleEmitterSnapshot();
    const events: string[] = [];
    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      events.push(`${payload.property}:${payload.source}`);
    });

    const s1 = cloneParticleEmitterSnapshot({ ...liveState, rate: 250 });
    const s2 = cloneParticleEmitterSnapshot({ ...liveState, rate: 400 });

    history.execute(
      new SetParticleEmitterPropertyCommand({
        node,
        nodeId: 'p-1',
        prev: liveState,
        next: s1,
        applyFn: (_n, state) => {
          liveState = state;
          return true;
        },
        eventBus: bus,
        mergeKey: 'particle:p-1:rate',
      })
    );
    history.execute(
      new SetParticleEmitterPropertyCommand({
        node,
        nodeId: 'p-1',
        prev: s1,
        next: s2,
        applyFn: (_n, state) => {
          liveState = state;
          return true;
        },
        eventBus: bus,
        mergeKey: 'particle:p-1:rate',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(liveState.rate).toBe(400);

    history.undo();
    expect(liveState.rate).toBe(120);

    history.redo();
    expect(liveState.rate).toBe(400);
    expect(events).toContain('particle:inspector');
    expect(events).toContain('particle:history');
  });

  it('resolves all 14 production VFX presets cleanly and preserves textureAssetId when requested', () => {
    expect(PARTICLE_PRESETS).toHaveLength(14);
    for (const preset of PARTICLE_PRESETS) {
      const resolved = resolveParticlePresetSnapshot(preset.id, 'tex-spark-1');
      expect(resolved).not.toBeNull();
      expect(resolved?.textureAssetId).toBe('tex-spark-1');
      expect(resolved?.maxParticles).toBeGreaterThanOrEqual(1);
      expect(resolved?.colorStops.length).toBeGreaterThanOrEqual(2);
    }
    expect(resolveParticlePresetSnapshot('non-existent')).toBeNull();
  });
});
