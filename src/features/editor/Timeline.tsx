import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Minus, Plus, Maximize2, Lock, LockOpen, Eye, EyeOff, Volume2, VolumeX } from "lucide-react";
import { clock, pieceRun, runBefore, type Layer, type Piece } from "./doc";
import { keyboardTrimDelta, pointerTrimDelta, rulerStep, rulerTicks, timeAtPixel, timelineTime } from "./timelineMath";
import { releaseThumbnailDecoder, requestThumbnail } from "./thumbnails";
import { trimPieceByTimelineDelta, type TrimEdge } from "./clipOperations";
import { snapTimelineTime, timelineGaps, timelineRows, type MultiTrackTimelineState } from "./multiTrackTimeline";
import type { CompositionClip, CompositionTrack } from "./composition";
import { transitionDropPair, type TransitionKind } from "./transitions";
import { AudioWaveform } from "./AudioWaveform";
import { canContainVideoAudio } from "./mediaKinds";
import { previewMediaUrl } from "./previewSource";
import { audioKeyframeTimes, compositionKeyframeTimes, overlayKeyframeTimes } from "./timelineKeyframes";
import { tr } from "@/i18n/live";

/** A small, cancellable preview: never decode the full file into memory. */
function useClipThumbnail(piece: Piece, visible: boolean) {
  const [image, setImage] = useState<string | null>(null);
  const source = previewMediaUrl(piece);
  const start = piece.start;
  useEffect(() => {
    if (!visible) return;
    return requestThumbnail(source, start, setImage);
  }, [source, start, visible]);
  return image;
}


