const INTERVAL_MS = 1_100;
const MAX_PENDING = 30;

export function createQueue({ intervalMs = INTERVAL_MS, maxPending = MAX_PENDING } = {}) {
  let tail = Promise.resolve();
  let pending = 0;

  return async function enqueue(task) {
    if (pending >= maxPending) throw new Error("Queue is full");
    pending += 1;
    const turn = tail;
    tail = turn.then(() => new Promise((resolve) => setTimeout(resolve, intervalMs)));
    try {
      await turn;
      return await task();
    } finally {
      pending -= 1;
    }
  };
}
