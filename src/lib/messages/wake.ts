/**
 * A tiny bridge between the request that queues a send and the one worker loop.
 * It has no imports, so the sender and the runner do not form a cycle.
 *
 * A wake is a hint, not a job. If the worker is not running yet, the normal
 * one-minute check still picks the campaign up.
 */
type Waker = () => void;

const state = globalThis as unknown as { __keptWorkerWake?: Waker };

export function setWorkerWake(fn: Waker): void {
  state.__keptWorkerWake = fn;
}

export function wakeWorker(): void {
  state.__keptWorkerWake?.();
}
