import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';

describe('Panel EventBus lifecycle leak guard', () => {
  it('leaves 0 residual listeners after 10 mount/unmount cycles', () => {
    const bus = new EditorEventBus();

    for (let cycle = 0; cycle < 10; cycle += 1) {
      const unsubSelection = bus.on(EDITOR_EVENT.SELECTION_CHANGED, () => {});
      const unsubHierarchy = bus.on(EDITOR_EVENT.HIERARCHY_CHANGED, () => {});
      const unsubProperty = bus.on(EDITOR_EVENT.PROPERTY_CHANGED, () => {});

      expect(bus.getListenerCount()).toBe(3);

      unsubSelection();
      unsubHierarchy();
      unsubProperty();

      expect(bus.getListenerCount()).toBe(0);
    }
  });
});
