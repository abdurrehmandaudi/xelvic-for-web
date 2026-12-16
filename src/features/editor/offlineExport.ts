import { createFileExportTarget } from "./exportTarget";
import { retainExportFile } from "./exportFiles";
import { pieceFrameTimestamps, planFrames } from "./framePlan";
import { pieceRun, runLength, validatePieceTiming, type Recipe } from "./doc";
import { PcmRateMapper } from "./pcmRateMapper";
import { openOfflineLayers } from "./offlineAudioMixer";
import { renderWords } from "./renderWords";
import { effectCss, normalizeCrop, renderOverlayFrame, renderOverlays, resolveColorAdjustments } from "./renderOverlays";
import { overlayFrameTimestamps, overlaySourceTime } from "./overlayTime";
import { lookByKey } from "../camera/looks";
import { normalizeExportSettings, type ExportSettings } from "./exportSettings";
import { prepareComposition, type CompositionProject } from "./composition";
import { transitionVisualState } from "./transitionRender";
import { paintBackground } from "./background";
import { prepareKeyframes } from "./keyframes";
import { sliceAudioRange } from "./audioRange";
import { isVisualClipVisible } from "./exportPolicy";
import { applyPieceAudioGain } from "./pieceAudio";

export interface OfflineExportOptions {
  width: number;
  height: number;
  fps: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  fileBacked?: boolean;
  settings?: Partial<ExportSettings>;
  /** Optional project-time render window. Source media remains untouched. */
  rangeStart?: number;
  rangeEnd?: number;
  /** Optional normalized composition used for shared transition opacity. */
  composition?: CompositionProject;
  masterGain?: number;
}

/** Project-time audio window for a video overlay. */
export function overlayAudioProjectSeconds(overlay: Pick<NonNullable<Recipe["overlays"]>[number], "start" | "end" | "sourceStart" | "sourceDuration">): number {
  const projectDuration = Math.max(0, overlay.end - overlay.start);
  const sourceStart = Math.max(0, overlay.sourceStart ?? 0);
  const sourceAvailable = overlay.sourceDuration == null
    ? projectDuration
    : Math.max(0, overlay.sourceDuration - sourceStart);
  return Math.min(projectDuration, sourceAvailable);
}

/** Plan bounded silent base blocks for timelines without original audio. */
export function silentAudioBlockFrames(startFrame: number, endFrame: number, blockSize = 4096): Array<{ start: number; count: number }> {
  if (!Number.isSafeInteger(startFrame) || !Number.isSafeInteger(endFrame) || endFrame < startFrame || !Number.isSafeInteger(blockSize) || blockSize < 1) throw new RangeError("Invalid silent audio range.");
  const blocks: Array<{ start: number; count: number }> = [];
  for (let start = startFrame; start < endFrame; start += blockSize) blocks.push({ start, count: Math.min(blockSize, endFrame - start) });
  return blocks;
}

/** Ensure normalized export composition still contains every editable recipe item. */
export function validateCompositionCoverage(recipe: Recipe, composition: CompositionProject): void {
  const expected = [
    ...recipe.pieces.map(item => ({ id: item.id, kind: "video" as const })),
    ...(recipe.overlays ?? []).map(item => ({ id: item.id, kind: item.kind === "video" ? "video" as const : "image" as const })),
    ...recipe.music.map(item => ({ id: item.id, kind: "audio" as const })),
    ...(recipe.voice ? [{ id: recipe.voice.id, kind: "audio" as const }] : []),
    ...recipe.words.map(item => ({ id: item.id, kind: "text" as const })),
  ];
  const expectedById = new Map(expected.map(item => [item.id, item.kind]));
  const present = new Set(composition.clips.map(item => item.id));
  const duplicateIds = composition.clips.filter((item, index, all) => all.findIndex(candidate => candidate.id === item.id) !== index).map(item => item.id);
  if (duplicateIds.length) throw new Error(`Export composition contains duplicate clip IDs: ${[...new Set(duplicateIds)].slice(0, 5).join(", ")}.`);
  const missing = expected.filter(item => !present.has(item.id));
  if (missing.length) throw new Error(`Export composition omitted editor items: ${missing.slice(0, 5).map(item => item.id).join(", ")}${missing.length > 5 ? "…" : ""}.`);
  const unknown = composition.clips.filter(item => !expectedById.has(item.assetId));
  if (unknown.length) throw new Error(`Export composition references unknown media: ${unknown.slice(0, 5).map(item => item.assetId).join(", ")}${unknown.length > 5 ? "…" : ""}.`);
  const incompatible = composition.clips.filter(item => expectedById.get(item.assetId) !== item.kind);
  if (incompatible.length) throw new Error(`Export composition media kinds do not match editor assets: ${incompatible.slice(0, 5).map(item => item.id).join(", ")}.`);
}

