import type { Unsubscribe } from './EditorEventBus';

export interface EditableElementLike {
  tagName?: string;
  isContentEditable?: boolean;
}

export interface KeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: EditableElementLike | EventTarget | null;
  preventDefault?: () => void;
}

export interface KeyBinding {
  id: string;
  key: string;
  ctrlOrMeta?: boolean;
  shift?: boolean;
  alt?: boolean;
  allowInInput?: boolean;
  preventDefault?: boolean;
  handler: (event: KeyEventLike) => void;
}

export function isEditableElement(target: EditableElementLike | EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as EditableElementLike;
  if (candidate.isContentEditable === true) return true;
  const tagName = typeof candidate.tagName === 'string' ? candidate.tagName.toUpperCase() : '';
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
}

export function isInsideModalDialog(
  target: EditableElementLike | EventTarget | null | undefined
): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as { closest?: (selector: string) => unknown };
  if (typeof candidate.closest !== 'function') return false;
  return Boolean(candidate.closest('[aria-modal="true"], [role="alertdialog"], [role="dialog"]'));
}

export class KeymapManager {
  #bindings: KeyBinding[] = [];
  #abortController: AbortController | null = null;

  register(binding: KeyBinding): Unsubscribe {
    const normalized: KeyBinding = {
      ...binding,
      key: binding.key.toLowerCase(),
      ctrlOrMeta: binding.ctrlOrMeta ?? false,
      shift: binding.shift ?? false,
      alt: binding.alt ?? false,
      allowInInput: binding.allowInInput ?? false,
      preventDefault: binding.preventDefault ?? true,
    };

    this.#bindings.push(normalized);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const index = this.#bindings.indexOf(normalized);
      if (index !== -1) {
        this.#bindings.splice(index, 1);
      }
    };
  }

  attach(target: EventTarget): void {
    this.detach();
    const controller = new AbortController();
    this.#abortController = controller;
    target.addEventListener(
      'keydown',
      (event) => {
        this.handleKeyDown(event as KeyboardEvent);
      },
      { signal: controller.signal }
    );
  }

  detach(): void {
    if (this.#abortController) {
      this.#abortController.abort();
      this.#abortController = null;
    }
  }

  handleKeyDown(event: KeyEventLike, activeElement?: EditableElementLike | null): boolean {
    const normalizedKey = event.key.toLowerCase();
    const ctrlOrMeta = Boolean(event.ctrlKey || event.metaKey);
    const shift = Boolean(event.shiftKey);
    const alt = Boolean(event.altKey);

    const resolvedActive =
      activeElement !== undefined
        ? activeElement
        : typeof document !== 'undefined'
          ? (document.activeElement as EditableElementLike | null)
          : null;

    if (isInsideModalDialog(event.target) || isInsideModalDialog(resolvedActive)) {
      return false;
    }

    const inEditable = isEditableElement(event.target) || isEditableElement(resolvedActive);

    for (let i = 0; i < this.#bindings.length; i += 1) {
      const binding = this.#bindings[i];
      if (binding.key !== normalizedKey) continue;
      if (Boolean(binding.ctrlOrMeta) !== ctrlOrMeta) continue;
      if (Boolean(binding.shift) !== shift) continue;
      if (Boolean(binding.alt) !== alt) continue;
      if (inEditable && !binding.allowInInput) continue;

      if (binding.preventDefault) {
        event.preventDefault?.();
      }
      binding.handler(event);
      return true;
    }

    return false;
  }

  get bindingCount(): number {
    return this.#bindings.length;
  }

  dispose(): void {
    this.detach();
    this.#bindings.length = 0;
  }
}
