import { describe, expect, it, vi } from "vitest";
import { clearBackgroundImageCache, paintBackground } from "./background";

describe("canvas backgrounds", () => {
  it("paints solid colors", () => {
    const context = { fillStyle: "", fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    paintBackground(context, "#14213d", 100, 50);
    expect(context.fillStyle).toBe("#14213d");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 100, 50);
  });
  it("paints a safe base for the deferred blurred-video background", () => {
    const context = { fillStyle: "", fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    paintBackground(context, "blur-video", 100, 50);
    expect(context.fillStyle).toBe("#000000");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 100, 50);
  });

  it("creates deterministic linear gradients from persisted presets", () => {
    const gradient = { addColorStop: vi.fn() };
    const context = { fillStyle: "", fillRect: vi.fn(), createLinearGradient: vi.fn(() => gradient) } as unknown as CanvasRenderingContext2D;
    paintBackground(context, "linear-gradient(135deg,#ff4d8d,#6c63ff)", 100, 50);
    expect(context.createLinearGradient).toHaveBeenCalledOnce();
    expect(gradient.addColorStop).toHaveBeenNthCalledWith(1, 0, "#ff4d8d");
    expect(gradient.addColorStop).toHaveBeenNthCalledWith(2, 1, "#6c63ff");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 100, 50);
  });
  it("covers a persisted image background without distorting it", () => {
    class FakeImage { complete = true; naturalWidth = 200; naturalHeight = 100; decoding = ""; src = ""; }
    vi.stubGlobal("Image", FakeImage);
    const drawImage = vi.fn();
    const context = { drawImage, fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    paintBackground(context, "data:image/png;base64,background-fixture", 100, 100);
    expect(context.drawImage).toHaveBeenCalledWith(expect.any(FakeImage), -50, 0, 200, 100);
    vi.unstubAllGlobals();
    clearBackgroundImageCache();
  });

  it("bounds persisted image background cache", () => {
    class FakeImage { complete = true; naturalWidth = 2; naturalHeight = 2; decoding = ""; src = ""; }
    const drawImage = vi.fn();
    const context = { drawImage, fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    vi.stubGlobal("Image", FakeImage);
    for (let index = 0; index < 8; index += 1) paintBackground(context, `data:image/png;base64,background-${index}`, 2, 2);
    paintBackground(context, "data:image/png;base64,background-evicted", 2, 2);
    const before = drawImage.mock.calls.length;
    paintBackground(context, "data:image/png;base64,background-0", 2, 2);
    expect(drawImage.mock.calls.length).toBe(before + 1);
    clearBackgroundImageCache();
    vi.unstubAllGlobals();
  });

  it("keeps a frequently used background warm while evicting older entries", () => {
    class FakeImage { complete = true; naturalWidth = 2; naturalHeight = 2; decoding = ""; src = ""; }
    const drawImage = vi.fn();
    const context = { drawImage, fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    vi.stubGlobal("Image", FakeImage);
    const hot = "data:image/png;base64,background-hot";
    paintBackground(context, hot, 2, 2);
    for (let index = 0; index < 8; index += 1) paintBackground(context, `data:image/png;base64/background-cold-${index}`, 2, 2);
    paintBackground(context, hot, 2, 2);
    expect(drawImage.mock.calls.length).toBe(10);
    clearBackgroundImageCache();
    vi.unstubAllGlobals();
  });
});
