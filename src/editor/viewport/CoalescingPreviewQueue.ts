export class CoalescingPreviewQueue<TInput, TResult> {
  #executor: (input: TInput) => Promise<TResult | null>;
  #running = false;
  #disposed = false;
  #pending: { input: TInput; resolve: (value: TResult | null) => void } | null = null;

  constructor(executor: (input: TInput) => Promise<TResult | null>) {
    this.#executor = executor;
  }

  get isDisposed(): boolean {
    return this.#disposed;
  }

  enqueue(input: TInput): Promise<TResult | null> {
    if (this.#disposed) {
      return Promise.resolve(null);
    }

    if (this.#running) {
      if (this.#pending) {
        this.#pending.resolve(null);
      }
      return new Promise<TResult | null>((resolve) => {
        this.#pending = { input, resolve };
      });
    }

    return this.#runItem(input);
  }

  dispose(): void {
    this.#disposed = true;
    if (this.#pending) {
      const pending = this.#pending;
      this.#pending = null;
      pending.resolve(null);
    }
  }

  async #runItem(input: TInput): Promise<TResult | null> {
    this.#running = true;
    try {
      const result = await this.#executor(input);
      return this.#disposed ? null : result;
    } catch {
      return null;
    } finally {
      this.#running = false;
      if (!this.#disposed && this.#pending) {
        const next = this.#pending;
        this.#pending = null;
        void this.#runItem(next.input).then(next.resolve);
      }
    }
  }
}
