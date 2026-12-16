import { describe, expect, it } from "vitest";
import { benchmarkResourceLifecycle } from "./resourceLifecycle";

describe("editor resource lifecycle benchmark", () => {
  it("closes every repeatedly opened resource exactly once", () => {
    let closes = 0;
    const result = benchmarkResourceLifecycle(250, () => () => { closes += 1; });
    expect(result).toMatchObject({ iterations: 250, opened: 250, closed: 250, leaked: 0 });
    expect(closes).toBe(250);
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });
});
