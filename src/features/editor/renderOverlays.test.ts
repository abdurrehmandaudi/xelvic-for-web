import { describe, expect, it, vi } from "vitest";
import { effectCss, normalizeBlendMode, renderOverlays, resolveColorAdjustments } from "./renderOverlays";
import type { VisualOverlay } from "./doc";

describe("overlay renderer", () => {
  it("fails closed to source-over for unsupported persisted blend modes", () => {
    expect(normalizeBlendMode("not-a-canvas-mode" as GlobalCompositeOperation)).toBe("source-over");
    expect(normalizeBlendMode("screen")).toBe("screen");
  });
  it("resolves animated color adjustments at the project playhead", () => {
    const resolved = resolveColorAdjustments(
      { brightness: 0.1, contrast: 0 },
      { brightness: [{ time: 0, value: 0.1, interpolation: "linear" }, { time: 2, value: 0.5, interpolation: "linear" }] },
      1,
    );
    expect(resolved?.brightness).toBeCloseTo(0.3, 6);
    expect(effectCss("none", 1, resolved)).toContain("brightness(1.3)");
  });

  it("interpolates effect intensity instead of switching abruptly", () => {
    expect(effectCss("grayscale", 0)).toBe("");
    expect(effectCss("grayscale", 0.5)).toBe("grayscale(0.5)");
    expect(effectCss("brighten", 1)).toBe("brightness(1.15)");
    expect(effectCss("blur", 0.5)).toBe("blur(4px)");
    expect(effectCss("sharpen", 1)).toBe("contrast(1.4) saturate(1.2)");
    expect(effectCss("exposure", 0.5)).toBe("brightness(1.2)");
    expect(effectCss("hue", 0.5)).toBe("hue-rotate(22.5deg)");
    expect(effectCss("highlights", 0.5)).toBe("brightness(1.05) contrast(0.95)");
    expect(effectCss("shadows", 0.5)).toBe("brightness(0.95) contrast(0.95)");
    expect(effectCss("gamma", 0.5)).toBe("brightness(1.15)");
    expect(effectCss("sharpness", 0.5)).toBe("contrast(1.15) saturate(1.075)");
    expect(effectCss("fade", 0.5)).toBe("");
    expect(effectCss("zoom", 1)).toBe("");
    expect(effectCss("mirror", 1)).toBe("");
    expect(effectCss("glow", 0.5)).toBe("drop-shadow(0 0 6px rgba(255,255,255,0.375))");
    expect(effectCss("pixelation", 0.5)).toBe("contrast(1.075) saturate(1.05)");
    expect(effectCss("mosaic", 0.5)).toBe("blur(0.5px) contrast(1.125) saturate(1.075)");
    expect(effectCss("film-grain", 0.5)).toBe("contrast(1.09) saturate(0.95) sepia(0.025)");
    expect(effectCss("glitch", 0.5)).toBe("contrast(1.175) saturate(1.25) hue-rotate(4deg)");
  });

  it("evaluates effect intensity keyframes in the shared renderer", () => {
    const overlay: VisualOverlay = {
      id: "effect-keyframe", file: new File([], "still.png", { type: "image/png" }), url: "blob:effect-keyframe",
      start: 0, end: 2, x: 0, y: 0, width: 1, height: 1, effect: "grayscale", effectAmount: 0,
      effectKeyframes: [{ time: 0, value: 0, interpolation: "linear" }, { time: 2, value: 1, interpolation: "linear" }],
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 1, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.filter).toBe("grayscale(0.5)");
  });

  it("preserves effect-stack order and skips disabled layers", () => {
    const overlay: VisualOverlay = {
      id: "effect-stack", file: new File([], "still.png", { type: "image/png" }), url: "blob:effect-stack",
      start: 0, end: 2, x: 0, y: 0, width: 1, height: 1, effectStack: [
        { effect: "grayscale", amount: 1 },
        { effect: "blur", amount: 0.5, enabled: false },
        { effect: "sepia", amount: 0.5 },
      ],
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 1, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.filter).toBe("grayscale(1) sepia(0.4)");
  });

  it("honors clip-relative effect-stack windows", () => {
    const overlay: VisualOverlay = {
      id: "effect-window", file: new File([], "still.png", { type: "image/png" }), url: "blob:effect-window",
      start: 0, end: 10, x: 0, y: 0, width: 1, height: 1,
      effectStack: [{ effect: "blur", amount: 1, start: 0.5, end: 0.8 }],
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 2, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.filter).toBe("none");
    renderOverlays(context, [overlay], 6, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.filter).toBe("blur(8px)");
  });

  it("evaluates transform and opacity keyframes at project time", () => {
    const overlay: VisualOverlay = {
      id: "overlay", file: new File([], "still.png", { type: "image/png" }), url: "blob:overlay",
      start: 0, end: 4, x: 0, y: 0, width: .5, height: .5, opacity: 1,
      keyframes: {
        x: [{ time: 0, value: 0, interpolation: "linear" }, { time: 4, value: .5, interpolation: "linear" }],
        opacity: [{ time: 0, value: 0, interpolation: "linear" }, { time: 4, value: 1, interpolation: "linear" }],
      },
    };
    let drawnAlpha = 0;
    const context = { globalAlpha: 1, save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(() => { drawnAlpha = context.globalAlpha; }) } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 2, 1000, 500, () => "image" as unknown as CanvasImageSource, () => 0.5);
    expect(drawnAlpha).toBeCloseTo(0.25);
    expect(context.translate).toHaveBeenCalledWith(500, 125);
    expect(context.drawImage).toHaveBeenCalledWith("image", -250, -125, 500, 250);
    expect(context.restore).toHaveBeenCalled();
  });
  it("uses a custom anchor when translating rotated overlays", () => {
    const overlay: VisualOverlay = { id: "anchor", file: new File([], "anchor.png", { type: "image/png" }), url: "blob:anchor", start: 0, end: 1, x: 0.2, y: 0.3, width: 0.4, height: 0.2, anchorX: 0, anchorY: 1, rotation: 90 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 1000, 500, () => "image" as unknown as CanvasImageSource);
    expect(context.translate).toHaveBeenCalledWith(200, 250);
    expect(context.rotate).toHaveBeenCalledWith(Math.PI / 2);
  });
  it("applies zoom and mirror effect transforms", () => {
    const overlay: VisualOverlay = { id: "transform-effect", file: new File([], "still.png", { type: "image/png" }), url: "blob:transform-effect", start: 0, end: 1, x: 0, y: 0, width: 0.5, height: 0.5, effect: "zoom", effectAmount: 1 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay, { ...overlay, id: "mirror", effect: "mirror" }], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.scale).toHaveBeenNthCalledWith(1, 1.2, 1.2);
    expect(context.scale).toHaveBeenNthCalledWith(2, -1, 1);
  });
  it("clips a linear mask to its persisted reveal progress", () => {
    const overlay: VisualOverlay = { id: "linear-mask", file: new File([], "still.png", { type: "image/png" }), url: "blob:linear-mask", start: 0, end: 1, x: 0, y: 0, width: 1, height: 1, mask: "linear", maskProgress: 0.25 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 80, () => "image" as unknown as CanvasImageSource);
    expect(context.rect).toHaveBeenCalledWith(-50, -40, 25, 80);
    expect(context.clip).toHaveBeenCalled();
  });
  it("inverts a linear mask to reveal the opposite region", () => {
    const overlay: VisualOverlay = { id: "linear-mask-invert", file: new File([], "still.png", { type: "image/png" }), url: "blob:linear-mask-invert", start: 0, end: 1, x: 0, y: 0, width: 1, height: 1, mask: "linear", maskProgress: 0.25, maskInvert: true };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 80, () => "image" as unknown as CanvasImageSource);
    expect(context.rect).toHaveBeenCalledWith(-25, -40, 75, 80);
  });
  it("applies a bounded feather radius after masking", () => {
    const overlay: VisualOverlay = { id: "feather-mask", file: new File([], "still.png", { type: "image/png" }), url: "blob:feather-mask", start: 0, end: 1, x: 0, y: 0, width: 1, height: 1, mask: "rectangle", maskFeather: 8 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 80, () => "image" as unknown as CanvasImageSource);
    expect(context.filter).toBe("blur(8px)");
  });

  it("applies an overlay blend mode only for that layer", () => {
    const overlay: VisualOverlay = {
      id: "blend", file: new File([], "still.png", { type: "image/png" }), url: "blob:blend",
      start: 0, end: 1, x: 0, y: 0, width: 1, height: 1, blendMode: "screen", effect: "grayscale",
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), ellipse: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.globalCompositeOperation).toBe("screen");
    expect(context.filter).toBe("grayscale(1)");
    expect(context.restore).toHaveBeenCalledOnce();
  });
  it("builds neutral-safe per-layer color correction filters", () => {
    expect(effectCss("none", 1, { brightness: 0.2, contrast: -0.1, saturation: 0.3, hue: 20 })).toBe("brightness(1.2) contrast(0.9) saturate(1.3) hue-rotate(20deg)");
    expect(effectCss("none", 1, { brightness: 0, contrast: 0, saturation: 0, hue: 0 })).toBe("");
  });

  it("keeps extended color controls neutral-safe and bounded", () => {
    const filter = effectCss("none", 1, { exposure: 1, temperature: -0.5, tint: 0.25, highlights: 0.4, shadows: -0.3, sharpness: 0.5, fade: 0.2, vignette: 0.4, grain: 0.3, gamma: -0.25 });
    expect(filter).toContain("brightness(2)");
    expect(filter).toContain("sepia(0.175)");
    expect(filter).toContain("hue-rotate(-4.5deg)");
    expect(effectCss("none", 1, { exposure: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, fade: 0, vignette: 0, grain: 0, gamma: 0 })).toBe("");
    expect(effectCss("none", 1, { brightness: 4, contrast: -4, saturation: 4, hue: 999 })).toContain("brightness(2)");
  });

  it("clips circle-masked overlays before drawing", () => {
    const overlay: VisualOverlay = {
      id: "mask", file: new File([], "still.png", { type: "image/png" }), url: "blob:mask",
      start: 0, end: 1, x: 0, y: 0, width: 0.4, height: 0.2, mask: "circle",
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), ellipse: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.ellipse).toHaveBeenCalledWith(0, 0, 20, 10, 0, 0, Math.PI * 2);
    expect(context.clip).toHaveBeenCalledOnce();
  });

  it("supports explicit rectangle and ellipse masks", () => {
    const base = { id: "mask", file: new File([], "still.png", { type: "image/png" }), url: "blob:mask", start: 0, end: 1, x: 0, y: 0, width: 0.4, height: 0.2 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), ellipse: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [{ ...base, mask: "rectangle" }, { ...base, id: "ellipse", mask: "ellipse" }], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.rect).toHaveBeenCalledWith(-20, -10, 40, 20);
    expect(context.ellipse).toHaveBeenCalledWith(0, 0, 20, 10, 0, 0, Math.PI * 2);
    expect(context.clip).toHaveBeenCalledTimes(2);
  });

  it("clips rounded masks with a path", () => {
    const overlay: VisualOverlay = {
      id: "rounded", file: new File([], "still.png", { type: "image/png" }), url: "blob:rounded",
      start: 0, end: 1, x: 0, y: 0, width: 0.4, height: 0.2, mask: "rounded",
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(), closePath: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.quadraticCurveTo).toHaveBeenCalledTimes(4);
    expect(context.clip).toHaveBeenCalledOnce();
  });

  it("draws only the persisted source crop rectangle", () => {
    const overlay: VisualOverlay = {
      id: "crop", file: new File([], "still.png", { type: "image/png" }), url: "blob:crop",
      start: 0, end: 1, x: 0, y: 0, width: 0.5, height: 0.5,
      crop: { x: 0.25, y: 0.1, width: 0.5, height: 0.75 },
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    const image = { width: 200, height: 100 } as unknown as CanvasImageSource;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => image);
    expect(context.drawImage).toHaveBeenCalledWith(image, 50, 10, 100, 75, -25, -25, 50, 50);
  });

  it("supports polygon masks through the same shared renderer", () => {
    const overlay: VisualOverlay = {
      id: "hex", file: new File([], "still.png", { type: "image/png" }), url: "blob:hex",
      start: 0, end: 1, x: 0, y: 0, width: 0.4, height: 0.4, mask: "hexagon",
    };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), clip: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => "image" as unknown as CanvasImageSource);
    expect(context.lineTo).toHaveBeenCalledTimes(5);
    expect(context.clip).toHaveBeenCalledOnce();
  });
  it("renders built-in vector graphics without an external asset", () => {
    const overlay: VisualOverlay = { id: "shape", file: new File([], "rectangle.xelvic-shape"), url: "", kind: "shape", shape: "rectangle", shapeColor: "#123456", start: 0, end: 1, x: 0.1, y: 0.2, width: 0.4, height: 0.3 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", fillStyle: "", strokeStyle: "", lineWidth: 1, save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), fillRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => { throw new Error("shape must not request an image"); });
    expect(context.fillRect).toHaveBeenCalledWith(-20, -15, 40, 30);
    expect(context.fillStyle).toBe("#123456");
  });
  it("renders sticker-like star graphics through the same vector path", () => {
    const overlay: VisualOverlay = { id: "star", file: new File([], "star.xelvic-shape"), url: "", kind: "shape", shape: "star", start: 0, end: 1, x: 0, y: 0, width: 1, height: 1 };
    const context = { globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", fillStyle: "", strokeStyle: "", lineWidth: 1, save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderOverlays(context, [overlay], 0.5, 100, 100, () => { throw new Error("sticker must not request an image"); });
    expect(context.moveTo).toHaveBeenCalledOnce();
    expect(context.lineTo).toHaveBeenCalledTimes(9);
    expect(context.fill).toHaveBeenCalledOnce();
  });
});
