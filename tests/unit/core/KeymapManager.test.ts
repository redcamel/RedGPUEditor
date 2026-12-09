import { describe, expect, it, vi } from 'vitest';
import {
  KeymapManager,
  isEditableElement,
  isInsideModalDialog,
} from '../../../src/editor/core/KeymapManager';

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
});
