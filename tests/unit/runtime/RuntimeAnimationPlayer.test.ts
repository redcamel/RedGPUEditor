import { describe, expect, it } from 'vitest';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  createDefaultAnimationClip,
  createDefaultKeyframe,
} from '../../../src/editor/core/AnimationTypes';
import {
  RuntimeAnimationPlayer,
  type RuntimeAnimatedTarget,
} from '../../../src/runtime/RuntimeAnimationPlayer';

describe('RuntimeAnimationPlayer (Zero-GC standalone playback)', () => {
  it('evaluates and loops keyframes cleanly on pre-bound runtime targets', () => {
    const mesh: RuntimeAnimatedTarget = {
      x: 0,
      y: 0,
      z: 0,
      rotationY: 0,
      material: { opacity: 1 },
    };
    const nodes = new Map<string, RuntimeAnimatedTarget>([['hero', mesh]]);
    const clip = createDefaultAnimationClip('LoopBounce');
    clip.duration = 2;
    clip.loop = true;
    clip.tracks.push(
      {
        id: 't1',
        nodeId: 'hero',
        property: ANIMATION_PROPERTY.POS_Y,
        enabled: true,
        keyframes: [
          createDefaultKeyframe(0, 0, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
          createDefaultKeyframe(1, 2, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
          createDefaultKeyframe(2, 0, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
        ],
      },
      {
        id: 't2',
        nodeId: 'hero',
        property: ANIMATION_PROPERTY.ROT_Y,
        enabled: true,
        keyframes: [
          createDefaultKeyframe(0, 0, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
          createDefaultKeyframe(2, 360, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
        ],
      }
    );

    const player = new RuntimeAnimationPlayer([clip], nodes, clip.id);
    player.play();
    expect(player.isPlaying).toBe(true);

    // Advance 0.5s in 10 steps of 0.05s
    for (let i = 0; i < 10; i += 1) {
      player.tick(0.05);
    }
    expect(mesh.y).toBeCloseTo(1.0, 3);
    expect(mesh.rotationY).toBeCloseTo(90, 2);

    // Seek to 1.0s peak
    player.seek(1.0);
    expect(mesh.y).toBeCloseTo(2.0, 3);

    // Stop resets to t=0
    player.stop();
    expect(player.isPlaying).toBe(false);
    expect(player.currentTime).toBe(0);
    expect(mesh.y).toBeCloseTo(0, 3);
    player.dispose();
  });

  it('stops automatically at duration when loop is false', () => {
    const mesh: RuntimeAnimatedTarget = { x: 0 };
    const clip = createDefaultAnimationClip('OneShot');
    clip.duration = 0.1;
    clip.loop = false;
    clip.tracks.push({
      id: 't1',
      nodeId: 'n1',
      property: ANIMATION_PROPERTY.POS_X,
      enabled: true,
      keyframes: [
        createDefaultKeyframe(0, 0, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
        createDefaultKeyframe(0.1, 10, { interpolation: ANIMATION_INTERPOLATION.LINEAR }),
      ],
    });

    const player = new RuntimeAnimationPlayer([clip], new Map([['n1', mesh]]));
    player.play();
    player.tick(0.08);
    player.tick(0.08);
    expect(player.isPlaying).toBe(false);
    expect(player.currentTime).toBeCloseTo(0.1, 4);
    expect(mesh.x).toBeCloseTo(10, 3);
  });

  it('syncs DirectionalLight (lux/elevation/azimuth), PointLight (lumen), PBR (roughnessFactor/metallicFactor), and UI2D opacity', () => {
    const dirLight: RuntimeAnimatedTarget = { lux: 1, elevation: 30, azimuth: 0 };
    const pointLight: RuntimeAnimatedTarget = { lumen: 100 };
    const pbrMesh: RuntimeAnimatedTarget = {
      material: { roughnessFactor: 0.5, metallicFactor: 0.0, opacity: 1 },
    };
    const ui2dSprite: RuntimeAnimatedTarget = { material: { opacity: 1 } };

    const clip = createDefaultAnimationClip('FullParitySync');
    clip.duration = 1;
    clip.tracks.push(
      {
        id: 't-lux',
        nodeId: 'sun',
        property: ANIMATION_PROPERTY.LIGHT_INTENSITY,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 80000), createDefaultKeyframe(1, 120000)],
      },
      {
        id: 't-elev',
        nodeId: 'sun',
        property: ANIMATION_PROPERTY.LIGHT_ELEVATION,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 10), createDefaultKeyframe(1, 60)],
      },
      {
        id: 't-az',
        nodeId: 'sun',
        property: ANIMATION_PROPERTY.LIGHT_AZIMUTH,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 0), createDefaultKeyframe(1, 180)],
      },
      {
        id: 't-lumen',
        nodeId: 'lamp',
        property: ANIMATION_PROPERTY.LIGHT_INTENSITY,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 200), createDefaultKeyframe(1, 600)],
      },
      {
        id: 't-rough',
        nodeId: 'matNode',
        property: ANIMATION_PROPERTY.MAT_ROUGHNESS,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 0.2), createDefaultKeyframe(1, 0.8)],
      },
      {
        id: 't-metal',
        nodeId: 'matNode',
        property: ANIMATION_PROPERTY.MAT_METALLIC,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 0.0), createDefaultKeyframe(1, 1.0)],
      },
      {
        id: 't-ui2d',
        nodeId: 'hud',
        property: ANIMATION_PROPERTY.UI2D_OPACITY,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 1.0), createDefaultKeyframe(1, 0.25)],
      }
    );

    const nodes = new Map<string, RuntimeAnimatedTarget>([
      ['sun', dirLight],
      ['lamp', pointLight],
      ['matNode', pbrMesh],
      ['hud', ui2dSprite],
    ]);
    const player = new RuntimeAnimationPlayer([clip], nodes, clip.id);
    player.seek(0.5);
    expect(dirLight.lux).toBeCloseTo(100000, 1);
    expect(dirLight.elevation).toBeCloseTo(35, 1);
    expect(dirLight.azimuth).toBeCloseTo(90, 1);
    expect(pointLight.lumen).toBeCloseTo(400, 1);
    expect(pbrMesh.material?.roughnessFactor).toBeCloseTo(0.5, 2);
    expect(pbrMesh.material?.metallicFactor).toBeCloseTo(0.5, 2);
    expect(ui2dSprite.material?.opacity).toBeCloseTo(0.625, 2);
    player.dispose();
  });

  it('auto-enables material.transparent on opacity fade, syncs UI2D rotationZ, and advances ShaderMaterial uTime', () => {
    const fadeMesh: RuntimeAnimatedTarget = {
      material: { opacity: 1, transparent: false },
    };
    const ui2dNode: RuntimeAnimatedTarget = { rotationZ: 0 };
    let shaderTime = 0;
    const mockShader = {
      getUniform: (name: string) => (name === 'uTime' ? shaderTime : undefined),
      setUniform: (name: string, value: number) => {
        if (name === 'uTime') shaderTime = value;
      },
    };

    const clip = createDefaultAnimationClip('FadeAndRotate');
    clip.duration = 1;
    clip.tracks.push(
      {
        id: 't-op',
        nodeId: 'mesh1',
        property: ANIMATION_PROPERTY.MAT_OPACITY,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 1), createDefaultKeyframe(1, 0.2)],
      },
      {
        id: 't-rot2d',
        nodeId: 'hud1',
        property: ANIMATION_PROPERTY.UI2D_ROT,
        enabled: true,
        keyframes: [createDefaultKeyframe(0, 0), createDefaultKeyframe(1, 90)],
      }
    );

    const player = new RuntimeAnimationPlayer(
      [clip],
      new Map([
        ['mesh1', fadeMesh],
        ['hud1', ui2dNode],
      ]),
      clip.id,
      [mockShader]
    );
    player.seek(0.5);
    expect(fadeMesh.material?.opacity).toBeCloseTo(0.6, 2);
    expect(fadeMesh.material?.transparent).toBe(true);
    expect(ui2dNode.rotationZ).toBeCloseTo(45, 2);

    // uTime advances even when timeline is paused
    player.tick(0.03);
    expect(shaderTime).toBeCloseTo(0.03, 4);
    player.dispose();
  });
});
