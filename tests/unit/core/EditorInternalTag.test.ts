import { describe, expect, it } from 'vitest';
import {
  isEditorInternal,
  markEditorInternal,
  unmarkEditorInternal,
} from '../../../src/editor/core/EditorInternalTag';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';

describe('EditorInternalTag & EditorObjectIdMap', () => {
  it('tags editor helper objects without mutating their enumerable keys', () => {
    const grid = { name: 'EditorGrid' };
    const mesh = { name: 'HeroBox' };

    markEditorInternal(grid);

    expect(isEditorInternal(grid)).toBe(true);
    expect(isEditorInternal(mesh)).toBe(false);
    expect(isEditorInternal(null)).toBe(false);
    expect(Object.keys(grid)).toEqual(['name']);

    unmarkEditorInternal(grid);
    expect(isEditorInternal(grid)).toBe(false);
  });

  it('maintains bidirectional UUID mapping in EditorObjectIdMap', () => {
    const idMap = new EditorObjectIdMap();
    const meshA = { name: 'A' };
    const meshB = { name: 'B' };

    const idA = idMap.register(meshA);
    expect(idMap.register(meshA)).toBe(idA);
    expect(idMap.getId(meshA)).toBe(idA);
    expect(idMap.getObject(idA)).toBe(meshA);

    const idB = idMap.register(meshB, 'custom-b');
    expect(idB).toBe('custom-b');
    expect(idMap.size).toBe(2);

    expect(idMap.unregisterById(idA)).toBe(true);
    expect(idMap.getId(meshA)).toBeNull();
    expect(idMap.getObject(idA)).toBeNull();
    expect(idMap.size).toBe(1);

    idMap.clear();
    expect(idMap.size).toBe(0);
    expect(idMap.getId(meshB)).toBeNull();
  });
});
