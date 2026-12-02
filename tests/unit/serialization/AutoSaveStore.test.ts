import { describe, expect, it } from 'vitest';
import { AutoSaveStore } from '../../../src/editor/serialization/AutoSaveStore';

describe('AutoSaveStore', () => {
  it('saves, loads, and clears the latest scene snapshot', async () => {
    const store = new AutoSaveStore();

    expect(await store.load()).toBeNull();

    const sampleJson = JSON.stringify({ schemaVersion: '1.0.0', sceneId: 'test', nodes: [] });
    const saved = await store.save(sampleJson);
    expect(saved.sceneJson).toBe(sampleJson);
    expect(typeof saved.savedAt).toBe('number');

    const loaded = await store.load();
    expect(loaded).not.toBeNull();
    expect(loaded?.sceneJson).toBe(sampleJson);
    expect(loaded?.savedAt).toBe(saved.savedAt);

    await store.clear();
    expect(await store.load()).toBeNull();
  });
});
