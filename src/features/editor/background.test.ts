import { describe, expect, it, vi } from "vitest";
import { paintBackground } from "./background";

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
    const context = { drawImage: vi.fn(), fillRect: vi.fn() } as unknown as CanvasRenderingContext2D;
    paintBackground(context, "data:image/png;base64,background-fixture", 100, 100);
    expect(context.drawImage).toHaveBeenCalledWith(expect.any(FakeImage), -50, 0, 200, 100);
    vi.unstubAllGlobals();
  });
});