function TimelineClip({ piece, selected, width, pixelsPerSecond, onSelect, onTrim, onMove, onDropClip }: {
  piece: Piece; selected: boolean; width: number; pixelsPerSecond: number; onSelect: () => void;
  onTrim?: (edge: TrimEdge, delta: number) => void;
  onMove?: (step: number) => void;
  onDropClip?: (id: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [dragging, setDragging] = useState<{ edge: TrimEdge; startX: number; delta: number } | null>(null);
  const stopDragListeners = useRef<(() => void) | null>(null);
  useEffect(() => () => { stopDragListeners.current?.(); }, []);
  useEffect(() => {
    if (!node.current) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px" });
    observer.observe(node.current);
    return () => observer.disconnect();
  }, []);
  const thumbnail = useClipThumbnail(piece, visible);
  const preview = dragging ? trimPieceByTimelineDelta(piece, dragging.edge, dragging.delta) : piece;
  function trimHandle(edge: TrimEdge) {
    if (!onTrim) return null;
    return <button type="button" aria-label={`Trim ${piece.file.name} ${edge}`} title={`Drag or use arrow keys to trim the ${edge}`} className={`absolute z-10 top-0 h-full w-3 touch-none bg-accent/80 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink ${edge === "start" ? "left-0" : "right-0"}`}
      draggable={false}
      onDragStart={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.button !== 0 || pixelsPerSecond <= 0) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.focus();
        stopDragListeners.current?.();
        const pointerId = event.pointerId;
        const startX = event.clientX;
        const scale = pixelsPerSecond;
        const handle = event.currentTarget;
        const cleanup = () => {
          window.removeEventListener("pointermove", move, true);
          window.removeEventListener("pointerup", finish, true);
          window.removeEventListener("pointercancel", cancelPointer, true);
          window.removeEventListener("blur", cancel);
          if (stopDragListeners.current === cleanup) stopDragListeners.current = null;
        };
        const move = (next: PointerEvent) => {
          if (next.pointerId !== pointerId) return;
          setDragging({ edge, startX, delta: (next.clientX - startX) / scale });
        };
        const finish = (next: PointerEvent) => {
          if (next.pointerId !== pointerId) return;
          const delta = (next.clientX - startX) / scale;
          cleanup();
          setDragging(null);
          if (delta) onTrim(edge, delta);
        };
        const cancel = () => { cleanup(); setDragging(null); };
        const cancelPointer = (next: PointerEvent) => { if (next.pointerId === pointerId) cancel(); };
        stopDragListeners.current = cleanup;
        // Observe before bubbling handlers can stop propagation. The pointer may
        // be released over a different control after capture is lost.
        window.addEventListener("pointermove", move, true);
        window.addEventListener("pointerup", finish, true);
        window.addEventListener("pointercancel", cancelPointer, true);
        window.addEventListener("blur", cancel);
        try { handle.setPointerCapture(pointerId); } catch { /* Window listeners still observe the release. */ }
        setDragging({ edge, startX, delta: 0 });
      }}
      onKeyDown={event => { if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return; event.preventDefault(); event.stopPropagation(); onTrim(edge, (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 1 : 1 / 30)); }}>
      <span aria-hidden>⋮</span>
    </button>;
  }
  return <div ref={node} style={{ width }} className={`relative h-16 shrink-0 overflow-hidden border-2 text-left ${selected ? "border-accent" : "border-line"}`}
    onDragOver={event => { if (onDropClip && event.dataTransfer.types.includes("application/x-xelvic-timeline-clip")) event.preventDefault(); }}
    onDrop={event => { if (!onDropClip) return; const id = event.dataTransfer.getData("application/x-xelvic-timeline-clip"); if (id) { event.preventDefault(); onDropClip(id); } }}>
    {thumbnail && <span className="absolute inset-0 opacity-70" style={{ backgroundImage: `url(${thumbnail})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />}
    <button type="button" draggable={Boolean(onDropClip)} onClick={onSelect} aria-pressed={selected} aria-label={`Select clip ${piece.file.name}, ${clock(pieceRun(piece))}, ${piece.speed}x${piece.muted ? ", muted" : ""}`} aria-keyshortcuts={onMove ? "Alt+ArrowLeft Alt+ArrowRight" : undefined} title={piece.file.name} className="absolute inset-0 w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      onDragStart={event => { event.dataTransfer.setData("application/x-xelvic-timeline-clip", piece.id); event.dataTransfer.effectAllowed = "move"; }}
      onKeyDown={event => { if (!onMove || !event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return; event.preventDefault(); event.stopPropagation(); onMove(event.key === "ArrowLeft" ? -1 : 1); }}>
      <span className="absolute inset-x-3 bottom-0 truncate bg-black/70 px-1 py-0.5 text-[10px] text-white">{piece.file.name} · {clock(pieceRun(preview))} · {piece.speed}×{piece.muted ? " · muted" : ""}</span>
    </button>
    {canContainVideoAudio(piece.file) && <span className="pointer-events-auto absolute inset-x-3 top-1"><AudioWaveform file={piece.file} compact /></span>}
    {trimHandle("start")}{trimHandle("end")}
  </div>;
}

function TrackTrimHandle({ edge, clipId, kind, duration, clipDuration, value, onTrim }: { edge: "start" | "end"; clipId: string; kind: string; duration: number; clipDuration: number; value: number; onTrim: (id: string, edge: "start" | "end" | "fadeIn" | "fadeOut", delta: number) => void }) {
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);
  const boundedValue = Math.max(0, Math.min(duration, Number.isFinite(value) ? value : 0));
  return <>
    <span role="slider" tabIndex={0} aria-orientation="horizontal" aria-label={`Trim ${kind} ${edge}`} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={boundedValue} aria-valuetext={`${clock(boundedValue)}; use arrow keys to adjust`} className={`absolute inset-y-0 z-20 w-2 touch-none cursor-ew-resize bg-ink/30 focus-visible:outline ${edge === "start" ? "left-0" : "right-0"}`} onClick={event => event.stopPropagation()} onKeyDown={event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault(); event.stopPropagation();
    onTrim(clipId, edge, (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 1 : 1 / 30));
  }} onPointerDown={event => {
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    // The trim delta is expressed in the selected clip's timeline width. The
    // handle lives inside the clip button; using the grandparent lane width
    // makes short clips trim by a fraction of the pointer movement and causes
    // long clips to over-trim when the timeline is horizontally scrolled.
    const width = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 0;
    if (!width || !duration) return;
    cleanupRef.current?.();
    const startX = event.clientX, pointerId = event.pointerId;
    const cleanup = () => {
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", cancelPointer, true);
      window.removeEventListener("blur", cancel);
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
    };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      cleanup();
      const delta = pointerTrimDelta(next.clientX - startX, width, clipDuration);
      if (delta) onTrim(clipId, edge, delta);
    };
    const cancel = () => cleanup();
    const cancelPointer = (next: PointerEvent) => { if (next.pointerId === pointerId) cancel(); };
    cleanupRef.current = cleanup;
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", cancelPointer, true);
    window.addEventListener("blur", cancel);
    try { event.currentTarget.setPointerCapture(pointerId); } catch { /* Window listeners handle release. */ }
    }} />
    {kind === "audio" && edge === "end" && <span className="absolute -top-4 right-0 z-30 flex gap-0.5 whitespace-nowrap text-[9px] text-accent" onClick={event => event.stopPropagation()}><button type="button" className="rounded bg-card px-0.5" aria-label={tr("Decrease audio fade in")} title={tr("Decrease fade in")} onClick={() => onTrim(clipId, "fadeIn", -0.1)}>{tr("in−")}</button><button type="button" className="rounded bg-card px-0.5" aria-label={tr("Increase audio fade in")} title={tr("Increase fade in")} onClick={() => onTrim(clipId, "fadeIn", 0.1)}>{tr("in+")}</button><button type="button" className="rounded bg-card px-0.5" aria-label={tr("Decrease audio fade out")} title={tr("Decrease fade out")} onClick={() => onTrim(clipId, "fadeOut", -0.1)}>{tr("out−")}</button><button type="button" className="rounded bg-card px-0.5" aria-label={tr("Increase audio fade out")} title={tr("Increase fade out")} onClick={() => onTrim(clipId, "fadeOut", 0.1)}>{tr("out+")}</button></span>}
  </>;
}

export function Timeline({ actions, pieces, audioLayers = [], overlays = [], selected, at, markers = [], onAddMarker, onRemoveMarker, inPoint, outPoint, onSetInPoint, onSetOutPoint, onClearRange, onTrackRename, trackCollapsed = {}, onTrackCollapse, onAddTrack, onTrackDelete, onTrackCloseGaps, onSelect, onSeek, onTrim, onReorder, normalizedTimeline, normalizedSelected = [], onNormalizedSelect, onNormalizedDelete, onNormalizedRippleDelete, onNormalizedDuplicate, onNormalizedCopy, onNormalizedPaste, onNormalizedGroup, onNormalizedUngroup, onNormalizedSplit, onAddTransition, onAddTransitionAt, onTransitionDuration, onRemoveTransition, snapping = true, onSnappingChange, trackHeights, onTrackHeightChange, onTrackFlags, onTrackReorder, onTrackClipMove, onTrackClipTrim, onAddLibraryClipToTrack }: {
  actions?: ReactNode;
  pieces: Piece[]; selected: number; at: number; onSelect: (index: number) => void; onSeek: (time: number) => void;
  audioLayers?: readonly Layer[];
  overlays?: readonly import("./doc").VisualOverlay[];
  /** Commit once after a trim drag; keyboard arrows commit one frame at a time. */
  onTrim?: (index: number, edge: TrimEdge, delta: number) => void;
  /** Move a clip to its target index in the final sequential order. */
  onReorder?: (from: number, to: number) => void;
  /** Normalized track snapshot used for the live multi-track presentation. */
  normalizedTimeline?: MultiTrackTimelineState | null;
  markers?: readonly number[];
  onAddMarker?: (time: number) => void;
  onRemoveMarker?: (time: number) => void;
  inPoint?: number;
  outPoint?: number;
  onSetInPoint?: (time: number) => void;
  onSetOutPoint?: (time: number) => void;
  onClearRange?: () => void;
  onTrackRename?: (trackId: string, name: string) => void;
  trackCollapsed?: Record<string, boolean>;
  onTrackCollapse?: (trackId: string, collapsed: boolean) => void;
  onAddTrack?: (kind: CompositionTrack["kind"]) => void;
  onTrackDelete?: (trackId: string) => void;
  onTrackCloseGaps?: (trackId: string) => void;
  onTrackClipTrim?: (clipId: string, edge: "start" | "end" | "fadeIn" | "fadeOut", delta: number) => void;
  /** Copy a library video onto an independent visual lane at the drop time. */
  onAddLibraryClipToTrack?: (pieceId: string, trackId: string, start: number) => void;
  normalizedSelected?: readonly string[];
  onNormalizedSelect?: (clipId: string, additive: boolean) => void;
  onNormalizedDelete?: () => void;
  onNormalizedRippleDelete?: () => void;
  onNormalizedDuplicate?: () => void;
  onNormalizedCopy?: () => void;
  onNormalizedPaste?: () => void;
  onNormalizedGroup?: () => void;
  onNormalizedUngroup?: () => void;
  onNormalizedSplit?: () => void;
  onAddTransition?: (kind: TransitionKind) => void;
  onAddTransitionAt?: (kind: TransitionKind, outgoingId: string, incomingId: string) => void;
  onTransitionDuration?: (seconds: number) => void;
  onRemoveTransition?: () => void;
  snapping?: boolean;
  onSnappingChange?: (enabled: boolean) => void;
  onTrackFlags?: (trackId: string, flags: Partial<Pick<CompositionTrack, "hidden" | "muted" | "solo" | "locked">>) => void;
  onTrackReorder?: (trackId: string, delta: number) => void;
  onTrackClipMove?: (clipId: string, trackId: string, start: number) => void;
  trackHeights?: Record<string, number>;
  onTrackHeightChange?: (trackId: string, height: number) => void;
}) {
  useEffect(() => () => releaseThumbnailDecoder(), []);
  const [zoom, setZoom] = useState(1);
  const [ripple, setRipple] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ clipId: string; x: number; y: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(900);
  const [scrollLeft, setScrollLeft] = useState(0);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setViewportWidth(Math.max(1, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const duration = useMemo(() => pieces.reduce((sum, p) => sum + pieceRun(p), 0), [pieces]);
  const labelWidth = normalizedTimeline ? (viewportWidth < 600 ? 100 : 160) : 0;
  const width = Math.max(1, (viewportWidth - labelWidth) * zoom);
  // Normalized clips are absolutely positioned, so clips outside the viewport
  // can be omitted without changing layout. Keep a generous time overscan so
  // fast wheel/trackpad scrolling does not reveal blank edges.
  const visibleTime = useMemo(() => {
    if (!duration || width <= 0) return { start: 0, end: Number.POSITIVE_INFINITY };
    const overscanPx = Math.max(320, viewportWidth);
    return {
      start: Math.max(0, (scrollLeft - overscanPx) / width * duration),
      end: Math.min(duration, (scrollLeft + viewportWidth + overscanPx) / width * duration),
    };
  }, [duration, scrollLeft, viewportWidth, width]);
  const visibleClip = (start: number, end: number) => end >= visibleTime.start && start <= visibleTime.end;
  const step = rulerStep(duration, width);
  const ticks = rulerTicks(duration, width);
  const normalizedProject = normalizedTimeline?.project;
  const normalizedRows = useMemo(() => normalizedProject ? timelineRows(normalizedProject) : [], [normalizedProject]);
  const normalizedKeyframeTimes = useMemo(() => normalizedTimeline ? [...new Set(normalizedTimeline.project.composition.clips.flatMap(compositionKeyframeTimes))].sort((a, b) => a - b) : [], [normalizedTimeline]);
  const selectedTransition = useMemo(() => {
    if (!normalizedTimeline || normalizedSelected.length !== 2) return null;
    const [first, second] = normalizedSelected;
    return normalizedTimeline.project.composition.transitions?.find(item =>
      (item.outgoingId === first && item.incomingId === second) ||
      (item.outgoingId === second && item.incomingId === first)) ?? null;
  }, [normalizedTimeline, normalizedSelected]);
  function seekNormalizedKeyframe(direction: "previous" | "next") {
    const target = direction === "next" ? normalizedKeyframeTimes.find(time => time > at + 0.001) : [...normalizedKeyframeTimes].reverse().find(time => time < at - 0.001);
    if (target != null) onSeek(target);
  }
  const transitionButton = (kind: TransitionKind, label: string) => <button type="button" draggable className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" style={{ backgroundImage: kind === "fade" ? "linear-gradient(90deg,#000 0%,#fff 50%,#000 100%)" : kind.includes("dissolve") ? "linear-gradient(90deg,#888 0%,#fff 100%)" : kind === "dip-white" ? "linear-gradient(90deg,#000 0%,#fff 50%,#000 100%)" : "linear-gradient(90deg,#000 0%,#222 50%,#000 100%)" }} onDragStart={event => { event.dataTransfer.setData("application/x-xelvic-transition", kind); event.dataTransfer.effectAllowed = "copy"; }} onClick={() => onAddTransition?.(kind)} aria-label={`Add ${label} transition`} title={`Drag ${label} onto a compatible selected boundary`}>{label}</button>;
  function transitionDrop(event: React.DragEvent<HTMLElement>, clip: CompositionClip, previous?: CompositionClip, next?: CompositionClip) {
    const kind = event.dataTransfer.getData("application/x-xelvic-transition") as TransitionKind;
    if (!kind || !onAddTransitionAt || (!previous && !next)) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const pair = transitionDropPair(event.clientX, rect.left, rect.width, clip, previous, next);
    if (pair) onAddTransitionAt(kind, pair.outgoingId, pair.incomingId);
  }
  useEffect(() => {
    const element = viewport.current;
    if (!element || !duration || zoom <= 1) return;
    const playhead = labelWidth + Math.max(0, Math.min(width, at / duration * width));
    const left = playhead - element.clientWidth * 0.55;
    const right = playhead - element.clientWidth * 0.45;
    if (playhead < element.scrollLeft + element.clientWidth * 0.15 || playhead > element.scrollLeft + element.clientWidth * 0.85) {
      element.scrollTo({ left: Math.max(0, Math.min(width + labelWidth - element.clientWidth, left < element.scrollLeft ? left : right)), behavior: "smooth" });
    }
  }, [at, duration, width, labelWidth, zoom]);
  function dropNormalizedClip(clipId: string, trackId: string, rawStart: number) {
    if (!normalizedTimeline) return;
    const clip = normalizedTimeline.project.composition.clips.find(item => item.id === clipId);
    if (!clip) {
      // Library assets can only be materialized on an unlocked visual lane.
      // Keep this invariant in the shared drop helper as well as the DOM
      // handlers so synthetic/programmatic drops cannot bypass track guards.
      const targetTrack = normalizedTimeline.project.composition.tracks.find(track => track.id === trackId);
      if (!targetTrack || targetTrack.locked || targetTrack.kind !== "visual") return;
      onAddLibraryClipToTrack?.(clipId, trackId, rawStart);
      return;
    }
    if (!onTrackClipMove) return;
    const sourceTrack = normalizedTimeline.project.composition.tracks.find(track => track.id === clip.trackId);
    const targetTrack = normalizedTimeline.project.composition.tracks.find(track => track.id === trackId);
    // A locked lane is an editing barrier: reject both moving out of it and
    // dropping another clip into it, including drag/drop paths that bypass the
    // visual disabled affordance.
    if (sourceTrack?.locked || targetTrack?.locked) return;
    const start = snapping ? snapTimelineTime(normalizedTimeline.project, rawStart, 0.08) : rawStart;
    onTrackClipMove(clipId, trackId, start);
    if (!ripple || !deltaSafe(start - clip.start)) return;
    const delta = start - clip.start;
    const boundary = clip.start + clip.duration;
    for (const later of normalizedTimeline.project.composition.clips) {
      if (later.id !== clipId && later.trackId === trackId && later.start >= boundary) onTrackClipMove(later.id, trackId, later.start + delta);
    }
  }
  function dropLibraryClipFromEvent(event: React.DragEvent<HTMLElement>, pieceId: string, trackId: string) {
    const row = event.currentTarget.closest<HTMLElement>("[aria-label$=' track']");
    if (!row) return;
    const rect = row.getBoundingClientRect();
    const x = Math.max(0, event.clientX - rect.left - labelWidth);
    dropNormalizedClip(pieceId, trackId, timeAtPixel(x, Math.max(1, rect.width - labelWidth), duration));
  }
  function deltaSafe(value: number) { return Number.isFinite(value) && Math.abs(value) > Number.EPSILON; }
  function autoScrollDrag(event: DragEvent) {
    const element = viewport.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const edge = 64;
    if (event.clientX < rect.left + edge) element.scrollLeft = Math.max(0, element.scrollLeft - 18);
    else if (event.clientX > rect.right - edge) element.scrollLeft = Math.min(element.scrollWidth - element.clientWidth, element.scrollLeft + 18);
  }
  return <section aria-label={tr("Video timeline")} tabIndex={0} onClick={() => setContextMenu(null)} onKeyDown={event => { const target = event.target as HTMLElement; if (target.closest("input,textarea,select,[contenteditable='true']")) return; if (event.key === "Escape" && contextMenu) { event.preventDefault(); setContextMenu(null); return; } const modifier = event.metaKey || event.ctrlKey; if (modifier && event.key.toLowerCase() === "c" && normalizedSelected.length && onNormalizedCopy) { event.preventDefault(); onNormalizedCopy(); } else if (modifier && event.key.toLowerCase() === "v" && onNormalizedPaste) { event.preventDefault(); onNormalizedPaste(); } else if ((event.key === "Delete" || event.key === "Backspace") && normalizedSelected.length && onNormalizedDelete) { event.preventDefault(); onNormalizedDelete(); } }} className="studio-tracks relative bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
    <div className="studio-editbar">
      {actions}
      {onSnappingChange && <button type="button" className={`rounded border px-2 py-0.5 text-[11px] ${snapping ? "border-accent bg-accent/10" : "border-line"}`} onClick={() => onSnappingChange(!snapping)} aria-pressed={snapping} aria-label={snapping ? "Disable timeline snapping" : "Enable timeline snapping"}>{tr("Snap")} {snapping ? "on" : "off"}</button>}
      <button type="button" className={`rounded border px-2 py-0.5 text-[11px] ${ripple ? "border-accent bg-accent/10" : "border-line"}`} onClick={() => setRipple(value => !value)} aria-pressed={ripple} aria-label={ripple ? "Disable ripple editing" : "Enable ripple editing"}>{tr("Ripple")} {ripple ? "on" : "off"}</button>
      <details className="studio-more">
        <summary>{tr("More ▾")}</summary>
        <div className="studio-more-list">
          {onAddMarker && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={() => onAddMarker(at)} aria-label={tr("Add timeline marker")}>{tr("Marker")}</button>}
          {onSetInPoint && <button type="button" className={`rounded border px-2 py-0.5 text-[11px] ${inPoint != null ? "border-accent bg-accent/10" : "border-line"}`} onClick={() => onSetInPoint(at)} aria-label={tr("Set timeline in point")}>{tr("In")}</button>}
          {onSetOutPoint && <button type="button" className={`rounded border px-2 py-0.5 text-[11px] ${outPoint != null ? "border-accent bg-accent/10" : "border-line"}`} onClick={() => onSetOutPoint(at)} aria-label={tr("Set timeline out point")}>{tr("Out")}</button>}
          {onClearRange && (inPoint != null || outPoint != null) && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onClearRange} aria-label={tr("Clear timeline range")}>{tr("Clear range")}</button>}
          {onAddTrack && <><button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={() => onAddTrack("visual")} aria-label={tr("Add visual track")}>{tr("+ Visual track")}</button><button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={() => onAddTrack("audio")} aria-label={tr("Add audio track")}>{tr("+ Audio track")}</button></>}
          {onNormalizedPaste && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedPaste} aria-label={tr("Paste copied clips")}>{tr("Paste")}</button>}
          {(onTrim || onReorder) && <p className="px-2 py-1 text-[11px] text-dim">{tr("Drag clip edges to trim or drag clips to reorder. Later video clips move; audio and captions keep their timing. Use arrow keys on an edge to trim and Alt + arrow keys on a clip to reorder.")}</p>}
        </div>
      </details>
      <div className="studio-secondary-actions">
        {normalizedSelected.length > 0 && onNormalizedDelete && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedDelete} aria-label={`Delete ${normalizedSelected.length} selected clips`}>{tr("Delete selected")}</button>}
        {normalizedSelected.length > 0 && onNormalizedRippleDelete && <button type="button" className="rounded border border-accent/50 px-2 py-0.5 text-[11px] text-accent hover:bg-accent/10" onClick={onNormalizedRippleDelete} aria-label={`Ripple delete ${normalizedSelected.length} selected clips`} title={tr("Delete and close gaps on affected tracks")}>{tr("Ripple delete")}</button>}
        {normalizedSelected.length > 0 && onNormalizedDuplicate && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedDuplicate} aria-label={`Duplicate ${normalizedSelected.length} selected clips`}>{tr("Duplicate selected")}</button>}
        {normalizedSelected.length > 0 && onNormalizedCopy && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedCopy} aria-label={tr("Copy selected clips")}>{tr("Copy")}</button>}
        {normalizedSelected.length > 1 && onNormalizedGroup && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedGroup} aria-label={tr("Group selected clips")}>{tr("Group")}</button>}
        {normalizedSelected.length > 0 && onNormalizedUngroup && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedUngroup} aria-label={tr("Ungroup selected clips")}>{tr("Ungroup")}</button>}
        {normalizedSelected.length === 1 && onNormalizedSplit && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onNormalizedSplit} aria-label={tr("Split selected clip at playhead")}>{tr("Split")}</button>}
        {normalizedSelected.length === 2 && onAddTransition && <div className="flex flex-wrap items-center gap-1" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const kind = event.dataTransfer.getData("application/x-xelvic-transition") as TransitionKind; if (kind) onAddTransition(kind); }}>{transitionButton("dissolve", "Dissolve")}{transitionButton("cross-dissolve", "Cross dissolve")}{transitionButton("fade", "Fade")}{transitionButton("dip-black", "Dip black")}{transitionButton("dip-white", "Dip white")}{transitionButton("slide-left", "Slide left")}{transitionButton("slide-right", "Slide right")}{transitionButton("slide-up", "Slide up")}{transitionButton("slide-down", "Slide down")}{transitionButton("zoom-in", "Zoom in")}{transitionButton("zoom-out", "Zoom out")}{transitionButton("blur", "Blur")}{transitionButton("push", "Push")}{transitionButton("spin", "Spin")}{transitionButton("wipe", "Wipe")}{transitionButton("flash", "Flash")}</div>}
        {selectedTransition && onAddTransition && <label className="flex items-center gap-1 text-[11px] text-dim" title={tr("Transition type")}>{tr("Type")} <select value={selectedTransition.kind} onChange={event => onAddTransition(event.target.value as TransitionKind)} aria-label={tr("Transition type")} className="rounded border border-line bg-card px-1 py-0.5 text-ink"><option value="dissolve">{tr("Dissolve")}</option><option value="cross-dissolve">{tr("Cross dissolve")}</option><option value="fade">{tr("Fade")}</option><option value="dip-black">{tr("Dip black")}</option><option value="dip-white">{tr("Dip white")}</option><option value="slide-left">{tr("Slide left")}</option><option value="slide-right">{tr("Slide right")}</option><option value="slide-up">{tr("Slide up")}</option><option value="slide-down">{tr("Slide down")}</option><option value="zoom-in">{tr("Zoom in")}</option><option value="zoom-out">{tr("Zoom out")}</option><option value="blur">{tr("Blur")}</option><option value="push">{tr("Push")}</option><option value="spin">{tr("Spin")}</option><option value="wipe">{tr("Wipe")}</option><option value="flash">{tr("Flash")}</option></select></label>}
        {selectedTransition && onTransitionDuration && <label className="flex items-center gap-1 text-[11px] text-dim" title={tr("Transition duration")}>{tr("Transition")} <input type="number" min={0.01} max={60} step={0.01} value={selectedTransition.duration} onChange={event => onTransitionDuration(Number(event.target.value))} aria-label={tr("Transition duration in seconds")} className="w-16 rounded border border-line bg-card px-1 py-0.5 text-ink" />s</label>}
        {normalizedSelected.length > 0 && onRemoveTransition && <button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={onRemoveTransition} aria-label={tr("Remove transitions touching selected clips")}>{tr("Remove transition")}</button>}
        {normalizedKeyframeTimes.length > 0 && <><button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={() => seekNormalizedKeyframe("previous")} aria-label={tr("Previous keyframe")}>{tr("‹ key")}</button><button type="button" className="rounded border border-line px-2 py-0.5 text-[11px] hover:bg-line" onClick={() => seekNormalizedKeyframe("next")} aria-label={tr("Next keyframe")}>{tr("key ›")}</button></>}
      </div>
      <button type="button" aria-label={tr("Zoom out timeline")} title={tr("Zoom out")} disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z / 2))}><Minus size={16} /></button>
      <button type="button" aria-label={tr("Fit timeline")} title={tr("Fit timeline")} onClick={() => setZoom(1)}><Maximize2 size={15} /></button>
      <button type="button" aria-label={tr("Zoom in timeline")} title={tr("Zoom in")} disabled={zoom >= 16} onClick={() => setZoom(z => Math.min(16, z * 2))}><Plus size={16} /></button>
    </div>
    {contextMenu && <div role="menu" className="fixed z-50 flex min-w-28 flex-col rounded border border-line bg-card p-1 text-[11px] shadow-lg" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={event => event.stopPropagation()}>
      {onNormalizedCopy && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-line" onClick={() => { onNormalizedCopy(); setContextMenu(null); }}>{tr("Copy")}</button>}
      {onNormalizedDuplicate && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-line" onClick={() => { onNormalizedDuplicate(); setContextMenu(null); }}>{tr("Duplicate")}</button>}
      {onNormalizedPaste && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-line" onClick={() => { onNormalizedPaste(); setContextMenu(null); }}>{tr("Paste")}</button>}
      {onNormalizedSplit && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-line" onClick={() => { onNormalizedSplit(); setContextMenu(null); }}>{tr("Split at playhead")}</button>}
      {onNormalizedRippleDelete && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left text-accent hover:bg-line" onClick={() => { onNormalizedRippleDelete(); setContextMenu(null); }}>{tr("Ripple delete")}</button>}
      {onNormalizedDelete && <button type="button" role="menuitem" className="rounded px-2 py-1 text-left text-[var(--bad)] hover:bg-line" onClick={() => { onNormalizedDelete(); setContextMenu(null); }}>{tr("Delete")}</button>}
    </div>}
    <div ref={viewport} onScroll={event => setScrollLeft(event.currentTarget.scrollLeft)} className="studio-scroll">
      <div style={{ width: width + labelWidth, paddingLeft: labelWidth }} className="relative">
        <div className="studio-ruler relative h-7 touch-none cursor-pointer border-b border-line" role="slider" tabIndex={0} aria-orientation="horizontal" aria-label={tr("Timeline playhead")} aria-keyshortcuts="Home End ArrowLeft ArrowRight" aria-valuemin={0} aria-valuemax={duration} aria-valuenow={Math.max(0, Math.min(duration, at))} aria-valuetext={`${clock(Math.max(0, Math.min(duration, at)))} of ${clock(duration)}`}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const rect = e.currentTarget.getBoundingClientRect(); onSeek(timeAtPixel(e.clientX - rect.left, rect.width, duration)); }}
          onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { const rect = e.currentTarget.getBoundingClientRect(); onSeek(timeAtPixel(e.clientX - rect.left, rect.width, duration)); } }}
          onKeyDown={e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") { e.preventDefault(); onSeek(e.key === "Home" ? 0 : e.key === "End" ? duration : Math.max(0, Math.min(duration, at + (e.key === "ArrowLeft" ? -1 : 1) / 30))); } }}>
          {ticks.filter(tick => tick === 0 || (duration - tick) * width > 42 * duration).map((tick, i) => <span key={i} className="absolute top-1 whitespace-nowrap text-[10px] text-dim" style={{ left: `${duration ? tick / duration * 100 : 0}%` }}>{timelineTime(tick, step)}</span>)}
          {markers.map((marker) => <button key={marker} type="button" className="absolute inset-y-0 z-10 w-2 -translate-x-1/2 cursor-pointer bg-accent/80 p-0" style={{ left: `${duration ? marker / duration * 100 : 0}%` }} onClick={(event) => { event.stopPropagation(); onRemoveMarker?.(marker); }} aria-label={`Remove marker at ${clock(marker)}`} title={`Remove marker ${clock(marker)}`} />)}
          {inPoint != null && <span className="absolute inset-y-0 z-10 w-0.5 bg-green-500" style={{ left: `${duration ? inPoint / duration * 100 : 0}%` }} aria-label={`In point at ${clock(inPoint)}`} />}
          {outPoint != null && <span className="absolute inset-y-0 z-10 w-0.5 bg-red-500" style={{ left: `${duration ? outPoint / duration * 100 : 0}%` }} aria-label={`Out point at ${clock(outPoint)}`} />}
        </div>
        {labelWidth > 0 && <div style={{ width: labelWidth }} className="studio-film-label">{tr("Video ·")} {pieces.length}</div>}
        <div className="flex studio-film">{pieces.map((piece, index) => <TimelineClip key={piece.id} piece={piece} selected={selected === index} width={duration ? width * pieceRun(piece) / duration : 0} pixelsPerSecond={duration ? width / duration : 0} onSelect={() => { onSelect(index); onSeek(runBefore(pieces, index)); }}
          onTrim={onTrim ? (edge, delta) => onTrim(index, edge, delta) : undefined}
          onMove={onReorder ? step => { const target = index + step; if (target >= 0 && target < pieces.length) onReorder(index, target); } : undefined}
          onDropClip={onReorder ? id => { const from = pieces.findIndex(clip => clip.id === id); if (from >= 0 && from !== index) onReorder(from, index); } : undefined} />)}</div>
        {normalizedRows.map(row => { const name = row.track.name ?? (row.track.id === "primary-video" ? "Clips" : row.track.id === "text-overlay" ? "Text" : row.track.id.startsWith("overlay-") ? "Overlay" : row.track.kind === "audio" ? "Audio" : "Video");
          const trackHeight = trackHeights?.[row.track.id] ?? 32; const collisions = row.clips.some((clip, index) => row.clips.slice(index + 1).some(other => clip.start < other.start + other.duration && other.start < clip.start + clip.duration)); const gaps = timelineGaps(normalizedProject!, row.track.id).length > 0; const changeHeight = (delta: number) => onTrackHeightChange?.(row.track.id, Math.max(24, Math.min(112, trackHeight + delta))); return <div key={row.track.id} style={{ minHeight: trackHeight, marginLeft: -labelWidth }} className="flex border-t border-line bg-card [content-visibility:auto]" aria-label={`${row.track.name ?? row.track.id} track`} onDragOver={event => { const types = event.dataTransfer.types; const acceptsLibrary = Boolean(onAddLibraryClipToTrack && row.track.kind === "visual" && !row.track.locked && types.includes("application/x-xelvic-piece")); const acceptsMove = Boolean(onTrackClipMove && types.includes("application/x-xelvic-normalized-clip")); if (acceptsLibrary || acceptsMove) { event.preventDefault(); autoScrollDrag(event); } }} onDrop={event => { const clipId = event.dataTransfer.getData("application/x-xelvic-normalized-clip") || event.dataTransfer.getData("application/x-xelvic-piece"); const acceptsLibrary = Boolean(onAddLibraryClipToTrack && row.track.kind === "visual" && !row.track.locked && event.dataTransfer.types.includes("application/x-xelvic-piece")); const acceptsMove = Boolean(onTrackClipMove && event.dataTransfer.types.includes("application/x-xelvic-normalized-clip")); if (!clipId || (!acceptsLibrary && !acceptsMove)) return; event.preventDefault(); dropLibraryClipFromEvent(event, clipId, row.track.id); }}>
          <div style={{ width: labelWidth }} className="studio-track-label sticky left-0 z-20 flex shrink-0 items-center gap-1 border-r border-line bg-card px-2 text-[10px] font-semibold text-dim">
            {onTrackRename ? <input aria-label={`Rename ${row.track.name ?? row.track.id} track`} className="min-w-0 flex-1 truncate bg-transparent text-[10px] font-semibold outline-none" value={name} onFocus={event => { event.currentTarget.dataset.originalName = event.currentTarget.value; }} onChange={event => onTrackRename(row.track.id, event.target.value)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); onTrackRename(row.track.id, event.currentTarget.dataset.originalName || row.track.id); event.currentTarget.blur(); } else if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} onBlur={event => { if (!event.currentTarget.value.trim()) onTrackRename(row.track.id, row.track.id); delete event.currentTarget.dataset.originalName; }} /> : <span className="truncate">{row.track.name ?? row.track.id}</span>}
            {collisions && <span className="rounded bg-[var(--bad)]/15 px-1 text-[9px] text-[var(--bad)]" title={tr("Overlapping clips on this track")}>{tr("overlap")}</span>}
            {gaps && <span className="rounded bg-accent/15 px-1 text-[9px] text-accent" title={tr("Gaps between clips on this track")}>{tr("gap")}</span>}
            {gaps && onTrackCloseGaps && !row.track.locked && <button type="button" className="rounded px-1 text-[10px] text-accent hover:bg-line" aria-label={`Close gaps on ${row.track.name ?? row.track.id}`} title={tr("Close gaps")} onClick={() => onTrackCloseGaps(row.track.id)}>{tr("compact")}</button>}
            <span className="ms-auto flex shrink-0 items-center gap-0.5">
              {onTrackFlags && <>
                <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`${row.track.locked ? "Unlock" : "Lock"} ${row.track.name ?? row.track.id}`} title={row.track.locked ? "Unlock track" : "Lock track"} onClick={() => onTrackFlags(row.track.id, { locked: !row.track.locked })}>{row.track.locked ? <Lock size={13}/> : <LockOpen size={13}/>}</button>
                {row.track.kind === "audio" && <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`${row.track.muted ? "Unmute" : "Mute"} ${row.track.name ?? row.track.id}`} title={row.track.muted ? "Unmute track" : "Mute track"} onClick={() => onTrackFlags(row.track.id, { muted: !row.track.muted })}>{row.track.muted ? <VolumeX size={14}/> : <Volume2 size={14}/>}</button>}
                {row.track.kind === "visual" && <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`${row.track.hidden ? "Show" : "Hide"} ${row.track.name ?? row.track.id}`} title={row.track.hidden ? "Show track" : "Hide track"} onClick={() => onTrackFlags(row.track.id, { hidden: !row.track.hidden })}>{row.track.hidden ? <EyeOff size={14}/> : <Eye size={14}/>}</button>}
                {row.track.kind === "audio" && <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`${row.track.solo ? "Unsolo" : "Solo"} ${row.track.name ?? row.track.id}`} title={row.track.solo ? "Unsolo track" : "Solo track"} onClick={() => onTrackFlags(row.track.id, { solo: !row.track.solo })}>{row.track.solo ? "S" : "s"}</button>}
                {onTrackReorder && <><button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`Move ${row.track.name ?? row.track.id} up`} title={tr("Move track up")} onClick={() => onTrackReorder(row.track.id, -1)}>↑</button><button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`Move ${row.track.name ?? row.track.id} down`} title={tr("Move track down")} onClick={() => onTrackReorder(row.track.id, 1)}>↓</button></>}
                {onTrackCollapse && <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-expanded={!trackCollapsed[row.track.id]} aria-controls={`timeline-track-${row.track.id}`} aria-label={`${trackCollapsed[row.track.id] ? "Expand" : "Collapse"} ${row.track.name ?? row.track.id}`} title={trackCollapsed[row.track.id] ? "Expand track" : "Collapse track"} onClick={() => onTrackCollapse(row.track.id, !trackCollapsed[row.track.id])}>{trackCollapsed[row.track.id] ? "▸" : "▾"}</button>}
                {onTrackDelete && row.track.id.startsWith("custom-") && <button type="button" className="rounded px-1 text-[10px] text-[var(--bad)] hover:bg-line" aria-label={`Delete ${row.track.name ?? row.track.id} track`} title={tr("Delete empty track")} onClick={() => onTrackDelete(row.track.id)}>×</button>}
                <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`Increase ${row.track.name ?? row.track.id} height`} title={tr("Increase track height")} onClick={() => changeHeight(16)}>＋</button>
                <button type="button" className="rounded px-1 text-[10px] hover:bg-line" aria-label={`Decrease ${row.track.name ?? row.track.id} height`} title={tr("Decrease track height")} onClick={() => changeHeight(-16)}>−</button>
              </>}
            </span>
          </div>
          <div id={`timeline-track-${row.track.id}`} hidden={Boolean(trackCollapsed[row.track.id])} className="studio-track-body relative min-h-8 flex-1">
            {row.track.kind === "visual" && normalizedTimeline?.project.composition.transitions?.filter(transition => {
              const outgoing = normalizedTimeline.project.composition.clips.find(clip => clip.id === transition.outgoingId);
              const incoming = normalizedTimeline.project.composition.clips.find(clip => clip.id === transition.incomingId);
              return outgoing?.trackId === row.track.id && incoming?.trackId === row.track.id && visibleClip(transition.start, transition.start + transition.duration);
            }).map(transition => <button key={transition.id} type="button" className="absolute inset-y-0 z-20 h-1 rounded-full border border-ink bg-accent shadow-sm" style={{ left: `${duration ? transition.start / duration * 100 : 0}%`, width: `${duration ? transition.duration / duration * 100 : 0}%` }} aria-label={`${transition.kind.replaceAll("-", " ")} transition`} title={`${transition.kind.replaceAll("-", " ")} transition · ${transition.duration.toFixed(2)}s`} onClick={event => { event.stopPropagation(); onNormalizedSelect?.(transition.outgoingId, false); onNormalizedSelect?.(transition.incomingId, true); onSeek(transition.start); }} />)}
            {row.clips.filter(clip => visibleClip(clip.start, clip.start + clip.duration)).map((clip, clipIndex, visibleRowClips) => { const keyframeTimes = compositionKeyframeTimes(clip); const editable = !row.track.locked; const clipLabel = `${clip.kind} clip ${clip.text || clip.assetId}, starts ${clock(clip.start)}, duration ${clock(clip.duration)}${editable ? "" : ", locked track"}`; return <div key={clip.id} role="group" tabIndex={0} draggable={Boolean(onTrackClipMove && editable)} onDragStart={event => { if (!editable) { event.preventDefault(); return; } event.dataTransfer.setData("application/x-xelvic-normalized-clip", clip.id); event.dataTransfer.effectAllowed = "move"; }} onDragOver={event => { if (event.dataTransfer.types.includes("application/x-xelvic-transition") && onAddTransitionAt) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } else if (event.dataTransfer.types.includes("application/x-xelvic-piece") && onAddLibraryClipToTrack && row.track.kind === "visual" && editable) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } else if (event.dataTransfer.types.includes("application/x-xelvic-normalized-clip") && onTrackClipMove && editable) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }} onDrop={event => { const normalizedId = event.dataTransfer.getData("application/x-xelvic-normalized-clip"); if (normalizedId && onTrackClipMove) { event.preventDefault(); dropLibraryClipFromEvent(event, normalizedId, row.track.id); return; } const libraryId = event.dataTransfer.getData("application/x-xelvic-piece"); if (libraryId && onAddLibraryClipToTrack && row.track.kind === "visual" && editable) { event.preventDefault(); dropLibraryClipFromEvent(event, libraryId, row.track.id); return; } transitionDrop(event, clip, visibleRowClips[clipIndex - 1], visibleRowClips[clipIndex + 1]); }} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); onNormalizedSelect?.(clip.id, false); setContextMenu({ clipId: clip.id, x: event.clientX, y: event.clientY }); }} onKeyDown={event => { if (!editable) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onNormalizedSelect?.(clip.id, event.shiftKey); onSeek(clip.start); return; } const arrow = event.key === "ArrowLeft" || event.key === "ArrowRight"; if (!arrow) return; // Shift+Alt is precision trim; check it before Alt-only movement so the modifiers do not conflict.
              if (event.shiftKey && onTrackClipTrim) { event.preventDefault(); event.stopPropagation(); const direction = event.key === "ArrowLeft" ? "left" : "right"; onTrackClipTrim(clip.id, direction === "left" ? "start" : "end", keyboardTrimDelta(direction, event.altKey)); return; }
              if (event.altKey && onTrackClipMove) {
                event.preventDefault(); event.stopPropagation();
                const rawStart = Math.max(0, clip.start + (event.key === "ArrowLeft" ? -0.1 : 0.1));
                // Keep keyboard movement consistent with pointer drag/drop:
                // Alt+arrows must honor the same snapping toggle and edge
                // tolerance instead of silently bypassing snapping.
                const nextStart = snapping && normalizedTimeline
                  ? snapTimelineTime(normalizedTimeline.project, rawStart, 0.08)
                  : rawStart;
                onTrackClipMove(clip.id, row.track.id, nextStart);
                return;
              }
            }} data-kind={clip.kind} data-selected={normalizedSelected.includes(clip.id)} className={`absolute inset-y-1 overflow-hidden rounded border px-1 text-left text-[10px] text-ink hover:bg-accent/30 ${normalizedSelected.includes(clip.id) ? "border-ink bg-accent/40 ring-1 ring-ink" : "border-accent bg-accent/20"}`} style={{ left: `${duration ? (clip.start / duration) * 100 : 0}%`, width: `${duration ? (clip.duration / duration) * 100 : 0}%` }} onClick={event => { onNormalizedSelect?.(clip.id, event.shiftKey); onSeek(clip.start); }} aria-label={clipLabel} title={`${clip.kind} clip at ${clock(clip.start)} · ${editable ? "Alt+arrows move, Shift+arrows trim" : "Locked track"}`}>
              <span className="block truncate">{clip.text || normalizedProject?.assets.find(asset => asset.id === clip.assetId)?.file?.name || clip.kind}</span>
              {clip.kind === "audio" && audioLayers.filter(layer => layer.id === clip.id).map(layer => (
                <div className="studio-wave" key={layer.id} onClick={event => event.stopPropagation()}><AudioWaveform file={layer.file} compact /></div>
              ))}
              {onTrackClipTrim && editable && !pieces.some(piece => piece.id === clip.id) && (["start", "end"] as const).map(edge => <TrackTrimHandle key={edge} edge={edge} clipId={clip.id} kind={clip.kind} duration={duration} clipDuration={clip.duration} value={edge === "start" ? clip.start : clip.start + clip.duration} onTrim={onTrackClipTrim} />)}
              {keyframeTimes.map(time => <span key={time} role="button" tabIndex={0} className="absolute top-0 z-10 size-1.5 -translate-x-1/2 rotate-45 bg-ink cursor-pointer" style={{ left: `${clip.duration ? Math.max(0, Math.min(100, (time - clip.start) / clip.duration * 100)) : 0}%` }} aria-label={`Keyframe at ${clock(time)}`} title={`Seek to keyframe at ${clock(time)}`} onClick={event => { event.stopPropagation(); onSeek(time); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onSeek(time); } }} />)}
            </div>; })}
          </div>
        </div>; })}
        {!normalizedTimeline && overlays.filter(layer => visibleClip(layer.start, layer.end)).map(layer => {
          const start = Math.max(0, Math.min(duration, layer.start));
          const end = Math.max(start, Math.min(duration, layer.end));
          const keyframeTimes = overlayKeyframeTimes(layer);
          return <div key={layer.id} className="relative h-8 border-t border-line [content-visibility:auto]" role="group" tabIndex={0} aria-label={`${layer.kind === "video" ? "Video" : "Image"} overlay ${layer.file.name}, starts ${clock(start)}`} onClick={() => onSeek(start)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSeek(start); } }}>
            {end > start && <div className="absolute inset-y-1 overflow-hidden rounded border border-accent bg-accent/20 px-1 text-[10px] text-ink" style={{ left: `${duration ? start / duration * 100 : 0}%`, width: `${duration ? (end - start) / duration * 100 : 0}%` }}>{layer.file.name}{keyframeTimes.map(time => <span key={time} role="button" tabIndex={0} className="absolute top-0 z-10 size-1.5 -translate-x-1/2 rotate-45 bg-ink cursor-pointer" style={{ left: `${end > start ? Math.max(0, Math.min(100, (time - start) / (end - start) * 100)) : 0}%` }} aria-label={`Overlay keyframe at ${clock(time)}`} title={`Seek to overlay keyframe at ${clock(time)}`} onClick={event => { event.stopPropagation(); onSeek(time); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onSeek(time); } }} />)}</div>}
          </div>;
        })}
        {!normalizedTimeline && audioLayers.filter(layer => visibleClip(layer.at, layer.at + layer.seconds)).map(layer => {
          const start = Math.max(0, Math.min(duration, layer.at));
          const end = Math.max(start, Math.min(duration, layer.at + layer.seconds));
          const keyframeTimes = audioKeyframeTimes(layer);
          return <div key={layer.id} className="relative h-9 border-t border-line bg-card [content-visibility:auto]" role="group" tabIndex={0} aria-label={`Audio track ${layer.file.name}, starts ${clock(start)}`} onClick={() => onSeek(start)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSeek(start); } }}>
            {end > start && <div className="absolute inset-y-1 overflow-hidden rounded border border-accent bg-accent/20 px-1 text-[10px] text-ink" style={{ left: `${duration ? start / duration * 100 : 0}%`, width: `${duration ? (end - start) / duration * 100 : 0}%` }} title={`${layer.file.name} · ${clock(layer.at)}`}>
              <span className="block truncate">♪ {layer.file.name}</span>
              <AudioWaveform file={layer.file} compact />
              {keyframeTimes.map(time => <span key={time} role="button" tabIndex={0} className="absolute top-0 z-10 size-1.5 -translate-x-1/2 rotate-45 bg-ink cursor-pointer" style={{ left: `${end > start ? Math.max(0, Math.min(100, (time - start) / (end - start) * 100)) : 0}%` }} aria-label={`Audio keyframe at ${clock(time)}`} title={`Seek to audio keyframe at ${clock(time)}`} onClick={event => { event.stopPropagation(); onSeek(time); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onSeek(time); } }} />)}
            </div>}
          </div>;
        })}
        <span aria-hidden className="studio-playhead pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-accent" style={{ left: labelWidth + (duration ? Math.min(width - 2, at / duration * width) : 0) }} />
      </div>
    </div>
  </section>;
}
