// SPDX-License-Identifier: MIT

/**
 * Runs `task` once the next frame is drawn. Work split this way leaves gaps for the note scheduler's
 * timer, which a run of back-to-back frames holds up. The delay makes an overdue timer go first: a
 * browser may run a zero delay ahead of it. Returns a function that cancels the task.
 */
export function afterFrame(task: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const frame = requestAnimationFrame(() => { timer = setTimeout(task, 4); });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
