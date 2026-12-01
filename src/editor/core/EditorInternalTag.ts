const editorInternalObjects = new WeakSet<object>();

export function markEditorInternal<T extends object>(target: T): T {
  editorInternalObjects.add(target);
  return target;
}

export function unmarkEditorInternal(target: object): void {
  editorInternalObjects.delete(target);
}

export function isEditorInternal(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  return editorInternalObjects.has(target);
}
