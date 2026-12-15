import { EDITOR_EVENT, EditorEventBus } from './EditorEventBus';
import type { EditorCommand } from './commands/EditorCommand';

export interface HistoryManagerOptions {
  maxDepth?: number;
  mergeWindowMs?: number;
  now?: () => number;
}

interface HistoryEntry {
  command: EditorCommand;
  timestamp: number;
}

export class HistoryManager {
  #eventBus: EditorEventBus;
  #undoStack: HistoryEntry[] = [];
  #redoStack: HistoryEntry[] = [];
  #maxDepth: number;
  #mergeWindowMs: number;
  #now: () => number;
  #executingDepth = 0;
  #isReplaying = false;

  constructor(eventBus: EditorEventBus, options?: HistoryManagerOptions) {
    this.#eventBus = eventBus;
    this.#maxDepth = Math.max(1, options?.maxDepth ?? 100);
    this.#mergeWindowMs = Math.max(0, options?.mergeWindowMs ?? 300);
    this.#now = options?.now ?? (() => Date.now());
  }

  get canUndo(): boolean {
    return this.#undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.#redoStack.length > 0;
  }

  get undoCount(): number {
    return this.#undoStack.length;
  }

  get redoCount(): number {
    return this.#redoStack.length;
  }

  get isExecuting(): boolean {
    return this.#executingDepth > 0;
  }

  get isReplaying(): boolean {
    return this.#isReplaying;
  }

  execute(command: EditorCommand): void {
    this.#executingDepth += 1;
    try {
      command.execute();
    } finally {
      this.#executingDepth -= 1;
    }
    this.#discardRedoStack();

    const now = this.#now();
    const topEntry =
      this.#undoStack.length > 0 ? this.#undoStack[this.#undoStack.length - 1] : null;

    if (
      topEntry &&
      now - topEntry.timestamp <= this.#mergeWindowMs &&
      topEntry.command.canMerge?.(command)
    ) {
      topEntry.command.merge?.(command);
      topEntry.timestamp = now;
      this.#emitHistoryChanged();
      return;
    }

    this.#undoStack.push({ command, timestamp: now });

    while (this.#undoStack.length > this.#maxDepth) {
      const evicted = this.#undoStack.shift();
      evicted?.command.onEvict?.('overflow');
    }

    this.#emitHistoryChanged();
  }

  undo(): boolean {
    const entry = this.#undoStack.pop();
    if (!entry) return false;

    this.#isReplaying = true;
    try {
      entry.command.undo();
      this.#redoStack.push(entry);
      this.#emitHistoryChanged();
    } finally {
      this.#isReplaying = false;
    }
    return true;
  }

  redo(): boolean {
    const entry = this.#redoStack.pop();
    if (!entry) return false;

    this.#isReplaying = true;
    try {
      entry.command.execute();
      this.#undoStack.push(entry);
      this.#emitHistoryChanged();
    } finally {
      this.#isReplaying = false;
    }
    return true;
  }

  clear(): void {
    if (this.#undoStack.length === 0 && this.#redoStack.length === 0) return;

    for (let i = 0; i < this.#undoStack.length; i += 1) {
      this.#undoStack[i].command.onEvict?.('cleared');
    }
    for (let i = 0; i < this.#redoStack.length; i += 1) {
      this.#redoStack[i].command.onEvict?.('cleared');
    }

    this.#undoStack.length = 0;
    this.#redoStack.length = 0;
    this.#emitHistoryChanged();
  }

  #discardRedoStack(): void {
    if (this.#redoStack.length === 0) return;
    for (let i = 0; i < this.#redoStack.length; i += 1) {
      this.#redoStack[i].command.onEvict?.('redoDiscarded');
    }
    this.#redoStack.length = 0;
  }

  #emitHistoryChanged(): void {
    this.#eventBus.emit(EDITOR_EVENT.HISTORY_CHANGED, {
      canUndo: this.canUndo,
      canRedo: this.canRedo,
      undoCount: this.#undoStack.length,
      redoCount: this.#redoStack.length,
    });
  }
}
