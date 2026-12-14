import { describe, expect, it } from 'vitest';
import { AutoSaveStore } from '../../../src/editor/serialization/AutoSaveStore';

describe('AutoSaveStore recent files', () => {
  it('deduplicates by name, caps at 8 entries, and supports remove & clear', async () => {
    const store = new AutoSaveStore();

    for (let i = 1; i <= 10; i += 1) {
      await store.saveRecentFile(`Scene_${i}.redgpu`, { kind: 'file', name: `Scene_${i}.redgpu` });
    }

    const list = await store.loadRecentFiles();
    expect(list.length).toBe(8);
    expect(list[0].name).toBe('Scene_10.redgpu');
    expect(list[7].name).toBe('Scene_3.redgpu');

    // Re-saving an existing file moves it to the front without duplicating
    const reordered = await store.saveRecentFile('Scene_5.redgpu', {
      kind: 'file',
      name: 'Scene_5.redgpu',
    });
    expect(reordered.length).toBe(8);
    expect(reordered[0].name).toBe('Scene_5.redgpu');
    expect(reordered.filter((e) => e.name === 'Scene_5.redgpu').length).toBe(1);

    const afterRemove = await store.removeRecentFile('Scene_5.redgpu');
    expect(afterRemove.length).toBe(7);
    expect(afterRemove.some((e) => e.name === 'Scene_5.redgpu')).toBe(false);

    await store.clearRecentFiles();
    expect(await store.loadRecentFiles()).toEqual([]);
  });
});
