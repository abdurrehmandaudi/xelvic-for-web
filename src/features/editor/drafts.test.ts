import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteDraft, inspectPackedDraftAssets, loadDraft, loadDraftWithRelink, packDraft, relinkPackedDraft, saveDraft, shouldPersistDraft, unpackDraft, waitForOwnerWrites } from "./drafts";
import type { Piece, Recipe } from "./doc";

const summary = { id: "draft-1", name: "My project", createdAt: 10, updatedAt: 20 };
function recipe(): Recipe {
  const file = new File(["video bytes"], "clip.mp4", { type: "video/mp4", lastModified: 123 });
  const first: Piece = { id: "first", file, url: "blob:old", span: 10, start: 0, end: 5,
    speed: 1, muted: false, width: 1920, height: 1080 };
  return { pieces: [first, { ...first, id: "second", start: 5, end: 10 }], words: [], look: "original", background: "#14213d", music: [], voice: null };
}

afterEach(() => vi.restoreAllMocks());

describe("editor draft serialization", () => {
  it("keeps one source for split clips and never saves temporary object URLs", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(row.assets).toHaveLength(1);
    expect(row.pieces.map(piece => piece.asset)).toEqual([0, 0]);
    expect(JSON.stringify(row)).not.toContain("blob:old");
  });

  it("restores local media and releases each regenerated URL once", async () => {
    const row = packDraft("account-1", summary, recipe(), null);
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:new");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const restored = unpackDraft(row);
    expect(restored.recipe.pieces[0].file.name).toBe("clip.mp4");
    expect(restored.recipe.background).toBe("#14213d");
    expect(await restored.recipe.pieces[1].file.text()).toBe("video bytes");
    expect(restored.recipe.pieces.map(piece => piece.url)).toEqual(["blob:new", "blob:new"]);
    expect(create).toHaveBeenCalledTimes(1);
    restored.release();
    restored.release();
    expect(revoke).toHaveBeenCalledTimes(1);
  });

  it("restores legacy drafts that do not have cover metadata", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    const legacy = { ...row, cover: undefined } as never;
    const restored = unpackDraft(legacy);
    expect(restored.cover).toBeNull();
    restored.release();
  });

  it("rejects a draft row belonging to another account", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(() => unpackDraft(row, "account-2")).toThrow("does not belong");
  });

  it("cleans created URLs if a draft references a missing file", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.pieces[1].asset = 99;
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:new");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    expect(() => unpackDraft(row)).toThrow("missing");
    expect(revoke).toHaveBeenCalledWith("blob:new");
  });

  it("repairs a packed missing asset without changing edit metadata", async () => {
    const row = packDraft("account-1", summary, recipe(), null);
    const repaired = relinkPackedDraft(row, [{ asset: 0, file: new File(["replacement"], "replacement.mp4", { type: "video/mp4" }) }]);
    const restored = unpackDraft(repaired);
    expect(restored.recipe.pieces.map(piece => piece.file.name)).toEqual(["replacement.mp4", "replacement.mp4"]);
    expect(restored.recipe.pieces.map(piece => piece.start)).toEqual([0, 5]);
    restored.release();
    expect(await repaired.assets[0].blob.text()).toBe("replacement");
  });

  it("accepts a valid extension when a relinked file has a generic MIME", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    const repaired = relinkPackedDraft(row, [{ asset: 0, file: new File(["replacement"], "replacement.mp4", { type: "application/octet-stream" }) }]);
    expect(repaired.assets[0].name).toBe("replacement.mp4");
  });

  it("rejects a packed relink with the wrong media kind", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(() => relinkPackedDraft(row, [{ asset: 0, file: new File(["audio"], "replacement.mp3", { type: "audio/mpeg" }) }])).toThrow("Incompatible replacement");
  });

  it("reports malformed overlay collections during relink recovery", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(() => relinkPackedDraft({ ...row, overlays: {} } as never, [])).toThrow("damaged");
  });

  it("reports damaged packed drafts before inspecting replacement files", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(() => relinkPackedDraft({ ...row, pieces: undefined } as never, [])).toThrow("damaged");
    expect(() => relinkPackedDraft(null as never, [])).toThrow("damaged");
  });

  it("turns a null persisted draft into a recovery error instead of a TypeError", () => {
    expect(() => unpackDraft(null as never)).toThrow("damaged");
    expect(() => inspectPackedDraftAssets(null as never)).toThrow("damaged");
  });

  it("rejects malformed optional draft collections before creating URLs", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    expect(() => unpackDraft({ ...row, words: null } as never)).toThrow("damaged");
    expect(() => unpackDraft({ ...row, music: {} } as never)).toThrow("damaged");
    expect(() => unpackDraft({ ...row, overlays: {} } as never)).toThrow("damaged");
  });

  it("rejects malformed persisted layout collections before recovery", () => {
    const row = packDraft("account-1", summary, recipe(), null, { trackFlags: {}, trackOrder: [], trackHeights: {}, clipTrackOverrides: {}, clipGroups: {} });
    expect(() => unpackDraft({ ...row, layout: { ...row.layout, trackOrder: null } } as never)).toThrow("damaged");
    expect(() => unpackDraft({ ...row, layout: { ...row.layout, trackFlags: null } } as never)).toThrow("damaged");
    expect(() => unpackDraft({ ...row, layout: { ...row.layout, transitions: {} } } as never)).toThrow("damaged");
  });

  it("lists packed asset availability without creating object URLs", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.assets[0].blob = new Blob();
    expect(inspectPackedDraftAssets(row)).toEqual([{ asset: 0, name: "clip.mp4", type: "video/mp4", available: false }]);
  });

  it("exposes missing referenced assets for recovery relinking", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.pieces[0].asset = 7;
    expect(inspectPackedDraftAssets(row)).toEqual([
      { asset: 0, name: "clip.mp4", type: "video/mp4", available: true },
      { asset: 7, name: "Missing asset 7", type: "", available: false },
    ]);
  });

  it("reports malformed packed assets as unavailable instead of throwing", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    (row.assets as unknown[])[0] = null;
    expect(inspectPackedDraftAssets(row)).toEqual([{ asset: 0, name: "Missing asset 0", type: "", available: false }]);
  });

  it("rejects malformed packed file metadata before creating recovery URLs", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.assets[0].name = null as unknown as string;
    expect(() => unpackDraft(row)).toThrow("media metadata");
  });

  it("repairs a referenced asset index missing from the packed table", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.pieces[0].asset = 7;
    const repaired = relinkPackedDraft(row, [{ asset: 7, file: new File(["replacement"], "relinked.mp4", { type: "video/mp4" }) }]);
    const restored = unpackDraft(repaired);
    expect(restored.recipe.pieces[0].file.name).toBe("relinked.mp4");
    restored.release();
  });

  it("requires an account and reports unavailable storage", async () => {
    expect(() => packDraft("", summary, recipe(), null)).toThrow("account");
    expect(() => packDraft(null as unknown as string, summary, recipe(), null)).toThrow("account");
    expect(() => packDraft("account-1", { ...summary, id: null as unknown as string }, recipe(), null)).toThrow("account");
    await expect(saveDraft("account-1", summary, recipe(), null)).rejects.toThrow("not available");
    await expect(loadDraft("account-1", "draft-1")).rejects.toThrow("not available");
    await expect(loadDraftWithRelink("account-1", "draft-1", [])).rejects.toThrow("not available");
  });

  it("rejects a save while deletion is in progress, then clears the tombstone on failure", async () => {
    const deletion = deleteDraft("account-1", summary.id).catch(() => undefined);
    await expect(saveDraft("account-1", summary, recipe(), null)).rejects.toThrow("deletion is already in progress");
    await deletion;
    await expect(saveDraft("account-1", summary, recipe(), null)).rejects.toThrow("not available");
  });

  it("rejects non-finite timestamps before a draft can enter persistence", () => {
    expect(() => packDraft("account-1", { ...summary, updatedAt: Number.NaN }, recipe(), null)).toThrow("valid creation and update timestamps");
    expect(() => packDraft("account-1", { ...summary, createdAt: Number.POSITIVE_INFINITY }, recipe(), null)).toThrow("valid creation and update timestamps");
  });

  it("rejects corrupted timestamp metadata during recovery", () => {
    const row = packDraft("account-1", summary, recipe(), null);
    row.updatedAt = Number.NaN;
    expect(() => unpackDraft(row)).toThrow("invalid creation or update timestamps");
  });

  it("uses an owner-scoped Web Lock when the browser provides one", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "locks");
    const request = vi.fn((_name: string, _options: { mode: "exclusive" }, callback: () => Promise<void>) => callback());
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
    try {
      await expect(saveDraft("account-1", summary, recipe(), null)).rejects.toThrow("not available");
      expect(request).toHaveBeenCalledWith("xelvic-draft:account-1", { mode: "exclusive" }, expect.any(Function));
    } finally {
      if (original) Object.defineProperty(navigator, "locks", original);
      else Reflect.deleteProperty(navigator, "locks");
    }
  });

  it("prevents an older cross-tab snapshot from replacing newer persisted state", () => {
    expect(shouldPersistDraft({ updatedAt: 30 }, { updatedAt: 20 })).toBe(false);
    expect(shouldPersistDraft({ updatedAt: 20 }, { updatedAt: 30 })).toBe(true);
    expect(shouldPersistDraft(undefined, { updatedAt: 20 })).toBe(true);
    expect(shouldPersistDraft({ updatedAt: Number.NaN }, { updatedAt: 20 })).toBe(true);
    expect(shouldPersistDraft(undefined, { updatedAt: Number.NaN })).toBe(false);
    expect(shouldPersistDraft({ updatedAt: 20 }, { updatedAt: Number.POSITIVE_INFINITY })).toBe(false);
  });

  it("waits for pending writes belonging to the requested owner before listing", async () => {
    let release!: () => void;
    const writes = new Map<string, Promise<void>>();
    const pending = new Promise<void>(resolve => { release = resolve; });
    writes.set(JSON.stringify(["account-1", "draft-1"]), pending);
    writes.set(JSON.stringify(["account-2", "draft-2"]), Promise.resolve());
    let settled = false;
    const waiting = waitForOwnerWrites("account-1", writes).then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    writes.delete(JSON.stringify(["account-1", "draft-1"]));
    release();
    await waiting;
    expect(settled).toBe(true);
  });

  it("also waits for an owner write enqueued while the first write settles", async () => {
    let resolveSecond!: () => void;
    const followUp = new Promise<void>(resolve => { resolveSecond = resolve; });
    let release!: () => void;
    const writes = new Map<string, Promise<void>>();
    const pending = new Promise<void>(resolve => {
      release = () => {
        writes.delete(JSON.stringify(["account-1", "draft-1"]));
        writes.set(JSON.stringify(["account-1", "draft-2"]), followUp);
        resolve();
      };
    });
    writes.set(JSON.stringify(["account-1", "draft-1"]), pending);
    let settled = false;
    const waiting = waitForOwnerWrites("account-1", writes).then(() => { settled = true; });
    await Promise.resolve();
    release();
    await Promise.resolve();
    expect(settled).toBe(false);
    writes.delete(JSON.stringify(["account-1", "draft-2"]));
    resolveSecond();
    await waiting;
    expect(settled).toBe(true);
  });

  it("records the owner separately even when different accounts use the same draft ID", () => {
    const first = packDraft("account-1", summary, recipe(), null);
    const second = packDraft("account-2", summary, recipe(), null);
    expect([first.ownerId, first.id]).toEqual(["account-1", "draft-1"]);
    expect([second.ownerId, second.id]).toEqual(["account-2", "draft-1"]);
  });

  it("snapshots the recipe instead of retaining mutable edit objects", () => {
    const current = recipe();
    current.words.push({ id: "caption", text: "before", x: 0.5, y: 0.8, size: 40, color: "white", start: 1, end: 3 });
    const row = packDraft("account-1", summary, current, null);
    current.words[0].text = "after";
    current.pieces[0].end = 3;
    expect(row.words[0].text).toBe("before");
    expect(row.pieces[0].end).toBe(5);
    expect(row.words[0].start).toBe(1);
    expect(row.words[0].end).toBe(3);
  });

  it("snapshots nested clip and layer metadata before async persistence", () => {
    const current = recipe();
    current.pieces[0].transform = { x: 0.1, scale: 1.2 };
    current.pieces[0].keyframes = { x: [{ time: 0, value: 0.1, interpolation: "linear" }] };
    current.music = [{ id: "music", file: new File(["audio"], "music.wav", { type: "audio/wav" }), url: "blob:music", gain: 1, at: 0, seconds: 2, keyframes: [{ time: 0, value: 0.5, interpolation: "linear" }] }];
    const row = packDraft("account-1", summary, current, null);
    current.pieces[0].transform.x = 0.9;
    current.pieces[0].keyframes!.x![0].value = 0.8;
    current.music[0].keyframes![0].value = 0.1;
    expect(row.pieces[0].transform?.x).toBe(0.1);
    expect(row.pieces[0].keyframes?.x?.[0].value).toBe(0.1);
    expect(row.music[0].keyframes?.[0].value).toBe(0.5);
  });

  it("snapshots nested overlay render metadata before async persistence", () => {
    const current = recipe();
    current.overlays = [{
      id: "overlay", file: new File(["image"], "overlay.png", { type: "image/png" }), url: "blob:overlay",
      kind: "image", start: 0, end: 2, x: 0.5, y: 0.5, width: 0.4, height: 0.4,
      crop: { x: 0, y: 0, width: 1, height: 1 },
      effectKeyframes: [{ time: 0, value: 0.2, interpolation: "linear" }],
      effectStack: [{ effect: "blur", amount: 0.2 }],
      adjustments: { brightness: 0.2 },
      adjustmentKeyframes: { brightness: [{ time: 0, value: 0.2, interpolation: "linear" }] },
      keyframes: { x: [{ time: 0, value: 0.5, interpolation: "linear" }] },
    }];
    const row = packDraft("account-1", summary, current, null);
    const overlay = current.overlays[0];
    overlay.crop!.x = 0.7;
    overlay.effectKeyframes![0].value = 0.8;
    overlay.effectStack![0].amount = 0.9;
    overlay.adjustments!.brightness = 0.9;
    overlay.adjustmentKeyframes!.brightness![0].value = 0.9;
    overlay.keyframes!.x![0].value = 0.9;
    expect(row.overlays?.[0].crop?.x).toBe(0);
    expect(row.overlays?.[0].effectKeyframes?.[0].value).toBe(0.2);
    expect(row.overlays?.[0].effectStack?.[0].amount).toBe(0.2);
    expect(row.overlays?.[0].adjustments?.brightness).toBe(0.2);
    expect(row.overlays?.[0].adjustmentKeyframes?.brightness?.[0].value).toBe(0.2);
    expect(row.overlays?.[0].keyframes?.x?.[0].value).toBe(0.5);
  });

  it("persists normalized track layout without retaining mutable references", () => {
    const layout = { trackFlags: { "audio-1": { muted: true, solo: false } }, trackOrder: ["audio-1", "text-overlay"], trackHeights: { "audio-1": 64 }, clipTrackOverrides: { music: "audio-1" }, clipGroups: { music: "group-1" }, trackNames: { "audio-1": "Dialogue" }, trackCollapsed: { "audio-1": true }, extraTracks: [{ id: "custom-track-1", name: "FX", kind: "audio" as const, order: 2, hidden: false, muted: false, solo: false, locked: false }], transitions: [{ id: "transition-1", outgoingId: "one", incomingId: "two", start: 1, duration: 0.5, kind: "dissolve" as const }], exportFps: 24, exportFormat: "webm" as const, exportWidth: 1440, exportVideoBitrate: 8_000_000, exportAudioBitrate: 192_000, masterGain: 0.8, snapping: false, canvasRatio: 0.5625 };
    const row = packDraft("account-1", summary, recipe(), null, layout);
    layout.trackFlags["audio-1"].muted = false;
    layout.trackOrder.reverse();
    expect(row.layout).toEqual({ trackFlags: { "audio-1": { muted: true, solo: false } }, trackOrder: ["audio-1", "text-overlay"], trackHeights: { "audio-1": 64 }, clipTrackOverrides: { music: "audio-1" }, clipGroups: { music: "group-1" }, trackNames: { "audio-1": "Dialogue" }, trackCollapsed: { "audio-1": true }, extraTracks: [{ id: "custom-track-1", name: "FX", kind: "audio" as const, order: 2, hidden: false, muted: false, solo: false, locked: false }], transitions: [{ id: "transition-1", outgoingId: "one", incomingId: "two", start: 1, duration: 0.5, kind: "dissolve" }], exportFps: 24, exportFormat: "webm", exportWidth: 1440, exportVideoBitrate: 8_000_000, exportAudioBitrate: 192_000, masterGain: 0.8, snapping: false, canvasRatio: 0.5625 });
    const restored = unpackDraft(row);
    expect(restored.layout).toEqual(row.layout);
    restored.release();
  });
  it("round-trips primary canvas transforms with media metadata", () => {
    const current = recipe();
    current.pieces[0].transform = { x: 0.1, y: -0.05, scale: 1.3, rotation: 14, flipY: true };
    current.pieces[0].crop = { x: 0.1, y: 0.2, width: 0.7, height: 0.6 };
    current.pieces[0].adjustmentKeyframes = { brightness: [{ time: 0, value: 0, interpolation: "linear" }, { time: 2, value: .4, interpolation: "linear" }] };
    const row = packDraft("account-1", summary, current, null);
    const restored = unpackDraft(row);
    expect(restored.recipe.pieces[0].transform).toEqual(current.pieces[0].transform);
    expect(restored.recipe.pieces[0].crop).toEqual(current.pieces[0].crop);
    expect(restored.recipe.pieces[0].adjustmentKeyframes).toEqual(current.pieces[0].adjustmentKeyframes);
    restored.release();
  });
  it("round-trips original clip audio controls", () => {
    const current = recipe();
    current.pieces[0].gain = 0.35;
    current.pieces[0].pan = -0.4;
    current.pieces[0].fadeIn = 0.8;
    current.pieces[0].fadeOut = 1.1;
    const row = packDraft("account-1", summary, current, null);
    const restored = unpackDraft(row);
    expect(restored.recipe.pieces[0]).toMatchObject({ gain: 0.35, pan: -0.4, fadeIn: 0.8, fadeOut: 1.1 });
    restored.release();
  });
});
