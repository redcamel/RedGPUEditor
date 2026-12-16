import { describe, expect, it } from 'vitest';
import { CoalescingPreviewQueue } from '../../../src/editor/viewport/material/CoalescingPreviewQueue';

describe('CoalescingPreviewQueue', () => {
  it('coalesces burst requests so only the active job and latest pending job execute', async () => {
    const executed: string[] = [];
    const resolvers: Array<(val: string) => void> = [];

    const queue = new CoalescingPreviewQueue<string, string>(
      (input) =>
        new Promise<string>((resolve) => {
          executed.push(input);
          resolvers.push(resolve);
        })
    );

    const p1 = queue.enqueue('job-1');
    const p2 = queue.enqueue('job-2');
    const p3 = queue.enqueue('job-3');
    const p4 = queue.enqueue('job-4');

    // job-2 and job-3 are immediately superseded by job-4
    expect(await p2).toBeNull();
    expect(await p3).toBeNull();
    expect(executed).toEqual(['job-1']);

    resolvers[0]('res-1');
    expect(await p1).toBe('res-1');

    // Allow microtask to start latest pending job-4
    await Promise.resolve();
    expect(executed).toEqual(['job-1', 'job-4']);

    resolvers[1]('res-4');
    expect(await p4).toBe('res-4');
  });

  it('cancels pending jobs and rejects further enqueues safely after dispose()', async () => {
    const pendingResolvers: Array<(val: string) => void> = [];
    const queue = new CoalescingPreviewQueue<string, string>(
      () =>
        new Promise<string>((resolve) => {
          pendingResolvers.push(resolve);
        })
    );

    const p1 = queue.enqueue('first');
    const p2 = queue.enqueue('pending');

    queue.dispose();
    expect(queue.isDisposed).toBe(true);
    expect(await p2).toBeNull();
    expect(await queue.enqueue('after-dispose')).toBeNull();

    pendingResolvers[0]?.('late-result');
    expect(await p1).toBeNull();
  });
});