/**
 * Validate the deterministic publishing pipeline before opening codecs or
 * allocating the file-backed export target. It must not silently discard any
 * editor state.
 */
export function validateOfflinePrototype(recipe: Recipe, options: OfflineExportOptions): void {
  if (!Number.isFinite(options.masterGain ?? 1) || (options.masterGain ?? 1) < 0 || (options.masterGain ?? 1) > 1) throw new Error("Master volume must be between 0 and 1.");
  const settings = normalizeExportSettings({ width: options.width, height: options.height, fps: options.fps, ...options.settings });
  if (!recipe.pieces.length) throw new Error("At least one video clip is required.");
  recipe.pieces.forEach(validatePieceTiming);
  if (settings.width !== options.width || settings.height !== options.height || settings.fps !== options.fps) {
    throw new Error("Export settings must be normalized before encoding.");
  }
  const duration = runLength(recipe.pieces);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Export requires a positive finite duration.");
  const start = options.rangeStart ?? 0;
  const end = options.rangeEnd ?? duration;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration) throw new Error("Export range is invalid.");
  // Validate the normalized state as part of the same preflight. The legacy
  // recipe checks media/timing, but transitions, track compatibility and
  // normalized clip bounds must not be bypassed before encoder allocation.
  if (options.composition) {
    validateCompositionCoverage(recipe, options.composition);
    prepareComposition(options.composition);
  }
  // Validate source ranges without consuming the complete lazy frame plan.
  planFrames(recipe.pieces, options.fps).next();
}

/**
 * Deterministic MP4 publishing pipeline. Produces a file-backed MP4 when the
 * caller requests it, with precise frame timestamps, normalized composition,
 * and mixed original/added audio. Unsupported edits fail explicitly rather
 * than being silently dropped.
 */
