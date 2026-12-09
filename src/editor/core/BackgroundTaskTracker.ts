import {
  EDITOR_EVENT,
  EditorEventBus,
  type EditorTaskCategory,
  type EditorTaskSnapshot,
} from './EditorEventBus';

export interface BeginTaskOptions {
  category: EditorTaskCategory;
  label: string;
  detail?: string;
  completed?: number;
  total?: number | null;
}

export interface UpdateTaskPatch {
  label?: string;
  detail?: string;
  completed?: number;
  total?: number | null;
}

export class BackgroundTaskTracker {
  #eventBus: EditorEventBus;
  #tasks: Map<string, EditorTaskSnapshot> = new Map();
  #seq = 0;

  constructor(eventBus: EditorEventBus) {
    this.#eventBus = eventBus;
  }

  begin(options: BeginTaskOptions): string {
    this.#seq += 1;
    const id = `task_${this.#seq}`;
    const total =
      typeof options.total === 'number' && Number.isFinite(options.total) && options.total > 0
        ? Math.round(options.total)
        : null;
    const completed =
      typeof options.completed === 'number' && Number.isFinite(options.completed)
        ? Math.max(0, Math.round(options.completed))
        : 0;

    const snapshot: EditorTaskSnapshot = {
      id,
      category: options.category,
      label: options.label,
      ...(options.detail ? { detail: options.detail } : {}),
      completed: total !== null ? Math.min(completed, total) : completed,
      total,
      startedAt: Date.now(),
    };

    this.#tasks.set(id, snapshot);
    this.#emit();
    return id;
  }

  update(taskId: string, patch: UpdateTaskPatch): void {
    const existing = this.#tasks.get(taskId);
    if (!existing) return;

    const nextTotal =
      patch.total === undefined
        ? existing.total
        : typeof patch.total === 'number' && Number.isFinite(patch.total) && patch.total > 0
          ? Math.round(patch.total)
          : null;
    const rawCompleted =
      patch.completed === undefined
        ? existing.completed
        : Number.isFinite(patch.completed)
          ? Math.max(0, Math.round(patch.completed))
          : existing.completed;
    const nextCompleted = nextTotal !== null ? Math.min(rawCompleted, nextTotal) : rawCompleted;

    const nextDetail = patch.detail === undefined ? existing.detail : patch.detail || undefined;

    const updated: EditorTaskSnapshot = {
      ...existing,
      label: patch.label ?? existing.label,
      ...(nextDetail ? { detail: nextDetail } : { detail: undefined }),
      completed: nextCompleted,
      total: nextTotal,
    };

    this.#tasks.set(taskId, updated);
    this.#emit();
  }

  end(taskId: string): void {
    if (!this.#tasks.delete(taskId)) return;
    this.#emit();
  }

  list(): EditorTaskSnapshot[] {
    return Array.from(this.#tasks.values());
  }

  clear(): void {
    if (this.#tasks.size === 0) return;
    this.#tasks.clear();
    this.#emit();
  }

  #emit(): void {
    this.#eventBus.emit(EDITOR_EVENT.TASKS_CHANGED, {
      tasks: this.list(),
    });
  }
}
