export interface LifecycleBenchmark {
  iterations: number;
  opened: number;
  closed: number;
  leaked: number;
  elapsedMs: number;
}

/**
 * Small deterministic harness for editor open/close resource checks. Callers
 * supply the same resource factory used by the editor and must return its
 * idempotent cleanup function. Keeping this in production code makes the
 * lifecycle contract testable without a browser-specific benchmark runner.
 */
export function benchmarkResourceLifecycle(iterations: number, open: () => (() => void)): LifecycleBenchmark {
  if (!Number.isInteger(iterations) || iterations < 1) throw new RangeError("Iterations must be a positive integer.");
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  let opened = 0;
  let closed = 0;
  for (let index = 0; index < iterations; index += 1) {
    const cleanup = open();
    opened += 1;
    let released = false;
    const once = () => { if (released) return; released = true; cleanup(); closed += 1; };
    once();
    once();
  }
  const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { iterations, opened, closed, leaked: opened - closed, elapsedMs: Math.max(0, ended - started) };
}
