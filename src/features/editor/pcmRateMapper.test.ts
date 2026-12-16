import { describe, expect, it } from "vitest";
import { PcmRateMapper } from "./pcmRateMapper";

async function mapped(speed: number, chunks: { start: number; values: number[] }[], duration = 2) {
  const output: number[] = [], timestamps: number[] = [];
  const map = new PcmRateMapper(0, duration, speed, 4, 1, async (data, time) => { output.push(...data); timestamps.push(time); }, 3);
  for (const chunk of chunks) await map.push(chunk.start, [Float32Array.from(chunk.values)]);
  await map.finish();
  return { output, timestamps };
}

describe("bounded PCM speed mapping", () => {
  it("maps normal speed across chunk boundaries with stable output timestamps", async () => {
    expect(await mapped(1, [{ start: 0, values: [1, 2, 3, 4] }, { start: 1, values: [5, 6, 7, 8] }])).toEqual({ output: [1, 2, 3, 4, 5, 6, 7, 8], timestamps: [0, 0.75, 1.5] });
  });
  it("maps 2× and 0.5× without accumulating timestamps", async () => {
    const source = [{ start: 0, values: [1, 2, 3, 4, 5, 6, 7, 8] }];
    expect((await mapped(2, source)).output).toEqual([1, 3, 5, 7]);
    expect((await mapped(0.5, source)).output).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
  });
  it("fills missing source intervals with silence", async () => {
    expect((await mapped(1, [{ start: 0.5, values: [3, 4] }], 1)).output).toEqual([0, 0, 3, 4]);
  });
  it("maps a different source sample rate to the output clock", async () => {
    const output: number[] = [];
    const map = new PcmRateMapper(0, 1, 1, 4, 1, async data => { output.push(...data); });
    await map.push(0, [Float32Array.from([1, 2])], 2);
    await map.finish();
    expect(output).toEqual([1, 1, 2, 2]);
  });
  it("rejects malformed channel layouts", async () => {
    const map = new PcmRateMapper(0, 1, 1, 4, 2, async () => undefined);
    await expect(map.push(0, [new Float32Array(1)])).rejects.toThrow();
  });
});