export async function exportOfflinePrototype(recipe: Recipe, options: OfflineExportOptions): Promise<Blob> {
  validateOfflinePrototype(recipe, options);
  const settings = normalizeExportSettings({ width: options.width, height: options.height, fps: options.fps, ...options.settings });
  const projectDuration = runLength(recipe.pieces);
  const rangeStart = options.rangeStart ?? 0;
  const rangeEnd = options.rangeEnd ?? projectDuration;
  const abortError = () => new DOMException("Export cancelled.", "AbortError");
  const taskAbort = new AbortController();
  const checkAbort = () => { if (options.signal?.aborted || taskAbort.signal.aborted) throw abortError(); };
  checkAbort();
  const media = await import("mediabunny");
  const evaluateComposition = options.composition ? prepareComposition(options.composition) : null;
  checkAbort();
  if (!(await media.canEncodeVideo("avc", { width: settings.width, height: settings.height, frameRate: settings.fps, bitrate: settings.videoBitrate }))) {
    throw new Error("This browser cannot encode the requested H.264 video.");
  }
  checkAbort();

  const canvas = document.createElement("canvas");
  canvas.width = settings.width;
  canvas.height = settings.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("A canvas could not be created.");
  let disk: Awaited<ReturnType<typeof createFileExportTarget>> | null = null;
  if (options.fileBacked) disk = await createFileExportTarget();
  const target = disk ? null : new media.BufferTarget();
  let retained = false;
  let output: InstanceType<typeof media.Output> | null = null;
  let videoSource: InstanceType<typeof media.CanvasSource> | null = null;
  const inputs = new Set<InstanceType<typeof media.Input>>();
  let started = false;
  const abort = () => {
    taskAbort.abort();
    if (started && output?.state === "started") void output.cancel().catch(() => undefined);
  };
  options.signal?.addEventListener("abort", abort, { once: true });
  const images = new Map<string, ImageBitmap>();
  const videoLayers = new Map<string, { sink: InstanceType<typeof media.VideoSampleSink>; origin: number; iterator?: AsyncGenerator<import("mediabunny").VideoSample | null, void, unknown> }>();
  try {
    // File-backed target creation can involve an asynchronous OPFS operation.
    // The abort listener is installed just before this scope, so re-check
    // inside the ownership scope and let finally dispose a target allocated
    // just before cancellation arrived.
    checkAbort();
    // Keep all encoder construction inside the ownership scope. If Output,
    // CanvasSource or track initialization throws, the OPFS target is still
    // disposed by the finally block below.
    output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: false }), target: disk?.target ?? target! });
    videoSource = new media.CanvasSource(canvas, { codec: "avc", bitrate: settings.videoBitrate });
    output.addVideoTrack(videoSource, { frameRate: settings.fps });
    for (const overlay of recipe.overlays ?? []) {
      checkAbort();
      if (!isVisualClipVisible(overlay.id, options.composition)) continue;
      if (overlay.kind === "video") {
        const input = new media.Input({ source: new media.BlobSource(overlay.file), formats: media.ALL_FORMATS });
        inputs.add(input);
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode())) throw new Error("An overlay video cannot be decoded.");
        videoLayers.set(overlay.id, { sink: new media.VideoSampleSink(track), origin: await input.getFirstTimestamp() });
      } else images.set(overlay.id, await createImageBitmap(overlay.file));
    }
    const inputFor = async (pieceIndex: number) => {
      const input = new media.Input({ source: new media.BlobSource(recipe.pieces[pieceIndex].file), formats: media.ALL_FORMATS });
      inputs.add(input);
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error("The video format cannot be decoded in this browser.");
      return { input, sink: new media.VideoSampleSink(track), origin: await input.getFirstTimestamp() };
    };
    let activeIndex = 0;
    let active = await inputFor(0);
    const sequentialSamples = (pieceIndex: number, current: typeof active) => recipe.pieces[pieceIndex].reverse ? null : current.sink.samplesAtTimestamps(pieceFrameTimestamps(recipe.pieces, settings.fps, pieceIndex, current.origin, rangeStart, rangeEnd));
    const selectedRange = rangeStart > 0 || rangeEnd < projectDuration;
    // MediaBunny's timestamp iterator is fast for a complete project, but a
    // sparse/offset long source can expose decoder timestamps outside a short
    // selected window. Seek each visible frame for ranged exports so the
    // encoded timeline cannot inherit that source-time gap.
    let sampleIterator = selectedRange ? null : sequentialSamples(0, active);
    let audioSource: InstanceType<typeof media.AudioSampleSource> | null = null;
    const outputRate = 48_000;
    const outputChannels = 2;
    const layers = [...recipe.music, ...(recipe.voice ? [recipe.voice] : []), ...(recipe.overlays ?? []).filter(item => item.kind === "video" && item.audio).map(item => ({
      id: item.id, file: item.file, url: item.url, at: item.start, sourceStart: Math.max(0, item.sourceStart ?? 0), seconds: overlayAudioProjectSeconds(item), gain: 1, optionalAudio: true,
    }))];
    // Do not allocate a silent AAC track merely because a video clip is
    // unmuted. Long or video-only sources legitimately have no audio track;
    // probing before Output.start keeps the muxed duration video-only instead
    // of manufacturing a phantom audio timeline.
    const probeAudioTrack = async (file: File) => {
      checkAbort();
      const probe = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
      try { const track = await probe.getPrimaryAudioTrack(); checkAbort(); return track; }
      finally { probe.dispose(); }
    };
    let hasAudioTrack = false;
    for (const piece of recipe.pieces) {
      checkAbort();
      if (!piece.muted && await probeAudioTrack(piece.file)) { hasAudioTrack = true; break; }
    }
    for (const layer of layers) {
      checkAbort();
      if (await probeAudioTrack(layer.file)) hasAudioTrack = true;
      else if (!layer.optionalAudio) throw new Error(`The audio track ${layer.file.name} could not be decoded.`);
    }
    let videoProgress = 0;
    let audioProgress = layers.length || recipe.pieces.some(piece => !piece.muted) ? 0 : 1;
    let lastProgress = 0;
    const reportProgress = () => {
      // Video decoding dominates work, while audio is a separate concurrent
      // stage. Keep the callback monotonic and reserve the final 2% for mux
      // finalization rather than reporting a misleading 100% early.
      const value = Math.min(0.98, 0.98 * (videoProgress * 0.7 + audioProgress * 0.3));
      if (value > lastProgress) { lastProgress = value; options.onProgress?.(value); }
    };
    // A video-only project has no audio worker to advance this stage. Mark it
    // complete immediately so progress reflects the actual remaining work
    // instead of appearing stuck near the video-only 70% boundary.
    if (!hasAudioTrack) {
      audioProgress = 1;
    }
    if (hasAudioTrack) {
      if (!(await media.canEncodeAudio("aac", { numberOfChannels: outputChannels, sampleRate: outputRate, bitrate: settings.audioBitrate }))) {
        throw new Error("This browser cannot encode the original audio as AAC.");
      }
      audioSource = new media.AudioSampleSource({ codec: "aac", bitrate: settings.audioBitrate });
      output.addAudioTrack(audioSource);
    }
    checkAbort();
    await output.start();
    started = true;
    const audio = async () => {
      if (!audioSource) return;
      const layerMixer = await openOfflineLayers(media, layers, inputs, checkAbort, options.masterGain);
      try {
      let previousFrames = 0;
      let elapsed = 0;
      for (const piece of recipe.pieces) {
        checkAbort();
        const beginFrames = previousFrames;
        elapsed += pieceRun(piece);
        previousFrames = Math.round(elapsed * outputRate);
        const input = new media.Input({ source: new media.BlobSource(piece.file), formats: media.ALL_FORMATS });
        inputs.add(input);
        try {
          const origin = await input.getFirstTimestamp();
          const start = origin + piece.start, end = origin + piece.end;
          // Reverse playback is rendered by seeking video frames backwards;
          // source audio is intentionally omitted because forward PCM cannot
          // represent reversed timing without a separate reverse resampler.
          const track = piece.muted || piece.reverse || piece.freeze ? null : await input.getPrimaryAudioTrack();
          if (track && !(await track.canDecode())) throw new Error("The original audio cannot be decoded in this browser.");
          const mapper = new PcmRateMapper(start, piece.end - piece.start, piece.speed, outputRate, outputChannels, async (data, timestamp) => {
            checkAbort();
            const sliced = sliceAudioRange(data, outputChannels, outputRate, beginFrames + Math.round(timestamp * outputRate), rangeStart, rangeEnd);
            if (!sliced) return;
            applyPieceAudioGain(sliced.data, piece, timestamp, outputRate);
            await layerMixer.mix(sliced.data, sliced.projectTime, outputRate);
            const out = new media.AudioSample({ data: sliced.data, format: "f32-planar", numberOfChannels: outputChannels, sampleRate: outputRate, timestamp: sliced.timestamp });
            try { await audioSource!.add(out); } finally { out.close(); }
          }, 4096, previousFrames - beginFrames);
          if (track) {
            const sink = new media.AudioSampleSink(track);
            for await (const sample of sink.samples(start, end)) {
              try {
                checkAbort();
                if (sample.numberOfChannels < 1 || sample.numberOfChannels > 2) throw new Error("Only mono and stereo source audio is supported.");
                for (let offset = 0; offset < sample.numberOfFrames; offset += 16384) {
                  checkAbort();
                  const count = Math.min(16384, sample.numberOfFrames - offset);
                  const planes = Array.from({ length: sample.numberOfChannels }, (_, channel) => {
                    const data = new Float32Array(count);
                    sample.copyTo(data, { planeIndex: channel, format: "f32-planar", frameOffset: offset, frameCount: count });
                    return data;
                  });
                  if (planes.length === 1) planes.push(planes[0]);
                  await mapper.push(sample.timestamp + offset / sample.sampleRate, planes, sample.sampleRate);
                }
              } finally { sample.close(); }
            }
          } else {
            // A project may contain only added music/voice (or a muted video
            // clip).  In that case there is no source PCM to drive the mapper,
            // but the added layers still need a deterministic timeline to mix
            // into.  Emit bounded silent base blocks so layerMixer is invoked
            // and the encoder receives the delayed audio at the right time.
            const projectFrames = Math.max(0, previousFrames - beginFrames);
            for (const block of silentAudioBlockFrames(0, projectFrames)) {
              checkAbort();
              const base = new Float32Array(block.count * outputChannels);
              const sliced = sliceAudioRange(base, outputChannels, outputRate, beginFrames + block.start, rangeStart, rangeEnd);
              if (!sliced) continue;
              await layerMixer.mix(sliced.data, sliced.projectTime, outputRate);
              const out = new media.AudioSample({ data: sliced.data, format: "f32-planar", numberOfChannels: outputChannels, sampleRate: outputRate, timestamp: sliced.timestamp });
              try { await audioSource.add(out); } finally { out.close(); }
            }
          }
          checkAbort();
          await mapper.finish();
        } finally { input.dispose(); inputs.delete(input); }
      }
      audioProgress = 1;
      reportProgress();
      } finally { await layerMixer.close(); }
    };
    const video = async () => {
      // Never use the source/project clock as the muxer clock. Long files can
      // carry a non-zero or sparse media timestamp origin; selected exports
      // must still start at zero and advance contiguously by the visible frame
      // duration. The source clock remains available to decode the right frame.
      let outputTime = 0;
      for (const frame of planFrames(recipe.pieces, settings.fps)) {
        checkAbort();
        if (frame.time + frame.duration <= rangeStart) continue;
        if (frame.time >= rangeEnd) break;
        if (frame.pieceIndex !== activeIndex) {
          await sampleIterator?.return(undefined);
          active.input.dispose(); inputs.delete(active.input);
          activeIndex = frame.pieceIndex;
          active = await inputFor(activeIndex);
          sampleIterator = sequentialSamples(activeIndex, active);
        }
        const sample = sampleIterator ? (await sampleIterator.next()).value : await active.sink.getSample(active.origin + frame.sourceTime);
        if (!sample) throw new Error("A video frame could not be decoded.");
        try {
          const transitionState = evaluateComposition ? transitionVisualState(evaluateComposition(frame.time)) : null;
          const opacityFor = (id: string) => transitionState?.opacity.get(id) ?? 1;
          const motionFor = (id: string) => transitionState?.motion.get(id) ?? { x: 0, y: 0, scale: 1, rotation: 0, blur: 0 };
          const primaryPiece = recipe.pieces[frame.pieceIndex];
          const crop = normalizeCrop(primaryPiece.crop);
          const sourceWidth = sample.displayWidth * crop.width, sourceHeight = sample.displayHeight * crop.height;
          const scale = primaryPiece.fit === "contain" ? Math.min(options.width / sourceWidth, options.height / sourceHeight) : Math.max(options.width / sourceWidth, options.height / sourceHeight);
          const width = sourceWidth * scale, height = sourceHeight * scale;
          const primaryTransform = primaryPiece.transform ?? {};
          const keyframeValue = (field: "x" | "y" | "scale" | "rotation" | "opacity", base: number) => prepareKeyframes(primaryPiece.keyframes?.[field] ?? [], base)(frame.time);
          const transformX = keyframeValue("x", primaryTransform.x ?? 0);
          const transformY = keyframeValue("y", primaryTransform.y ?? 0);
          const transformScale = Math.max(0.1, keyframeValue("scale", primaryTransform.scale ?? 1));
          const transformRotation = keyframeValue("rotation", primaryTransform.rotation ?? 0);
          const pieceOpacity = Math.max(0, Math.min(1, keyframeValue("opacity", primaryPiece.opacity ?? 1)));
          const transitionMotion = motionFor(primaryPiece.id);
          paintBackground(context, recipe.background, options.width, options.height);
          if (recipe.background === "blur-video") {
            context.save();
            context.filter = "blur(28px)";
            context.globalAlpha = 0.58;
            sample.draw(context, crop.x * sample.displayWidth, crop.y * sample.displayHeight, sourceWidth, sourceHeight, 0, 0, options.width, options.height);
            context.restore();
          }
          context.filter = lookByKey(recipe.look).css;
          const primaryEffect = effectCss(primaryPiece.effect ?? "none", prepareKeyframes(primaryPiece.effectKeyframes ?? [], primaryPiece.effectAmount ?? 1)(frame.time), resolveColorAdjustments(primaryPiece.adjustments, primaryPiece.adjustmentKeyframes, frame.time));
          if (primaryEffect) context.filter = [context.filter === "none" ? "" : context.filter, primaryEffect].filter(Boolean).join(" ");
          if (transitionMotion.blur > 0) context.filter = [context.filter === "none" ? "" : context.filter, `blur(${transitionMotion.blur}px)`].filter(Boolean).join(" ");
          const transformed = Boolean(transformX || transformY || transformRotation || transitionMotion.x || transitionMotion.y || transitionMotion.rotation || transitionMotion.scale !== 1 || primaryTransform.flipX || primaryTransform.flipY || transformScale !== 1 || pieceOpacity !== 1);
          if (isVisualClipVisible(primaryPiece.id, options.composition) && transformed && typeof context.save === "function") {
            context.save();
            context.translate(options.width / 2 + (transformX + transitionMotion.x) * options.width, options.height / 2 + (transformY + transitionMotion.y) * options.height);
            context.rotate(((transformRotation + transitionMotion.rotation) * Math.PI) / 180);
            const effectTransformScale = primaryPiece.effect === "zoom" ? 1 + 0.2 * prepareKeyframes(primaryPiece.effectKeyframes ?? [], primaryPiece.effectAmount ?? 1)(frame.time) : 1;
            const effectMirror = primaryPiece.effect === "mirror";
            context.scale((primaryTransform.flipX ? -1 : 1) * (effectMirror ? -1 : 1) * transformScale * effectTransformScale * transitionMotion.scale, (primaryTransform.flipY ? -1 : 1) * transformScale * effectTransformScale * transitionMotion.scale);
            context.globalAlpha = pieceOpacity * (primaryPiece.effect === "fade" ? 1 - prepareKeyframes(primaryPiece.effectKeyframes ?? [], primaryPiece.effectAmount ?? 1)(frame.time) : 1) * opacityFor(primaryPiece.id);
            sample.draw(context, crop.x * sample.displayWidth, crop.y * sample.displayHeight, sourceWidth, sourceHeight, -width / 2, -height / 2, width, height);
            context.restore();
          } else if (isVisualClipVisible(primaryPiece.id, options.composition)) {
            context.globalAlpha = pieceOpacity * (primaryPiece.effect === "fade" ? 1 - prepareKeyframes(primaryPiece.effectKeyframes ?? [], primaryPiece.effectAmount ?? 1)(frame.time) : 1) * opacityFor(primaryPiece.id);
            sample.draw(context, crop.x * sample.displayWidth, crop.y * sample.displayHeight, sourceWidth, sourceHeight, (options.width - width) / 2, (options.height - height) / 2, width, height);
          }
          context.globalAlpha = 1;
          context.filter = 'none';
          for (const overlay of recipe.overlays ?? []) {
            if (!isVisualClipVisible(overlay.id, options.composition)) continue;
            const time = overlaySourceTime(overlay, frame.time);
            if (time === null) continue;
            const layer = videoLayers.get(overlay.id);
            if (layer) {
              layer.iterator ??= layer.sink.samplesAtTimestamps(overlayFrameTimestamps(overlay, settings.fps, rangeStart, rangeEnd, layer.origin));
              const overlayFrame = (await layer.iterator.next()).value;
              if (!overlayFrame) throw new Error("An overlay video frame could not be decoded.");
              try {
                renderOverlayFrame(context, overlay, frame.time, options.width, options.height, (x, y, w, h, crop) => overlayFrame.draw(context, crop.x * overlayFrame.displayWidth, crop.y * overlayFrame.displayHeight, crop.width * overlayFrame.displayWidth, crop.height * overlayFrame.displayHeight, x, y, w, h), opacityFor(overlay.id));
              }
              finally { overlayFrame.close(); }
            } else renderOverlays(context, [overlay], frame.time, options.width, options.height, item => images.get(item.id) ?? null, opacityFor);
          }
          renderWords(context, recipe.words.map(word => ({ ...word, opacity: (word.opacity ?? 1) * opacityFor(word.id) })), frame.time, options.width, options.height);
          if (transitionState?.overlay && transitionState.overlay.opacity > 0) {
            context.save();
            context.globalAlpha = transitionState.overlay.opacity;
            context.fillStyle = transitionState.overlay.color;
            context.fillRect(0, 0, options.width, options.height);
            context.restore();
          }
          const visibleStart = Math.max(frame.time, rangeStart);
          const visibleEnd = Math.min(frame.time + frame.duration, rangeEnd);
          if (visibleEnd > visibleStart) {
            const visibleDuration = visibleEnd - visibleStart;
            await videoSource!.add(outputTime, visibleDuration);
            outputTime += visibleDuration;
          }
        } finally { sample.close(); }
        videoProgress = Math.min(1, (frame.time + frame.duration - rangeStart) / Math.max(0.001, rangeEnd - rangeStart));
        reportProgress();
      }
    };
    // A branch failure immediately aborts its sibling, while allSettled still
    // waits for both coroutines to unwind before shared decoders and OPFS are
    // disposed.
    const runTask = async (task: () => Promise<void>) => {
      try { await task(); }
      catch (error) { taskAbort.abort(); throw error; }
    };
    const settled = await Promise.allSettled([runTask(video), runTask(audio)]);
    for (const layer of videoLayers.values()) await layer.iterator?.return(undefined).catch(() => undefined);
    const failure = settled.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failure) {
      taskAbort.abort();
      await output.cancel().catch(() => undefined);
      await sampleIterator?.return(undefined).catch(() => undefined);
      throw failure.reason;
    }
    await sampleIterator?.return(undefined);
    checkAbort();
    await output.finalize();
    // Abort may have arrived while the muxer was finalizing; never return a
    // finished file after its caller cancelled.
    checkAbort();
    if (disk) {
      const file = await disk.file();
      retainExportFile(file, disk.dispose);
      retained = true;
      options.onProgress?.(1);
      return file;
    }
    if (!target!.buffer?.byteLength) throw new Error("The export was empty.");
    options.onProgress?.(1);
    return new Blob([target!.buffer!], { type: "video/mp4" });
  } catch (error) {
    if (options.signal?.aborted) throw abortError();
    throw error;
  } finally {
    for (const image of images.values()) image.close();
    options.signal?.removeEventListener("abort", abort);
    for (const input of inputs) input.dispose();
    if (started && output?.state === "started") await output.cancel().catch(() => undefined);
    if (disk && !retained) await disk.dispose();
  }
}
