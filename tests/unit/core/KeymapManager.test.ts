import { describe, expect, it, vi } from 'vitest';
import { registerDefaultKeymaps } from '../../../src/editor/controllers/registerDefaultKeymaps';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';
import { EditorState } from '../../../src/editor/core/EditorState';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import {
  KeymapManager,
  isEditableElement,
  isInsideModalDialog,
} from '../../../src/editor/core/KeymapManager';
import type { ViewportBridge } from '../../../src/editor/viewport/ViewportBridge';

describe('KeymapManager', () => {
  it('blocks editor shortcuts when focus is inside input, textarea, select, or contenteditable', () => {
    const keymap = new KeymapManager();
    const onDelete = vi.fn();
    const onTranslate = vi.fn();

    keymap.register({ id: 'delete', key: 'Delete', handler: onDelete });
    keymap.register({ id: 'translate', key: 'w', handler: onTranslate });

    expect(isEditableElement({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableElement({ tagName: 'textarea' })).toBe(true);
    expect(isEditableElement({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableElement({ tagName: 'CANVAS' })).toBe(false);

    expect(keymap.handleKeyDown({ key: 'Delete', target: { tagName: 'INPUT' } }, null)).toBe(false);
    expect(keymap.handleKeyDown({ key: 'w', target: { tagName: 'TEXTAREA' } }, null)).toBe(false);
    expect(
      keymap.handleKeyDown({ key: 'w', target: { tagName: 'DIV', isContentEditable: true } }, null)
    ).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
    expect(onTranslate).not.toHaveBeenCalled();

    expect(keymap.handleKeyDown({ key: 'Delete', target: { tagName: 'CANVAS' } }, null)).toBe(true);
    expect(keymap.handleKeyDown({ key: 'W', target: { tagName: 'CANVAS' } }, null)).toBe(true);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onTranslate).toHaveBeenCalledTimes(1);
  });

  it('matches Ctrl/Meta shortcuts and supports unsubscribe & dispose', () => {
    const keymap = new KeymapManager();
    const onUndo = vi.fn();
    const preventDefault = vi.fn();

    const unsub = keymap.register({
      id: 'undo',
      key: 'z',
      ctrlOrMeta: true,
      handler: onUndo,
    });

    expect(
      keymap.handleKeyDown({ key: 'z', ctrlKey: true, preventDefault, target: { tagName: 'BODY' } }, null)
    ).toBe(true);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    expect(
      keymap.handleKeyDown({ key: 'z', ctrlKey: true, shiftKey: true, target: { tagName: 'BODY' } }, null)
    ).toBe(false);

    unsub();
    expect(keymap.bindingCount).toBe(0);
    expect(keymap.handleKeyDown({ key: 'z', ctrlKey: true, target: { tagName: 'BODY' } }, null)).toBe(false);

    keymap.dispose();
    expect(keymap.bindingCount).toBe(0);
  });

  it('blocks all global shortcuts while focus is inside an open modal dialog', () => {
    const keymap = new KeymapManager();
    const onDelete = vi.fn();
    const onUndo = vi.fn();

    keymap.register({ id: 'delete', key: 'Delete', handler: onDelete });
    keymap.register({ id: 'undo', key: 'z', ctrlOrMeta: true, allowInInput: true, handler: onUndo });

    const modalButton = {
      tagName: 'BUTTON',
      closest: (selector: string) =>
        selector.includes('alertdialog') ? { role: 'alertdialog' } : null,
    };
    const regularButton = {
      tagName: 'BUTTON',
      closest: () => null,
    };

    expect(isInsideModalDialog(modalButton)).toBe(true);
    expect(isInsideModalDialog(regularButton)).toBe(false);

    expect(keymap.handleKeyDown({ key: 'Delete', target: modalButton }, modalButton)).toBe(false);
    expect(
      keymap.handleKeyDown({ key: 'z', ctrlKey: true, target: modalButton }, modalButton)
    ).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
    expect(onUndo).not.toHaveBeenCalled();

    expect(keymap.handleKeyDown({ key: 'Delete', target: regularButton }, regularButton)).toBe(
      true
    );
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('registers Ctrl+Y redo, Backspace delete, and Escape clearSelection safely', () => {
    const eventBus = new EditorEventBus();
    const keymap = new KeymapManager();
    const history = new HistoryManager(eventBus);
    const state = new EditorState(eventBus);
    const idMap = new EditorObjectIdMap();
    const redoSpy = vi.spyOn(history, 'redo');
    const onRemoveSelected = vi.fn();

    registerDefaultKeymaps({
      keymap,
      history,
      state,
      idMap,
      viewport: {
        controller: { isFlying: false },
        isGltfInternalSubmesh: () => false,
      } as unknown as ViewportBridge,
      eventBus,
      isEffectivelyLocked: () => false,
      onDuplicateSelected: vi.fn(),
      onGroupSelected: vi.fn(),
      onOpenScene: vi.fn(),
      onSaveScene: vi.fn(),
      onSaveSceneAs: vi.fn(),
      onRemoveSelected,
      onFocusSelected: vi.fn(),
    });

    // Ctrl+Y triggers redo outside input and is blocked inside input
    const ctrlYPrevent = vi.fn();
    expect(
      keymap.handleKeyDown(
        { key: 'y', ctrlKey: true, preventDefault: ctrlYPrevent, target: { tagName: 'CANVAS' } },
        null
      )
    ).toBe(true);
    expect(redoSpy).toHaveBeenCalledTimes(1);
    expect(ctrlYPrevent).toHaveBeenCalledTimes(1);
    expect(
      keymap.handleKeyDown({ key: 'y', ctrlKey: true, target: { tagName: 'INPUT' } }, null)
    ).toBe(false);
    expect(redoSpy).toHaveBeenCalledTimes(1);

    // Backspace triggers delete outside input and is blocked inside input / contenteditable
    expect(keymap.handleKeyDown({ key: 'Backspace', target: { tagName: 'INPUT' } }, null)).toBe(
      false
    );
    expect(
      keymap.handleKeyDown(
        { key: 'Backspace', target: { tagName: 'DIV', isContentEditable: true } },
        null
      )
    ).toBe(false);
    expect(onRemoveSelected).not.toHaveBeenCalled();

    expect(keymap.handleKeyDown({ key: 'Backspace', target: { tagName: 'CANVAS' } }, null)).toBe(
      true
    );
    expect(onRemoveSelected).toHaveBeenCalledTimes(1);

    // Escape clears selection without calling preventDefault, and is blocked inside modal dialog
    state.setSelection(['node-1']);
    const modalEl = {
      tagName: 'DIV',
      closest: (selector: string) => (selector.includes('dialog') ? { role: 'dialog' } : null),
    };
    expect(keymap.handleKeyDown({ key: 'Escape', target: modalEl }, modalEl)).toBe(false);
    expect(state.selectedIds).toEqual(['node-1']);

    const escPrevent = vi.fn();
    expect(
      keymap.handleKeyDown(
        { key: 'Escape', preventDefault: escPrevent, target: { tagName: 'CANVAS' } },
        null
      )
    ).toBe(true);
    expect(state.selectedIds).toEqual([]);
    expect(escPrevent).not.toHaveBeenCalled();
  });

  it('registers X/G/H/? shortcuts safely', () => {
    const eventBus = new EditorEventBus();
    const keymap = new KeymapManager();
    const history = new HistoryManager(eventBus);
    const state = new EditorState(eventBus);
    const idMap = new EditorObjectIdMap();
    const onToggleVisibility = vi.fn();
    let shortcutsOpened = 0;

    eventBus.on('shortcutsDialogRequested', () => {
      shortcutsOpened += 1;
    });

    registerDefaultKeymaps({
      keymap,
      history,
      state,
      idMap,
      viewport: {
        controller: { isFlying: false },
        isGltfInternalSubmesh: () => false,
      } as unknown as ViewportBridge,
      eventBus,
      isEffectivelyLocked: () => false,
      onDuplicateSelected: vi.fn(),
      onGroupSelected: vi.fn(),
      onOpenScene: vi.fn(),
      onSaveScene: vi.fn(),
      onSaveSceneAs: vi.fn(),
      onRemoveSelected: vi.fn(),
      onFocusSelected: vi.fn(),
      onToggleVisibility,
    });

    expect(state.transformSpace).toBe('world');
    expect(keymap.handleKeyDown({ key: 'x', target: { tagName: 'CANVAS' } }, null)).toBe(true);
    expect(state.transformSpace).toBe('local');

    expect(state.snapEnabled).toBe(false);
    expect(keymap.handleKeyDown({ key: 'g', target: { tagName: 'CANVAS' } }, null)).toBe(true);
    expect(state.snapEnabled).toBe(true);

    expect(keymap.handleKeyDown({ key: 'h', target: { tagName: 'CANVAS' } }, null)).toBe(true);
    expect(onToggleVisibility).toHaveBeenCalledTimes(1);

    expect(
      keymap.handleKeyDown({ key: '?', shiftKey: true, target: { tagName: 'CANVAS' } }, null)
    ).toBe(true);
    expect(shortcutsOpened).toBe(1);
  });
});
