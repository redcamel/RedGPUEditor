import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import {
  CONSOLE_LEVEL,
  type ConsoleLevel,
  type ConsoleLogEntry,
} from '../core/RenderDiagnosticsTypes';

const MAX_CONSOLE_ENTRIES = 300;

export class ConsoleLogStore {
  #eventBus: EditorEventBus;
  #entries: ConsoleLogEntry[] = [];
  #nextId: number = 1;
  #errorCount: number = 0;
  #warnCount: number = 0;

  constructor(eventBus: EditorEventBus) {
    this.#eventBus = eventBus;
  }

  get count(): number {
    return this.#entries.length;
  }

  get errorCount(): number {
    return this.#errorCount;
  }

  get warnCount(): number {
    return this.#warnCount;
  }

  push(level: ConsoleLevel, source: string, message: string): ConsoleLogEntry {
    const entry: ConsoleLogEntry = {
      id: this.#nextId++,
      level,
      source,
      message,
      timestamp: Date.now(),
    };

    if (this.#entries.length >= MAX_CONSOLE_ENTRIES) {
      const dropped = this.#entries.shift();
      if (dropped?.level === CONSOLE_LEVEL.ERROR) {
        this.#errorCount = Math.max(0, this.#errorCount - 1);
      } else if (dropped?.level === CONSOLE_LEVEL.WARN) {
        this.#warnCount = Math.max(0, this.#warnCount - 1);
      }
    }

    this.#entries.push(entry);
    if (level === CONSOLE_LEVEL.ERROR) {
      this.#errorCount += 1;
    } else if (level === CONSOLE_LEVEL.WARN) {
      this.#warnCount += 1;
    }

    this.#eventBus.emit(EDITOR_EVENT.CONSOLE_CHANGED, {
      count: this.#entries.length,
      errorCount: this.#errorCount,
    });
    return entry;
  }

  list(filterLevel?: ConsoleLevel | 'all'): ConsoleLogEntry[] {
    if (!filterLevel || filterLevel === 'all') {
      return [...this.#entries];
    }
    return this.#entries.filter((item) => item.level === filterLevel);
  }

  clear(): void {
    if (this.#entries.length === 0) return;
    this.#entries = [];
    this.#errorCount = 0;
    this.#warnCount = 0;
    this.#eventBus.emit(EDITOR_EVENT.CONSOLE_CHANGED, {
      count: 0,
      errorCount: 0,
    });
  }
}
