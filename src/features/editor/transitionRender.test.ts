import { describe, expect, it } from "vitest";
import { transitionVisualState } from "./transitionRender";
import type { CompositionFrame } from "./composition";

const frame = (visuals: CompositionFrame["visuals"]): CompositionFrame => ({ visuals, audio: [] });
const layer = (id: string, opacity: number, transitionOverlay?: { opacity: number; color: string }) => ({
  clip: { id } as never,
  track: {} as never,
  sourceTime: 0, x: 0, y: 0, width: 1, height: 1, rotation: 0, opacity, volume: 0, transitionOverlay,
});

describe("shared transition render state", () => {
  it("clamps clip opacity and keeps the strongest overlay wash", () => {
    const state = transitionVisualState(frame([layer("out", -1), layer("in", 1.4, { opacity: .25, color: "#000" }), layer("top", .5, { opacity: .8, color: "#fff" })]));
    expect(state.opacity.get("out")).toBe(0);
    expect(state.opacity.get("in")).toBe(1);
    expect(state.overlay).toEqual({ opacity: .8, color: "#fff" });
  });
  it("carries transition motion into the live preview state", () => {
    const source = { ...layer("moving", 1), transitionOffsetX: .4, transitionOffsetY: -.2, transitionScale: .9, transitionRotation: 22, transitionBlur: 6 };
    const state = transitionVisualState(frame([source]));
    expect(state.motion.get("moving")).toEqual({ x: .4, y: -.2, scale: .9, rotation: 22, blur: 6 });
  });
});
