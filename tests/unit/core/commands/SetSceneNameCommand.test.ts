import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../../src/editor/core/EditorState';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { SetSceneNameCommand } from '../../../../src/editor/core/commands/SetSceneNameCommand';

describe('SetSceneNameCommand', () => {
  it('supports execute, undo, and redo while emitting SCENE_NAME_CHANGED', () => {
    const eventBus = new EditorEventBus();
    const state = new EditorState(eventBus);
    const history = new HistoryManager(eventBus);
    const emitted: string[] = [];

    eventBus.on('sceneNameChanged', ({ sceneName }) => {
      emitted.push(sceneName);
    });

    const initialName = state.sceneName;
    history.execute(new SetSceneNameCommand(state, initialName, 'Showroom V2'));
    expect(state.sceneName).toBe('Showroom V2');
    expect(history.canUndo).toBe(true);

    history.undo();
    expect(state.sceneName).toBe(initialName);
    expect(history.canRedo).toBe(true);

    history.redo();
    expect(state.sceneName).toBe('Showroom V2');
    expect(emitted).toEqual(['Showroom V2', initialName, 'Showroom V2']);
  });
});
