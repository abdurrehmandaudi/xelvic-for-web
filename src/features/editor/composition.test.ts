import { describe, expect, it, vi } from "vitest";
import { prepareComposition, renderCompositionFrame, sourceTimeAt, type CompositionClip, type CompositionProject, type CompositionTrack } from "./composition";

const value = (n: number) => ({ value: n });
const track = (id: string, order: number, kind: "visual" | "audio" = "visual"): CompositionTrack => ({ id, order, kind, hidden: false, muted: false, solo: false, locked: false });
const clip = (id: string, trackId: string, kind: CompositionClip["kind"] = "video"): CompositionClip => ({
  id, trackId, kind, assetId: id, start: 2, duration: 4, sourceStart: 1, sourceEnd: 9, speed: 2,
  transform: { x: value(.5), y: value(.5), width: value(1), height: value(1), rotation: value(0), opacity: value(1) }, volume: value(1),
});
const project = (tracks: CompositionTrack[], clips: CompositionClip[]): CompositionProject => ({ width: 1280, height: 720, background: "black", tracks, clips });

describe("composition evaluation", () => {
  it("maps timeline time into source time and treats clip end as exclusive", () => {
    const a = clip("a", "one");
    expect(sourceTimeAt(a, 1.99)).toBeNull();
    expect(sourceTimeAt(a, 2)).toBe(1);
    expect(sourceTimeAt(a, 4)).toBe(5);
    expect(sourceTimeAt(a, 6)).toBeNull();
  });
  it("maps reversed clips from the source end back toward the source start", () => {
    const a = { ...clip("reverse", "one"), reverse: true };
    expect(sourceTimeAt(a, 2)).toBe(9);
    expect(sourceTimeAt(a, 3)).toBe(7);
    expect(sourceTimeAt(a, 5.999)).toBeCloseTo(1.002, 3);
    expect(sourceTimeAt(a, 6)).toBeNull();
  });
  it("fails closed when a direct source-time query receives malformed timing", () => {
    expect(() => sourceTimeAt({ ...clip("bad", "one"), duration: Number.NaN }, 2)).toThrow(/duration/);
    expect(() => sourceTimeAt({ ...clip("too-long", "one"), duration: 5 }, 2)).toThrow(/source range/);
  });
  it("keeps a freeze source timestamp stable while the clip advances in project time", () => {
    const a = { ...clip("freeze", "one"), duration: 3, sourceStart: 4, sourceEnd: 4.001, freezeSourceTime: 4 };
    const evaluate = prepareComposition(project([track("one", 0)], [a]));
    expect(sourceTimeAt(a, 2)).toBe(4);
    expect(evaluate(4).visuals[0].sourceTime).toBe(4);
  });
  it("composites overlapping visual tracks in stable order and skips hidden tracks", () => {
    const one = track("one", 2), two = track("two", 1), three = { ...track("three", 3), hidden: true };
    const evaluate = prepareComposition(project([one, two, three], [clip("a", "one"), clip("b", "two"), clip("c", "three")]));
    expect(evaluate(3).visuals.map(layer => layer.clip.id)).toEqual(["b", "a"]);
    expect(evaluate(6).visuals).toEqual([]);
  });
  it("evaluates position and opacity keyframes at project time", () => {
    const a = clip("a", "one");
    a.transform.x = { value: .5, keyframes: [{ time: 2, value: 0, interpolation: "linear" }, { time: 6, value: 1, interpolation: "linear" }] };
    a.transform.opacity = value(2);
    const layer = prepareComposition(project([track("one", 1)], [a]))(4).visuals[0];
    expect(layer.x).toBe(.5);
    expect(layer.opacity).toBe(1);
  });
  it("applies normalized audio fades at project time", () => {
    const audio = { ...clip("audio", "sound", "audio"), start: 0, duration: 4, sourceStart: 0, sourceEnd: 4, speed: 1, fadeIn: 1, fadeOut: 1 };
    const evaluate = prepareComposition(project([track("sound", 0, "audio")], [audio]));
    expect(evaluate(0).audio[0].volume).toBeCloseTo(0);
    expect(evaluate(0.5).audio[0].volume).toBeCloseTo(0.5);
    expect(evaluate(2).audio[0].volume).toBeCloseTo(1);
    expect(evaluate(3.5).audio[0].volume).toBeCloseTo(0.5);
  });
  it("rejects invalid normalized fade timing before evaluation", () => {
    const audio = { ...clip("audio", "sound", "audio"), start: 0, duration: 2, sourceStart: 0, sourceEnd: 2, fadeIn: -0.1 };
    expect(() => prepareComposition(project([track("sound", 0, "audio")], [audio]))).toThrow(/fadeIn/);
  });
  it("rejects malformed normalized effect animation before evaluation", () => {
    const a = { ...clip("effect-invalid", "one"), effectAmount: { value: Number.NaN } };
    expect(() => prepareComposition(project([track("one", 0)], [a]))).toThrow(/finite/);
  });
  it("carries effect intensity keyframes into normalized evaluation and rendering", () => {
    const a = { ...clip("effect", "one"), effect: "grayscale" as const, effectAmount: { value: 0, keyframes: [{ time: 2, value: 0, interpolation: "linear" as const }, { time: 6, value: 1, interpolation: "linear" as const }] } };
    const evaluated = prepareComposition(project([track("one", 0)], [a]))(4);
    expect(evaluated.visuals[0].effect).toBe("grayscale");
    expect(evaluated.visuals[0].effectAmount).toBeCloseTo(0.5);
    let observedFilter = "";
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(() => { observedFilter = context.filter; }), fillText: vi.fn(), filter: "none" } as unknown as CanvasRenderingContext2D;
    renderCompositionFrame(context, project([track("one", 0)], [a]), evaluated, () => ({ width: 100, height: 100 } as unknown as CanvasImageSource));
    expect(observedFilter).toBe("grayscale(0.5)");
    expect(context.filter).toBe("none");
  });
  it("resolves color-adjustment keyframes in normalized rendering", () => {
    const a = { ...clip("adjustment", "one"), adjustments: { brightness: 0 }, adjustmentKeyframes: { brightness: [{ time: 2, value: 0, interpolation: "linear" as const }, { time: 6, value: 0.5, interpolation: "linear" as const }] } };
    const p = project([track("one", 0)], [a]);
    const evaluated = prepareComposition(p)(4);
    expect(evaluated.visuals[0].adjustments?.brightness).toBeCloseTo(0.25);
    let observedFilter = "";
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(() => { observedFilter = context.filter; }), fillText: vi.fn(), filter: "none" } as unknown as CanvasRenderingContext2D;
    renderCompositionFrame(context, p, evaluated, () => ({ width: 100, height: 100 } as unknown as CanvasImageSource));
    expect(observedFilter).toBe("brightness(1.25)");
  });
  it("applies normalized effect-stack windows in the composition renderer", () => {
    const a = { ...clip("stack", "one"), effectStack: [{ effect: "blur" as const, amount: 1, start: 0.5, end: 0.75 }] };
    const p = project([track("one", 0)], [a]);
    let observedFilter = "";
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(() => { observedFilter = context.filter; }), fillText: vi.fn(), filter: "none" } as unknown as CanvasRenderingContext2D;
    renderCompositionFrame(context, p, prepareComposition(p)(1), () => ({ width: 100, height: 100 } as unknown as CanvasImageSource));
    expect(observedFilter).toBe("");
    renderCompositionFrame(context, p, prepareComposition(p)(4.5), () => ({ width: 100, height: 100 } as unknown as CanvasImageSource));
    expect(observedFilter).toBe("blur(8px)");
  });
  it("applies fade effect intensity to normalized opacity", () => {
    const a = { ...clip("fade", "one"), effect: "fade" as const, effectAmount: { value: 0.4 } };
    const layer = prepareComposition(project([track("one", 0)], [a]))(3).visuals[0];
    expect(layer.opacity).toBeCloseTo(0.6);
  });
  it("mixes active audio tracks, respecting mute and solo", () => {
    const a = track("a", 0, "audio"), b = { ...track("b", 1, "audio"), solo: true }, c = { ...track("c", 2, "audio"), solo: true, muted: true };
    const evaluate = prepareComposition(project([a, b, c], [clip("a1", "a", "audio"), clip("b1", "b", "audio"), clip("c1", "c", "audio")]));
    expect(evaluate(3).audio.map(layer => layer.clip.id)).toEqual(["b1"]);
  });
  it("evaluates and clamps normalized stereo pan on audio clips", () => {
    const audio = { ...clip("pan", "audio", "audio"), pan: { value: 2, keyframes: [{ time: 2, value: -2, interpolation: "linear" as const }, { time: 4, value: .5, interpolation: "linear" as const }] } };
    const p = project([track("audio", 0, "audio")], [audio]);
    const evaluate = prepareComposition(p);
    expect(evaluate(2).audio[0].pan).toBe(-1);
    expect(evaluate(3).audio[0].pan).toBeCloseTo(-.75);
    expect(evaluate(4).audio[0].pan).toBe(.5);
  });
  it("keeps a hidden video's audio, while mute and solo affect its track", () => {
    const visual = { ...track("video", 0), hidden: true }, audio = track("audio", 1, "audio");
    const p = project([visual, audio], [clip("v", "video"), clip("a", "audio", "audio")]);
    expect(prepareComposition(p)(3).visuals).toEqual([]);
    expect(prepareComposition(p)(3).audio.map(layer => layer.clip.id)).toEqual(["v", "a"]);
    expect(prepareComposition({ ...p, tracks: [{ ...visual, muted: true }, audio] })(3).audio.map(layer => layer.clip.id)).toEqual(["a"]);
    expect(prepareComposition({ ...p, tracks: [{ ...visual, solo: true }, audio] })(3).audio.map(layer => layer.clip.id)).toEqual(["v"]);
  });
  it("rejects invalid timing and mismatched tracks", () => {
    expect(() => prepareComposition(project([track("a", 0)], [{ ...clip("a", "a"), duration: 10 }]))).toThrow(/source range/);
    expect(() => prepareComposition(project([track("a", 0)], [clip("a", "a", "audio")]))).toThrow(/incompatible/);
    expect(() => prepareComposition(project([track("a", 0)], [{ ...clip("stack", "a"), effectStack: [{ effect: "blur", amount: 2 }] }]))).toThrow(/Effect stack/);
    expect(() => prepareComposition(project([track("a", 0)], [{ ...clip("stack-window", "a"), effectStack: [{ effect: "blur", amount: 1, start: 0.8, end: 0.2 }] }]))).toThrow(/Effect stack/);
  });
  it("rejects duplicate, fractional or negative track orders before evaluation", () => {
    expect(() => prepareComposition(project([track("a", 0), track("b", 0)], [clip("a", "a")]))).toThrow(/Track orders/);
    expect(() => prepareComposition(project([track("a", 0.5)], [clip("a", "a")]))).toThrow(/Track orders/);
    expect(() => prepareComposition(project([track("a", -1)], [clip("a", "a")]))).toThrow(/Track orders/);
  });
  it("rejects blank persisted track and clip references before evaluation", () => {
    expect(() => prepareComposition(project([track(" ", 0)], [clip("a", " ")]))).toThrow(/Track IDs/);
    expect(() => prepareComposition(project([track("a", 0)], [{ ...clip(" ", "a") }]))).toThrow(/Clip IDs/);
    expect(() => prepareComposition(project([track("a", 0)], [{ ...clip("a", "a"), assetId: " " }]))).toThrow(/Clip IDs/);
  });
  it("evaluates a real overlap transition and keeps its overlay below higher tracks", () => {
    const p = { ...project([track("a", 0), track("b", 1)], [clip("out", "a"), clip("in", "a"), clip("top", "b")]), transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: 2, kind: "dip-black" as const }] };
    const evaluate = prepareComposition(p);
    const quarter = evaluate(3.5);
    expect(quarter.visuals[0].opacity).toBe(1);
    expect(quarter.visuals[1].opacity).toBe(0);
    expect(quarter.visuals[1].transitionOverlay?.opacity).toBe(.5);
    const operations: string[] = [];
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(() => operations.push("fill")), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn((image: string) => operations.push(image)), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderCompositionFrame(context, p, quarter, layer => layer.clip.id as unknown as CanvasImageSource);
    expect(operations).toEqual(["fill", "out", "fill", "top"]);
    expect(evaluate(4).visuals[1].transitionOverlay?.opacity).toBe(1);
  });
  it("accepts a valid transition when persisted clip-array order differs from project time", () => {
    const outgoing = { ...clip("out-time", "a"), start: 0 };
    const incoming = { ...clip("in-time", "a"), start: 2 };
    const p = { ...project([track("a", 0)], [incoming, outgoing]), transitions: [{ id: "t-order", outgoingId: outgoing.id, incomingId: incoming.id, start: 2, duration: 1, kind: "dissolve" as const }] };
    expect(() => prepareComposition(p)).not.toThrow();
    expect(prepareComposition(p)(2.5).visuals.map(layer => layer.clip.id)).toEqual([incoming.id, outgoing.id]);
  });
  it("evaluates slide transition motion for overlapping clips", () => {
    const p = { ...project([track("a", 0)], [clip("out", "a"), clip("in", "a")]), transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: 2, kind: "slide-left" as const }] };
    const evaluated = prepareComposition(p)(3.5);
    const outgoing = evaluated.visuals.find(layer => layer.clip.id === "out");
    const incoming = evaluated.visuals.find(layer => layer.clip.id === "in");
    expect(outgoing?.transitionOffsetX).toBeCloseTo(-0.25);
    expect(incoming?.transitionOffsetX).toBeCloseTo(0.75);
    expect(outgoing?.opacity).toBe(1);
    expect(incoming?.opacity).toBe(1);
  });
  it("evaluates blur and spin transition render metadata", () => {
    const p = { ...project([track("a", 0)], [clip("out", "a"), clip("in", "a")]), transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: 2, kind: "spin" as const }] };
    const evaluated = prepareComposition(p)(3.5);
    expect(evaluated.visuals.find(layer => layer.clip.id === "out")?.transitionRotation).toBeCloseTo(-45);
    expect(evaluated.visuals.find(layer => layer.clip.id === "in")?.transitionRotation).toBeCloseTo(135);
  });
  it("reveals incoming media through a wipe progress clip", () => {
    const p = { ...project([track("a", 0)], [clip("out", "a"), clip("in", "a")]), transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: 2, kind: "wipe" as const }] };
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), drawImage: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    renderCompositionFrame(context, p, prepareComposition(p)(3.5), () => ({ width: 200, height: 100 } as unknown as CanvasImageSource));
    expect(context.rect).toHaveBeenCalledWith(-640, -360, 320, 720);
    expect(context.clip).toHaveBeenCalled();
  });
  it("applies polygon masks in the normalized renderer", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), clip: vi.fn(), drawImage: vi.fn(), fillText: vi.fn(), filter: "none" } as unknown as CanvasRenderingContext2D;
    const base = clip("diamond", "a");
    const p = project([track("a", 0)], [{ ...base, transform: { ...base.transform, mask: "diamond" } }]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => ({ width: 200, height: 100 } as unknown as CanvasImageSource));
    expect(context.moveTo).toHaveBeenCalled();
    expect(context.closePath).toHaveBeenCalled();
    expect(context.clip).toHaveBeenCalled();
  });
  it("rejects transitions without overlap or when a third clip intersects the transition", () => {
    const p = project([track("a", 0)], [clip("out", "a"), clip("in", "a")]);
    expect(() => prepareComposition({ ...p, transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 1, duration: 2, kind: "dissolve" }] })).toThrow(/overlap/);
    expect(() => prepareComposition({ ...p, clips: [...p.clips, clip("third", "a")], transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: 1, kind: "dissolve" }] })).toThrow(/third clip/);
  });
  it("rejects duplicate or blank transition IDs before evaluation", () => {
    const p = project([track("a", 0)], [clip("out", "a"), clip("in", "a")]);
    const base = { outgoingId: "out", incomingId: "in", start: 3, duration: 1, kind: "dissolve" as const };
    expect(() => prepareComposition({ ...p, transitions: [{ ...base, id: "" }] })).toThrow(/unique and non-empty/);
    expect(() => prepareComposition({ ...p, transitions: [{ ...base, id: "same" }, { ...base, id: "same" }] })).toThrow(/unique and non-empty/);
  });
  it("draws actual overlapping sources in track order with balanced context state", () => {
    const calls: string[] = [];
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn((image: string) => calls.push(image)), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const p = project([track("a", 0), track("b", 1)], [clip("front", "b"), clip("back", "a")]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), layer => layer.clip.id as unknown as CanvasImageSource);
    expect(calls).toEqual(["back", "front"]);
    expect(context.save).toHaveBeenCalledTimes(3);
    expect(context.restore).toHaveBeenCalledTimes(3);
  });
  it("can composite normalized layers without clearing an already-painted base", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const p = project([track("overlay", 1)], [clip("overlay", "overlay")]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => ({ width: 200, height: 100 } as unknown as CanvasImageSource), { paintBackground: false });
    expect(context.fillRect).not.toHaveBeenCalled();
    expect(context.drawImage).toHaveBeenCalled();
  });
  it("applies normalized source crop in the composition renderer", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const p = project([track("a", 0)], [{ ...clip("cropped", "a"), transform: { ...clip("cropped", "a").transform, crop: { x: 0.25, y: 0.1, width: 0.5, height: 0.75 } } }]);
    const image = { width: 200, height: 100 } as unknown as CanvasImageSource;
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => image);
    expect(context.drawImage).toHaveBeenCalledWith(image, 50, 10, 100, 75, -640, -360, 1280, 720);
  });
  it("contains a source without stretching when fit mode is contain", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const base = clip("contained", "a");
    const p = project([track("a", 0)], [{ ...base, transform: { ...base.transform, fit: "contain" } }]);
    const image = { width: 200, height: 100 } as unknown as CanvasImageSource;
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => image);
    expect(context.drawImage).toHaveBeenCalledWith(image, -640, -320, 1280, 640);
  });

  it("rejects freeze frames outside the source range", () => {
    const p = project([track("a", 0)], [{ ...clip("freeze-invalid", "a"), freezeSourceTime: 99, sourceStart: 0, sourceEnd: 4 }]);
    expect(() => prepareComposition(p)).toThrow(/Freeze source time/);
  });

  it("treats the source end as exclusive for freeze frames", () => {
    const p = project([track("a", 0)], [{ ...clip("freeze-end", "a"), freezeSourceTime: 4, sourceStart: 0, sourceEnd: 4 }]);
    expect(() => prepareComposition(p)).toThrow(/Freeze source time/);
  });
  it("applies normalized flip metadata in the composition renderer", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const base = clip("flipped", "a");
    const p = project([track("a", 0)], [{ ...base, transform: { ...base.transform, flipX: true, flipY: true } }]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => ({ width: 200, height: 100 } as unknown as CanvasImageSource));
    expect(context.scale).toHaveBeenCalledWith(-1, -1);
  });
  it("applies normalized blend mode to each visual layer", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(), fillText: vi.fn(), globalCompositeOperation: "source-over" } as unknown as CanvasRenderingContext2D;
    const base = clip("blended", "a");
    const p = project([track("a", 0)], [{ ...base, transform: { ...base.transform, blendMode: "screen" } }]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => ({ width: 200, height: 100 } as unknown as CanvasImageSource));
    expect(context.globalCompositeOperation).toBe("screen");
  });
  it("renders normalized vector graphics without resolving an external asset", () => {
    const context = {
      save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
      scale: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
      stroke: vi.fn(), fill: vi.fn(), drawImage: vi.fn(), fillText: vi.fn(),
      filter: "none", globalAlpha: 1, globalCompositeOperation: "source-over",
    } as unknown as CanvasRenderingContext2D;
    const base = clip("graphic", "a");
    const graphic = { ...base, shape: "arrow" as const, shapeColor: "#22d3ee" };
    const p = project([track("a", 0)], [graphic]);
    renderCompositionFrame(context, p, prepareComposition(p)(3), () => { throw new Error("asset should not be requested"); });
    expect(context.stroke).toHaveBeenCalledTimes(1);
    expect(context.fill).toHaveBeenCalledTimes(1);
    expect(context.moveTo).toHaveBeenCalled();
    expect(context.closePath).toHaveBeenCalled();
    expect(context.drawImage).not.toHaveBeenCalled();
  });
  it("restores canvas state when a source resolver fails", () => {
    const context = { save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn() } as unknown as CanvasRenderingContext2D;
    const p = project([track("a", 0)], [clip("a", "a")]);
    expect(() => renderCompositionFrame(context, p, prepareComposition(p)(3), () => { throw new Error("decode failed"); })).toThrow("decode failed");
    expect(context.save).toHaveBeenCalledTimes(2);
    expect(context.restore).toHaveBeenCalledTimes(2);
  });
});
