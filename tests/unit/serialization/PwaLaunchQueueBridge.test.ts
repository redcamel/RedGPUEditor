import { describe, expect, it, vi } from 'vitest';
import type { LocalFileHandleLike } from '../../../src/editor/serialization/LocalSceneFileBridge';
import {
  attachPwaLaunchQueue,
  type LaunchParamsLike,
} from '../../../src/editor/serialization/PwaLaunchQueueBridge';

describe('PwaLaunchQueueBridge', () => {
  it('returns false when launchQueue is unsupported', () => {
    expect(attachPwaLaunchQueue(() => {}, null)).toBe(false);
    expect(attachPwaLaunchQueue(() => {}, {})).toBe(false);
  });

  it('forwards the first valid LocalFileHandleLike from launchQueue consumer', () => {
    let consumer: ((params: LaunchParamsLike) => void) | null = null;
    const onLaunch = vi.fn();

    const attached = attachPwaLaunchQueue(onLaunch, {
      launchQueue: {
        setConsumer: (fn) => {
          consumer = fn;
        },
      },
    });

    expect(attached).toBe(true);
    expect(consumer).not.toBeNull();

    const mockHandle: LocalFileHandleLike = {
      name: 'Demo.redgpu',
      getFile: async () => ({ text: async () => '{}' }),
      createWritable: async () => ({ write: async () => {}, close: async () => {} }),
    };

    const invoke = consumer as unknown as (params: LaunchParamsLike) => void;
    invoke({ files: [] });
    expect(onLaunch).not.toHaveBeenCalled();

    invoke({ files: [{ invalid: true }, mockHandle] });
    expect(onLaunch).toHaveBeenCalledTimes(1);
    expect(onLaunch).toHaveBeenCalledWith(mockHandle);
  });
});
