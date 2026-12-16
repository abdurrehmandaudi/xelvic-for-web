import { describe, expect, it } from "vitest";
import { fitTransitionWindow, transitionDropPair, transitionDuration, transitionMix } from "./transitions";

describe("transition calculation", () => {
  it("crossfades incoming over outgoing and clamps endpoints", () => {
    expect(transitionMix("dissolve", -1).incoming).toBe(0);
    expect(transitionMix("dissolve", 0.5).incoming).toBe(0.5);
    expect(transitionMix("dissolve", 2).incoming).toBe(1);
  });
  it("dips fully to the selected color between source frames", () => {
    expect(transitionMix("dip-white", 0.5)).toEqual({ outgoing: 0, incoming: 1, overlay: 1, overlayColor: "#ffffff" });
    expect(transitionMix("dip-black", 0).overlay).toBe(0);
    expect(transitionMix("dip-black", 1).overlay).toBe(0);
  });
  it("supports explicit fade and cross-dissolve aliases", () => {
    expect(transitionMix("cross-dissolve", 0.5)).toEqual(transitionMix("dissolve", 0.5));
    expect(transitionMix("fade", 0.5)).toEqual({ outgoing: 0, incoming: 1, overlay: 1, overlayColor: "#000000" });
  });
  it("keeps motion transitions fully opaque while the incoming layer moves", () => {
    expect(transitionMix("slide-left", 0.5)).toEqual({ outgoing: 1, incoming: 1, overlay: 0, overlayColor: "#000000" });
    expect(transitionMix("zoom-in", 0)).toEqual(transitionMix("zoom-in", 1));
  });
  it("supports blur, push, spin and flash transition families", () => {
    expect(transitionMix("blur", 0.5).overlay).toBe(0);
    expect(transitionMix("push", 0.5).incoming).toBe(1);
    expect(transitionMix("spin", 0.5).outgoing).toBe(1);
    expect(transitionMix("flash", 0.5)).toEqual({ outgoing: 1, incoming: 1, overlay: 1, overlayColor: "#ffffff" });
  });
  it("limits overlap to both available source handles", () => {
    expect(transitionDuration(4, 3, 2)).toBe(2);
    expect(transitionDuration(4, 3, -1)).toBe(0);
    expect(() => transitionDuration(NaN, 1, 1)).toThrow();
  });
  it("rebases edited duration to the overlap end and rejects non-overlapping clips", () => {
    expect(fitTransitionWindow(4, 0, 5, 3, 4)).toEqual({ start: 3, duration: 2 });
    expect(fitTransitionWindow(1, 0, 2, 3, 2)).toBeNull();
    expect(() => fitTransitionWindow(NaN, 0, 1, 0, 1)).toThrow(/finite/);
  });
  it("resolves transition drops to the boundary on the correct side", () => {
    expect(transitionDropPair(109, 100, 20, { id: "b" }, { id: "a" }, { id: "c" })).toEqual({ outgoingId: "a", incomingId: "b" });
    expect(transitionDropPair(118, 100, 20, { id: "b" }, { id: "a" }, { id: "c" })).toEqual({ outgoingId: "b", incomingId: "c" });
    expect(transitionDropPair(118, 100, 20, { id: "b" }, { id: "a" })).toBeNull();
    expect(transitionDropPair(Number.NaN, 100, 20, { id: "b" }, { id: "a" }, { id: "c" })).toBeNull();
  });
});
