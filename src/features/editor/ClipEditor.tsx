import {
  Fragment,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Redo2,
  Repeat,
  Undo2,
  Check,
  Mic,
  Maximize2,
  Music2,
  Pause,
  Play,
  Plus,
  Scissors,
  Trash2,
  Type as TypeGlyph,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { advanceManualPlayback } from "./manualPlayback";
import { Modal } from "@/components/overlays/Modal";
import { SoundRecorder } from "@/features/audio/SoundRecorder";
import { LOOKS, lookByKey } from "@/features/camera/looks";
import { cn } from "@/utils/cn";
import { useAuth } from "@/hooks/useAuth";
import { deleteDraft, inspectDraftAssets, listDrafts, loadDraft, loadDraftWithRelink, saveDraft, type DraftAssetDescriptor, type DraftAssetReplacement, type DraftSummary, type EditorLayout } from "./drafts";
import { Timeline } from "./Timeline";
import { transferExportFile, releaseExportFile } from "./exportFiles";
import { previewMediaUrl, shouldFallbackPreview } from "./previewSource";
import { renderWords } from "./renderWords";
import { clampOverlayToDuration, overlaySourceTime } from "./overlayTime";
import { applyExportTimelinePolicy, applyExportTrackPolicy, isVisualClipVisible, visibleOverlaysInTrackOrder, visibleWordsInTrackOrder } from "./exportPolicy";
import { exportOfflinePrototype, validateOfflinePrototype } from "./offlineExport";
import { effectCss, normalizeCrop, renderOverlays, resolveColorAdjustments } from "./renderOverlays";
import { nudgeOverlayAtTime, overlayGeometryAtTime, overlayLocalPoint, resetOverlayGeometry, setOverlayGeometryAtTime } from "./overlayGeometry";
import { snapBoxPosition, snapToGuide } from "./snapGuides";
import { AudioWaveform } from "./AudioWaveform";
import { setPreservesPitch } from "./mediaPitch";
import { cachedWaveformPeakAt } from "./waveform";
import { summedAudioPeak } from "./audioLevel";
import { prepareKeyframes, type KeyframeInterpolation } from "./keyframes";
import { scheduleLayerGain } from "./layerGain";
import { pieceAudioGain } from "./pieceAudio";
import { moveAudioLayer, moveVisualLayer, selectionMoveDelta, splitAudioLayer, trimAudioLayer } from "./moveAnimatedLayer";
import { EditorHistory, sameRecipe } from "./history";
import { movePiece, trimPieceByTimelineDelta, type TrimEdge } from "./clipOperations";
import { parseSubtitles, exportSubtitles, type SubtitleFormat } from "./subtitles";
import { checkExportMetadata, inspectExport } from "./validateExport";
import { migrateLegacyDraft, recipeToStudioProject } from "./recipeProjectAdapter";
import { pruneInvalidProjectTransitions, validateProject } from "./projectState";
import { deleteStudioProject, saveStudioProject } from "./projectStorage";
import { previewDimensions, type PreviewQuality } from "./previewQuality";
import { safeAreaRects } from "./previewGuides";
import { cropCover, type CoverAspect, type CoverFilter } from "./coverProcessing";
import { validateImportSelection } from "./importValidation";
import { speedRampPieces, type SpeedRampPreset } from "./speedRamp";
import { addTimelineMarker, createMultiTrackTimeline, removeTimelineMarker, rippleDeleteTimelineSelection, setTimelineRange, type RippleDeletePolicy } from "./multiTrackTimeline";
import { prepareComposition, renderCompositionFrame, type CompositionTrack, type CompositionTransition } from "./composition";
import type { TransitionKind } from "./transitions";
import { fitTransitionWindow } from "./transitions";
import { transitionVisualState } from "./transitionRender";
import { paintBackground } from "./background";
import { qualityPresetFor, settingsForQuality } from "./exportPresets";
import { loadSavedTemplates, makeTemplateId, saveSavedTemplates, templateWordFrom, type SavedTemplate } from "./templatePresets";
import {
  clock,
  type Recipe,
  frameShape,
  MIN_PIECE,
  newId,
  pieceAt,
  pieceRun,
  freezePieceAt,
  probePiece,
  recorderType,
  reachedPieceEnd,
  runBefore,
  runLength,
  splitPieceAt,
  SPEEDS,
  WORD_COLORS,
  WORD_SIZES,
  type Layer,
  type CropRect,
  type ColorAdjustments,
  type Piece,
  type Words,
  type OverlayKeyframeField,
  type VisualOverlay,
} from "./doc";

const STAGE_WIDTH = 1080;

type Tool = "clips" | "words" | "captions" | "elements" | "looks" | "adjustments" | "transitions" | "sound" | "cover";
type NormalizedClipboard = { overlays: VisualOverlay[]; music: Layer[]; words: Words[] };
type EditorSnapshot = { recipe: Recipe; layout: EditorLayout; cover?: File | null; coverAspect?: CoverAspect; coverFilter?: CoverFilter; coverText?: string; coverSignature?: string };
const COLOR_ADJUSTMENT_FIELDS = ["brightness", "contrast", "saturation", "hue", "exposure", "temperature", "tint", "highlights", "shadows", "sharpness", "fade", "vignette", "grain", "gamma"] as const satisfies readonly (keyof ColorAdjustments)[];
const EMOJI_LIBRARY = ["😀", "😂", "😍", "😎", "🔥", "✨", "❤️", "🎉", "🚀", "💯"] as const;
const STICKER_LIBRARY = [{ emoji: "🌈", label: "Rainbow" }, { emoji: "⭐", label: "Star" }, { emoji: "🌸", label: "Flower" }, { emoji: "🍀", label: "Lucky" }, { emoji: "🎈", label: "Balloon" }, { emoji: "🦄", label: "Unicorn" }] as const;
const TEMPLATE_LIBRARY = [{ key: "clean-title", label: "Clean title", look: "clear", background: "#111827", text: "Your title" }, { key: "vivid-caption", label: "Vivid caption", look: "vivid", background: "#312e81", text: "Make it memorable" }, { key: "soft-story", label: "Soft story", look: "soft", background: "#3f2937", text: "A little story" }] as const;
const ANIMATED_ELEMENT_LIBRARY = [{ emoji: "✨", label: "Sparkle", animation: "bounce" }, { emoji: "💥", label: "Burst", animation: "zoom" }, { emoji: "➡️", label: "Arrow", animation: "slide" }, { emoji: "🎉", label: "Celebration", animation: "reveal" }] as const;
type ColorAdjustmentField = typeof COLOR_ADJUSTMENT_FIELDS[number];
const colorAdjustmentBounds = (field: ColorAdjustmentField) => field === "hue" ? { min: -180, max: 180, step: 1 } : ["sharpness", "fade", "vignette", "grain"].includes(field) ? { min: 0, max: 1, step: 0.01 } : { min: -1, max: 1, step: 0.01 };

function emptyEditorLayout(): EditorLayout {
  return { trackFlags: {}, trackOrder: [], trackHeights: {}, clipTrackOverrides: {}, clipGroups: {} };
}

export function sameEditorSnapshot(left: EditorSnapshot, right: EditorSnapshot): boolean {
  // File metadata is not a stable identity: two different uploads can share
  // name, size and mtime. History snapshots retain the actual File reference,
  // so use object identity to ensure a cover replacement is undoable.
  const sameCover = left.cover === right.cover;
  return sameRecipe(left.recipe, right.recipe) && JSON.stringify(left.layout) === JSON.stringify(right.layout) && sameCover && left.coverAspect === right.coverAspect && left.coverFilter === right.coverFilter && left.coverText === right.coverText && left.coverSignature === right.coverSignature;
}

const TOOLS: { key: Tool; label: string; icon: typeof Wand2 }[] = [
  { key: "clips", label: "Media & clips", icon: Scissors },
  { key: "words", label: "Text", icon: TypeGlyph },
  { key: "captions", label: "Captions", icon: TypeGlyph },
  { key: "elements", label: "Stickers & elements", icon: Wand2 },
  { key: "looks", label: "Filters", icon: Wand2 },
  { key: "adjustments", label: "Adjustments", icon: Wand2 },
  { key: "transitions", label: "Transitions", icon: Wand2 },
  { key: "sound", label: "Audio", icon: Music2 },
  { key: "cover", label: "Cover", icon: Check },
];

export function ClipEditor({
  open,
  files,
  onClose,
  onDone,
}: {
  open: boolean;
  files: File[];
  onClose: () => void;
  onDone: (answer: {
    file: File;
    cover: File | null;
    seconds: number;
    pieces: number;
    words: number;
    voice: boolean;
    look: string;
  }) => void;
}) {
  const { user } = useAuth();
  const ownerId = user?.id == null ? "" : String(user.id);
  // An open project belongs to the account that opened it. Never persist its
  // local media under a different account if the session changes in another tab.
  const initialOwner = useRef(ownerId);
  const accountChanged = !initialOwner.current || ownerId !== initialOwner.current;
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [draftSummary, setDraftSummary] = useState<DraftSummary | null>(null);
  const [projectName, setProjectName] = useState("Untitled project");
  const [draftStatus, setDraftStatus] = useState("");
  const [autosaveStatus, setAutosaveStatus] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  const [relinkDraftId, setRelinkDraftId] = useState<string | null>(null);
  const [relinkAssets, setRelinkAssets] = useState<DraftAssetDescriptor[]>([]);
  const [relinkFiles, setRelinkFiles] = useState<Record<number, File>>({});
  const [pendingImports, setPendingImports] = useState(0);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [overlays, setOverlays] = useState<VisualOverlay[]>([]);
  const [words, setWords] = useState<Words[]>([]);
  const [look, setLook] = useState("original");
  const [background, setBackground] = useState("#000000");
  const [music, setMusic] = useState<Layer[]>([]);
  const [voice, setVoice] = useState<Layer | null>(null);
  const [tool, setTool] = useState<Tool>("clips");
  const toolPanel = tool === "captions" ? "words" : tool === "elements" ? "words" : tool === "adjustments" ? "looks" : tool;
  const [savedTemplates, setSavedTemplates] = useState<SavedTemplate[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [chosen, setChosen] = useState(0);
  const [clipQuery, setClipQuery] = useState("");
  const [clipSort, setClipSort] = useState<"order" | "name" | "duration" | "recent">("order");
  const [clipFilter, setClipFilter] = useState<"all" | "short" | "long">("all");
  const [clipLibraryHeight, setClipLibraryHeight] = useState<144 | 224 | 320>(224);
  const [clipView, setClipView] = useState<"list" | "grid">("list");
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>("balanced");
  const [previewVolume, setPreviewVolume] = useState(1);
  const [previewMuted, setPreviewMuted] = useState(false);
  const [inspectorWidth, setInspectorWidth] = useState<280 | 320 | 380>(320);
  const [timelineHeight, setTimelineHeight] = useState<260 | 360 | 480>(360);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  useEffect(() => {
    setSavedTemplates(loadSavedTemplates(ownerId));
  }, [ownerId]);
  useEffect(() => {
    if (!showShortcuts) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.getElementById("studio-shortcuts-dialog");
    if (!dialog) return;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(element => !element.hasAttribute("disabled") && element.getAttribute("aria-hidden") !== "true");
    const first = focusable()[0];
    first?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setShowShortcuts(false); return; }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const current = document.activeElement;
      const index = items.indexOf(current as HTMLElement);
      const next = event.shiftKey ? (index <= 0 ? items.length - 1 : index - 1) : (index === items.length - 1 ? 0 : index + 1);
      if (index < 0 || next !== index) { event.preventDefault(); items[next].focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previous?.focus(); };
  }, [showShortcuts]);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState<number | null>(null);
  const [renderStage, setRenderStage] = useState<string | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [coverAspect, setCoverAspect] = useState<CoverAspect>("source");
  const [coverFilter, setCoverFilter] = useState<CoverFilter>("none");
  const [coverText, setCoverText] = useState("");
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverSignature, setCoverSignature] = useState("");
  const coverSourceRef = useRef<File | null>(null);
  useEffect(() => {
    if (!cover) { setCoverPreviewUrl(null); return; }
    const url = URL.createObjectURL(cover);
    setCoverPreviewUrl(url);
    return () => { URL.revokeObjectURL(url); };
  }, [cover]);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackFlags, setTrackFlags] = useState<Record<string, Partial<Pick<CompositionTrack, "hidden" | "muted" | "solo" | "locked">>>>({});
  const [trackOrder, setTrackOrder] = useState<string[]>([]);
  const [trackNames, setTrackNames] = useState<Record<string, string>>({});
  const [trackCollapsed, setTrackCollapsed] = useState<Record<string, boolean>>({});
  const [extraTracks, setExtraTracks] = useState<CompositionTrack[]>([]);
  const [transitions, setTransitions] = useState<CompositionTransition[]>([]);
  const [trackHeights, setTrackHeights] = useState<Record<string, number>>({});
  const [clipTrackOverrides, setClipTrackOverrides] = useState<Record<string, string>>({});
  const [clipGroups, setClipGroups] = useState<Record<string, string>>({});
  const [normalizedSelected, setNormalizedSelected] = useState<string[]>([]);
  const [snapping, setSnapping] = useState(true);
  const [markers, setMarkers] = useState<number[]>([]);
  const [inPoint, setInPoint] = useState<number | undefined>();
  const [outPoint, setOutPoint] = useState<number | undefined>();
  const [exportFps, setExportFps] = useState(30);
  const [exportFormat, setExportFormat] = useState<"mp4" | "webm">("mp4");
  const [exportWidth, setExportWidth] = useState(1080);
  const [exportVideoBitrate, setExportVideoBitrate] = useState(4_000_000);
  const [exportAudioBitrate, setExportAudioBitrate] = useState(128_000);
  const [exportName, setExportName] = useState("xelvic-edit");
  const [lastExport, setLastExport] = useState<File | null>(null);
  // Keep the download action tied to the exact editor state that produced the
  // file. A completed export must not remain downloadable as if it reflected
  // edits made afterwards.
  const lastExportSnapshot = useRef<EditorSnapshot | null>(null);
  const [masterGain, setMasterGain] = useState(1);
  const [canvasRatio, setCanvasRatio] = useState<number | null>(null);
  const normalizedClipboard = useRef<NormalizedClipboard | null>(null);
  const draggingOverlay = useRef<{ id: string; mode: "move" | "resize" | "rotate"; dx: number; dy: number; ratio: number; startRotation: number } | null>(null);
  const draggingWord = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const vault = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stages = useRef(new Map<string, HTMLVideoElement>());
  const sources = useRef(new Map<string, MediaElementAudioSourceNode>());
  const gains = useRef(new Map<string, GainNode>());
  const panners = useRef(new Map<string, StereoPannerNode>());
  const buffers = useRef(new Map<string, AudioBuffer>());
  const bed = useRef<{
    ctx: AudioContext;
    mixed: MediaStreamAudioDestinationNode;
  } | null>(null);
  const singing = useRef<AudioBufferSourceNode[]>([]);
  const atRef = useRef(0);
  const playingRef = useRef(false);
  const playbackGeneration = useRef(0);
  const piecesRef = useRef<Piece[]>([]);
  const wordsRef = useRef<Words[]>([]);
  const wordEditorRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const overlaysRef = useRef<VisualOverlay[]>([]);
  const overlayImages = useRef(new Map<string, HTMLImageElement>());
  const overlayVideos = useRef(new Map<string, HTMLVideoElement>());
  useEffect(() => {
    const videos = overlayVideos.current;
    return () => {
      for (const video of videos.values()) { video.pause(); video.removeAttribute("src"); video.load(); }
      videos.clear();
    };
  }, []);
  const lookRef = useRef("original");
  const backgroundRef = useRef("#000000");
  const musicRef = useRef<Layer[]>([]);
  const voiceRef = useRef<Layer | null>(null);
  const masterGainRef = useRef(1);
  const previewVolumeRef = useRef(1);
  const previewMutedRef = useRef(false);
  const renderingRef = useRef(false);
  const cancelRender = useRef(false);
  const offlineAbort = useRef<AbortController | null>(null);
  const renderCompleted = useRef(false);
  const finishRecording = useRef<(() => void) | null>(null);
  const uiAt = useRef(0);
  const reverseClock = useRef<number | null>(null);
  const history = useRef(new EditorHistory<EditorSnapshot>(sameEditorSnapshot, 30));
  const restoring = useRef(false);
  const ownedUrls = useRef(new Set<string>());
  const draftReleases = useRef<(() => void)[]>([]);
  const editorAlive = useRef(false);
  const mediaGeneration = useRef(0);
  // A recovery copy is separate from a manually saved or restored project:
  // editing a restored draft must never silently overwrite that saved version.
  const recovery = useRef<{ owner: string; summary: DraftSummary } | null>(null);
  const autosaveRevision = useRef(0);
  const unsavedChanges = useRef(false);
  const suppressDirtyChange = useRef(true);
  const [, bump] = useState(0);

  piecesRef.current = pieces;
  wordsRef.current = words;
  overlaysRef.current = overlays;
  lookRef.current = look;
  backgroundRef.current = background;
  musicRef.current = music;
  voiceRef.current = voice;
  masterGainRef.current = masterGain;
  previewVolumeRef.current = previewVolume;
  previewMutedRef.current = previewMuted;

  function liveMasterGain() {
    return previewMutedRef.current ? 0 : masterGainRef.current * previewVolumeRef.current;
  }

  const total = useMemo(() => runLength(pieces), [pieces]);
  function addMarkerAt(time: number) {
    try {
      setMarkers(current => addTimelineMarker(current, time, total));
    } catch {
      setError("Timeline marker time is invalid.");
    }
  }
  function removeMarkerAt(time: number) {
    try {
      setMarkers(current => removeTimelineMarker(current, time));
    } catch {
      setError("Timeline marker time is invalid.");
    }
  }
  function setRangePoint(point: "in" | "out", time: number) {
    try {
      const next = setTimelineRange({ inPoint, outPoint }, point, time, total);
      setInPoint(next.inPoint);
      setOutPoint(next.outPoint);
    } catch {
      setError("Timeline range is invalid.");
    }
  }
  const visiblePieces = useMemo(() => pieces.map((piece, index) => ({ piece, index }))
    .filter(({ piece }) => piece.file.name.toLocaleLowerCase().includes(clipQuery.trim().toLocaleLowerCase()))
    .filter(({ piece }) => clipFilter === "all" || (clipFilter === "short" ? pieceRun(piece) <= 60 : pieceRun(piece) > 60))
    .sort((a, b) => clipSort === "name" ? a.piece.file.name.localeCompare(b.piece.file.name) : clipSort === "duration" ? pieceRun(b.piece) - pieceRun(a.piece) : clipSort === "recent" ? b.index - a.index : a.index - b.index), [pieces, clipQuery, clipSort, clipFilter]);
  useEffect(() => {
    setOverlays(current => {
      let changed = false;
      const next = current.map(overlay => { const clamped = clampOverlayToDuration(overlay, total); if (clamped !== overlay) changed = true; return clamped; });
      return changed ? next : current;
    });
  }, [total]);
  const sourceShape = useMemo(() => frameShape(pieces), [pieces]);
  const coverContextSignature = useMemo(() => JSON.stringify({
    pieces: pieces.map(piece => ({ id: piece.id, start: piece.start, end: piece.end, speed: piece.speed, muted: piece.muted })),
    overlays: overlays.map(overlay => ({ id: overlay.id, start: overlay.start, end: overlay.end, x: overlay.x, y: overlay.y, width: overlay.width, height: overlay.height })),
    words: words.map(word => ({ id: word.id, text: word.text, start: word.start, end: word.end, x: word.x, y: word.y })),
    look,
    background,
    canvasRatio,
  }), [pieces, overlays, words, look, background, canvasRatio]);
  const coverIsStale = Boolean(cover && coverSignature && coverSignature !== coverContextSignature);
  useEffect(() => {
    // Restored legacy drafts predate cover signatures; establish a clean
    // baseline once their media has been applied, then future edits become
    // detectable without rewriting the stored draft schema.
    if (cover && draftSummary && !coverSignature) setCoverSignature(coverContextSignature);
  }, [cover, draftSummary, coverSignature, coverContextSignature]);
  const shape = canvasRatio ?? sourceShape;
  const presetCanvasRatios = [16 / 9, 9 / 16, 1, 4 / 5, 4 / 3, 3 / 4, 21 / 9];
  const canvasRatioSelectValue = canvasRatio == null ? "source" : presetCanvasRatios.some(ratio => Math.abs(ratio - canvasRatio) < 0.000001) ? String(canvasRatio) : "custom";
  const presetExportWidths = [480, 720, 1080, 1280, 1440, 1920, 2160, 3840];
  const exportWidthSelectValue = presetExportWidths.includes(exportWidth) ? String(exportWidth) : "custom";
  // Keep one normalized snapshot alongside the legacy UI recipe.  The editor
  // is still incrementally migrating its controls, but every renderable
  // project now passes through the same track/asset validation contract. This
  // prevents invalid IDs, media kinds or timeline ranges from reaching export
  // while leaving the existing UI state and publishing contract intact.
  const normalizedProject = useMemo(() => {
    if (!pieces.length) return null;
    try {
      return migrateLegacyDraft({ pieces, overlays, words, look, background, music, voice }, { trackFlags, trackOrder, trackHeights, clipTrackOverrides, clipGroups, trackNames, trackCollapsed, extraTracks, transitions, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio: canvasRatio ?? undefined }, { id: "active-editor", name: projectName.trim() || "Untitled project", width: STAGE_WIDTH, height: Math.max(2, Math.round(STAGE_WIDTH / (shape || 16 / 9))) });
    } catch {
      return null;
    }
  }, [pieces, overlays, words, look, background, music, voice, projectName, shape, trackFlags, trackOrder, trackHeights, clipTrackOverrides, clipGroups, trackNames, trackCollapsed, extraTracks, transitions, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio]);
  const normalizedTimeline = useMemo(() => normalizedProject ? createMultiTrackTimeline(normalizedProject, { playhead: at, selectedClipIds: normalizedSelected, snapping }) : null, [normalizedProject, at, normalizedSelected, snapping]);
  const selectedTransition = useMemo(() => {
    if (!normalizedProject || normalizedSelected.length !== 2) return null;
    const [first, second] = normalizedSelected;
    return normalizedProject.composition.transitions?.find(item => (item.outgoingId === first && item.incomingId === second) || (item.outgoingId === second && item.incomingId === first)) ?? null;
  }, [normalizedProject, normalizedSelected]);
  const normalizedEvaluator = useMemo(() => normalizedProject ? prepareComposition(normalizedProject.composition) : null, [normalizedProject]);
  useEffect(() => {
    if (!normalizedProject || !extraTracks.length) return;
    const ids = normalizedProject.composition.tracks.map(track => track.id);
    setTrackOrder(current => {
      if (!current.length) return current;
      const next = [...current, ...ids.filter(id => !current.includes(id))];
      return next.length === current.length ? current : next;
    });
  }, [extraTracks, normalizedProject]);
  function trackForClip(clipId: string) {
    const project = normalizedProject;
    const clip = project?.composition.clips.find(item => item.id === clipId);
    return project && clip ? project.composition.tracks.find(track => track.id === clip.trackId) : undefined;
  }
  function audioTrackEnabled(clipId: string) {
    const track = trackForClip(clipId);
    if (!track || track.muted) return false;
    const anySolo = normalizedProject?.composition.tracks.some(item => item.kind === "audio" && item.solo && !item.muted) ?? false;
    return !anySolo || track.solo;
  }
  function selectionTouchesLockedTrack(ids: readonly string[] = normalizedSelected) {
    const project = normalizedProject;
    if (!project) return false;
    const selected = new Set(ids);
    return project.composition.clips.some(clip => selected.has(clip.id) && project.composition.tracks.find(track => track.id === clip.trackId)?.locked);
  }
  function moveNormalizedClip(clipId: string, trackId: string, start: number) {
    const next = Math.max(0, Number.isFinite(start) ? start : 0);
    const source = normalizedProject?.composition.clips.find(clip => clip.id === clipId);
    const target = normalizedProject?.composition.tracks.find(track => track.id === trackId);
    if (!source || !target) {
      setError("The selected timeline clip or track no longer exists.");
      return;
    }
    if (target.kind !== (source.kind === "audio" ? "audio" : "visual")) {
      setError("That clip cannot move to an incompatible track.");
      return;
    }
    if (target.locked) {
      setError("Unlock the destination track before moving this clip.");
      return;
    }
    if (pieces.some(piece => piece.id === clipId)) return;
    const project = normalizedProject;
    if (!project) return;
    const ids = new Set(source.groupId
      ? projectIdsForGroup(project, source.groupId)
      : (normalizedSelected.includes(clipId) ? normalizedSelected : [clipId]));
    const selectedClips = project.composition.clips.filter(clip => ids.has(clip.id));
    if (selectedClips.length !== ids.size || selectedClips.some(clip => pieces.some(piece => piece.id === clip.id))) {
      setError("The selected clips cannot be moved together.");
      return;
    }
    if (selectedClips.some(clip => project.composition.tracks.find(track => track.id === clip.trackId)?.locked)) {
      setError("Unlock the source track before moving this clip.");
      return;
    }
    const delta = selectionMoveDelta(selectedClips.map(clip => clip.start), next - source.start);
    const movedProject = pruneInvalidProjectTransitions({
      ...project,
      modifiedAt: Date.now(),
      composition: {
        ...project.composition,
        clips: project.composition.clips.map(clip => ids.has(clip.id)
          ? { ...clip, start: Math.max(0, clip.start + delta), trackId: clip.trackId === source.trackId ? trackId : clip.trackId }
          : clip),
      },
    });
    const validTransitionIds = new Set((movedProject.composition.transitions ?? []).map(transition => transition.id));
    setTransitions(current => current.filter(transition => validTransitionIds.has(transition.id)));
    // A cross-track drop moves only clips from the source track; other tracks
    // retain their assignments and move together in time.
    setClipTrackOverrides(current => ({ ...current, ...Object.fromEntries(selectedClips.filter(clip => clip.trackId === source.trackId).map(clip => [clip.id, trackId])) }));
    setOverlays(current => current.map(item => {
      if (!ids.has(item.id)) return item;
      return moveVisualLayer(item, item.start + delta);
    }));
    setMusic(current => current.map(item => ids.has(item.id) ? moveAudioLayer(item, item.at + delta) : item));
    setVoice(current => current && ids.has(current.id) ? moveAudioLayer(current, current.at + delta) : current);
    setWords(current => current.map(item => {
      if (!ids.has(item.id) || item.start == null || item.end == null) return item;
      return { ...item, start: Math.max(0, item.start + delta), end: Math.max(0, item.end + delta) };
    }));
  }
  function deleteNormalizedSelection() {
    if (!normalizedSelected.length) return;
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected track before deleting its clips.");
      return;
    }
    const selected = new Set(normalizedSelected);
    setOverlays(current => current.filter(item => !selected.has(item.id)));
    setMusic(current => current.filter(item => !selected.has(item.id)));
    setVoice(current => current && selected.has(current.id) ? null : current);
    setWords(current => current.filter(item => !selected.has(item.id)));
    setClipTrackOverrides(current => Object.fromEntries(Object.entries(current).filter(([id]) => !selected.has(id))));
    setClipGroups(current => Object.fromEntries(Object.entries(current).filter(([id]) => !selected.has(id))));
    // Removing a clip must also remove transitions that reference it. Keeping
    // a dangling transition makes the normalized composition invalid on the
    // next render/export pass and can silently disable the deterministic path.
    setTransitions(current => current.filter(item => !selected.has(item.outgoingId) && !selected.has(item.incomingId)));
    setNormalizedSelected([]);
    setSnapping(true);
  }
  function rippleDeleteNormalizedSelection(policy: RippleDeletePolicy = "same-track") {
    if (!normalizedSelected.length || !normalizedProject) return;
    if (normalizedSelected.some(id => pieces.some(piece => piece.id === id))) {
      setError("Ripple delete is available for overlays, audio and text clips; remove primary clips with the sequential editor.");
      return;
    }
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected track before ripple deleting its clips.");
      return;
    }
    try {
      const next = rippleDeleteTimelineSelection({ ...normalizedTimeline!, project: normalizedProject, selectedClipIds: normalizedSelected }, policy).project;
      const nextById = new Map(next.composition.clips.map(clip => [clip.id, clip]));
      setOverlays(current => current.filter(item => nextById.has(item.id)).map(item => { const clip = nextById.get(item.id); return clip ? { ...item, start: clip.start, end: clip.start + clip.duration } : item; }));
      setMusic(current => current.filter(item => nextById.has(item.id)).map(item => { const clip = nextById.get(item.id); return clip ? { ...item, at: clip.start } : item; }));
      setVoice(current => current && nextById.has(current.id) ? { ...current, at: nextById.get(current.id)!.start } : null);
      setWords(current => current.filter(item => nextById.has(item.id)).map(item => { const clip = nextById.get(item.id); const duration = (item.end ?? clip?.start ?? 0) - (item.start ?? 0); return clip ? { ...item, start: clip.start, end: clip.start + Math.max(0.001, duration) } : item; }));
      setClipTrackOverrides(current => Object.fromEntries(Object.entries(current).filter(([id]) => nextById.has(id))));
      setClipGroups(current => Object.fromEntries(Object.entries(current).filter(([id]) => nextById.has(id))));
      setTransitions([...(next.composition.transitions ?? [])]);
      setNormalizedSelected([]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not ripple delete the selected clips.");
    }
  }
  function projectIdsForGroup(project: NonNullable<typeof normalizedProject>, groupId: string) {
    return project.composition.clips.filter(clip => clip.groupId === groupId).map(clip => clip.id);
  }
  function groupNormalizedSelection() {
    if (normalizedSelected.length < 2) return;
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected tracks before grouping clips.");
      return;
    }
    const id = newId("group");
    setClipGroups(current => ({ ...current, ...Object.fromEntries(normalizedSelected.map(clipId => [clipId, id])) }));
  }
  function ungroupNormalizedSelection() {
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected tracks before ungrouping clips.");
      return;
    }
    const selected = new Set(normalizedSelected);
    setClipGroups(current => Object.fromEntries(Object.entries(current).filter(([id]) => !selected.has(id))));
  }
  function addNormalizedTransition(kind: TransitionKind, selectedIds: readonly string[] = normalizedSelected) {
    if (selectedIds.length !== 2 || !normalizedProject) return;
    if (selectionTouchesLockedTrack(selectedIds)) {
      setError("Unlock the selected tracks before editing transitions.");
      return;
    }
    const selected = selectedIds.map(id => normalizedProject.composition.clips.find(clip => clip.id === id)).filter(Boolean) as NonNullable<typeof normalizedProject.composition.clips[number]>[];
    if (selected.length !== 2 || selected[0].kind === "audio" || selected[1].kind === "audio" || selected[0].trackId !== selected[1].trackId) {
      setError("Transitions require two visual clips on the same track.");
      return;
    }
    const outgoing = selected[0];
    const incoming = selected[1];
    const first = normalizedProject.composition.clips.indexOf(outgoing) < normalizedProject.composition.clips.indexOf(incoming) ? outgoing : incoming;
    const second = first.id === outgoing.id ? incoming : outgoing;
    const existing = transitions.find(item => (item.outgoingId === first.id && item.incomingId === second.id) || (item.outgoingId === second.id && item.incomingId === first.id));
    const requestedDuration = existing?.duration ?? Math.min(0.5, Math.max(0, Math.min(first.start + first.duration, second.start + second.duration) - Math.max(first.start, second.start)));
    const window = fitTransitionWindow(requestedDuration, first.start, first.duration, second.start, second.duration);
    if (!window) {
      setError("Move the visual clips into an overlap before adding a transition.");
      return;
    }
    const transition: CompositionTransition = { id: newId("transition-"), outgoingId: first.id, incomingId: second.id, ...window, kind };
    try {
      const next = [...transitions.filter(item => item.outgoingId !== first.id || item.incomingId !== second.id), transition];
      if (normalizedProject) {
        const probe = { ...normalizedProject, composition: { ...normalizedProject.composition, transitions: next } };
        validateProject(probe);
      }
      setTransitions(next);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not add this transition.");
    }
  }
  function setNormalizedTransitionDuration(requested: number) {
    if (normalizedSelected.length !== 2 || !normalizedProject || !Number.isFinite(requested)) return;
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected tracks before editing transitions.");
      return;
    }
    const selected = normalizedSelected
      .map(id => normalizedProject.composition.clips.find(clip => clip.id === id))
      .filter(Boolean) as NonNullable<typeof normalizedProject.composition.clips[number]>[];
    if (selected.length !== 2) return;
    const transition = transitions.find(item =>
      (item.outgoingId === selected[0].id && item.incomingId === selected[1].id) ||
      (item.outgoingId === selected[1].id && item.incomingId === selected[0].id));
    if (!transition) return;
    const outgoing = normalizedProject.composition.clips.find(clip => clip.id === transition.outgoingId);
    const incoming = normalizedProject.composition.clips.find(clip => clip.id === transition.incomingId);
    if (!outgoing || !incoming) return;
    const window = fitTransitionWindow(requested, outgoing.start, outgoing.duration, incoming.start, incoming.duration);
    if (!window) {
      setError("Transition duration must fit inside the clip overlap.");
      return;
    }
    const next = transitions.map(item => item.id === transition.id ? { ...item, ...window } : item);
    try {
      validateProject({ ...normalizedProject, composition: { ...normalizedProject.composition, transitions: next } });
      setTransitions(next);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update this transition.");
    }
  }
  function removeNormalizedTransitions() {
    if (!normalizedSelected.length) return;
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected tracks before editing transitions.");
      return;
    }
    const selected = new Set(normalizedSelected);
    setTransitions(current => current.filter(item => !selected.has(item.outgoingId) && !selected.has(item.incomingId)));
  }
  function addNormalizedTrack(kind: CompositionTrack["kind"]) {
    const id = newId("custom-track-");
    setExtraTracks(current => [...current, { id, name: kind === "audio" ? "Audio track" : "Visual track", kind, order: current.length, hidden: false, muted: false, solo: false, locked: false }]);
  }
  function deleteNormalizedTrack(trackId: string) {
    if (normalizedProject?.composition.clips.some(clip => clip.trackId === trackId)) return;
    if (normalizedProject?.composition.tracks.find(track => track.id === trackId)?.locked) {
      setError("Unlock the track before deleting it.");
      return;
    }
    setExtraTracks(current => current.filter(track => track.id !== trackId));
    setTrackOrder(current => current.filter(id => id !== trackId));
    setTrackNames(current => { const next = { ...current }; delete next[trackId]; return next; });
    setTrackFlags(current => { const next = { ...current }; delete next[trackId]; return next; });
    setTrackCollapsed(current => { const next = { ...current }; delete next[trackId]; return next; });
  }
  function closeNormalizedTrackGaps(trackId: string) {
    if (normalizedProject?.composition.tracks.find(track => track.id === trackId)?.locked) {
      setError("Unlock the track before compacting its gaps.");
      return;
    }
    const clips = normalizedProject?.composition.clips.filter(clip => clip.trackId === trackId).sort((a, b) => a.start - b.start) ?? [];
    let cursor = 0;
    for (const clip of clips) {
      const nextStart = Math.max(0, cursor);
      if (nextStart < clip.start - 0.001) moveNormalizedClip(clip.id, trackId, nextStart);
      cursor = nextStart + clip.duration;
    }
  }
  function trimNormalizedClip(clipId: string, edge: "start" | "end" | "fadeIn" | "fadeOut", delta: number) {
    const project = normalizedProject;
    const clip = project?.composition.clips.find(item => item.id === clipId);
    if (!project || !clip || pieces.some(piece => piece.id === clipId) || !Number.isFinite(delta) || delta === 0) return;
    if (project.composition.tracks.find(track => track.id === clip.trackId)?.locked) {
      setError("Unlock the track before trimming this clip.");
      return;
    }
    const minimum = 0.05;
    if (edge === "fadeIn" || edge === "fadeOut") {
      if (clip.kind !== "audio") return;
      const update = (layer: Layer) => ({ ...layer, [edge]: Math.max(0, Math.min(layer.seconds, (layer[edge] ?? 0) + delta)) });
      setMusic(current => current.map(layer => layer.id === clipId ? update(layer) : layer));
      setVoice(current => current?.id === clipId ? update(current) : current);
    } else if (clip.kind === "text") {
      setWords(current => current.map(word => {
        if (word.id !== clipId || word.start == null || word.end == null) return word;
        return edge === "start" ? { ...word, start: Math.max(0, Math.min(word.end - minimum, word.start + delta)) } : { ...word, end: Math.min(total, Math.max(word.start + minimum, word.end + delta)) };
      }));
    } else if (clip.kind === "audio") {
      const trimLayer = (layer: Layer) => trimAudioLayer(layer, edge, delta, total, buffers.current.get(layer.id)?.duration);
      setMusic(current => current.map(layer => layer.id === clipId ? trimLayer(layer) : layer));
      setVoice(current => current?.id === clipId ? trimLayer(current) : current);
    } else {
      setOverlays(current => current.map(overlay => {
        if (overlay.id !== clipId) return overlay;
        if (edge !== "start") return { ...overlay, end: Math.min(total, Math.max(overlay.start + minimum, overlay.end + delta)) };
        const available = overlay.kind === "video" ? Math.min(overlay.start, overlay.sourceStart ?? 0) : overlay.start;
        const change = Math.max(-available, Math.min(delta, overlay.end - overlay.start - minimum));
        return { ...overlay, start: overlay.start + change, sourceStart: Math.max(0, (overlay.sourceStart ?? 0) + change) };
      }));
    }
  }
  function splitNormalizedSelection() {
    const id = normalizedSelected[0];
    const project = normalizedProject;
    const clip = project?.composition.clips.find(item => item.id === id);
    if (!project || !clip || pieces.some(piece => piece.id === id)) return;
    if (project.composition.tracks.find(track => track.id === clip.trackId)?.locked) {
      setError("Unlock the track before splitting this clip.");
      return;
    }
    const splitAt = atRef.current;
    const offset = splitAt - clip.start;
    if (offset < 0.05 || clip.duration - offset < 0.05) return;
    const nextId = newId(`${clip.kind}-split-`);
    if (clip.kind === "text") setWords(current => current.flatMap(item => item.id !== id || item.start == null || item.end == null ? [item] : [{ ...item, end: splitAt }, { ...item, id: nextId, start: splitAt }]));
    else if (clip.kind === "audio") {
      const splitLayer = (layer: Layer) => {
        const split = splitAudioLayer(layer, splitAt);
        return split ? [{ ...split[0], id: layer.id }, { ...split[1], id: nextId }] : [{ ...layer }];
      };
      setMusic(current => current.flatMap(item => item.id === id ? splitLayer(item) : [item]));
      if (voice?.id === id) {
        const [first, second] = splitLayer(voice);
        setVoice(first);
        setMusic(items => [...items, second]);
      }
    } else setOverlays(current => current.flatMap(item => item.id === id ? [{ ...item, end: splitAt }, { ...item, id: nextId, start: splitAt, sourceStart: (item.sourceStart ?? 0) + offset }] : [item]));
    setNormalizedSelected([nextId]);
  }
  function duplicateNormalizedSelection() {
    if (!normalizedSelected.length) return;
    if (selectionTouchesLockedTrack()) {
      setError("Unlock the selected tracks before duplicating clips.");
      return;
    }
    const selected = new Set(normalizedSelected);
    const created: string[] = [];
    setOverlays(current => [...current, ...current.filter(item => selected.has(item.id)).map(item => { const id = newId("overlay"); created.push(id); const shift = Math.min(0.1, Math.max(0, total - item.end)); return { ...moveVisualLayer(item, item.start + shift), id }; })]);
    setMusic(current => [...current, ...current.filter(item => selected.has(item.id)).map(item => { const id = newId("music"); created.push(id); return { ...moveAudioLayer(item, Math.min(total, item.at + 0.1)), id }; })]);
    setWords(current => [...current, ...current.filter(item => selected.has(item.id)).map(item => { const id = newId("word"); created.push(id); const shift = item.start != null && item.end != null ? Math.min(0.1, Math.max(0, total - item.end)) : 0; return { ...item, id, ...(item.start != null && item.end != null ? { start: item.start + shift, end: item.end + shift } : {}) }; })]);
    if (created.length) setNormalizedSelected(created);
  }
  function copyNormalizedSelection() {
    const selected = new Set(normalizedSelected);
    normalizedClipboard.current = {
      overlays: overlays.filter(item => selected.has(item.id)).map(item => ({ ...item })),
      music: music.filter(item => selected.has(item.id)).map(item => ({ ...item })),
      words: words.filter(item => selected.has(item.id)).map(item => ({ ...item })),
    };
  }
  function pasteNormalizedClipboard() {
    const clipboard = normalizedClipboard.current;
    if (!clipboard) return;
    const created: string[] = [];
    const overlaysToAdd = clipboard.overlays.map(item => { const id = newId("overlay"); created.push(id); return { ...moveVisualLayer(item, item.start + 0.1), id }; });
    const musicToAdd = clipboard.music.map(item => { const id = newId("music"); created.push(id); return { ...moveAudioLayer(item, Math.min(total, item.at + 0.1)), id }; });
    const wordsToAdd = clipboard.words.map(item => { const id = newId("word"); created.push(id); return { ...item, id, ...(item.start != null && item.end != null ? { start: item.start + 0.1, end: item.end + 0.1 } : {}) }; });
    setOverlays(current => [...current, ...overlaysToAdd]);
    setMusic(current => [...current, ...musicToAdd]);
    setWords(current => [...current, ...wordsToAdd]);
    setNormalizedSelected(created);
  }
  const height = Math.max(2, Math.round(STAGE_WIDTH / (shape || 16 / 9)));
  const previewCanvas = previewDimensions(STAGE_WIDTH, height, previewQuality);
  const active = pieces[chosen] ?? pieces[0] ?? null;
  const [room, setRoom] = useState({ width: 720, height: 405 });
  const stageBox = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = stageBox.current;
    if (!node || !open) return;
    const measure = () => {
      const wide = node.getBoundingClientRect().width;
      const wall = Math.max(180, Math.min(window.innerHeight * 0.38, 500));
      const scale = Math.min(wide / STAGE_WIDTH, wall / height);
      setRoom({
        width: Math.max(180, Math.round(STAGE_WIDTH * scale)),
        height: Math.max(100, Math.round(height * scale)),
      });
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      watcher.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [open, height]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true);
    setError(null);
    coverSourceRef.current = null;
    setCover(null);
    setCoverAspect("source");
    setCoverFilter("none");
    setCoverText("");
    setCoverSignature("");
    setDraftSummary(null);
    setProjectName("Untitled project");
    setDraftStatus("");
    setAutosaveStatus("");
    recovery.current = null;
    autosaveRevision.current += 1;
    unsavedChanges.current = false;
    suppressDirtyChange.current = true;
    setWords([]);
    setOverlays([]);
    setLook("original");
    setBackground("#000000");
    setMusic([]);
    setVoice(null);
    setTrackFlags({});
    setTrackOrder([]);
    setTrackNames({});
    setTrackCollapsed({});
    setExtraTracks([]);
    setTransitions([]);
    setTrackHeights({});
    setClipTrackOverrides({});
    setClipGroups({});
    setMarkers([]);
    setInPoint(undefined);
    setOutPoint(undefined);
    setExportName("xelvic-edit");
    setExportFps(30);
    setExportFormat("mp4");
    setExportWidth(1080);
    setExportVideoBitrate(4_000_000);
    setExportAudioBitrate(128_000);
    setLastExport(null);
    setMasterGain(1);
    setCanvasRatio(null);
    setNormalizedSelected([]);
    setChosen(0);
    setTool("clips");
    history.current.reset();
    restoring.current = false;
    atRef.current = 0;
    setAt(0);
    void (async () => {
      const made: Piece[] = [];
      for (const file of files) {
        const piece = await probePiece(file);
        if (piece) made.push(piece);
      }
      if (!live) {
        made.forEach((piece) => URL.revokeObjectURL(piece.url));
        return;
      }
      setPieces(made);
      if (made[0]) setExportName(made[0].file.name.replace(/\.[^.]+$/, "") + "-edit");
      if (made[0]) setProjectName(made[0].file.name.replace(/\.[^.]+$/, ""));
      if (made.length) history.current.reset({ recipe: { pieces: made, words: [], look: "original", background: "#000000", music: [], voice: null }, layout: emptyEditorLayout(), cover: null, coverAspect: "source", coverFilter: "none", coverText: "", coverSignature: "" });
      made.forEach((piece) => ownedUrls.current.add(piece.url));
      setLoading(false);
      // An empty initial file list is intentional when opening the editor to
      // recover a saved draft. Only report an unreadable-media error when the
      // caller actually supplied files that all failed probing.
      if (!made.length && files.length) setError("That clip could not be read here.");
    })();
    return () => {
      live = false;
    };
  }, [open, files]);

  useEffect(() => {
    if (!open || !ownerId) return;
    let live = true;
    void listDrafts(ownerId).then((items) => { if (live) setDrafts(items); }).catch(() => { if (live) setDraftStatus("Draft storage unavailable."); });
    return () => { live = false; };
  }, [open, ownerId]);

  useEffect(() => {
    if (!open || !pieces.length) return;
    const guard = (event: BeforeUnloadEvent) => {
      if (!unsavedChanges.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [open, pieces.length]);

  // Keep the unload warning tied to real editor mutations instead of merely
  // having media open. Initial load and draft restore establish a clean
  // baseline; every later recipe/layout change is considered unsaved until a
  // manual save completes.
  useEffect(() => {
    if (!open || loading || !pieces.length) return;
    if (suppressDirtyChange.current) {
      suppressDirtyChange.current = false;
      return;
    }
    unsavedChanges.current = true;
  }, [open, loading, pieces, projectName, overlays, words, look, background, music, voice, cover, trackFlags, trackOrder, trackNames, trackCollapsed, extraTracks, transitions, trackHeights, clipTrackOverrides, clipGroups, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio]);

  useEffect(() => {
    if (open) return;
    const shelf = stages.current;
    for (const element of shelf.values()) {
      element.pause();
      element.removeAttribute("src");
      element.load();
    }
    shelf.clear();
    for (const id of overlayVideos.current.keys()) releaseOverlayVideo(id);
    sources.current.clear();
    gains.current.clear();
    panners.current.clear();
    buffers.current.clear();
    singing.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
    });
    singing.current = [];
    playingRef.current = false;
    bed.current?.ctx.close().catch(() => undefined);
    bed.current = null;
    ownedUrls.current.forEach((url) => URL.revokeObjectURL(url));
    ownedUrls.current.clear();
    draftReleases.current.forEach((release) => release());
    draftReleases.current = [];
    setPlaying(false);
  }, [open]);

  // The composer normally unmounts this editor directly rather than rendering
  // it once with open=false. Release media in that path as well.
  useEffect(() => {
    const urls = ownedUrls.current;
    const elements = stages.current;
    const playingSources = singing;
    editorAlive.current = true;
    return () => {
      editorAlive.current = false;
      mediaGeneration.current += 1;
      cancelRender.current = true; offlineAbort.current?.abort();
      for (const element of elements.values()) {
        element.pause();
        element.removeAttribute("src");
        element.load();
      }
      elements.clear();
      for (const source of playingSources.current) {
        try { source.stop(); } catch { /* already stopped */ }
      }
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
      draftReleases.current.forEach((release) => release());
      draftReleases.current = [];
      void bed.current?.ctx.close().catch(() => undefined);
      bed.current = null;
    };
  }, []);

  function applyRecipe(recipe: Recipe) {
    restoring.current = true;
    stop();
    piecesRef.current = recipe.pieces;
    setChosen((index) => Math.max(0, Math.min(index, recipe.pieces.length - 1)));
    seek(Math.min(atRef.current, runLength(recipe.pieces)));
    setPieces(recipe.pieces);
    setWords(recipe.words);
    setOverlays(recipe.overlays ?? []);
    setLook(recipe.look);
    setBackground(recipe.background ?? "#000000");
    setMusic(recipe.music);
    setVoice(recipe.voice);
  }

  function applySnapshot(snapshot: EditorSnapshot) {
    applyRecipe(snapshot.recipe);
    setTrackFlags(snapshot.layout.trackFlags);
    setTrackOrder(snapshot.layout.trackOrder);
    setTrackHeights(snapshot.layout.trackHeights);
    setClipTrackOverrides(snapshot.layout.clipTrackOverrides);
    setClipGroups(snapshot.layout.clipGroups);
    setTrackNames(snapshot.layout.trackNames ?? {});
    setTrackCollapsed(snapshot.layout.trackCollapsed ?? {});
    setExtraTracks(snapshot.layout.extraTracks ?? []);
    setTransitions(snapshot.layout.transitions ?? []);
    setMarkers(snapshot.layout.markers ?? []);
    setInPoint(snapshot.layout.inPoint);
    setOutPoint(snapshot.layout.outPoint);
    setExportFps(snapshot.layout.exportFps ?? 30);
    setExportFormat(snapshot.layout.exportFormat ?? "mp4");
    setExportWidth(snapshot.layout.exportWidth ?? 1080);
    setExportVideoBitrate(snapshot.layout.exportVideoBitrate ?? 4_000_000);
    setExportAudioBitrate(snapshot.layout.exportAudioBitrate ?? 128_000);
    setMasterGain(snapshot.layout.masterGain ?? 1);
    setCanvasRatio(snapshot.layout.canvasRatio ?? null);
    setSnapping(snapshot.layout.snapping ?? true);
    coverSourceRef.current = snapshot.cover ?? null;
    setCover(snapshot.cover ?? null);
    setCoverAspect(snapshot.coverAspect ?? "source");
    setCoverFilter(snapshot.coverFilter ?? "none");
    setCoverText(snapshot.coverText ?? "");
    setCoverSignature(snapshot.coverSignature ?? "");
  }

  async function saveProject() {
    if (!ownerId || accountChanged || !pieces.length || draftBusy || pendingImports) return;
    setDraftBusy(true);
    setDraftStatus("Saving draft…");
    const now = Date.now();
    const summary: DraftSummary = draftSummary
      ? { ...draftSummary, name: projectName.trim() || draftSummary.name, updatedAt: now }
      : { id: crypto.randomUUID(), name: projectName.trim() || pieces[0].file.name, createdAt: now, updatedAt: now };
    try {
      const layout: EditorLayout = { trackFlags, trackOrder, trackHeights, clipTrackOverrides, clipGroups, trackNames, trackCollapsed, extraTracks, transitions, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio: canvasRatio ?? undefined };
      await saveDraft(ownerId, summary, { pieces, words, look, background, music, voice }, cover, layout);
      let normalizedSaved = true;
      if (normalizedProject) {
        try {
          await saveStudioProject(ownerId, { ...normalizedProject, id: summary.id, name: summary.name, modifiedAt: now });
        } catch {
          normalizedSaved = false;
        }
      }
      setDraftSummary(summary);
      unsavedChanges.current = false;
      setDraftStatus(normalizedSaved ? "Draft saved on this device." : "Draft saved, but normalized project backup was unavailable.");
      void listDrafts(ownerId).then(setDrafts).catch(() => undefined);
    } catch {
      setDraftStatus("Could not save draft. Check browser storage space.");
    } finally { setDraftBusy(false); }
  }

  async function restoreProject(id: string, replacements: readonly DraftAssetReplacement[] = []) {
    if (!ownerId || accountChanged || !id || draftBusy || loading || pendingImports) return;
    if (!window.confirm("Restore this draft? Current unsaved edits will be replaced.")) return;
    setDraftBusy(true);
    try {
      const draft = replacements.length ? await loadDraftWithRelink(ownerId, id, replacements) : await loadDraft(ownerId, id);
      if (!draft) throw new Error("Draft missing");
      if (!editorAlive.current) { draft.release(); return; }
      mediaGeneration.current += 1;
      // Restoring starts a new recovery branch, even if the selected entry was
      // this session's recovery copy. The restored source remains untouched.
      autosaveRevision.current += 1;
      recovery.current = null;
      unsavedChanges.current = false;
      suppressDirtyChange.current = true;
      stop();
      for (const id of overlayVideos.current.keys()) releaseOverlayVideo(id);
      for (const element of stages.current.values()) { element.pause(); element.removeAttribute("src"); element.load(); element.remove(); }
      for (const node of sources.current.values()) node.disconnect();
      for (const node of gains.current.values()) node.disconnect();
      for (const node of panners.current.values()) node.disconnect();
      stages.current.clear();
      sources.current.clear();
      gains.current.clear();
      panners.current.clear();
      buffers.current.clear();
      draftReleases.current.push(draft.release);
      history.current.reset({ recipe: draft.recipe, layout: draft.layout ?? emptyEditorLayout(), cover: draft.cover, coverAspect: "source", coverFilter: "none", coverText: "", coverSignature: "" });
      applyRecipe(draft.recipe);
      setTrackFlags(draft.layout?.trackFlags ?? {});
      setTrackOrder(draft.layout?.trackOrder ?? []);
      setTrackNames(draft.layout?.trackNames ?? {});
      setTrackCollapsed(draft.layout?.trackCollapsed ?? {});
      setExtraTracks(draft.layout?.extraTracks ?? []);
      setTransitions(draft.layout?.transitions ?? []);
      setTrackHeights(draft.layout?.trackHeights ?? {});
      setClipTrackOverrides(draft.layout?.clipTrackOverrides ?? {});
      setClipGroups(draft.layout?.clipGroups ?? {});
      setMarkers(draft.layout?.markers ?? []);
      setInPoint(draft.layout?.inPoint);
      setOutPoint(draft.layout?.outPoint);
      setExportFps(draft.layout?.exportFps ?? 30);
      setExportFormat(draft.layout?.exportFormat ?? "mp4");
      setExportWidth(draft.layout?.exportWidth ?? 1080);
      setExportVideoBitrate(draft.layout?.exportVideoBitrate ?? 4_000_000);
      setExportAudioBitrate(draft.layout?.exportAudioBitrate ?? 128_000);
      setMasterGain(draft.layout?.masterGain ?? 1);
      setBackground(draft.recipe.background ?? "#000000");
      setCanvasRatio(draft.layout?.canvasRatio ?? null);
      setSnapping(draft.layout?.snapping ?? true);
      setNormalizedSelected([]);
      coverSourceRef.current = draft.cover;
      setCover(draft.cover);
      setCoverSignature("");
      setCoverFilter("none");
      setCoverText("");
      setDraftSummary(draft.summary);
      setProjectName(draft.summary.name);
      setChosen(0);
      atRef.current = 0;
      setAt(0);
      setDraftStatus("Draft restored.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not restore this draft.";
      setDraftStatus(message);
      if (ownerId && /missing|unavailable/i.test(message)) {
        try {
          const assets = await inspectDraftAssets(ownerId, id);
          setRelinkDraftId(id);
          setRelinkAssets(assets.filter(asset => !asset.available));
          setRelinkFiles({});
        } catch { /* keep the original restore error visible */ }
      }
    }
    finally { setDraftBusy(false); }
  }

  async function removeSavedDraft() {
    if (!ownerId || !draftSummary || draftBusy || pendingImports) return;
    if (!window.confirm(`Delete the saved draft “${draftSummary.name}” from this browser? The current editor remains open.`)) return;
    setDraftBusy(true);
    try {
      if (recovery.current?.summary.id === draftSummary.id && recovery.current.owner === ownerId) {
        autosaveRevision.current += 1;
        recovery.current = null;
      }
      await deleteDraft(ownerId, draftSummary.id);
      await deleteStudioProject(ownerId, draftSummary.id).catch(() => undefined);
      setDrafts(items => items.filter(item => item.id !== draftSummary.id));
      setDraftSummary(null);
      unsavedChanges.current = true;
      setDraftStatus("Saved draft deleted. Current edits are still open.");
    } catch { setDraftStatus("Could not delete this draft."); }
    finally { setDraftBusy(false); }
  }

  function undo() {
    const before = history.current.undo(editorSnapshot);
    if (!before) return;
    applySnapshot(before);
    bump((count) => count + 1);
  }

  function redo() {
    const next = history.current.redo(editorSnapshot);
    if (!next) return;
    applySnapshot(next);
    bump((count) => count + 1);
  }

  function stageFor(piece: Piece) {
    let element = stages.current.get(piece.id);
    if (!element) {
      const created = document.createElement("video");
      element = created;
      created.src = previewMediaUrl(piece);
      created.onerror = () => {
        if (shouldFallbackPreview(piece, created.currentSrc || created.src)) {
          created.onerror = null;
          created.src = piece.url;
        }
      };
      element.preload = "auto";
      element.playsInline = true;
      element.muted = true;
      setPreservesPitch(element, true);
      element.setAttribute("playsinline", "");
      vault.current?.append(element);
      stages.current.set(piece.id, element);
    }
    return element;
  }

  function ensureBed() {
    if (!bed.current) {
      const ctx = new AudioContext();
      const mixed = ctx.createMediaStreamDestination();
      bed.current = { ctx, mixed };
    }
    return bed.current;
  }

  function gainFor(piece: Piece) {
    const { ctx, mixed } = ensureBed();
    let gain = gains.current.get(piece.id);
    if (!gain) {
      let source = sources.current.get(piece.id);
      if (!source) {
        source = ctx.createMediaElementSource(stageFor(piece));
        sources.current.set(piece.id, source);
      }
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, piece.pan ?? 0));
      panners.current.set(piece.id, panner);
      gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(panner);
      panner.connect(gain);
      gain.connect(mixed);
      gain.connect(ctx.destination);
      gains.current.set(piece.id, gain);
      // The element's muted flag also silences its MediaElementAudioSource in
      // Chromium. Once routed, the gain node controls both preview and export.
      stageFor(piece).muted = false;
    }
    return gain;
  }

  async function warm(layers: Layer[]) {
    const { ctx } = ensureBed();
    for (const layer of layers) {
      if (buffers.current.has(layer.id)) continue;
      try {
        const bytes = await layer.file.arrayBuffer();
        buffers.current.set(layer.id, await ctx.decodeAudioData(bytes));
      } catch {
        setError("One of those sounds could not be read here.");
        return false;
      }
    }
    return true;
  }

  function sing(layers: Layer[], from: number) {
    const bedNow = ensureBed();
    const at0 = bedNow.ctx.currentTime;
    for (const layer of layers) {
      const buffer = buffers.current.get(layer.id);
      if (!buffer) continue;
      const into = from - layer.at;
      const sourceStart = Math.max(0, layer.sourceStart ?? 0);
      if (into >= layer.seconds || sourceStart >= buffer.duration) continue;
      const source = bedNow.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = bedNow.ctx.createGain();
      const playOffset = Math.max(0, into);
      const starts = at0 + Math.max(0, -into);
      const duration = Math.min(layer.seconds - playOffset, buffer.duration - sourceStart - playOffset);
      if (duration <= 0) continue;
      scheduleLayerGain(gain.gain, layer, liveMasterGain(), playOffset, starts, duration);
      source.connect(gain);
      const panner = bedNow.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, layer.pan ?? 0));
      gain.connect(panner);
      panner.connect(bedNow.mixed);
      panner.connect(bedNow.ctx.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        panner.disconnect();
        singing.current = singing.current.filter(item => item !== source);
      };
      const offset = sourceStart + Math.max(0, into);
      if (into >= 0) source.start(at0, offset, duration);
      else source.start(at0 - into, offset, duration);
      singing.current.push(source);
    }
  }

  function hush() {
    singing.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
    });
    singing.current = [];
  }

  function imageFor(url: string) {
    let image = overlayImages.current.get(url);
    if (!image) { image = new Image(); image.src = url; overlayImages.current.set(url, image); }
    return image;
  }

  function releaseOverlayVideo(id: string) {
    const video = overlayVideos.current.get(id);
    if (!video) return;
    gains.current.get(id)?.disconnect();
    sources.current.get(id)?.disconnect();
    gains.current.delete(id);
    sources.current.delete(id);
    video.pause(); video.removeAttribute("src"); video.load();
    overlayVideos.current.delete(id);
  }

  function overlayVideo(id: string, url: string, fallbackUrl = url) {
    let video = overlayVideos.current.get(id);
    if (video && video.getAttribute("src") !== url) { releaseOverlayVideo(id); video = undefined; }
    if (!video) { video = document.createElement("video"); video.muted = true; video.playsInline = true; video.preload = "auto"; setPreservesPitch(video, true); video.onerror = () => { if (fallbackUrl !== url) { video!.onerror = null; video!.src = fallbackUrl; } }; video.src = url; overlayVideos.current.set(id, video); }
    return video;
  }

  useEffect(() => {
    const active = new Map(overlays.filter(overlay => overlay.kind === "video").map(overlay => [overlay.id, overlay.url]));
    for (const [id, video] of overlayVideos.current) {
      if (active.get(id) !== video.getAttribute("src")) releaseOverlayVideo(id);
    }
  }, [overlays]);

  async function addOverlay(file: File) {
    const generation = mediaGeneration.current;
    setPendingImports(count => count + 1);
    const url = URL.createObjectURL(file);
    try {
      const isVideo = file.type.startsWith("video/");
      let sourceDuration: number | undefined;
      if (isVideo) {
        const probed = await probePiece(file);
        if (!probed) throw new Error("Video unavailable");
        sourceDuration = probed.span;
        URL.revokeObjectURL(probed.url);
      } else await imageFor(url).decode();
      if (!editorAlive.current || generation !== mediaGeneration.current) { URL.revokeObjectURL(url); overlayImages.current.delete(url); return; }
      ownedUrls.current.add(url);
      const start = Math.min(atRef.current, Math.max(0, total - 0.1));
      setOverlays(current => [...current, { id: newId("overlay"), file, url, kind: isVideo ? "video" : "image", sourceDuration, start, end: Math.min(total, start + (sourceDuration ?? 5)), x: 0.1, y: 0.1, width: 0.3, height: 0.3 }]);
      setError(null);
    } catch { URL.revokeObjectURL(url); overlayImages.current.delete(url); if (editorAlive.current) setError(file.type.startsWith("video/") ? "Could not read this video overlay." : "Could not read this image."); }
    finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
  }

  async function replaceOverlay(id: string, file: File | null) {
    if (!file || (!file.type.startsWith("video/") && !file.type.startsWith("image/"))) return;
    const generation = mediaGeneration.current;
    const url = URL.createObjectURL(file);
    setPendingImports(count => count + 1);
    try {
      const isVideo = file.type.startsWith("video/");
      let sourceDuration: number | undefined;
      if (isVideo) {
        const probed = await probePiece(file);
        if (!probed) throw new Error("Video unavailable");
        sourceDuration = probed.span;
        URL.revokeObjectURL(probed.url);
      } else await imageFor(url).decode();
      if (!editorAlive.current || generation !== mediaGeneration.current) throw new Error("Replacement cancelled.");
      const current = overlays.find(item => item.id === id);
      if (!current) throw new Error("Overlay no longer exists.");
      ownedUrls.current.add(url);
      setOverlays(items => items.map(item => item.id !== id ? item : {
        ...item,
        file,
        url,
        kind: isVideo ? "video" : "image",
        sourceDuration,
        end: isVideo && sourceDuration != null ? Math.min(item.end, item.start + sourceDuration) : item.end,
      }));
      if (current.url) {
        ownedUrls.current.delete(current.url);
        URL.revokeObjectURL(current.url);
      }
      setError(null);
    } catch (error) {
      URL.revokeObjectURL(url);
      if (editorAlive.current) setError(error instanceof Error && error.message === "Replacement cancelled." ? null : "Could not replace this overlay source.");
    } finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
  }

  function addShape(shape: NonNullable<VisualOverlay["shape"]>) {
    const start = Math.min(atRef.current, Math.max(0, total - 0.1));
    const file = new File([], `${shape}.xelvic-shape`, { type: "application/x-xelvic-shape" });
    setOverlays(current => [...current, { id: newId("shape"), file, url: "", kind: "shape", shape, shapeColor: "#ec4899", start, end: Math.min(total, start + 5), x: 0.1, y: 0.1, width: shape === "line" || shape === "arrow" ? 0.5 : 0.3, height: shape === "line" || shape === "arrow" ? 0.06 : 0.3 }]);
    setTool("clips");
    setError(null);
  }

  async function setBackgroundImage(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Canvas background must be an image."); return; }
    if (file.size > 12 * 1024 * 1024) { setError("Canvas background image must be smaller than 12 MB."); return; }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read the background image."));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    }).catch(error => { setError(error instanceof Error ? error.message : "Could not read the background image."); return null; });
    if (data) setBackground(data);
  }

  async function setCustomCover(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Cover must be an image file.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Cover image must be smaller than 12 MB.");
      return;
    }
    setPendingImports(count => count + 1);
    try {
      coverSourceRef.current = file;
      setCover(await cropCover(file, coverAspect, coverFilter, coverText));
      setCoverSignature(coverContextSignature);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not prepare the cover image.");
    } finally {
      if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1));
    }
  }

  async function changeCoverAspect(aspect: CoverAspect) {
    setCoverAspect(aspect);
    const source = coverSourceRef.current ?? cover;
    if (!source) return;
    setPendingImports(count => count + 1);
    try {
      setCover(await cropCover(source, aspect, coverFilter, coverText));
      setCoverSignature(coverContextSignature);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not crop the cover image.");
    } finally {
      if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1));
    }
  }

  async function changeCoverFilter(filter: CoverFilter) {
    setCoverFilter(filter);
    const source = coverSourceRef.current ?? cover;
    if (!source) return;
    setPendingImports(count => count + 1);
    try {
      setCover(await cropCover(source, coverAspect, filter, coverText));
      setCoverSignature(coverContextSignature);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not apply the cover filter.");
    } finally {
      if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1));
    }
  }

  async function changeCoverText(text: string) {
    setCoverText(text);
    const source = coverSourceRef.current ?? cover;
    if (!source) return;
    setPendingImports(count => count + 1);
    try {
      setCover(await cropCover(source, coverAspect, coverFilter, text));
      setCoverSignature(coverContextSignature);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not apply cover text.");
    } finally {
      if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1));
    }
  }

  function draw() {
    const panel = canvas.current;
    const list = piecesRef.current;
    if (!panel || !list.length) return;
    const context = panel.getContext("2d");
    if (!context) return;
    const normalizedFrame = normalizedEvaluator ? normalizedEvaluator(atRef.current) : null;
    const transitionState = normalizedFrame ? transitionVisualState(normalizedFrame) : null;
    const opacityFor = (id: string) => transitionState?.opacity.get(id) ?? 1;
    const motionFor = (id: string) => transitionState?.motion.get(id) ?? { x: 0, y: 0, scale: 1, rotation: 0, blur: 0 };
    const width = panel.width;
    const tall = panel.height;
    const { index } = pieceAt(list, atRef.current);
    const element = stageFor(list[index]);
    context.save();
    paintBackground(context, backgroundRef.current, width, tall);
    const lookNow = lookByKey(lookRef.current);
    context.filter = lookNow.css;
    const piece = list[index];
    const resolvedPiece = normalizedFrame?.visuals.find(layer => layer.clip.id === piece?.id && layer.clip.kind === "video");
    const sourceWidth = element.videoWidth || width;
    const sourceHeight = element.videoHeight || tall;
    const crop = normalizeCrop(piece?.crop);
    const cropWidth = sourceWidth * crop.width;
    const cropHeight = sourceHeight * crop.height;
    if (backgroundRef.current === "blur-video" && element.readyState >= 2) {
      context.save();
      context.filter = "blur(28px)";
      context.globalAlpha = 0.58;
      context.drawImage(element, crop.x * sourceWidth, crop.y * sourceHeight, cropWidth, cropHeight, 0, 0, width, tall);
      context.restore();
    }
    const scale = piece?.fit === "contain" ? Math.min(width / cropWidth, tall / cropHeight) : Math.max(width / cropWidth, tall / cropHeight);
    const drawnWidth = resolvedPiece ? resolvedPiece.width * width : cropWidth * scale;
    const drawnHeight = resolvedPiece ? resolvedPiece.height * tall : cropHeight * scale;
    const transform = piece?.transform ?? {};
    const pieceEffectAmount = prepareKeyframes(piece?.effectKeyframes ?? [], piece?.effectAmount ?? 1)(atRef.current);
    const pieceEffect = effectCss(piece?.effect ?? "none", pieceEffectAmount, resolveColorAdjustments(piece?.adjustments, piece?.adjustmentKeyframes, atRef.current));
    if (pieceEffect) context.filter = [lookNow.css === "none" ? "" : lookNow.css, pieceEffect].filter(Boolean).join(" ");
    const valueAt = (field: "x" | "y" | "scale" | "rotation" | "opacity", base: number) => prepareKeyframes(piece?.keyframes?.[field] ?? [], base)(atRef.current);
    const transformX = resolvedPiece ? resolvedPiece.x - 0.5 : valueAt("x", transform.x ?? 0);
    const transformY = resolvedPiece ? resolvedPiece.y - 0.5 : valueAt("y", transform.y ?? 0);
    const transformScale = Math.max(0.1, valueAt("scale", transform.scale ?? 1));
    const transformRotation = resolvedPiece ? resolvedPiece.rotation : valueAt("rotation", transform.rotation ?? 0);
    const pieceOpacity = resolvedPiece ? resolvedPiece.opacity : Math.max(0, Math.min(1, valueAt("opacity", piece?.opacity ?? 1)));
    const transitionMotion = motionFor(piece?.id ?? "");
    if (transitionMotion.blur > 0) context.filter = [context.filter === "none" ? "" : context.filter, `blur(${transitionMotion.blur}px)`].filter(Boolean).join(" ");
    try {
      context.translate(width / 2 + (transformX + transitionMotion.x) * width, tall / 2 + (transformY + transitionMotion.y) * tall);
      context.rotate(((transformRotation + transitionMotion.rotation) * Math.PI) / 180);
      const effectTransformScale = resolvedPiece ? 1 : piece?.effect === "zoom" ? 1 + 0.2 * pieceEffectAmount : 1;
      const effectMirror = piece?.effect === "mirror";
      context.scale((transform.flipX ? -1 : 1) * (effectMirror ? -1 : 1) * transformScale * effectTransformScale * transitionMotion.scale, (transform.flipY ? -1 : 1) * transformScale * effectTransformScale * transitionMotion.scale);
      context.globalAlpha = pieceOpacity * (resolvedPiece ? 1 : (piece?.effect === "fade" ? 1 - pieceEffectAmount : 1)) * opacityFor(piece?.id ?? "");
      if (isVisualClipVisible(piece.id, normalizedProject?.composition)) context.drawImage(element, crop.x * sourceWidth, crop.y * sourceHeight, cropWidth, cropHeight, -drawnWidth / 2, -drawnHeight / 2, drawnWidth, drawnHeight);
    } catch {
      /* a frame the decoder has not handed over yet */
    }
    context.restore();
    const visibleOverlays = normalizedProject ? visibleOverlaysInTrackOrder(overlaysRef.current, normalizedProject.composition) : overlaysRef.current;
    const visibleIds = new Set(visibleOverlays.map(overlay => overlay.id));
    const hiddenAudio = overlaysRef.current.filter(overlay => !visibleIds.has(overlay.id) && overlay.kind === "video" && overlay.audio && audioTrackEnabled(overlay.id));
    for (const [id, video] of overlayVideos.current) {
      if (![...visibleOverlays, ...hiddenAudio].some(layer => layer.id === id && overlaySourceTime(layer, atRef.current) !== null)) video.pause();
    }
    const syncOverlayVideo = (overlay: VisualOverlay) => {
        const video = overlayVideo(overlay.id, previewMediaUrl(overlay), overlay.url);
        const time = overlaySourceTime(overlay, atRef.current) ?? 0;
        if (playingRef.current) {
          let gain = gains.current.get(overlay.id);
          if (!gain) {
            const { ctx, mixed } = ensureBed();
            const source = ctx.createMediaElementSource(video);
            gain = ctx.createGain(); source.connect(gain); gain.connect(mixed); gain.connect(ctx.destination);
            sources.current.set(overlay.id, source); gains.current.set(overlay.id, gain);
            video.muted = false;
          }
          gain.gain.value = overlay.audio && audioTrackEnabled(overlay.id) ? liveMasterGain() : 0;
        }
        if (!video.seeking && Math.abs(video.currentTime - time) > (playingRef.current ? 0.15 : 0.02)) video.currentTime = time;
        if (playingRef.current && !video.ended) { if (video.paused) void video.play().catch(() => undefined); }
        else video.pause();
        return video.readyState >= 2 ? video : null;
    };
    if (playingRef.current) for (const overlay of hiddenAudio) {
      if (overlaySourceTime(overlay, atRef.current) !== null) syncOverlayVideo(overlay);
    }
    if (normalizedFrame && normalizedProject) {
      const primaryId = piece?.id;
      const normalizedVisuals = normalizedFrame.visuals.filter(layer => layer.clip.id !== primaryId && layer.clip.kind !== "text");
      renderCompositionFrame(
        context,
        { width, height: tall, background: backgroundRef.current },
        { visuals: normalizedVisuals, audio: [] },
        layer => {
          const overlay = visibleOverlays.find(item => item.id === layer.clip.id);
          if (!overlay) return null;
          if (overlay.kind === "video") return syncOverlayVideo(overlay);
          const image = imageFor(overlay.url);
          return image.complete && image.naturalWidth ? image : null;
        },
        { paintBackground: false },
      );
    } else {
      renderOverlays(context, visibleOverlays, atRef.current, width, tall, overlay => {
        if (overlay.kind === "video") return syncOverlayVideo(overlay);
        const image = imageFor(overlay.url);
        return image.complete && image.naturalWidth ? image : null;
      }, opacityFor);
    }
    const visibleWords = normalizedProject ? visibleWordsInTrackOrder(wordsRef.current, normalizedProject.composition) : wordsRef.current;
    renderWords(context, visibleWords.map(word => ({ ...word, opacity: (word.opacity ?? 1) * opacityFor(word.id) })), atRef.current, width, tall);
    if (transitionState?.overlay && transitionState.overlay.opacity > 0) {
      context.save();
      context.globalAlpha = transitionState.overlay.opacity;
      context.fillStyle = transitionState.overlay.color;
      context.fillRect(0, 0, width, tall);
      context.restore();
    }
    const selectedOverlayBase = overlaysRef.current.find(item => item.id === normalizedSelected[0] && !timeOutside(item, atRef.current));
    const selectedOverlay = selectedOverlayBase ? { ...selectedOverlayBase, ...overlayGeometryAtTime(selectedOverlayBase, atRef.current) } : null;
    if (selectedOverlay) {
      context.save();
      context.strokeStyle = "#ff3d71";
      context.lineWidth = Math.max(1, width / 480);
      context.setLineDash([5, 4]);
      const overlayWidth = selectedOverlay.width * width;
      const overlayHeight = selectedOverlay.height * tall;
      context.translate((selectedOverlay.x + selectedOverlay.width * Math.max(0, Math.min(1, selectedOverlay.anchorX ?? 0.5))) * width, (selectedOverlay.y + selectedOverlay.height * Math.max(0, Math.min(1, selectedOverlay.anchorY ?? 0.5))) * tall);
      context.rotate(((selectedOverlay.rotation ?? 0) * Math.PI) / 180);
      const anchorX = Math.max(0, Math.min(1, selectedOverlay.anchorX ?? 0.5));
      const anchorY = Math.max(0, Math.min(1, selectedOverlay.anchorY ?? 0.5));
      context.strokeRect(-overlayWidth * anchorX, -overlayHeight * anchorY, overlayWidth, overlayHeight);
      context.setLineDash([]);
      context.fillStyle = "#ff3d71";
      context.fillRect(overlayWidth * (1 - anchorX) - 5, overlayHeight * (1 - anchorY) - 5, 10, 10);
      context.beginPath();
      context.arc(overlayWidth * (1 - anchorX), -overlayHeight * anchorY, 5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    if (showGuides) {
      context.save();
      context.strokeStyle = "rgba(255,255,255,0.55)";
      context.lineWidth = Math.max(1, width / 720);
      context.setLineDash([6, 6]);
      for (const x of [width / 3, width / 2, (width * 2) / 3]) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, tall); context.stroke(); }
      for (const y of [tall / 3, tall / 2, (tall * 2) / 3]) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
      context.setLineDash([]);
      context.restore();
    }
    if (showSafeArea) {
      const areas = safeAreaRects(width, tall);
      context.save();
      context.strokeStyle = "rgba(255,255,255,0.72)";
      context.lineWidth = Math.max(1, width / 900);
      context.setLineDash([8, 6]);
      context.strokeRect(areas.action.x, areas.action.y, areas.action.width, areas.action.height);
      context.strokeStyle = "rgba(236,72,153,0.82)";
      context.setLineDash([4, 5]);
      context.strokeRect(areas.title.x, areas.title.y, areas.title.width, areas.title.height);
      context.setLineDash([]);
      context.restore();
    }
  }

  function seek(to: number) {
    const list = piecesRef.current;
    atRef.current = Math.min(Math.max(0, to), Math.max(0, runLength(list) - 0.01));
    setAt(atRef.current);
    const { index, from } = pieceAt(list, atRef.current);
    for (const [id, element] of stages.current) {
      if (id !== list[index]?.id && !element.paused) element.pause();
    }
    const piece = list[index];
    if (piece) {
      const element = stageFor(piece);
      const offset = Math.min(Math.max(0, atRef.current - from), pieceRun(piece));
      const seconds = piece.freeze?.sourceTime ?? (piece.reverse ? piece.end - offset * piece.speed : piece.start + offset * piece.speed);
      try {
        element.currentTime = Math.max(piece.start, Math.min(seconds, piece.end - 0.001));
      } catch {
        /* the clip is not seekable yet */
      }
    }
  }

  function stop() {
    playbackGeneration.current += 1;
    reverseClock.current = null;
    playingRef.current = false;
    setPlaying(false);
    for (const element of stages.current.values()) {
      if (!element.paused) element.pause();
    }
    hush();
    for (const video of overlayVideos.current.values()) video.pause();
    for (const gain of gains.current.values()) gain.gain.value = 0;
  }

  async function play() {
    const list = piecesRef.current;
    if (!list.length) return false;
    const generation = ++playbackGeneration.current;
    if (atRef.current >= runLength(list) - 0.05) seek(0);
    const bedNow = ensureBed();
    try { await bedNow.ctx.resume(); }
    catch { setError("Audio playback could not start. Check your browser audio settings."); return false; }
    if (!(await warm([...musicRef.current, ...(voiceRef.current ? [voiceRef.current] : [])]))) return false;
    if (!editorAlive.current || generation !== playbackGeneration.current) return false;
    const from = atRef.current;
    const { index, offset } = pieceAt(list, from);
    const piece = list[index];
    const element = stageFor(piece);
    for (const other of stages.current.values()) if (other !== element && !other.paused) other.pause();
    try {
      const piecePanner = panners.current.get(piece.id);
      if (piecePanner) piecePanner.pan.value = Math.max(-1, Math.min(1, piece.pan ?? 0));
      gainFor(piece).gain.value = piece.reverse || piece.freeze || piece.muted || !audioTrackEnabled(piece.id) ? 0 : liveMasterGain() * pieceAudioGain(piece, offset);
      const seconds = piece.freeze?.sourceTime ?? (piece.reverse ? piece.end - offset * piece.speed : piece.start + offset * piece.speed);
      element.currentTime = Math.max(piece.start, Math.min(seconds, piece.end - 0.001));
      if (piece.reverse || piece.freeze) {
        // Negative playbackRate is not consistently implemented by browsers;
        // reverse clips are stepped by the RAF pump below instead.
        element.pause();
        reverseClock.current = performance.now();
      } else {
        element.playbackRate = piece.speed;
        await element.play();
      }
    } catch {
      stop();
      setError("This clip could not be played. Check its format and try again.");
      return false;
    }
    if (!editorAlive.current || generation !== playbackGeneration.current || (cancelRender.current && renderingRef.current)) { element.pause(); return false; }
    sing(
      [...musicRef.current, ...(voiceRef.current ? [voiceRef.current] : [])].filter(
        (layer) => audioTrackEnabled(layer.id),
      ),
      from,
    );
    playingRef.current = true;
    setPlaying(true);
    return true;
  }

  function pause() {
    stop();
  }

  const pump = useEffectEvent(() => {
    {
      const list = piecesRef.current;
      if (list.length && playingRef.current) {
        const span = runLength(list);
        let guard = 0;
        while (guard < list.length + 1) {
          guard += 1;
          const { index, from } = pieceAt(list, atRef.current);
          const piece = list[index];
          const element = stageFor(piece);
          // Inspect the ended position before calling play(): restarting an
          // ended media element can rewind it and turn export into an infinite
          // loop of the last clip.
          if (piece.reverse || piece.freeze) {
            const now = performance.now();
            const previous = reverseClock.current ?? now;
            reverseClock.current = now;
            const delta = Math.max(0, Math.min(0.1, (now - previous) / 1000));
            // Project time always advances; reverse changes only the source
            // timestamp mapped from that time, not the timeline direction.
            const next = advanceManualPlayback(piece, from, atRef.current, delta);
            if (next.done) {
              atRef.current = from + pieceRun(piece);
              reverseClock.current = null;
              if (index === list.length - 1) {
                atRef.current = span;
                if (renderingRef.current) renderCompleted.current = true;
                stop();
                finishRecording.current?.();
                if (!renderingRef.current) { seek(0); if (loopPlayback) void play(); }
                break;
              }
              continue;
            }
            atRef.current = next.time;
            try { element.currentTime = next.sourceTime; } catch { /* decoder may still be loading */ }
            break;
          }
          reverseClock.current = null;
          const reached = reachedPieceEnd(element.currentTime, piece.start, piece.end, element.ended);
          if (!reached && element.paused) {
            element.playbackRate = piece.speed;
            if (element.currentTime < piece.start || element.currentTime >= piece.end) {
              try { element.currentTime = piece.start; } catch { /* metadata may still be loading */ }
            }
            void element.play().catch(() => {
              stop();
              setError("Playback stopped unexpectedly. Please try again.");
            });
          }
          const inside = Math.min(
            pieceRun(piece),
            Math.max(0, (element.currentTime - piece.start) / piece.speed),
          );
          if (!reached) atRef.current = Math.min(span, from + inside);
          if (!reached) break;
          if (index === list.length - 1) {
            atRef.current = span;
            if (renderingRef.current) renderCompleted.current = true;
            stop();
            finishRecording.current?.();
            if (!renderingRef.current) { seek(0); if (loopPlayback) void play(); }
            break;
          }
          atRef.current = from + pieceRun(piece);
        }
        const live = pieceAt(list, atRef.current).index;
        const activePiece = list[live];
        const activeFrom = pieceAt(list, atRef.current).from;
        const activePanner = panners.current.get(activePiece.id);
        if (activePanner) activePanner.pan.value = Math.max(-1, Math.min(1, activePiece.pan ?? 0));
        for (const [id, gain] of gains.current) gain.gain.value = id === activePiece.id && !activePiece.muted && audioTrackEnabled(activePiece.id) ? liveMasterGain() * pieceAudioGain(activePiece, atRef.current - activeFrom) : 0;
        gainFor(activePiece).gain.value = activePiece.reverse || activePiece.freeze || activePiece.muted || !audioTrackEnabled(activePiece.id) ? 0 : liveMasterGain() * pieceAudioGain(activePiece, atRef.current - activeFrom);
        for (const [id, element] of stages.current) if (id !== activePiece.id && !element.paused) element.pause();
        const now = performance.now();
        if (now - uiAt.current > 80) {
          uiAt.current = now;
          setAt(atRef.current);
        }
      } else if (list.length) {
        for (const gain of gains.current.values()) gain.gain.value = 0;
      }
      draw();
    }
  });

  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const tick = () => {
      pump();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  function exportSnapshot(recipe: Recipe): Recipe {
    if (!normalizedProject) return recipe;
    const policy = applyExportTrackPolicy(recipe, normalizedProject.composition);
    return applyExportTimelinePolicy(policy, normalizedProject.composition);
  }

  function downloadExport(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDraftStatus(`${file.name} downloaded.`);
  }

  async function render() {
    const list = piecesRef.current;
    const panel = canvas.current;
    if (!list.length || !panel || renderingRef.current) return;
    if (!normalizedProject || !normalizedTimeline) {
      setError("This project contains invalid media or timeline data. Your edits are still here.");
      return;
    }
    setRenderStage("Validating project…");
    const master = Math.max(0, Math.min(1, masterGainRef.current));
    const snapshot = exportSnapshot({ pieces: list, overlays: overlaysRef.current, words: wordsRef.current, look: lookRef.current, background: backgroundRef.current, music: musicRef.current, voice: voiceRef.current });
    const projectDuration = runLength(list);
    const exportStart = Math.max(0, Math.min(projectDuration, inPoint ?? 0));
    const exportEnd = Math.max(exportStart, Math.min(projectDuration, outPoint ?? projectDuration));
    const exportSeconds = exportEnd - exportStart;
    // Keep the normalized project model authoritative for export preflight while
    // the legacy renderer is migrated. This validates every active asset, track
    // and clip before any decoder or temporary output is opened.
    const exportHeight = Math.max(2, Math.round(exportWidth / (shape || 16 / 9) / 2) * 2);
    try {
      recipeToStudioProject(snapshot, {
        id: draftSummary?.id ?? "active-project",
        name: projectName.trim() || list[0]?.file.name.replace(/\.[^.]+$/, "") || "Untitled project",
        width: exportWidth,
        height: exportHeight,
      });
      // The legacy adapter above validates media conversion, while this
      // snapshot is the authoritative editor state: it includes track moves,
      // locks/mutes/solos and transition records. Validate that exact model
      // before any encoder or temporary-file allocation can begin.
      validateProject(normalizedProject);
    } catch (error) {
      setError(error instanceof Error ? `Project validation failed: ${error.message}` : "Project validation failed.");
      return;
    }
    const exportOptions = {
      width: exportWidth,
      height: exportHeight,
      fps: exportFps,
      masterGain: master,
      settings: { videoBitrate: exportVideoBitrate, audioBitrate: exportAudioBitrate },
    };
    const safeBase = exportName.trim().replace(/[<>:"/\\|?*]/g, "-").replace(/[. ]+$/, "") || "xelvic-edit";
    const offlineSupported = exportFormat === "mp4";
    let offlineValidationError: unknown = null;
    try {
      validateOfflinePrototype(snapshot, { ...exportOptions, rangeStart: exportStart, rangeEnd: exportEnd, composition: normalizedProject.composition });
    } catch (error) {
      offlineValidationError = error;
    }
    // An invalid normalized project must never silently fall through to the
    // recorder path: that path cannot guarantee the same track/transition/
    // source-time semantics and would produce an export missing edits. The
    // recorder remains available for deliberately selected non-MP4 formats.
    if (offlineValidationError && exportFormat === "mp4") {
      setError(offlineValidationError instanceof Error ? `Export validation failed: ${offlineValidationError.message}` : "Export validation failed. Your edits are still saved.");
      return;
    }
    if (offlineSupported) {
      const controller = new AbortController();
      offlineAbort.current = controller;
      renderingRef.current = true;
      cancelRender.current = false;
      setRendering(0);
      setError(null);
      stop();
      let pendingFile: File | null = null;
      try {
        setRenderStage("Encoding video…");
        const blob = await exportOfflinePrototype(snapshot, { ...exportOptions, rangeStart: exportStart, rangeEnd: exportEnd, composition: normalizedProject.composition, fileBacked: true, signal: controller.signal, onProgress: setRendering });
        const file = new File([blob], `${safeBase}.mp4`, { type: "video/mp4" });
        transferExportFile(blob, file);
        pendingFile = file;
        setRenderStage("Inspecting output…");
        const metadata = await inspectExport(file, controller.signal);
        checkExportMetadata(metadata, exportSeconds, true, { width: exportWidth, height: exportHeight });
        if (controller.signal.aborted || !editorAlive.current) return;
        lastExportSnapshot.current = editorSnapshot;
        setLastExport(file);
        onDone({ file, cover: coverIsStale ? null : cover, seconds: exportSeconds, pieces: list.length, words: snapshot.words.filter(word => word.text.trim()).length, voice: Boolean(snapshot.voice), look: snapshot.look });
        pendingFile = null;
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? `${error.message} Your edits are still here.` : "Export failed. Your edits are still here.");
      } finally {
        if (pendingFile) await releaseExportFile(pendingFile).catch(() => undefined);
        offlineAbort.current = null;
        renderingRef.current = false;
        setRendering(null);
        setRenderStage(null);
      }
      return;
    }
    if (exportStart > 0 || exportEnd < projectDuration) {
      setError("Selected In/Out export is unavailable in this browser. Your range and edits are still saved.");
      return;
    }
    const type = recorderType(exportFormat);
    if (!type) {
      setError("This browser cannot export the edited video. Try a supported browser.");
      return;
    }
    setError(null);
    setRenderStage("Preparing playback…");
    renderingRef.current = true;
    cancelRender.current = false;
    renderCompleted.current = false;
    setRendering(0);
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let watch: number | undefined;
    try {
      await Promise.all(overlaysRef.current.filter(overlay => overlay.kind !== "video").map(overlay => imageFor(overlay.url).decode()));
      const bedNow = ensureBed();
      if (!(await warm([...musicRef.current, ...(voiceRef.current ? [voiceRef.current] : [])]))) {
        throw new Error("An audio track could not be decoded.");
      }
      if (cancelRender.current) return;
      seek(0);
      stream = new MediaStream([
        ...panel.captureStream(30).getVideoTracks(),
        ...bedNow.mixed.stream.getAudioTracks().map((track) => track.clone()),
      ]);
      const chunks: Blob[] = [];
      recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: exportVideoBitrate,
      audioBitsPerSecond: exportAudioBitrate,
    });
    const recording = recorder;
    recording.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const finished = new Promise<void>((resolve, reject) => {
      recording.onstop = () => resolve();
      recording.onerror = () => reject(new Error("Video recording failed."));
    });
    // Playback can fail before this promise is awaited; attach a handler now so
    // a later recorder error does not become an unhandled rejection.
    void finished.catch(() => undefined);
    if (!(await play())) throw new Error("Playback could not start.");
    if (cancelRender.current) return;
    recording.start(250);
      setRenderStage("Encoding video…");
    finishRecording.current = () => { if (recording.state !== "inactive") recording.stop(); };
    watch = window.setInterval(() => {
      const span = runLength(piecesRef.current);
      setRendering(span ? Math.min(1, atRef.current / span) : 0);
      if (cancelRender.current || !playingRef.current) {
        window.clearInterval(watch);
        if (recording.state !== "inactive") recording.stop();
      }
    }, 200);
    await finished;
    if (cancelRender.current) return;
    if (!renderCompleted.current) throw new Error("Playback stopped before export completed.");
    const blob = new Blob(chunks, { type });
    if (!blob.size) {
      setError("The exported video was empty. Please try again.");
      return;
    }
    const file = new File([blob], `${safeBase}.${type.includes("webm") ? "webm" : "mp4"}`, { type });
    setRenderStage("Inspecting output…");
    const metadata = await inspectExport(file);
    if (cancelRender.current || !editorAlive.current) return;
    checkExportMetadata(metadata, runLength(list), false, { width: exportWidth, height: exportHeight });
    if (exportFormat === "webm") {
      lastExportSnapshot.current = editorSnapshot;
      setLastExport(file);
      downloadExport(file);
      setDraftStatus("WebM export downloaded. Use MP4 for publishing.");
      return;
    }
    lastExportSnapshot.current = editorSnapshot;
    setLastExport(file);
    onDone({
      file,
      cover: coverIsStale ? null : cover,
      seconds: runLength(list),
      pieces: list.length,
      words: wordsRef.current.filter((word) => word.text.trim()).length,
      voice: Boolean(voiceRef.current),
      look: lookRef.current,
    });
    } catch (error) {
      setError(error instanceof Error ? `${error.message} Your edits are still here.` : "Export failed. Your edits are still here; please try again.");
    } finally {
      finishRecording.current = null;
      if (watch !== undefined) window.clearInterval(watch);
      if (recorder && recorder.state !== "inactive") recorder.stop();
      stream?.getTracks().forEach((track) => track.stop());
      stop();
      renderingRef.current = false;
      setRendering(null);
      setRenderStage(null);
    }
  }

  function addPieces(picked: FileList | null) {
    if (!picked?.length) return;
    if (normalizedProject?.composition.tracks.find(track => track.id === "primary-video")?.locked) {
      setError("Unlock the primary video track before adding clips.");
      return;
    }
    const selection = validateImportSelection(Array.from(picked));
    if (selection.rejected.length) setError(`${selection.rejected.length} file${selection.rejected.length === 1 ? " was" : "s were"} skipped: choose non-empty video files.`);
    if (!selection.accepted.length) return;
    const generation = mediaGeneration.current;
    setPendingImports(count => count + 1);
    void (async () => {
      const made: Piece[] = [];
      try {
      for (const file of selection.accepted) {
        const piece = await probePiece(file);
        if (piece) made.push(piece);
      }
      if (!editorAlive.current || generation !== mediaGeneration.current) {
        made.forEach((piece) => URL.revokeObjectURL(piece.url));
        return;
      }
      if (!made.length) {
        setError("That file could not be read as a clip.");
        return;
      }
      setError(null);
      made.forEach((piece) => ownedUrls.current.add(piece.url));
      setPieces((current) => [...current, ...made]);
      } catch (error) {
        // A later corrupt file must not strand URLs created for earlier files
        // in the same batch, and the failure must be actionable in the UI.
        made.forEach((piece) => URL.revokeObjectURL(piece.url));
        if (editorAlive.current && generation === mediaGeneration.current) {
          setError(error instanceof Error ? `Could not import the selected clips: ${error.message}` : "Could not import the selected clips.");
        }
      } finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
    })();
  }

  async function replaceActivePiece(file: File | null) {
    if (!file || !active) return;
    const replacement = validateImportSelection([file], 1).accepted[0];
    if (!replacement) {
      setError("Choose a non-empty video file for replacement.");
      return;
    }
    file = replacement;
    if (primaryPieceLocked(active.id)) {
      setError("Unlock the primary video track before replacing clips.");
      return;
    }
    const generation = mediaGeneration.current;
    setPendingImports(count => count + 1);
    try {
      const probed = await probePiece(file);
      if (!probed || !editorAlive.current || generation !== mediaGeneration.current) {
        if (probed) URL.revokeObjectURL(probed.url);
        throw new Error("That replacement clip could not be read here.");
      }
      const next = { ...active, file, url: probed.url, span: probed.span, start: Math.min(active.start, Math.max(MIN_PIECE, probed.span - MIN_PIECE)), end: Math.min(active.end, probed.span), width: probed.width, height: probed.height };
      ownedUrls.current.add(probed.url);
      setPieces(current => current.map((piece, index) => index === chosen ? next : piece));
      piecesRef.current = piecesRef.current.map((piece, index) => index === chosen ? next : piece);
      setError(null);
    } catch (error) { if (editorAlive.current) setError(error instanceof Error ? error.message : "Could not replace the clip."); }
    finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
  }

  function retime(patch: Partial<Piece>) {
    if (!active) return;
    if (primaryPieceLocked(active.id)) {
      setError("Unlock the primary video track before editing this clip.");
      return;
    }
    setPieces((current) =>
      current.map((piece, index) =>
        index === chosen ? { ...piece, ...patch } : piece,
      ),
    );
    window.setTimeout(() => seek(atRef.current), 0);
  }

  function applySpeedRamp(preset: SpeedRampPreset) {
    if (!active) return;
    if (primaryPieceLocked(active.id)) {
      setError("Unlock the primary video track before changing speed.");
      return;
    }
    try {
      const ramp = speedRampPieces(active, preset, newId);
      setPieces(current => current.flatMap((piece, index) => index === chosen ? ramp : [piece]));
      setChosen(chosen);
      setError(null);
      window.setTimeout(() => seek(runBefore(pieces, chosen)), 0);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not apply speed ramp.");
    }
  }

  function resetProject() {
    if (rendering !== null || draftBusy || pendingImports > 0) return;
    if (unsavedChanges.current && !window.confirm("Start a new project? Unsaved changes will be lost.")) return;
    stop();
    ownedUrls.current.forEach(url => URL.revokeObjectURL(url));
    ownedUrls.current.clear();
    // A new project abandons any draft-backed handles from the previous
    // project as well; otherwise they remain retained until unmount.
    draftReleases.current.forEach(release => release());
    draftReleases.current = [];
    coverSourceRef.current = null;
    setPieces([]);
    setOverlays([]);
    setWords([]);
    setMusic([]);
    setVoice(null);
    setCover(null);
    setCoverAspect("source");
    setCoverFilter("none");
    setCoverText("");
    setCoverSignature("");
    setLook("original");
    setBackground("#000000");
    setProjectName("Untitled project");
    setDraftSummary(null);
    setDraftStatus("");
    setAutosaveStatus("");
    setTrackFlags({});
    setTrackOrder([]);
    setTrackNames({});
    setTrackCollapsed({});
    setExtraTracks([]);
    setTransitions([]);
    setTrackHeights({});
    setClipTrackOverrides({});
    setClipGroups({});
    setNormalizedSelected([]);
    setMarkers([]);
    setInPoint(undefined);
    setOutPoint(undefined);
    setChosen(0);
    setAt(0);
    atRef.current = 0;
    setLastExport(null);
    setError(null);
    setTool("clips");
    history.current.reset();
    suppressDirtyChange.current = true;
    unsavedChanges.current = false;
  }

  function transformActive(patch: NonNullable<Piece["transform"]>) {
    if (!active) return;
    const transform = { ...(active.transform ?? {}) };
    const keyframes = { ...(active.keyframes ?? {}) };
    const clipStart = runBefore(piecesRef.current, chosen);
    const clipEnd = clipStart + pieceRun(active);
    const time = Math.max(clipStart, Math.min(clipEnd - 0.001, atRef.current));
    const canEditKeyframe = atRef.current >= clipStart && atRef.current < clipEnd;
    for (const [field, value] of Object.entries(patch)) {
      if (field === "flipX" || field === "flipY") {
        transform[field] = value as boolean;
        continue;
      }
      if (!Number.isFinite(value as number)) continue;
      const keyframeField = field as "x" | "y" | "scale" | "rotation";
      const frames = keyframes[keyframeField] ?? [];
      if (canEditKeyframe && frames.length) {
        const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
        keyframes[keyframeField] = index >= 0
          ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value: value as number } : frame)
          : [...frames, { time, value: value as number, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      } else {
        transform[keyframeField] = value as number;
      }
    }
    retime({ transform, keyframes: Object.keys(keyframes).length ? keyframes : undefined });
    window.setTimeout(draw, 0);
  }

  function cropActive(patch: Partial<CropRect>) {
    if (!active) return;
    const current = normalizeCrop(active.crop);
    const next = normalizeCrop({ ...current, ...patch });
    retime({ crop: next });
    window.setTimeout(draw, 0);
  }
  function setActiveOpacity(value: number) {
    if (!active || !Number.isFinite(value)) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    const clipEnd = clipStart + pieceRun(active);
    const time = Math.max(clipStart, Math.min(clipEnd - 0.001, atRef.current));
    const frames = active.keyframes?.opacity ?? [];
    if (atRef.current >= clipStart && atRef.current < clipEnd && frames.length) {
      const keyframes = { ...(active.keyframes ?? {}) };
      const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
      keyframes.opacity = index >= 0
        ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
        : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      retime({ keyframes });
      return;
    }
    retime({ opacity: value });
  }

  function togglePieceKeyframe(field: "x" | "y" | "scale" | "rotation" | "opacity") {
    if (!active) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    if (atRef.current < clipStart || atRef.current >= clipStart + pieceRun(active)) {
      setError("Move the playhead inside the selected clip to edit its keyframes.");
      return;
    }
    const time = Math.max(0, Math.min(runLength(piecesRef.current) - 0.001, atRef.current));
    const existing = active.keyframes?.[field] ?? [];
    const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
    const base = field === "opacity" ? (active.opacity ?? 1) : active.transform?.[field] ?? (field === "scale" ? 1 : 0);
    const value = prepareKeyframes(existing, base)(time);
    const next = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
    const keyframes = { ...(active.keyframes ?? {}) };
    if (next.length) keyframes[field] = next;
    else delete keyframes[field];
    setError(null);
    retime({ keyframes: Object.keys(keyframes).length ? keyframes : undefined });
  }

  function setPieceKeyframeInterpolation(field: "x" | "y" | "scale" | "rotation" | "opacity", interpolation: KeyframeInterpolation) {
    if (!active) return;
    const time = atRef.current;
    const existing = active.keyframes?.[field] ?? [];
    if (!existing.some(frame => Math.abs(frame.time - time) < 0.001)) return;
    const keyframes = { ...(active.keyframes ?? {}) };
    keyframes[field] = existing.map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame);
    retime({ keyframes });
  }
  function togglePieceEffectKeyframe() {
    if (!active) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    if (atRef.current < clipStart || atRef.current >= clipStart + pieceRun(active)) {
      setError("Move the playhead inside the selected clip to edit its effect keyframes.");
      return;
    }
    const time = Math.max(0, Math.min(runLength(piecesRef.current) - 0.001, atRef.current));
    const existing = active.effectKeyframes ?? [];
    const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
    const value = Math.max(0, Math.min(1, active.effectAmount ?? 1));
    const effectKeyframes = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
    retime({ effectKeyframes: effectKeyframes.length ? effectKeyframes : undefined });
  }
  function setActiveEffectAmount(value: number) {
    if (!active || !Number.isFinite(value)) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    const clipEnd = clipStart + pieceRun(active);
    const time = Math.max(clipStart, Math.min(clipEnd - 0.001, atRef.current));
    const frames = active.effectKeyframes ?? [];
    if (atRef.current >= clipStart && atRef.current < clipEnd && frames.length) {
      const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
      const effectKeyframes = index >= 0
        ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
        : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      retime({ effectKeyframes });
      return;
    }
    retime({ effectAmount: value });
  }
  function togglePieceAdjustmentKeyframe(field: ColorAdjustmentField) {
    if (!active) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    const clipEnd = clipStart + pieceRun(active);
    if (atRef.current < clipStart || atRef.current >= clipEnd) return;
    const time = Math.max(clipStart, Math.min(clipEnd - 0.001, atRef.current));
    const existing = active.adjustmentKeyframes?.[field] ?? [];
    const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
    const value = prepareKeyframes(existing, active.adjustments?.[field] ?? 0)(time);
    const next = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
    const adjustmentKeyframes = { ...(active.adjustmentKeyframes ?? {}) };
    if (next.length) adjustmentKeyframes[field] = next;
    else delete adjustmentKeyframes[field];
    retime({ adjustmentKeyframes: Object.keys(adjustmentKeyframes).length ? adjustmentKeyframes : undefined });
  }
  function setPieceAdjustmentAtTime(field: ColorAdjustmentField, value: number) {
    if (!active || !Number.isFinite(value)) return;
    const clipStart = runBefore(piecesRef.current, chosen);
    const clipEnd = clipStart + pieceRun(active);
    const time = Math.max(clipStart, Math.min(clipEnd - 0.001, atRef.current));
    const frames = active.adjustmentKeyframes?.[field] ?? [];
    if (atRef.current >= clipStart && atRef.current < clipEnd && frames.length) {
      const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
      const adjustmentKeyframes = { ...(active.adjustmentKeyframes ?? {}) };
      adjustmentKeyframes[field] = index >= 0 ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame) : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      retime({ adjustmentKeyframes });
      return;
    }
    retime({ adjustments: { ...(active.adjustments ?? {}), [field]: value } });
  }
  function setPieceAdjustmentKeyframeInterpolation(field: ColorAdjustmentField, interpolation: KeyframeInterpolation) {
    if (!active) return;
    const time = atRef.current;
    const frames = active.adjustmentKeyframes?.[field] ?? [];
    if (!frames.some(frame => Math.abs(frame.time - time) < 0.001)) return;
    retime({ adjustmentKeyframes: { ...(active.adjustmentKeyframes ?? {}), [field]: frames.map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) } });
  }
  function setPieceEffectKeyframeInterpolation(interpolation: KeyframeInterpolation) {
    if (!active) return;
    const time = atRef.current;
    const frames = active.effectKeyframes ?? [];
    if (!frames.some(frame => Math.abs(frame.time - time) < 0.001)) return;
    retime({ effectKeyframes: frames.map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) });
  }

  function primaryPieceLocked(pieceId: string) {
    const trackId = normalizedProject?.composition.clips.find(clip => clip.id === pieceId)?.trackId;
    return Boolean(trackId && normalizedProject?.composition.tracks.find(track => track.id === trackId)?.locked);
  }

  function move(step: number) {
    const activePiece = piecesRef.current[chosen];
    if (activePiece && primaryPieceLocked(activePiece.id)) {
      setError("Unlock the primary video track before reordering clips.");
      return;
    }
    setPieces((current) => {
      const to = chosen + step;
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [one] = next.splice(chosen, 1);
      next.splice(to, 0, one);
      return next;
    });
    setChosen((current) => Math.min(Math.max(0, current + step), pieces.length - 1));
  }

  function trimOnTimeline(index: number, edge: TrimEdge, delta: number) {
    const list = piecesRef.current;
    const piece = list[index];
    if (!piece || renderingRef.current) return;
    if (primaryPieceLocked(piece.id)) {
      setError("Unlock the primary video track before trimming clips.");
      return;
    }
    const trimmed = trimPieceByTimelineDelta(piece, edge, delta);
    if (trimmed === piece) return;
    const next = [...list];
    next[index] = trimmed;
    stop();
    piecesRef.current = next;
    setPieces(next);
    setChosen(index);
    seek(runBefore(next, index));
  }

  function reorderOnTimeline(from: number, to: number) {
    const list = piecesRef.current;
    if (renderingRef.current || from === to || !list[from] || !list[to]) return;
    const locked = list.slice(Math.min(from, to), Math.max(from, to) + 1).some(piece => {
      return primaryPieceLocked(piece.id);
    });
    if (locked) {
      setError("Unlock the primary video track before reordering clips.");
      return;
    }
    const next = [...movePiece(list, from, to)];
    stop();
    piecesRef.current = next;
    setPieces(next);
    setChosen(to);
    seek(runBefore(next, to));
  }

  function drop(index: number) {
    const piece = piecesRef.current[index];
    if (piece && primaryPieceLocked(piece.id)) {
      setError("Unlock the primary video track before deleting clips.");
      return;
    }
    setPieces((current) => {
      const gone = current[index];
      if (gone) {
        const element = stages.current.get(gone.id);
        if (element) {
          element.pause();
          element.removeAttribute("src");
          element.load();
        }
        stages.current.delete(gone.id);
        gains.current.get(gone.id)?.disconnect();
        panners.current.get(gone.id)?.disconnect();
        sources.current.get(gone.id)?.disconnect();
        gains.current.delete(gone.id);
        panners.current.delete(gone.id);
        sources.current.delete(gone.id);
        // Split clips and undo history may still reference this URL. All owned
        // URLs are released when the editor closes instead.
      }
      const next = current.filter((_, spot) => spot !== index);
      setChosen((settled) => Math.min(settled, Math.max(0, next.length - 1)));
      return next;
    });
  }

  function split() {
    const selected = piecesRef.current[chosen];
    if (selected && primaryPieceLocked(selected.id)) {
      setError("Unlock the primary video track before splitting clips.");
      return;
    }
    const next = splitPieceAt(piecesRef.current, chosen, atRef.current);
    if (!next) {
      setError("Move the playhead inside the selected clip, away from its edges, before splitting.");
      return;
    }
    setError(null);
    setPieces(next);
  }

  function freezeFrame() {
    const current = piecesRef.current;
    const selected = current[chosen];
    if (selected && primaryPieceLocked(selected.id)) {
      setError("Unlock the primary video track before creating a freeze frame.");
      return;
    }
    const result = freezePieceAt(current, chosen, atRef.current, 2);
    if (!result) {
      setError("Move the playhead inside the selected clip before freezing a frame.");
      return;
    }
    stop();
    setError(null);
    piecesRef.current = result;
    setPieces(result);
    const freezeIndex = Math.min(result.length - 1, chosen + 1);
    setChosen(freezeIndex);
    seek(runBefore(result, freezeIndex));
  }

  function duplicateClip() {
    const clip = piecesRef.current[chosen];
    if (!clip) return;
    if (primaryPieceLocked(clip.id)) {
      setError("Unlock the primary video track before duplicating clips.");
      return;
    }
    const next = [...piecesRef.current];
    next.splice(chosen + 1, 0, { ...clip, id: newId("piece") });
    setPieces(next);
    setChosen(chosen + 1);
  }

  function addPieceFromLibrary(pieceId: string) {
    const source = piecesRef.current.find(piece => piece.id === pieceId);
    if (!source) return;
    const insertion = piecesRef.current.length;
    const copy = { ...source, id: newId("piece") };
    const next = [...piecesRef.current, copy];
    setPieces(next);
    setChosen(insertion);
    seek(runBefore(next, insertion));
    setTool("clips");
  }

  function addWords() {
    const made: Words = {
      id: newId("word"),
      text: "",
      x: 0.5,
      y: 0.5,
      size: 40,
      color: WORD_COLORS[0],
    };
    setWords((current) => [...current, made]);
    setTool("words");
  }

  function addCaption() {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = Math.min(total, start + 3);
    if (end <= start) return;
    setWords(current => [...current, { id: newId("caption"), text: "Caption", x: 0.5, y: 0.88, size: 40, color: "#FFFFFF", start, end }]);
  }

  function addEmoji(emoji: string) {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = total > start ? Math.min(total, start + 3) : undefined;
    setWords(current => [...current, { id: newId("emoji"), text: emoji, x: 0.5, y: 0.5, size: 76, color: "#FFFFFF", ...(end !== undefined ? { start, end } : {}) }]);
    setTool("words");
  }

  function addSticker(emoji: string) {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = total > start ? Math.min(total, start + 4) : undefined;
    setWords(current => [...current, { id: newId("sticker"), text: emoji, x: 0.5, y: 0.5, size: 96, color: "#FFFFFF", ...(end !== undefined ? { start, end } : {}) }]);
    setTool("words");
  }

  function applyTemplate(template: (typeof TEMPLATE_LIBRARY)[number]) {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = total > start ? Math.min(total, start + 4) : undefined;
    setLook(template.look);
    setBackground(template.background);
    setWords(current => [...current, { id: newId("template"), text: template.text, x: 0.5, y: 0.82, size: 52, color: "#FFFFFF", fontWeight: 700, ...(end !== undefined ? { start, end } : {}) }]);
    setTool("words");
  }

  function applySavedTemplate(template: SavedTemplate) {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = total > start ? Math.min(total, start + 4) : undefined;
    setLook(template.look);
    setBackground(template.background);
    setWords(current => [...current, { ...template.word, id: newId("template"), ...(end !== undefined ? { start, end } : {}) }]);
    setTool("words");
  }

  function saveCurrentTemplate() {
    const name = templateName.trim();
    if (!name) { setError("Enter a template name first."); return; }
    const next: SavedTemplate[] = [...savedTemplates.filter(item => item.name.toLowerCase() !== name.toLowerCase()), {
      id: makeTemplateId(name), name, look, background, word: templateWordFrom(wordsRef.current[chosen]),
    }];
    if (!saveSavedTemplates(ownerId, next)) { setError("Could not save this template in browser storage."); return; }
    setSavedTemplates(next);
    setTemplateName("");
    setDraftStatus(`Template “${name}” saved on this device.`);
  }

  function removeSavedTemplate(id: string) {
    const next = savedTemplates.filter(item => item.id !== id);
    if (!saveSavedTemplates(ownerId, next)) { setError("Could not update saved templates."); return; }
    setSavedTemplates(next);
  }

  function addAnimatedElement(element: (typeof ANIMATED_ELEMENT_LIBRARY)[number]) {
    const start = Math.max(0, Math.min(atRef.current, Math.max(0, total - 0.1)));
    const end = total > start ? Math.min(total, start + 4) : undefined;
    setWords(current => [...current, { id: newId("animated"), text: element.emoji, x: 0.5, y: 0.5, size: 88, color: "#FFFFFF", animation: element.animation, ...(end !== undefined ? { start, end } : {}) }]);
    setTool("words");
  }

  function duplicateWord(index: number) {
    const source = wordsRef.current[index];
    if (!source) return;
    const copy: Words = { ...source, id: newId("word"), ...(source.start !== undefined && source.end !== undefined ? { start: source.start + 0.1, end: source.end + 0.1 } : {}), y: Math.min(0.98, source.y + 0.04) };
    setWords(current => { const next = [...current]; next.splice(index + 1, 0, copy); return next; });
  }

  function moveWord(index: number, delta: number) {
    setWords(current => { const target = index + delta; if (index < 0 || target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }

  function mergeCaption(index: number) {
    const current = wordsRef.current;
    const first = current[index];
    const second = current[index + 1];
    if (!first || !second || first.start === undefined || first.end === undefined || second.start === undefined || second.end === undefined) {
      setError("Select adjacent timed captions to merge.");
      return;
    }
    const merged: Words = { ...first, text: [first.text.trim(), second.text.trim()].filter(Boolean).join(" "), start: Math.min(first.start, second.start), end: Math.max(first.end, second.end) };
    setWords(current.map((word, spot) => spot === index ? merged : word).filter((_, spot) => spot !== index + 1));
    setError(null);
  }

  function crossfadeMusic(index: number) {
    const current = musicRef.current;
    const layer = current[index];
    const previous = current
      .filter((_, spot) => spot !== index)
      .filter(one => one.at < layer.at)
      .sort((a, b) => b.at - a.at)[0];
    if (!layer || !previous) return;
    const overlap = Math.max(0, Math.min(previous.at + previous.seconds, layer.at + layer.seconds) - layer.at);
    if (overlap <= 0) {
      setError("Move this track over the previous track before applying a crossfade.");
      return;
    }
    const duration = Math.min(overlap, previous.seconds, layer.seconds);
    stop();
    setMusic(items => items.map(one => one.id === previous.id ? { ...one, fadeOut: Math.max(one.fadeOut ?? 0, duration) } : one.id === layer.id ? { ...one, fadeIn: Math.max(one.fadeIn ?? 0, duration) } : one));
    setError(null);
  }

  async function importCaptions(file: File) {
    const generation = mediaGeneration.current;
    setPendingImports(count => count + 1);
    try {
      if (file.size > 1024 * 1024) throw new Error("Subtitle file is too large.");
      const cues = parseSubtitles(await file.text());
      if (!editorAlive.current || generation !== mediaGeneration.current) return;
      if (!cues.length || cues.length > 1000) throw new Error("Use a subtitle file with 1–1000 captions.");
      setWords(current => [...current, ...cues.map(cue => ({ id: newId("caption"), text: cue.text, x: 0.5, y: 0.88, size: 40, color: "#FFFFFF", start: cue.startMs / 1000, end: cue.endMs / 1000 }))]);
      setError(null);
    } catch (error) { if (editorAlive.current) setError(error instanceof Error ? error.message : "Could not read the subtitles."); }
    finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
  }

  function downloadCaptions(format: SubtitleFormat) {
    try {
      const cues = words.filter(word => word.start !== undefined && word.end !== undefined)
        .map(word => ({ startMs: Math.round(word.start! * 1000), endMs: Math.round(word.end! * 1000), text: word.text }));
      const url = URL.createObjectURL(new Blob([exportSubtitles(cues, format)], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `captions.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not export captions."); }
  }

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (renderingRef.current || recording || draftBusy || loading) return;
    const target = event.target as HTMLElement | null;
    if (event.key === "Escape") {
      if (target?.isContentEditable || target?.matches("input, textarea, select")) {
        event.preventDefault();
        target.blur();
        setError(null);
        return;
      }
      event.preventDefault();
      setNormalizedSelected([]);
      setError(null);
      if (playingRef.current) pause();
      return;
    }
    if (target?.isContentEditable || target?.closest("input, textarea, select, button, [role='slider']")) return;
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (modifier && event.key.toLowerCase() === "b") {
      event.preventDefault();
      split();
    } else if (modifier && event.key.toLowerCase() === "d") {
      event.preventDefault();
      duplicateClip();
    } else if (modifier && event.key.toLowerCase() === "c" && normalizedSelected.length) {
      event.preventDefault();
      copyNormalizedSelection();
    } else if (modifier && event.key.toLowerCase() === "v") {
      event.preventDefault();
      pasteNormalizedClipboard();
    } else if (!modifier && event.code === "Space") {
      event.preventDefault();
      if (playingRef.current) pause();
      else void play();
    } else if (!modifier && event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown") && normalizedSelected.length) {
      event.preventDefault();
      const step = event.altKey ? 0.01 : 0.005;
      nudgeSelectedOverlay(event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0, event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0);
    } else if (!modifier && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      stop();
      seek(atRef.current + (event.key === "ArrowLeft" ? -1 : 1) / 30);
    } else if (!modifier && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      stop();
      seek(event.key === "Home" ? 0 : runLength(piecesRef.current));
    } else if (!modifier && event.key.toLowerCase() === "m") {
      event.preventDefault();
      setMarkers(current => addTimelineMarker(current, atRef.current, runLength(piecesRef.current)));
    } else if (!modifier && event.key.toLowerCase() === "i") {
      event.preventDefault();
      setInPoint(setTimelineRange({ inPoint, outPoint }, "in", atRef.current, runLength(piecesRef.current)).inPoint);
    } else if (!modifier && event.key.toLowerCase() === "o") {
      event.preventDefault();
      setOutPoint(setTimelineRange({ inPoint, outPoint }, "out", atRef.current, runLength(piecesRef.current)).outPoint);
    }
  });

  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => handleShortcut(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, [open]);

  function addLayer(file: File, where: "music" | "voice", placement: { at?: number; sourceStart?: number; seconds?: number } = {}) {
    const generation = mediaGeneration.current;
    setPendingImports(count => count + 1);
    const made: Layer = {
      id: newId(where),
      file,
      url: URL.createObjectURL(file),
      gain: where === "voice" ? 1 : 0.7,
      at: 0,
      seconds: 0,
    };
    ownedUrls.current.add(made.url);
    void (async () => {
      try {
      await warm([made]);
      if (!editorAlive.current || generation !== mediaGeneration.current) return;
      const buffer = buffers.current.get(made.id);
      if (buffer) {
        const sourceStart = Math.max(0, placement.sourceStart ?? 0);
        const timed = { ...made, at: Math.max(0, placement.at ?? made.at), sourceStart, seconds: Math.max(0, Math.min(placement.seconds ?? buffer.duration, buffer.duration - sourceStart)), sourceDuration: buffer.duration };
        if (where === "voice") setVoice(timed);
        else setMusic((current) => [...current, timed]);
      }
      } finally { if (editorAlive.current) setPendingImports(count => Math.max(0, count - 1)); }
    })();
  }
  function extractAudioFromActive() {
    const active = piecesRef.current[chosen];
    if (!active) return;
    const projectAt = runBefore(piecesRef.current, chosen);
    const seconds = Math.max(0, (active.end - active.start) / Math.max(0.01, active.speed));
    addLayer(active.file, "music", { at: projectAt, sourceStart: active.start, seconds });
    setTool("sound");
  }
  function moveOverlay(id: string, delta: number) {
    setOverlays(current => {
      const index = current.findIndex(item => item.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function removeOverlay(id: string) {
    if (selectionTouchesLockedTrack([id])) {
      setError("Unlock the overlay track before removing this overlay.");
      return;
    }
    const current = overlaysRef.current.find(item => item.id === id);
    if (current?.url) {
      ownedUrls.current.delete(current.url);
      URL.revokeObjectURL(current.url);
      overlayImages.current.delete(current.url);
    }
    releaseOverlayVideo(id);
    setOverlays(items => items.filter(item => item.id !== id));
    setNormalizedSelected(items => items.filter(item => item !== id));
    setTransitions(items => items.filter(item => item.outgoingId !== id && item.incomingId !== id));
    setClipTrackOverrides(items => { const next = { ...items }; delete next[id]; return next; });
    setClipGroups(items => { const next = { ...items }; delete next[id]; return next; });
  }
  function alignOverlay(id: string, horizontal: "left" | "center" | "right", vertical: "top" | "center" | "bottom") {
    setOverlays(current => current.map(item => {
      if (item.id !== id) return item;
      const geometry = overlayGeometryAtTime(item, atRef.current);
      const x = horizontal === "left" ? 0 : horizontal === "right" ? Math.max(0, 1 - geometry.width) : Math.max(0, (1 - geometry.width) / 2);
      const y = vertical === "top" ? 0 : vertical === "bottom" ? Math.max(0, 1 - geometry.height) : Math.max(0, (1 - geometry.height) / 2);
      return setOverlayGeometryAtTime(item, atRef.current, { x, y });
    }));
  }
  function updateOverlayInspectorField(id: string, field: "start" | "end" | "x" | "y" | "width" | "height" | "anchorX" | "anchorY" | "opacity" | "rotation", raw: number) {
    if (!Number.isFinite(raw)) return;
    setOverlays(current => current.map(item => {
      if (item.id !== id) return item;
      if (field === "start") return { ...item, start: Math.max(0, Math.min(item.end - 0.1, raw)) };
      if (field === "end") return { ...item, end: Math.min(total, Math.max(item.start + 0.1, raw)) };
      if (field === "anchorX" || field === "anchorY") return { ...item, [field]: Math.max(0, Math.min(1, raw)) };
      const value = field === "rotation"
        ? Math.max(-360, Math.min(360, raw))
        : field === "width" || field === "height"
          ? Math.max(0.01, Math.min(1, raw))
          : Math.max(0, Math.min(1, raw));
      return setOverlayGeometryAtTime(item, atRef.current, { [field]: value });
    }));
  }
  function toggleOverlayKeyframe(id: string, field: OverlayKeyframeField) {
    setOverlays(current => current.map(item => {
      if (item.id !== id || atRef.current < item.start || atRef.current >= item.end) return item;
      const time = Math.max(item.start, Math.min(item.end - 0.001, atRef.current));
      const existing = item.keyframes?.[field] ?? [];
      const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
      const value = overlayGeometryAtTime(item, time)[field];
      if (value == null || !Number.isFinite(value)) return item;
      const next = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      const keyframes = { ...(item.keyframes ?? {}) };
      if (next.length) keyframes[field] = next;
      else delete keyframes[field];
      return Object.keys(keyframes).length ? { ...item, keyframes } : { ...item, keyframes: undefined };
    }));
  }
  function setOverlayKeyframeInterpolation(id: string, field: OverlayKeyframeField, interpolation: KeyframeInterpolation) {
    const time = atRef.current;
    setOverlays(current => current.map(item => {
      if (item.id !== id) return item;
      const frames = item.keyframes?.[field] ?? [];
      if (!frames.some(frame => Math.abs(frame.time - time) < 0.001)) return item;
      return { ...item, keyframes: { ...(item.keyframes ?? {}), [field]: frames.map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) } };
    }));
  }
  function toggleOverlayEffectKeyframe(id: string) {
    setOverlays(current => current.map(item => {
      if (item.id !== id || atRef.current < item.start || atRef.current >= item.end) return item;
      const time = Math.max(item.start, Math.min(item.end - 0.001, atRef.current));
      const existing = item.effectKeyframes ?? [];
      const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
      const value = Math.max(0, Math.min(1, item.effectAmount ?? 1));
      const effectKeyframes = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      return { ...item, effectKeyframes: effectKeyframes.length ? effectKeyframes : undefined };
    }));
  }
  function setOverlayEffectAmountAtTime(id: string, value: number) {
    if (!Number.isFinite(value)) return;
    setOverlays(current => current.map(item => {
      if (item.id !== id) return item;
      const time = Math.max(item.start, Math.min(item.end - 0.001, atRef.current));
      const frames = item.effectKeyframes ?? [];
      if (atRef.current >= item.start && atRef.current < item.end && frames.length) {
        const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
        const effectKeyframes = index >= 0
          ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
          : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
        return { ...item, effectKeyframes };
      }
      return { ...item, effectAmount: value };
    }));
  }
  function toggleOverlayAdjustmentKeyframe(id: string, field: ColorAdjustmentField) {
    setOverlays(current => current.map(item => {
      if (item.id !== id || atRef.current < item.start || atRef.current >= item.end) return item;
      const time = Math.max(item.start, Math.min(item.end - 0.001, atRef.current));
      const existing = item.adjustmentKeyframes?.[field] ?? [];
      const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
      const value = prepareKeyframes(existing, item.adjustments?.[field] ?? 0)(time);
      const next = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      const adjustmentKeyframes = { ...(item.adjustmentKeyframes ?? {}) };
      if (next.length) adjustmentKeyframes[field] = next;
      else delete adjustmentKeyframes[field];
      return { ...item, adjustmentKeyframes: Object.keys(adjustmentKeyframes).length ? adjustmentKeyframes : undefined };
    }));
  }
  function setOverlayAdjustmentAtTime(id: string, field: ColorAdjustmentField, value: number) {
    if (!Number.isFinite(value)) return;
    setOverlays(current => current.map(item => {
      if (item.id !== id) return item;
      const time = Math.max(item.start, Math.min(item.end - 0.001, atRef.current));
      const frames = item.adjustmentKeyframes?.[field] ?? [];
      if (atRef.current >= item.start && atRef.current < item.end && frames.length) {
        const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
        const adjustmentKeyframes = { ...(item.adjustmentKeyframes ?? {}) };
        adjustmentKeyframes[field] = index >= 0 ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame) : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
        return { ...item, adjustmentKeyframes };
      }
      return { ...item, adjustments: { ...(item.adjustments ?? {}), [field]: value } };
    }));
  }
  function setOverlayAdjustmentKeyframeInterpolation(id: string, field: ColorAdjustmentField, interpolation: KeyframeInterpolation) {
    const time = atRef.current;
    setOverlays(current => current.map(item => item.id !== id ? item : { ...item, adjustmentKeyframes: { ...(item.adjustmentKeyframes ?? {}), [field]: (item.adjustmentKeyframes?.[field] ?? []).map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) } }));
  }
  function setOverlayEffectKeyframeInterpolation(id: string, interpolation: KeyframeInterpolation) {
    const time = atRef.current;
    setOverlays(current => current.map(item => item.id !== id ? item : { ...item, effectKeyframes: (item.effectKeyframes ?? []).map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) }));
  }
  function toggleLayerGainKeyframe(id: string) {
    const update = (layer: Layer): Layer => {
      if (atRef.current < layer.at || atRef.current >= layer.at + layer.seconds) return layer;
      const time = Math.max(layer.at, Math.min(layer.at + layer.seconds - 0.001, atRef.current));
      const existing = layer.keyframes ?? [];
      const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
      const value = prepareKeyframes(existing, layer.gain)(time);
      const keyframes = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      return keyframes.length ? { ...layer, keyframes } : { ...layer, keyframes: undefined };
    };
    setMusic(current => current.map(layer => layer.id === id ? update(layer) : layer));
    setVoice(current => current?.id === id ? update(current) : current);
  }
  function setLayerGainKeyframeInterpolation(id: string, interpolation: KeyframeInterpolation) {
    const time = atRef.current;
    const update = (layer: Layer): Layer => {
      if (layer.id !== id) return layer;
      return { ...layer, keyframes: (layer.keyframes ?? []).map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) };
    };
    setMusic(current => current.map(update));
    setVoice(current => current ? update(current) : current);
  }
  function setLayerGainAtTime(id: string, value: number) {
    if (!Number.isFinite(value)) return;
    const update = (layer: Layer): Layer => {
      if (layer.id !== id) return layer;
      const time = Math.max(layer.at, Math.min(layer.at + layer.seconds - 0.001, atRef.current));
      const frames = layer.keyframes ?? [];
      if (atRef.current >= layer.at && atRef.current < layer.at + layer.seconds && frames.length) {
        const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
        const keyframes = index >= 0
          ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
          : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
        return { ...layer, keyframes };
      }
      return { ...layer, gain: value };
    };
    setMusic(current => current.map(update));
    setVoice(current => current ? update(current) : current);
  }
  function toggleLayerPanKeyframe(id: string) {
    const update = (layer: Layer): Layer => {
      if (atRef.current < layer.at || atRef.current >= layer.at + layer.seconds) return layer;
      const time = Math.max(layer.at, Math.min(layer.at + layer.seconds - 0.001, atRef.current));
      const existing = layer.panKeyframes ?? [];
      const same = existing.some(frame => Math.abs(frame.time - time) < 0.001);
      const value = prepareKeyframes(existing, layer.pan ?? 0)(time);
      const keyframes = same ? existing.filter(frame => Math.abs(frame.time - time) >= 0.001) : [...existing, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
      return keyframes.length ? { ...layer, panKeyframes: keyframes } : { ...layer, panKeyframes: undefined };
    };
    setMusic(current => current.map(layer => layer.id === id ? update(layer) : layer));
    setVoice(current => current?.id === id ? update(current) : current);
  }
  function setLayerPanKeyframeInterpolation(id: string, interpolation: KeyframeInterpolation) {
    const time = atRef.current;
    const update = (layer: Layer): Layer => layer.id !== id ? layer : { ...layer, panKeyframes: (layer.panKeyframes ?? []).map(frame => Math.abs(frame.time - time) < 0.001 ? { ...frame, interpolation } : frame) };
    setMusic(current => current.map(update));
    setVoice(current => current ? update(current) : current);
  }
  function setLayerPanAtTime(id: string, value: number) {
    if (!Number.isFinite(value)) return;
    const update = (layer: Layer): Layer => {
      if (layer.id !== id) return layer;
      const time = Math.max(layer.at, Math.min(layer.at + layer.seconds - 0.001, atRef.current));
      const frames = layer.panKeyframes ?? [];
      if (atRef.current >= layer.at && atRef.current < layer.at + layer.seconds && frames.length) {
        const index = frames.findIndex(frame => Math.abs(frame.time - time) < 0.001);
        const panKeyframes = index >= 0
          ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
          : [...frames, { time, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
        return { ...layer, panKeyframes };
      }
      return { ...layer, pan: value };
    };
    setMusic(current => current.map(update));
    setVoice(current => current ? update(current) : current);
  }
  function overlayAtPoint(x: number, y: number) {
    const ordered = normalizedProject ? visibleOverlaysInTrackOrder(overlaysRef.current, normalizedProject.composition) : overlaysRef.current;
    return [...ordered].reverse().find(item => {
      if (timeOutside(item, atRef.current) || trackForClip(item.id)?.hidden) return false;
      const geometry = overlayGeometryAtTime(item, atRef.current);
      const local = overlayLocalPoint(geometry, x, y);
      return local.x >= geometry.x && local.x <= geometry.x + geometry.width && local.y >= geometry.y && local.y <= geometry.y + geometry.height;
    });
  }
  function timeOutside(item: VisualOverlay, time: number) {
    return time < item.start || time >= item.end;
  }
  function nudgeSelectedOverlay(dx: number, dy: number) {
    const id = normalizedSelected[0];
    if (!id) return;
    setOverlays(current => current.map(item => item.id === id ? nudgeOverlayAtTime(item, atRef.current, dx, dy) : item));
  }

  const live = useMemo(
    () => ({ pieces, overlays, words, look, background, music, voice }),
    [pieces, overlays, words, look, background, music, voice],
  );
  const editorLayout = useMemo<EditorLayout>(() => ({ trackFlags, trackOrder, trackHeights, clipTrackOverrides, clipGroups, trackNames, trackCollapsed, extraTracks, transitions, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio: canvasRatio ?? undefined }), [trackFlags, trackOrder, trackHeights, clipTrackOverrides, clipGroups, trackNames, trackCollapsed, extraTracks, transitions, markers, inPoint, outPoint, exportFps, exportFormat, exportWidth, exportVideoBitrate, exportAudioBitrate, masterGain, snapping, canvasRatio]);
  const editorSnapshot = useMemo<EditorSnapshot>(() => ({ recipe: live, layout: editorLayout, cover, coverAspect, coverFilter, coverText, coverSignature }), [live, editorLayout, cover, coverAspect, coverFilter, coverText, coverSignature]);
  const recoveryDraft = drafts.find((draft) => draft.name.startsWith("Recovery ·"));

  useEffect(() => {
    if (!lastExport || !lastExportSnapshot.current) return;
    if (!sameEditorSnapshot(lastExportSnapshot.current, editorSnapshot)) {
      // The old file is still owned by the browser, but it no longer matches
      // the project. Hide it until the user exports the updated timeline.
      lastExportSnapshot.current = null;
      setLastExport(null);
    }
  }, [editorSnapshot, lastExport]);

  useEffect(() => {
    if (!open || !ownerId || accountChanged || loading || !pieces.length || draftBusy || pendingImports || rendering !== null) return;
    if (recovery.current?.owner !== ownerId) {
      const now = Date.now();
      recovery.current = { owner: ownerId, summary: {
        id: crypto.randomUUID(), name: `Recovery · ${projectName.trim() || pieces[0].file.name}`,
        createdAt: now, updatedAt: now,
      } };
    }
    const entry = recovery.current;
    const revision = ++autosaveRevision.current;
    setAutosaveStatus("Autosave pending…");
    const timer = window.setTimeout(() => {
      if (!editorAlive.current || revision !== autosaveRevision.current) return;
      const summary = { ...entry.summary, updatedAt: Date.now() };
      setAutosaveStatus("Autosaving…");
      void Promise.resolve().then(() => saveDraft(ownerId, summary, live, cover, editorLayout)).then(async () => {
        let normalizedSaved = true;
        if (normalizedProject) {
          try {
            await saveStudioProject(ownerId, { ...normalizedProject, id: entry.summary.id, name: summary.name, modifiedAt: summary.updatedAt });
          } catch {
            normalizedSaved = false;
            // The legacy recovery copy remains usable; surface the degraded
            // normalized backup state without discarding the recoverable draft.
          }
        }
        if (!editorAlive.current || revision !== autosaveRevision.current || recovery.current !== entry) return;
        entry.summary = summary;
        if (normalizedProject && normalizedSaved) setAutosaveStatus("Recovery copy and normalized project saved on this device.");
        else if (normalizedProject) setAutosaveStatus("Recovery copy saved; normalized backup unavailable.");
        else setAutosaveStatus("Recovery copy saved on this device.");
        void listDrafts(ownerId).then(items => { if (editorAlive.current && recovery.current === entry) setDrafts(items); }).catch(() => undefined);
      }).catch(() => {
        if (editorAlive.current && revision === autosaveRevision.current && recovery.current === entry) {
          setAutosaveStatus("Autosave failed. Save a draft manually and check browser storage space.");
        }
      });
    }, 4000);
    return () => { window.clearTimeout(timer); autosaveRevision.current += 1; };
  }, [open, ownerId, accountChanged, loading, pieces, projectName, draftBusy, pendingImports, rendering, live, cover, editorLayout, background, normalizedProject]);

  useEffect(() => {
    if (!open || loading || !pieces.length) return;
    if (restoring.current) {
      restoring.current = false;
      return;
    }
    history.current.observe(editorSnapshot);
    const timer = window.setTimeout(() => {
      if (history.current.commit(editorSnapshot)) bump((count) => count + 1);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [open, loading, editorSnapshot, pieces.length]);

  const exportSecondsEstimate = Math.max(0, (outPoint ?? total) - (inPoint ?? 0));
  const overlappingCaptions = useMemo(() => words.reduce((count, word, index) => count + (word.start !== undefined && word.end !== undefined && words.slice(index + 1).some(other => other.start !== undefined && other.end !== undefined && word.start! < other.end! && other.start! < word.end!) ? 1 : 0), 0), [words]);
  const activeAudioPeak = useMemo(() => {
    if (normalizedEvaluator) return summedAudioPeak(normalizedEvaluator(at).audio.map(layer => layer.volume), masterGain);
    return summedAudioPeak(
      [...music, ...(voice ? [voice] : [])]
        .filter(layer => at >= layer.at && at < layer.at + layer.seconds)
        .map(layer => prepareKeyframes(layer.keyframes ?? [], layer.gain)(at)),
      masterGain,
    );
  }, [at, music, voice, masterGain, normalizedEvaluator]);
  const estimatedBytes = Math.round(exportSecondsEstimate * (exportVideoBitrate + exportAudioBitrate) / 8);
  const exportQuality = qualityPresetFor(exportVideoBitrate, exportAudioBitrate);
  const estimatedSize = estimatedBytes >= 1024 * 1024
    ? `${(estimatedBytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(estimatedBytes / 1024))} KB`;

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          if (renderingRef.current || draftBusy) return;
          if (recording) {
            setRecording(false);
            return;
          }
          if (pieces.length && !window.confirm("Leave the editor? Unsaved changes will be lost.")) return;
          stop();
          onClose();
        }}
        title="Xelvic Studio"
        description="Edit your clips, text and sound. Export runs on this device."
        size="full"
        footer={
          <div className="flex items-center justify-between gap-3 py-0.5">
            <p role="status" aria-live="polite" className="min-w-0 flex-1 truncate text-[11px] text-dim">
              {pendingImports > 0
                ? `Importing ${pendingImports} file${pendingImports === 1 ? "" : "s"}…`
                : rendering === null
                ? total
                  ? `${clock(total)} long · ${pieces.length} ${pieces.length === 1 ? "clip" : "clips"}`
                  : "No clip in hand"
                : `${renderStage ?? "Writing the file…"} ${Math.round(rendering * 100)}%`}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" size="sm" onClick={resetProject} disabled={rendering !== null || draftBusy || !!pendingImports}>New project</Button>
              <Button variant="ghost" size="sm" title={!ownerId ? "Sign in to save drafts" : accountChanged ? "Reopen the editor after switching accounts" : !pieces.length ? "Add a video clip first" : pendingImports ? "Wait for imports to finish" : rendering !== null ? "Wait for export to finish" : "Save this draft on the device"} onClick={() => void saveProject()} disabled={!ownerId || accountChanged || !pieces.length || draftBusy || !!pendingImports || rendering !== null}>Save draft</Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={rendering !== null || draftBusy}
                onClick={() => {
                  if (pieces.length && !window.confirm("Leave the editor? Unsaved changes will be lost.")) return;
                  stop();
                  onClose();
                }}
              >
                Back
              </Button>
              {rendering !== null ? (
                <Button variant="ghost" size="sm" onClick={() => { cancelRender.current = true; offlineAbort.current?.abort(); stop(); }}>
                  Cancel export
                </Button>
              ) : null}
              {lastExport ? (
                <Button variant="ghost" size="sm" disabled={rendering !== null || draftBusy} onClick={() => downloadExport(lastExport)}>
                  Download export
                </Button>
              ) : null}
              <Button
                size="sm"
                title={!pieces.length ? "Add a video clip first" : pendingImports ? "Wait for imports to finish" : rendering !== null ? "Export is already running" : "Export this clip"}
                onClick={() => void render()}
                loading={rendering !== null}
                disabled={!pieces.length || rendering !== null || loading || draftBusy || !!pendingImports}
              >
                Use this clip
              </Button>
            </div>
          </div>
        }
      >
        <fieldset disabled={rendering !== null || draftBusy} className={cn("grid min-h-0 min-w-0 grid-cols-1 gap-0 overflow-hidden lg:min-h-full lg:content-start", inspectorWidth === 280 ? "lg:grid-cols-[78px_minmax(0,1fr)_280px]" : inspectorWidth === 380 ? "lg:grid-cols-[78px_minmax(0,1fr)_380px]" : "lg:grid-cols-[78px_minmax(0,1fr)_320px]")}>
          <nav aria-label="Editing tools" className="flex gap-1 overflow-x-auto border-b border-line px-2 py-2 lg:flex-col lg:border-b-0 lg:border-r lg:px-1 lg:py-3">
            {TOOLS.map((one) => (
              <button
                key={one.key}
                type="button"
                onClick={() => setTool(one.key)}
                aria-pressed={tool === one.key}
                title={one.label}
                className={cn(
                  "flex min-h-12 min-w-16 flex-col items-center justify-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                  tool === one.key ? "bg-accent/10 text-accent" : "text-dim hover:bg-ink-6 hover:text-ink",
                )}
              >
                <one.icon className="size-4" aria-hidden />
                {one.label}
              </button>
            ))}
          </nav>
          <div className="min-w-0 px-3 py-3 lg:px-5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-dim">
              <span>Preview</span>
              <div className="relative flex items-center gap-2">
                <div className="flex items-center gap-1 rounded border border-line px-1 text-[10px] text-dim" aria-label="Preview zoom controls">
                  <button type="button" onClick={() => setPreviewZoom(value => Math.max(0.5, Math.round((value - 0.1) * 10) / 10))} disabled={previewZoom <= 0.5} aria-label="Zoom preview out" className="px-1 hover:text-ink disabled:opacity-40">−</button>
                  <output className="min-w-9 text-center tabular-nums">{Math.round(previewZoom * 100)}%</output>
                  <button type="button" onClick={() => setPreviewZoom(value => Math.min(1.5, Math.round((value + 0.1) * 10) / 10))} disabled={previewZoom >= 1.5} aria-label="Zoom preview in" className="px-1 hover:text-ink disabled:opacity-40">+</button>
                </div>
                <label className="flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10px] text-dim" title="Live preview quality only">
                  <span>Quality</span>
                  <select value={previewQuality} onChange={event => setPreviewQuality(event.target.value as PreviewQuality)} aria-label="Preview quality" className="bg-transparent text-ink outline-none">
                    <option value="draft">Draft</option>
                    <option value="balanced">Balanced</option>
                    <option value="full">Full</option>
                  </select>
                </label>
                <label className="flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10px] text-dim" title="Inspector width">
                  <span>Panel</span>
                  <select value={inspectorWidth} onChange={event => setInspectorWidth(Number(event.target.value) as 280 | 320 | 380)} aria-label="Inspector width" className="bg-transparent text-ink outline-none"><option value={280}>Narrow</option><option value={320}>Standard</option><option value={380}>Wide</option></select>
                </label>
                <label className="flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10px] text-dim" title="Live preview volume only">
                  <span>Volume</span>
                  <input type="range" min={0} max={1} step={0.05} value={previewMuted ? 0 : previewVolume} onChange={event => { setPreviewMuted(false); setPreviewVolume(Number(event.target.value)); }} aria-label="Preview volume" className="w-16 accent-[var(--accent)]" />
                  <output className="w-7 text-right tabular-nums">{previewMuted ? "0%" : `${Math.round(previewVolume * 100)}%`}</output>
                </label>
                <button type="button" onClick={() => setPreviewMuted(value => !value)} aria-pressed={previewMuted} aria-label={previewMuted ? "Unmute preview" : "Mute preview"} title={previewMuted ? "Unmute preview" : "Mute preview"} className={cn("rounded border px-2 py-1 text-[10px] text-dim hover:text-ink", previewMuted ? "border-accent bg-accent/10 text-accent" : "border-line")}>{previewMuted ? "Unmute" : "Mute"}</button>
                <button type="button" onClick={() => setShowGuides(value => !value)} aria-pressed={showGuides} aria-label="Toggle preview guides" title="Guides" className={cn("rounded border px-2 py-1 text-[10px] text-dim hover:text-ink", showGuides ? "border-accent bg-accent/10 text-accent" : "border-line")}>Guides</button>
                <button type="button" onClick={() => setShowSafeArea(value => !value)} aria-pressed={showSafeArea} aria-label="Toggle safe area guides" title="Safe areas" className={cn("rounded border px-2 py-1 text-[10px] text-dim hover:text-ink", showSafeArea ? "border-accent bg-accent/10 text-accent" : "border-line")}>Safe area</button>
                <button type="button" onClick={() => setInspectorCollapsed(value => !value)} aria-expanded={!inspectorCollapsed} aria-label={inspectorCollapsed ? "Show inspector" : "Hide inspector"} title={inspectorCollapsed ? "Show inspector" : "Hide inspector"} className="rounded border border-line px-2 py-1 text-[10px] text-dim hover:text-ink">{inspectorCollapsed ? "Inspector" : "Hide panel"}</button>
                <details className="relative">
                  <summary className="cursor-pointer list-none rounded border border-line px-2 py-1 text-[10px] text-dim hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">Settings</summary>
                  <div className="absolute right-0 top-8 z-20 w-56 space-y-2 rounded-lg border border-line bg-card p-2 text-[10.5px] font-normal text-dim shadow-xl" aria-label="Workspace settings">
                    <p className="font-semibold text-ink">Workspace settings</p>
                    <label className="flex items-center justify-between gap-2"><span>Preview guides</span><input type="checkbox" checked={showGuides} onChange={event => setShowGuides(event.target.checked)} /></label>
                    <label className="flex items-center justify-between gap-2"><span>Safe areas</span><input type="checkbox" checked={showSafeArea} onChange={event => setShowSafeArea(event.target.checked)} /></label>
                    <label className="flex items-center justify-between gap-2"><span>Preview quality</span><select value={previewQuality} onChange={event => setPreviewQuality(event.target.value as PreviewQuality)} className="rounded border border-line bg-card px-1 py-0.5 text-ink"><option value="draft">Draft</option><option value="balanced">Balanced</option><option value="full">Full</option></select></label>
                    <label className="flex items-center justify-between gap-2"><span>Panel width</span><select value={inspectorWidth} onChange={event => setInspectorWidth(Number(event.target.value) as 280 | 320 | 380)} className="rounded border border-line bg-card px-1 py-0.5 text-ink"><option value={280}>Narrow</option><option value={320}>Standard</option><option value={380}>Wide</option></select></label>
                  </div>
                </details>
                <button type="button" onClick={() => setShowShortcuts(true)} aria-label="Show keyboard shortcuts" title="Keyboard shortcuts" className="rounded border border-line px-2 py-1 text-[10px] text-dim hover:text-ink">Shortcuts</button>
                <button type="button" className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-[10px] text-dim hover:text-ink" onClick={() => { const target = stageBox.current; if (!target) return; if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void target.requestFullscreen?.().catch(() => undefined); }} aria-label="Toggle preview fullscreen" title="Toggle preview fullscreen"><Maximize2 className="size-3" aria-hidden /> Fullscreen</button>
                <span className="tabular-nums">{clock(at)} / {clock(total)}</span>
              </div>
            </div>
            <div ref={stageBox} className="flex min-h-[210px] items-center justify-center overflow-hidden bg-ink-6 py-2">
            <div
              className="relative overflow-hidden rounded-[14px] bg-black"
              style={{ width: room.width * previewZoom, height: room.height * previewZoom }}
            >
              <canvas
                ref={canvas}
                width={previewCanvas.width}
                height={previewCanvas.height}
                tabIndex={0}
                aria-label="Video preview canvas"
                aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight"
                className="absolute inset-0 size-full touch-none"
                onKeyDown={(event) => {
                  const id = normalizedSelected[0];
                  if (toolPanel !== "clips" || !id) return;
                  const step = event.shiftKey ? 0.05 : 0.01;
                  const delta = event.key === "ArrowLeft" ? { x: -step } : event.key === "ArrowRight" ? { x: step } : event.key === "ArrowUp" ? { y: -step } : event.key === "ArrowDown" ? { y: step } : null;
                  if (!delta) return;
                  const selected = overlaysRef.current.find(item => item.id === id);
                  if (!selected || timeOutside(selected, atRef.current)) return;
                  event.preventDefault();
                  setOverlays(current => current.map(item => item.id === id ? nudgeOverlayAtTime(item, atRef.current, delta.x ?? 0, delta.y ?? 0) : item));
                }}
                onPointerDown={(event) => {
                  const box = event.currentTarget.getBoundingClientRect();
                  const x = (event.clientX - box.left) / box.width;
                  const y = (event.clientY - box.top) / box.height;
                  if (toolPanel === "clips") {
                    const overlay = overlayAtPoint(x, y);
                    if (overlay) {
                      // Handle hit-testing uses the same inverse rotation as
                      // selection, so rotated overlays keep usable handles.
                      const geometry = overlayGeometryAtTime(overlay, atRef.current);
                      const local = overlayLocalPoint(geometry, x, y);
                      const resize = local.x >= geometry.x + geometry.width - 0.06 && local.y >= geometry.y + geometry.height - 0.06;
                      const rotate = local.x >= geometry.x + geometry.width - 0.06 && local.y <= geometry.y + 0.06;
                      draggingOverlay.current = { id: overlay.id, mode: rotate ? "rotate" : resize ? "resize" : "move", dx: x - geometry.x, dy: y - geometry.y, ratio: Math.max(0.01, geometry.width / Math.max(0.01, geometry.height)), startRotation: geometry.rotation ?? 0 };
                      setNormalizedSelected([overlay.id]);
                      event.currentTarget.setPointerCapture(event.pointerId);
                      return;
                    }
                  }
                  if (toolPanel === "words") {
                    const word = [...wordsRef.current].reverse().find(item => (item.start == null || (atRef.current >= item.start && atRef.current < (item.end ?? Infinity))) && Math.abs(x - item.x) <= 0.18 && Math.abs(y - item.y) <= 0.12);
                    if (word) {
                      draggingWord.current = { id: word.id, dx: x - word.x, dy: y - word.y };
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }
                  }
                }}
                onDoubleClick={(event) => {
                  const box = event.currentTarget.getBoundingClientRect();
                  const x = (event.clientX - box.left) / box.width;
                  const y = (event.clientY - box.top) / box.height;
                  const word = [...wordsRef.current].reverse().find(item => (item.start == null || (atRef.current >= item.start && atRef.current < (item.end ?? Infinity))) && Math.abs(x - item.x) <= 0.18 && Math.abs(y - item.y) <= 0.12);
                  if (!word) return;
                  setTool("words");
                  setTimeout(() => {
                    const editor = wordEditorRefs.current.get(word.id);
                    editor?.focus();
                    editor?.select();
                  }, 0);
                }}
                onPointerMove={(event) => {
                  const drag = draggingOverlay.current;
                  const box = event.currentTarget.getBoundingClientRect();
                  const x = (event.clientX - box.left) / box.width;
                  const y = (event.clientY - box.top) / box.height;
                  const wordDrag = draggingWord.current;
                  if (wordDrag) {
                    setWords(current => current.map(item => {
                      if (item.id !== wordDrag.id) return item;
                      const nextX = Math.max(0.04, Math.min(0.96, x - wordDrag.dx));
                      const nextY = Math.max(0.04, Math.min(0.96, y - wordDrag.dy));
                      return { ...item, x: snapToGuide(nextX, [0.5]), y: snapToGuide(nextY, [0.5]) };
                    }));
                    return;
                  }
                  if (!drag) return;
                  setOverlays(current => current.map(item => {
                    if (item.id !== drag.id) return item;
                    const geometry = overlayGeometryAtTime(item, atRef.current);
                    if (drag.mode === "rotate") {
                      const pivotX = geometry.x + geometry.width * Math.max(0, Math.min(1, geometry.anchorX ?? 0.5));
                      const pivotY = geometry.y + geometry.height * Math.max(0, Math.min(1, geometry.anchorY ?? 0.5));
                      const angle = Math.atan2(y - pivotY, x - pivotX) * 180 / Math.PI + 90;
                      return setOverlayGeometryAtTime(item, atRef.current, { rotation: Math.max(-360, Math.min(360, angle)) });
                    }
                    if (drag.mode === "resize") {
                      const width = Math.max(0.03, Math.min(1 - geometry.x, x - geometry.x));
                      const height = Math.max(0.03, Math.min(1 - geometry.y, width / drag.ratio));
                      return setOverlayGeometryAtTime(item, atRef.current, { width, height });
                    }
                    const rawX = Math.max(0, Math.min(1 - geometry.width, x - drag.dx));
                    const rawY = Math.max(0, Math.min(1 - geometry.height, y - drag.dy));
                    const snapped = snapBoxPosition(rawX, rawY, geometry.width, geometry.height);
                    return setOverlayGeometryAtTime(item, atRef.current, snapped);
                  }));
                }}
                onPointerUp={(event) => {
                  draggingWord.current = null;
                  if (!draggingOverlay.current) return;
                  draggingOverlay.current = null;
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                }}
                onPointerCancel={(event) => {
                  draggingWord.current = null;
                  draggingOverlay.current = null;
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                }}
              />
              {loading ? (
                <p className="absolute inset-0 flex items-center justify-center text-[13px] text-white/80">
                  Reading the clip...
                </p>
              ) : null}
              <div ref={vault} className="hidden" aria-hidden />
            </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => (playing ? pause() : void play())}
                aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}
                className="inline-flex size-9 flex-none items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96]"
              >
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
              </button>
              <button type="button" onClick={() => { stop(); seek(Math.max(0, atRef.current - 1 / Math.max(1, exportFps))); }} aria-label="Previous frame" title="Previous frame" className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-[10px] font-semibold text-dim hover:text-ink">−1f</button>
              <button type="button" onClick={() => { stop(); seek(Math.min(total, atRef.current + 1 / Math.max(1, exportFps))); }} aria-label="Next frame" title="Next frame" className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-[10px] font-semibold text-dim hover:text-ink">+1f</button>
              <button type="button" onClick={() => { stop(); seek(0); }} aria-label="Jump to beginning" title="Jump to beginning" className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-[10px] font-semibold text-dim hover:text-ink">|&lt;</button>
              <button type="button" onClick={() => { stop(); seek(total); }} aria-label="Jump to end" title="Jump to end" className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-[10px] font-semibold text-dim hover:text-ink">&gt;|</button>
              <button type="button" onClick={() => setLoopPlayback(value => !value)} aria-pressed={loopPlayback} aria-label="Toggle loop playback" title="Loop playback" className={cn("inline-flex size-8 flex-none items-center justify-center rounded-full border text-dim transition-colors hover:text-ink", loopPlayback ? "border-accent bg-accent/10 text-accent" : "border-line")}><Repeat className="size-[15px]" aria-hidden /></button>
              <span className="w-[86px] flex-none text-[11.5px] tabular-nums text-dim">
                {clock(at)} / {clock(total)}
              </span>
              <button
                type="button"
                onClick={undo}
                disabled={!history.current.canUndo(editorSnapshot)}
                aria-label="Undo" title="Undo"
                className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40"
              >
                <Undo2 className="size-[15px]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!history.current.canRedo(editorSnapshot)}
                aria-label="Redo" title="Redo"
                className="inline-flex size-8 flex-none items-center justify-center rounded-full border border-line text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40"
              >
                <Redo2 className="size-[15px]" aria-hidden />
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, total)}
                step={0.01}
                value={Math.min(at, Math.max(0.1, total))}
                onChange={(event) => {
                  const wasPlaying = playingRef.current;
                  stop();
                  seek(Number(event.target.value));
                  if (wasPlaying) void play();
                }}
                aria-label="Playhead" title="Playhead"
                style={{ "--seek": `${total ? (at / total) * 100 : 0}%` } as CSSProperties}
                className="range-line h-5 min-w-0 flex-1"
              />
            </div>

            {error ? (
              <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-[10px] bg-[color-mix(in_srgb,var(--bad)_8%,transparent)] px-3 py-2 text-[11px] text-[var(--bad)]">
                <p>{error}</p>
                {pieces.length && !loading && !draftBusy && !pendingImports ? (
                  <button type="button" className="shrink-0 font-semibold underline" onClick={() => void render()}>
                    Retry export
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <aside aria-label={`${TOOLS.find((one) => one.key === tool)?.label ?? "Editing"} properties`} aria-hidden={inspectorCollapsed} className={cn("min-h-0 min-w-0 space-y-3 border-t border-line px-3 py-3 lg:max-h-[46dvh] lg:overflow-y-auto lg:border-l lg:border-t-0", inspectorCollapsed && "hidden")}>
            <div className="space-y-1 border-b border-line pb-2 text-xs text-dim">
              {accountChanged && <p role="alert">Your account changed. Reopen the editor before saving or restoring drafts.</p>}
              <label htmlFor="studio-project-name">Project name</label>
              <input id="studio-project-name" value={projectName} maxLength={120} onChange={(event) => setProjectName(event.target.value)} className="mt-1 w-full rounded border border-line bg-card px-2 py-1.5 text-ink" placeholder="Untitled project" />
              <label htmlFor="studio-drafts" className="mt-2 block">Saved drafts on this device</label>
              {recoveryDraft ? (
                <div className="flex items-center justify-between gap-2 rounded border border-accent/30 bg-accent/5 px-2 py-1.5">
                  <span className="min-w-0 truncate text-[11px] text-dim">Recovery copy available</span>
                  <button
                    type="button"
                    className="shrink-0 text-[11px] font-semibold text-accent underline"
                    disabled={accountChanged || draftBusy || loading || !!pendingImports}
                    onClick={() => void restoreProject(recoveryDraft.id)}
                  >
                    Restore
                  </button>
                </div>
              ) : null}
              <select id="studio-drafts" value="" disabled={accountChanged || !drafts.length || draftBusy || loading || !!pendingImports} onChange={(event) => void restoreProject(event.target.value)} className="w-full rounded border border-line bg-card p-1.5 text-ink">
                <option value="">{drafts.length ? "Restore a draft…" : "No saved drafts"}</option>
                {drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.name} · {new Date(draft.updatedAt).toLocaleString()}</option>)}
              </select>
              {draftSummary && <button type="button" className="text-[var(--bad)] underline" disabled={draftBusy || !!pendingImports} onClick={() => void removeSavedDraft()}>Delete current saved draft</button>}
              {draftStatus && <p role="status">{draftStatus}</p>}
              {relinkDraftId && relinkAssets.length ? <div className="space-y-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-dim">
                <p className="font-semibold text-amber-700">Replace missing draft media</p>
                {relinkAssets.map(asset => <label key={asset.asset} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{asset.name}</span><input type="file" accept={asset.type.startsWith("audio/") ? "audio/*" : asset.type.startsWith("image/") ? "image/*" : "video/*"} onChange={event => { const file = event.target.files?.[0]; if (file) setRelinkFiles(current => ({ ...current, [asset.asset]: file })); }} className="w-32 text-[10px]" /></label>)}
                <button type="button" disabled={draftBusy || relinkAssets.some(asset => !relinkFiles[asset.asset])} onClick={() => { const replacements = relinkAssets.map(asset => ({ asset: asset.asset, file: relinkFiles[asset.asset] })).filter((item): item is DraftAssetReplacement => Boolean(item.file)); void restoreProject(relinkDraftId, replacements).then(() => { setRelinkDraftId(null); setRelinkAssets([]); setRelinkFiles({}); }); }} className="rounded border border-amber-600/50 px-2 py-1 font-semibold text-amber-700 disabled:opacity-50">Relink and restore</button>
              </div> : null}
              {autosaveStatus && <p role="status">{autosaveStatus}</p>}
            </div>
            <div className="border-b border-line pb-2 text-xs font-bold text-ink">
              {TOOLS.find((one) => one.key === tool)?.label} properties
            </div>

            {toolPanel === "clips" ? (
              <div className="space-y-3 rounded-[12px] border border-line bg-card p-3">
                <div className="space-y-2 border-b border-line pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-dim">Clips in project</span>
                    <div className="flex flex-wrap gap-1.5">
                      <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md border border-line px-2 text-[11px] font-semibold text-dim hover:text-ink">
                        <Plus className="size-3.5" aria-hidden /> Add clips
                        <input type="file" accept="video/*" multiple className="sr-only" onChange={(event) => { addPieces(event.target.files); event.target.value = ""; }} />
                      </label>
                      {active ? <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md border border-line px-2 text-[11px] font-semibold text-dim hover:text-ink">
                        Replace selected
                        <input type="file" accept="video/*" className="sr-only" onChange={(event) => { void replaceActivePiece(event.target.files?.[0] ?? null); event.target.value = ""; }} />
                      </label> : null}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <input value={clipQuery} onChange={event => setClipQuery(event.target.value)} placeholder="Search clips" aria-label="Search clips" className="min-w-0 flex-1 rounded border border-line bg-card px-2 py-1 text-[11px] text-ink" />
                    <select value={clipFilter} onChange={event => setClipFilter(event.target.value as typeof clipFilter)} aria-label="Filter clips" className="w-24 rounded border border-line bg-card px-1.5 py-1 text-[11px] text-ink">
                      <option value="all">All media</option><option value="short">≤ 60s</option><option value="long">&gt; 60s</option>
                    </select>
                    <select value={clipSort} onChange={event => setClipSort(event.target.value as typeof clipSort)} aria-label="Sort clips" className="w-28 rounded border border-line bg-card px-1.5 py-1 text-[11px] text-ink">
                      <option value="order">Timeline order</option><option value="recent">Recently added</option><option value="name">Name</option><option value="duration">Duration</option>
                    </select>
                    <select value={clipLibraryHeight} onChange={event => setClipLibraryHeight(Number(event.target.value) as 144 | 224 | 320)} aria-label="Media library height" className="w-24 rounded border border-line bg-card px-1.5 py-1 text-[11px] text-ink">
                      <option value={144}>Compact</option><option value={224}>Standard</option><option value={320}>Tall</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setClipView("list")} aria-pressed={clipView === "list"} className={cn("rounded border px-2 py-0.5 text-[10px]", clipView === "list" ? "border-accent text-accent" : "border-line text-dim")}>List</button>
                    <button type="button" onClick={() => setClipView("grid")} aria-pressed={clipView === "grid"} className={cn("rounded border px-2 py-0.5 text-[10px]", clipView === "grid" ? "border-accent text-accent" : "border-line text-dim")}>Grid</button>
                  </div>
                  <div style={{ maxHeight: clipLibraryHeight }} className={cn("overflow-y-auto rounded border border-dashed border-line p-1", clipView === "grid" ? "grid grid-cols-2 gap-1" : "space-y-1")} onDragOver={event => { if (event.dataTransfer.files.length) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }} onDrop={event => { if (!event.dataTransfer.files.length) return; event.preventDefault(); addPieces(event.dataTransfer.files); }} aria-label="Video media library drop zone">
                    {visiblePieces.map(({ piece, index }) => (
                      <button key={piece.id} type="button" aria-pressed={index === chosen} title={piece.file.name}
                        draggable
                        onDragStart={event => { event.dataTransfer.effectAllowed = "copy"; event.dataTransfer.setData("application/x-xelvic-piece", piece.id); }}
                        onClick={() => { stop(); setChosen(index); seek(runBefore(pieces, index)); }}
                        onDoubleClick={() => { setChosen(index); seek(runBefore(pieces, index)); void play(); }}
                        className={cn("flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px]", clipView === "grid" && "flex-col items-start gap-0.5", index === chosen ? "bg-accent/10 text-accent" : "text-dim hover:bg-ink-6")}>
                        {clipView === "grid" ? <video src={piece.url} muted playsInline preload="metadata" className="pointer-events-none aspect-video w-full rounded object-cover bg-ink-6" aria-label={`Preview ${piece.file.name}`} /> : null}
                        <span className="min-w-0 flex-1 truncate">{piece.file.name}</span>
                        <span className="shrink-0 tabular-nums">{clock(pieceRun(piece))}</span>
                      </button>
                    ))}
                    {!visiblePieces.length ? <p className="px-2 py-2 text-[11px] text-dim">No clips match this search.</p> : null}
                  </div>
                </div>
                <div className="space-y-2 border-b border-line pb-3" onDragOver={event => { if (Array.from(event.dataTransfer.items).some(item => item.kind === "file" && (item.type.startsWith("image/") || item.type.startsWith("video/")))) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }} onDrop={event => { const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith("image/") || file.type.startsWith("video/")); if (!files.length) return; event.preventDefault(); for (const file of files) void addOverlay(file); }} aria-label="Visual overlay drop zone">
                  <label className="inline-flex cursor-pointer rounded-md border border-line px-2 py-1 text-xs font-semibold">Add image or video overlays
                    <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={event => { for (const file of Array.from(event.target.files ?? [])) void addOverlay(file); event.target.value = ""; }} />
                  </label>
                  <div className="flex flex-wrap gap-1.5 text-[10.5px]" aria-label="Add vector graphic">
                    <span className="self-center text-dim">Graphics</span>
                    {(["rectangle", "circle", "line", "arrow", "rounded", "diamond", "star", "burst"] as const).map(shape => <button key={shape} type="button" className="rounded border border-line px-2 py-1 text-dim hover:text-ink" onClick={() => addShape(shape)}>Add {shape}</button>)}
                  </div>
                  {overlays.map(overlay => <div key={overlay.id} className="space-y-1 rounded border border-line p-2 text-xs">
                    <div className="flex items-center justify-between gap-2"><span className="truncate">{overlay.file.name}</span><span className="flex items-center gap-1"><button type="button" className="text-dim hover:text-ink" aria-label={`Move ${overlay.file.name} forward`} onClick={() => moveOverlay(overlay.id, 1)}>↑</button><button type="button" className="text-dim hover:text-ink" aria-label={`Move ${overlay.file.name} backward`} onClick={() => moveOverlay(overlay.id, -1)}>↓</button><label className="cursor-pointer text-accent underline">Replace<input type="file" accept="image/*,video/*" className="sr-only" onChange={event => { void replaceOverlay(overlay.id, event.target.files?.[0] ?? null); event.target.value = ""; }} /></label><button type="button" aria-label={`Remove overlay ${overlay.file.name}`} onClick={() => removeOverlay(overlay.id)}>Remove</button></span></div>
                    {overlay.kind === "video" && <><label className="flex gap-2"><input type="checkbox" checked={overlay.audio ?? false} onChange={event => { const audio = event.target.checked; setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, audio } : item)); }} />Use overlay audio</label><p className="text-[10px] text-dim">The last decoded frame holds until the overlay ends; audio stops when its source ends.</p></>}
                    {overlay.kind === "shape" && <label className="flex items-center justify-between gap-2"><span>Graphic color</span><input type="color" value={overlay.shapeColor ?? "#ec4899"} onChange={event => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, shapeColor: event.target.value } : item))} className="h-7 w-10 rounded border border-line bg-card" aria-label="Graphic color" /></label>}
                    {(["start", "end", "x", "y", "width", "height", "anchorX", "anchorY", "opacity", "rotation"] as const).map(field => <label key={field} className="flex items-center justify-between gap-2"><span>{field === "start" || field === "end" ? `${field} (seconds)` : field === "rotation" ? "rotation (degrees)" : `${field} (fraction)`}</span><input type="number" className="w-20 rounded border border-line bg-card p-1" min={field === "rotation" ? -360 : field === "end" ? 0.1 : field === "width" || field === "height" ? 0.01 : 0} max={field === "rotation" ? 360 : field === "start" || field === "end" ? total : 1} step={field === "rotation" ? 1 : field === "start" || field === "end" ? 0.1 : 0.01} value={field === "opacity" ? overlayGeometryAtTime(overlay, atRef.current).opacity : field === "rotation" ? overlayGeometryAtTime(overlay, atRef.current).rotation : field === "anchorX" ? (overlay.anchorX ?? 0.5) : field === "anchorY" ? (overlay.anchorY ?? 0.5) : (field === "x" || field === "y" || field === "width" || field === "height") ? overlayGeometryAtTime(overlay, atRef.current)[field] : overlay[field]} onChange={event => updateOverlayInspectorField(overlay.id, field, Number(event.target.value))} /></label>)}
                    <label className="flex items-center justify-between gap-2"><span>Blend mode</span><select className="w-32 rounded border border-line bg-card p-1" value={overlay.blendMode ?? "source-over"} onChange={event => { const blendMode = event.target.value as GlobalCompositeOperation; setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, blendMode } : item)); }}><option value="source-over">Normal</option><option value="screen">Screen</option><option value="multiply">Multiply</option><option value="overlay">Overlay</option><option value="darken">Darken</option><option value="lighten">Lighten</option><option value="color-dodge">Color dodge</option><option value="color-burn">Color burn</option><option value="difference">Difference</option><option value="exclusion">Exclusion</option><option value="hard-light">Hard light</option><option value="soft-light">Soft light</option></select></label>
                      <label className="flex items-center justify-between gap-2"><span>Mask</span><select className="w-32 rounded border border-line bg-card p-1" value={overlay.mask ?? "none"} onChange={event => { const mask = event.target.value as NonNullable<typeof overlay.mask>; setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, mask } : item)); }}><option value="none">None</option><option value="rectangle">Rectangle</option><option value="circle">Circle</option><option value="ellipse">Ellipse</option><option value="rounded">Rounded</option><option value="hexagon">Hexagon</option><option value="diamond">Diamond</option></select></label>
                    <label className="flex items-center justify-between gap-2"><span>Fit</span><select className="w-32 rounded border border-line bg-card p-1" value={overlay.fit ?? "cover"} onChange={event => { const fit = event.target.value as NonNullable<typeof overlay.fit>; setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, fit } : item)); }} aria-label="Overlay canvas fit mode"><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
                    {overlay.mask === "linear" && <label className="flex items-center justify-between gap-2"><span>Mask reveal</span><input type="range" min={0} max={1} step={0.01} value={overlay.maskProgress ?? 0.5} onChange={event => { const maskProgress = Number(event.target.value); setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, maskProgress } : item)); }} aria-label="Linear mask reveal" className="w-32 accent-[var(--accent)]" /></label>}
                    {overlay.mask === "linear" && <label className="flex items-center gap-2 text-[10.5px] text-dim"><input type="checkbox" checked={overlay.maskInvert ?? false} onChange={event => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, maskInvert: event.target.checked } : item))} />Invert mask</label>}
                    {overlay.mask && overlay.mask !== "none" && <label className="flex items-center gap-2 text-[10.5px] text-dim"><span>Feather</span><input type="range" min={0} max={24} step={1} value={overlay.maskFeather ?? 0} onChange={event => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, maskFeather: Number(event.target.value) } : item))} aria-label="Mask feather radius" className="w-32 accent-[var(--accent)]" /></label>}
                    <button type="button" className={cn("self-start rounded border px-2 py-0.5 text-[10.5px]", overlay.mask === "linear" ? "border-accent text-accent" : "border-line text-dim hover:text-ink")} onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, mask: item.mask === "linear" ? "none" : "linear", maskProgress: item.mask === "linear" ? undefined : (item.maskProgress ?? 0.5) } : item))} aria-pressed={overlay.mask === "linear"}>Linear mask</button>
                    <div className="flex items-center justify-between gap-2"><label className="flex items-center gap-2"><span>Effect</span><select className="w-32 rounded border border-line bg-card p-1" value={overlay.effect ?? "none"} onChange={event => { const effect = event.target.value as NonNullable<typeof overlay.effect>; setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, effect } : item)); }}><option value="none">None</option><option value="brighten">Brighten</option><option value="contrast">Contrast</option><option value="grayscale">Grayscale</option><option value="sepia">Sepia</option><option value="saturate">Saturate</option><option value="blur">Gaussian blur</option><option value="sharpen">Sharpen</option><option value="exposure">Exposure</option><option value="temperature">Temperature</option><option value="hue">Hue</option><option value="fade">Fade</option><option value="zoom">Zoom</option><option value="mirror">Mirror</option></select></label><button type="button" className="text-[10.5px] text-accent underline" onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, effect: "none", effectAmount: 1, effectKeyframes: undefined, effectStack: undefined, adjustments: undefined, adjustmentKeyframes: undefined } : item))} aria-label="Reset overlay effect">Reset effect</button></div>
                    <div className="flex items-center gap-2 text-[10.5px] text-dim"><span>Effect intensity</span><input type="range" min={0} max={1} step={0.01} value={prepareKeyframes(overlay.effectKeyframes ?? [], overlay.effectAmount ?? 1)(atRef.current)} onChange={event => setOverlayEffectAmountAtTime(overlay.id, Number(event.target.value))} className="h-4 min-w-0 flex-1 accent-[var(--accent)]" aria-label="Overlay effect intensity" /><button type="button" className={cn("rounded border px-1.5 py-0.5", (overlay.effectKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => toggleOverlayEffectKeyframe(overlay.id)} aria-label={`${(overlay.effectKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} overlay effect keyframe`}>Key</button>{(() => { const frame = (overlay.effectKeyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setOverlayEffectKeyframeInterpolation(overlay.id, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label="Overlay effect keyframe interpolation"><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>
                    {overlay.effect && overlay.effect !== "none" ? <div className="flex flex-wrap items-center gap-1 text-[10px] text-dim"><button type="button" className="rounded border border-line px-1.5 py-0.5 hover:text-ink" onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, effectStack: [...(item.effectStack ?? []), { effect: item.effect!, amount: item.effectAmount ?? 1 }] } : item))}>Add effect to stack</button>{(overlay.effectStack ?? []).map((item, index) => <span key={`${item.effect}-${index}`} className="inline-flex flex-wrap items-center gap-1 rounded border border-line px-1.5 py-0.5"><button type="button" className={item.enabled === false ? "text-dim line-through" : "text-ink"} onClick={() => setOverlays(items => items.map(current => current.id === overlay.id ? { ...current, effectStack: (current.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, enabled: layer.enabled === false } : layer) } : current))} aria-label={`${item.enabled === false ? "Enable" : "Disable"} stacked ${item.effect} effect`}>{item.effect}</button><input type="range" min={0} max={1} step={0.01} value={item.amount} onChange={event => setOverlays(items => items.map(current => current.id === overlay.id ? { ...current, effectStack: (current.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, amount: Number(event.target.value) } : layer) } : current))} aria-label={`${item.effect} stack intensity`} className="w-16 accent-[var(--accent)]" /><input type="range" min={0} max={Math.max(0, (item.end ?? 1) - 0.01)} step={0.01} value={item.start ?? 0} onChange={event => setOverlays(items => items.map(current => current.id === overlay.id ? { ...current, effectStack: (current.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, start: Math.min(Number(event.target.value), (layer.end ?? 1) - 0.01) } : layer) } : current))} aria-label={`${item.effect} stack start`} className="w-12 accent-[var(--accent)]" /><input type="range" min={Math.min(1, (item.start ?? 0) + 0.01)} max={1} step={0.01} value={item.end ?? 1} onChange={event => setOverlays(items => items.map(current => current.id === overlay.id ? { ...current, effectStack: (current.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, end: Math.max(Number(event.target.value), (layer.start ?? 0) + 0.01) } : layer) } : current))} aria-label={`${item.effect} stack end`} className="w-12 accent-[var(--accent)]" /><button type="button" aria-label={`Remove stacked ${item.effect} effect`} onClick={() => setOverlays(items => items.map(current => current.id === overlay.id ? { ...current, effectStack: (current.effectStack ?? []).filter((_, spot) => spot !== index) } : current))}>×</button></span>)}</div> : null}
                    <button type="button" className="self-start rounded border border-line px-2 py-0.5 text-[10.5px] text-dim hover:text-ink" onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, effect: item.effect === "glow" ? "none" : "glow" } : item))} aria-pressed={overlay.effect === "glow"}>Glow effect</button>
                    <div className="flex flex-wrap gap-1 text-[10px] text-dim" aria-label="Overlay creative effects">{(["pixelation", "mosaic", "noise", "film-grain", "rgb-split", "glitch", "light-leak", "chromatic-aberration"] as const).map(effect => <button key={effect} type="button" className={cn("rounded border px-1.5 py-0.5 capitalize", overlay.effect === effect ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, effect: item.effect === effect ? "none" : effect } : item))} aria-pressed={overlay.effect === effect}>{effect.replaceAll("-", " ")}</button>)}</div>
                    <div className="grid grid-cols-2 gap-1 text-[10px] text-dim" aria-label="Overlay color correction controls">{COLOR_ADJUSTMENT_FIELDS.map(field => { const bounds = colorAdjustmentBounds(field); const frame = (overlay.adjustmentKeyframes?.[field] ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return <label key={field} className="flex items-center gap-1 capitalize">{field}<input type="range" min={bounds.min} max={bounds.max} step={bounds.step} value={prepareKeyframes(overlay.adjustmentKeyframes?.[field] ?? [], overlay.adjustments?.[field] ?? 0)(atRef.current)} onChange={event => setOverlayAdjustmentAtTime(overlay.id, field, Number(event.target.value))} className="min-w-0 flex-1 accent-[var(--accent)]" aria-label={`${field} adjustment`} /><button type="button" className="rounded border border-line px-1 text-[9px]" onClick={() => toggleOverlayAdjustmentKeyframe(overlay.id, field)} aria-label={`${field} adjustment keyframe`}>Key</button>{frame ? <select value={frame.interpolation} onChange={event => setOverlayAdjustmentKeyframeInterpolation(overlay.id, field, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 text-ink" aria-label={`${field} adjustment keyframe interpolation`}><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null}</label>; })}</div>
                    <div className="space-y-1.5 border-t border-line pt-2"><div className="flex items-center justify-between text-[11px] text-dim"><span>Source crop</span><button type="button" className="text-accent underline" onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, crop: undefined } : item))}>Reset crop</button></div><div className="grid grid-cols-2 gap-1.5">{(["x", "y", "width", "height"] as const).map(field => { const value = normalizeCrop(overlay.crop)[field]; return <label key={field} className="flex items-center justify-between gap-1 text-[10.5px] text-dim"><span>{field}</span><input type="number" min={0.001} max={1} step={0.01} value={value} onChange={event => { const raw = Number(event.target.value); if (!Number.isFinite(raw)) return; setOverlays(items => items.map(item => item.id !== overlay.id ? item : { ...item, crop: normalizeCrop({ ...normalizeCrop(item.crop), [field]: raw }) })); }} className="w-16 rounded border border-line bg-card px-1.5 py-1 text-ink" aria-label={`Overlay crop ${field}`} /></label>; })}</div></div>
                    <div className="flex flex-wrap gap-3 text-[11px]"><label className="flex items-center gap-1"><input type="checkbox" checked={overlay.flipX ?? false} onChange={event => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, flipX: event.target.checked } : item))} />Flip horizontal</label><label className="flex items-center gap-1"><input type="checkbox" checked={overlay.flipY ?? false} onChange={event => setOverlays(items => items.map(item => item.id === overlay.id ? { ...item, flipY: event.target.checked } : item))} />Flip vertical</label></div>
                    <div className="flex flex-wrap gap-1.5 text-[10.5px]"><span className="self-center text-dim">Align</span><button type="button" className="rounded border border-line px-1.5 py-0.5 text-dim hover:text-ink" onClick={() => alignOverlay(overlay.id, "left", "top")}>Top left</button><button type="button" className="rounded border border-line px-1.5 py-0.5 text-dim hover:text-ink" onClick={() => alignOverlay(overlay.id, "center", "center")}>Center</button><button type="button" className="rounded border border-line px-1.5 py-0.5 text-dim hover:text-ink" onClick={() => alignOverlay(overlay.id, "right", "bottom")}>Bottom right</button><button type="button" className="rounded border border-line px-1.5 py-0.5 text-dim hover:text-ink" onClick={() => setOverlays(items => items.map(item => item.id === overlay.id ? resetOverlayGeometry(item) : item))} aria-label={`Reset transform for ${overlay.file.name}`}>Reset transform</button></div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim"><span>Keyframe at {clock(atRef.current)}</span>{(["x", "y", "width", "height", "rotation", "opacity"] as const).map(field => <button key={field} type="button" className={cn("rounded border px-1.5 py-0.5", (overlay.keyframes?.[field] ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => toggleOverlayKeyframe(overlay.id, field)} aria-label={`${(overlay.keyframes?.[field] ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} ${field} keyframe`}>{field}</button>)}{(["x", "y", "width", "height", "rotation", "opacity"] as const).map(field => { const frame = (overlay.keyframes?.[field] ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select key={`${field}-interpolation`} value={frame.interpolation} onChange={event => setOverlayKeyframeInterpolation(overlay.id, field, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label={`${field} overlay keyframe interpolation`}><option value="linear">{field}: linear</option><option value="ease-in">{field}: ease in</option><option value="ease-out">{field}: ease out</option><option value="ease-in-out">{field}: ease in/out</option><option value="hold">{field}: hold</option></select> : null; })}</div>
                  </div>)}
                </div>
                {active ? (
                  <>
                    <p className="text-[12px] font-semibold text-dim">
                      Clip {chosen + 1} of {pieces.length}
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => move(-1)}
                        disabled={chosen === 0}
                        aria-label="Move the clip earlier" title="Move the clip earlier"
                        className="inline-flex size-8 items-center justify-center rounded-full border border-line text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40"
                      >
                        <ArrowUp className="size-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(1)}
                        disabled={chosen >= pieces.length - 1}
                        aria-label="Move the clip later" title="Move the clip later"
                        className="inline-flex size-8 items-center justify-center rounded-full border border-line text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40"
                      >
                        <ArrowDown className="size-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={split}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
                      >
                        <Scissors className="size-3.5" aria-hidden /> Split here
                      </button>
                      <button type="button" onClick={duplicateClip} className="inline-flex h-8 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-semibold text-dim hover:text-ink" title="Duplicate selected clip">
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => drop(chosen)}
                        disabled={pieces.length < 2}
                        aria-label="Take this clip off" title="Take this clip off"
                        className="ms-auto inline-flex size-8 items-center justify-center rounded-full border border-line text-[var(--bad)] transition-colors duration-150 disabled:opacity-40"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <span className="flex items-baseline justify-between text-[11.5px] font-semibold text-dim">
                        <span>Trim</span>
                        <span className="tabular-nums">
                          {active.start.toFixed(1)}s – {active.end.toFixed(1)}s
                        </span>
                      </span>
                      <label className="flex items-center gap-2">
                        <span className="w-8 flex-none text-[10.5px] text-dim">From</span>
                        <input
                          type="range"
                          min={0}
                          max={active.span}
                          step={0.05}
                          value={active.start}
                          onChange={(event) =>
                            retime({
                              start: Math.min(
                                Number(event.target.value),
                                active.end - MIN_PIECE,
                              ),
                            })
                          }
                          aria-label="Trim from" title="Trim from"
                          className="h-4 min-w-0 flex-1 accent-[var(--accent)]"
                        />
                      </label>
                      <label className="flex items-center gap-2">
                        <span className="w-8 flex-none text-[10.5px] text-dim">To</span>
                        <input
                          type="range"
                          min={0}
                          max={active.span}
                          step={0.05}
                          value={active.end}
                          onChange={(event) =>
                            retime({
                              end: Math.max(
                                Number(event.target.value),
                                active.start + MIN_PIECE,
                              ),
                            })
                          }
                          aria-label="Trim to" title="Trim to"
                          className="h-4 min-w-0 flex-1 accent-[var(--accent)]"
                        />
                      </label>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11.5px] font-semibold text-dim">Speed</p>
                      <div className="flex flex-wrap gap-1.5">
                        {SPEEDS.map((speed) => (
                          <button
                            key={speed}
                            type="button"
                            onClick={() => retime({ speed })}
                            aria-pressed={active.speed === speed}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
                              active.speed === speed
                                ? "border-accent bg-accent text-on-accent"
                                : "border-line bg-card text-dim hover:text-ink",
                            )}
                          >
                            {speed}×
                          </button>
                        ))}
                      </div>
                      <label className="mt-2 flex items-center justify-between gap-2 text-[11px] text-dim">
                        <span>Custom speed</span>
                        <input type="number" min={0.25} max={4} step={0.05} value={active.speed} onChange={(event) => { const speed = Math.max(0.25, Math.min(4, Number(event.target.value) || 1)); retime({ speed }); }} className="w-20 rounded border border-line bg-card px-2 py-1 text-ink" aria-label="Custom playback speed" />
                      </label>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
                        <span>Speed ramp</span>
                        <button type="button" className="rounded border border-line px-2 py-1 hover:text-ink" onClick={() => applySpeedRamp("slow-fast")} disabled={Boolean(active.freeze || active.reverse)}>Slow → fast</button>
                        <button type="button" className="rounded border border-line px-2 py-1 hover:text-ink" onClick={() => applySpeedRamp("fast-slow")} disabled={Boolean(active.freeze || active.reverse)}>Fast → slow</button>
                        <button type="button" className="rounded border border-line px-2 py-1 hover:text-ink" onClick={() => applySpeedRamp("slow-fast-slow")} disabled={Boolean(active.freeze || active.reverse)}>Slow → fast → slow</button>
                      </div>
                      <button type="button" className={cn("mt-2 inline-flex min-h-[30px] items-center rounded-full border px-3 text-[11px] font-semibold", active.reverse ? "border-accent bg-accent text-on-accent" : "border-line text-dim hover:text-ink")} onClick={() => { stop(); retime({ reverse: !active.reverse }); }} aria-pressed={active.reverse ?? false}>
                        {active.reverse ? "Reverse on" : "Reverse video"}
                      </button>
                      {active.reverse && <p className="mt-1 text-[10px] text-dim">Reverse preview steps decoded frames; source audio is muted for timing parity.</p>}
                      <button type="button" className="mt-2 inline-flex min-h-[30px] items-center rounded-full border border-line px-3 text-[11px] font-semibold text-dim hover:text-ink" onClick={extractAudioFromActive} disabled={pendingImports > 0} aria-label="Extract audio from selected clip">
                        Extract clip audio
                      </button>
                      <button type="button" className="mt-2 inline-flex min-h-[30px] items-center rounded-full border border-line px-3 text-[11px] font-semibold text-dim hover:text-ink" onClick={freezeFrame} disabled={Boolean(active.freeze)} aria-label="Freeze selected clip at playhead">
                        {active.freeze ? "Frozen frame" : "Freeze frame here"}
                      </button>
                    </div>

                    <div className="space-y-2 border-t border-line pt-2">
                      <p className="text-[11.5px] font-semibold text-dim">Canvas transform</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim"><span>Tone</span>{(["highlights", "shadows", "gamma", "sharpness", "glow"] as const).map(effect => <button key={effect} type="button" className={cn("rounded border px-1.5 py-0.5 capitalize", active.effect === effect ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => retime({ effect: active.effect === effect ? "none" : effect })}>{effect}</button>)}</div>
                      <div className="flex flex-wrap gap-1 text-[10px] text-dim" aria-label="Primary creative effects">{(["pixelation", "mosaic", "noise", "film-grain", "rgb-split", "glitch", "light-leak", "chromatic-aberration"] as const).map(effect => <button key={effect} type="button" className={cn("rounded border px-1.5 py-0.5 capitalize", active.effect === effect ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => retime({ effect: active.effect === effect ? "none" : effect })} aria-pressed={active.effect === effect}>{effect.replaceAll("-", " ")}</button>)}</div>
                      {(["scale", "x", "y", "rotation"] as const).map((field) => {
                        const base = active.transform?.[field] ?? (field === "scale" ? 1 : 0); const value = prepareKeyframes(active.keyframes?.[field] ?? [], base)(atRef.current);
                        const min = field === "scale" ? 0.5 : field === "rotation" ? -180 : -0.5;
                        const max = field === "scale" ? 3 : field === "rotation" ? 180 : 0.5;
                        const step = field === "scale" ? 0.05 : field === "rotation" ? 1 : 0.01;
                        return <label key={field} className="flex items-center gap-2 text-[11px] text-dim"><span className="w-14 capitalize">{field}</span><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => transformActive({ [field]: Number(event.target.value) })} className="h-4 min-w-0 flex-1 accent-[var(--accent)]" /><output className="w-10 text-right tabular-nums">{field === "scale" ? `${value.toFixed(2)}×` : field === "rotation" ? `${Math.round(value)}°` : value.toFixed(2)}</output></label>;
                      })}
                      <label className="flex items-center gap-2 text-[11px] text-dim"><span className="w-14">opacity</span><input type="range" min={0} max={1} step={0.01} value={prepareKeyframes(active.keyframes?.opacity ?? [], active.opacity ?? 1)(atRef.current)} onChange={(event) => setActiveOpacity(Number(event.target.value))} className="h-4 min-w-0 flex-1 accent-[var(--accent)]" /><output className="w-10 text-right tabular-nums">{Math.round(prepareKeyframes(active.keyframes?.opacity ?? [], active.opacity ?? 1)(atRef.current) * 100)}%</output></label>
                      <label className="flex items-center gap-2 text-[11px] text-dim"><span className="w-14">fit</span><select className="w-32 rounded border border-line bg-card p-1" value={active.fit ?? "cover"} onChange={event => retime({ fit: event.target.value as Piece["fit"] })} aria-label="Canvas fit mode"><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-dim"><label className="flex items-center gap-2"><span>effect</span><select className="w-32 rounded border border-line bg-card p-1" value={active.effect ?? "none"} onChange={event => retime({ effect: event.target.value as Piece["effect"] })}><option value="none">None</option><option value="brighten">Brighten</option><option value="contrast">Contrast</option><option value="grayscale">Grayscale</option><option value="sepia">Sepia</option><option value="saturate">Saturate</option><option value="blur">Gaussian blur</option><option value="sharpen">Sharpen</option><option value="exposure">Exposure</option><option value="temperature">Temperature</option><option value="hue">Hue</option><option value="fade">Fade</option><option value="zoom">Zoom</option><option value="mirror">Mirror</option></select></label><button type="button" className="text-[10.5px] text-accent underline" onClick={() => retime({ effect: "none", effectAmount: 1, effectKeyframes: undefined, effectStack: undefined, adjustments: undefined, adjustmentKeyframes: undefined })} aria-label="Reset clip effect">Reset effect</button></div>
                      <div className="flex items-center gap-2 text-[10.5px] text-dim"><span>Effect intensity</span><input type="range" min={0} max={1} step={0.01} value={prepareKeyframes(active.effectKeyframes ?? [], active.effectAmount ?? 1)(atRef.current)} onChange={event => setActiveEffectAmount(Number(event.target.value))} className="h-4 min-w-0 flex-1 accent-[var(--accent)]" aria-label="Clip effect intensity" /><button type="button" className={cn("rounded border px-1.5 py-0.5", (active.effectKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={togglePieceEffectKeyframe} aria-label={`${(active.effectKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} clip effect keyframe`}>Key</button>{(() => { const frame = (active.effectKeyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setPieceEffectKeyframeInterpolation(event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1.5 py-0.5 text-ink" aria-label="Clip effect keyframe interpolation"><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>
                      {active.effect && active.effect !== "none" ? <div className="flex flex-wrap items-center gap-1 text-[10px] text-dim"><button type="button" className="rounded border border-line px-1.5 py-0.5 hover:text-ink" onClick={() => retime({ effectStack: [...(active.effectStack ?? []), { effect: active.effect!, amount: active.effectAmount ?? 1 }] })}>Add effect to stack</button>{(active.effectStack ?? []).map((item, index) => <span key={`${item.effect}-${index}`} className="inline-flex flex-wrap items-center gap-1 rounded border border-line px-1.5 py-0.5"><button type="button" className={item.enabled === false ? "text-dim line-through" : "text-ink"} onClick={() => retime({ effectStack: (active.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, enabled: layer.enabled === false } : layer) })} aria-label={`${item.enabled === false ? "Enable" : "Disable"} stacked ${item.effect} effect`}>{item.effect}</button><input type="range" min={0} max={1} step={0.01} value={item.amount} onChange={event => retime({ effectStack: (active.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, amount: Number(event.target.value) } : layer) })} aria-label={`${item.effect} stack intensity`} className="w-16 accent-[var(--accent)]" /><input type="range" min={0} max={Math.max(0, (item.end ?? 1) - 0.01)} step={0.01} value={item.start ?? 0} onChange={event => retime({ effectStack: (active.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, start: Math.min(Number(event.target.value), (layer.end ?? 1) - 0.01) } : layer) })} aria-label={`${item.effect} stack start`} className="w-12 accent-[var(--accent)]" /><input type="range" min={Math.min(1, (item.start ?? 0) + 0.01)} max={1} step={0.01} value={item.end ?? 1} onChange={event => retime({ effectStack: (active.effectStack ?? []).map((layer, spot) => spot === index ? { ...layer, end: Math.max(Number(event.target.value), (layer.start ?? 0) + 0.01) } : layer) })} aria-label={`${item.effect} stack end`} className="w-12 accent-[var(--accent)]" /><button type="button" aria-label={`Remove stacked ${item.effect} effect`} onClick={() => retime({ effectStack: (active.effectStack ?? []).filter((_, spot) => spot !== index) })}>×</button></span>)}</div> : null}
                      <div className="grid grid-cols-2 gap-1 text-[10px] text-dim" aria-label="Clip color correction controls">{COLOR_ADJUSTMENT_FIELDS.map(field => { const bounds = colorAdjustmentBounds(field); const frame = (active.adjustmentKeyframes?.[field] ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return <label key={field} className="flex items-center gap-1 capitalize">{field}<input type="range" min={bounds.min} max={bounds.max} step={bounds.step} value={prepareKeyframes(active.adjustmentKeyframes?.[field] ?? [], active.adjustments?.[field] ?? 0)(atRef.current)} onChange={event => setPieceAdjustmentAtTime(field, Number(event.target.value))} className="min-w-0 flex-1 accent-[var(--accent)]" aria-label={`${field} adjustment`} /><button type="button" className="rounded border border-line px-1 text-[9px]" onClick={() => togglePieceAdjustmentKeyframe(field)} aria-label={`${field} adjustment keyframe`}>Key</button>{frame ? <select value={frame.interpolation} onChange={event => setPieceAdjustmentKeyframeInterpolation(field, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 text-ink" aria-label={`${field} adjustment keyframe interpolation`}><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null}</label>; })}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim"><span>Keyframe at {clock(atRef.current)}</span>{(["x", "y", "scale", "rotation", "opacity"] as const).map(field => <button key={field} type="button" className={cn("rounded border px-1.5 py-0.5", (active.keyframes?.[field] ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "border-accent bg-accent/10 text-accent" : "border-line hover:text-ink")} onClick={() => togglePieceKeyframe(field)} aria-label={`${(active.keyframes?.[field] ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} ${field} keyframe`}>{field}</button>)}{(["x", "y", "scale", "rotation", "opacity"] as const).map(field => { const frame = (active.keyframes?.[field] ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select key={`${field}-interpolation`} value={frame.interpolation} onChange={event => setPieceKeyframeInterpolation(field, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label={`${field} keyframe interpolation`}><option value="linear">{field}: linear</option><option value="ease-in">{field}: ease in</option><option value="ease-out">{field}: ease out</option><option value="ease-in-out">{field}: ease in/out</option><option value="hold">{field}: hold</option></select> : null; })}</div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-dim">
                        <label className="flex items-center gap-1"><input type="checkbox" checked={active.transform?.flipX ?? false} onChange={(event) => transformActive({ flipX: event.target.checked })} />Flip horizontal</label>
                        <label className="flex items-center gap-1"><input type="checkbox" checked={active.transform?.flipY ?? false} onChange={(event) => transformActive({ flipY: event.target.checked })} />Flip vertical</label>
                        <button type="button" className="text-accent underline" onClick={() => retime({ transform: undefined })}>Reset</button>
                      </div>
                      <div className="space-y-1.5 border-t border-line pt-2">
                        <div className="flex items-center justify-between text-[11px] text-dim"><span>Source crop</span><button type="button" className="text-accent underline" onClick={() => retime({ crop: undefined })}>Reset crop</button></div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(["x", "y", "width", "height"] as const).map(field => { const value = normalizeCrop(active.crop)[field]; return <label key={field} className="flex items-center justify-between gap-1 text-[10.5px] text-dim"><span>{field}</span><input type="number" min={0.001} max={1} step={0.01} value={value} onChange={event => { const raw = Number(event.target.value); if (Number.isFinite(raw)) cropActive({ [field]: raw }); }} className="w-16 rounded border border-line bg-card px-1.5 py-1 text-ink" aria-label={`Crop ${field}`} /></label>; })}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => retime({ muted: !active.muted })}
                      aria-pressed={active.muted}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
                    >
                      {active.muted ? (
                        <VolumeX className="size-3.5" aria-hidden />
                      ) : (
                        <Volume2 className="size-3.5" aria-hidden />
                      )}
                      {active.muted ? "Muted" : "Sound on"}
                    </button>
                  </>
                ) : (
                  <p className="text-[12px] text-dim">No clip in hand.</p>
                )}
              </div>
            ) : null}

            {toolPanel === "words" ? (
              <div className="space-y-2.5 rounded-[12px] border border-line bg-card p-3" onDragOver={event => { if (Array.from(event.dataTransfer.items).some(item => item.kind === "file" && item.type.startsWith("audio/"))) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }} onDrop={event => { const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith("audio/")); if (!files.length) return; event.preventDefault(); for (const file of files) addLayer(file, "music"); }} aria-label="Audio media drop zone">
                <div className="flex flex-wrap gap-2 text-xs text-accent">
                  <button type="button" onClick={addCaption} disabled={!total}>Add caption</button>
                  <label className="cursor-pointer underline">Import SRT/VTT<input type="file" accept=".srt,.vtt,text/plain,text/vtt" className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) void importCaptions(file); event.target.value = ""; }} /></label>
                  {words.some(word => word.start !== undefined) && <><button type="button" onClick={() => downloadCaptions("srt")}>Export SRT</button><button type="button" onClick={() => downloadCaptions("vtt")}>Export VTT</button></>}
                </div>
                {overlappingCaptions ? <p role="status" className="rounded border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[11px] text-amber-700">{overlappingCaptions} caption overlap{overlappingCaptions === 1 ? "" : "s"} detected; adjust timing or merge adjacent captions.</p> : null}
                {words.length ? (
                  words.map((word, index) => (
                    <div key={word.id} className="space-y-2 border-b border-line pb-2.5 last:border-0 last:pb-0">
                      <div className="flex items-center gap-2">
                        <textarea
                          ref={element => { if (element) wordEditorRefs.current.set(word.id, element); else wordEditorRefs.current.delete(word.id); }}
                          value={word.text}
                          onChange={(event) => {
                            const text = event.target.value;
                            setWords((current) =>
                              current.map((one, spot) =>
                                spot === index ? { ...one, text } : one,
                              ),
                            );
                          }}
                          maxLength={1000}
                          placeholder="Words on the clip"
                          className="min-w-0 flex-1 rounded-control border border-line bg-card px-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-9 py-1.5 text-[12.5px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setWords((current) =>
                              current.filter((_, spot) => spot !== index),
                            )
                          }
                          aria-label="Take these words off" title="Take these words off"
                          className="inline-flex size-8 flex-none items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                        <button type="button" disabled={index === 0} onClick={() => moveWord(index, -1)} className="text-[11px] text-dim disabled:opacity-40" aria-label="Move caption up">↑</button>
                        <button type="button" disabled={index === words.length - 1} onClick={() => moveWord(index, 1)} className="text-[11px] text-dim disabled:opacity-40" aria-label="Move caption down">↓</button>
                        <button type="button" onClick={() => duplicateWord(index)} className="text-[11px] text-accent underline">Duplicate</button>
                      </div>
                      {word.start !== undefined && word.end !== undefined && <div className="flex gap-2 text-[11px] text-dim">
                        <label>Start (s)<input type="number" min={0} max={word.end - 0.01} step={0.1} value={word.start} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value)) setWords(current => current.map(one => one.id === word.id ? { ...one, start: Math.max(0, Math.min(value, word.end! - 0.01)) } : one)); }} className="ml-1 w-16 border border-line bg-card p-1 text-ink" /></label>
                        <label>End (s)<input type="number" min={word.start + 0.01} step={0.1} value={word.end} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value)) setWords(current => current.map(one => one.id === word.id ? { ...one, end: Math.max(word.start! + 0.01, value) } : one)); }} className="ml-1 w-16 border border-line bg-card p-1 text-ink" /></label>
                      </div>}
                      {word.start !== undefined && word.end !== undefined && words[index + 1]?.start !== undefined && words[index + 1]?.end !== undefined ? <button type="button" onClick={() => mergeCaption(index)} className="text-[11px] text-accent underline">Merge with next caption</button> : null}
                      <label className="text-[11px] text-dim">Opacity <input type="number" min={0} max={1} step={0.05} value={word.opacity ?? 1} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value)) setWords(current => current.map(one => one.id === word.id ? { ...one, opacity: Math.max(0, Math.min(1, value)) } : one)); }} className="ml-1 w-16 border border-line bg-card p-1 text-ink" /></label>
                      <label className="text-[11px] text-dim">Rotation <input type="number" min={-360} max={360} step={1} value={word.rotation ?? 0} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value)) setWords(current => current.map(one => one.id === word.id ? { ...one, rotation: Math.max(-360, Math.min(360, value)) } : one)); }} className="ml-1 w-16 border border-line bg-card p-1 text-ink" /></label>
                      <label className="flex items-center gap-1 text-[11px] text-dim">Font <select value={word.font ?? "Manrope"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, font: event.target.value } : one))} className="rounded border border-line bg-card px-1.5 py-1 text-ink"><option>Manrope</option><option>Arial</option><option>Georgia</option><option>Courier New</option><option>Verdana</option></select></label>
                      <label className="flex items-center gap-1 text-[11px] text-dim">Animation <select value={word.animation ?? "none"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, animation: event.target.value as Words["animation"] } : one))} className="rounded border border-line bg-card px-1.5 py-1 text-ink"><option value="none">None</option><option value="fade">Fade</option><option value="slide">Slide</option><option value="zoom">Zoom</option><option value="typewriter">Typewriter</option><option value="bounce">Bounce</option><option value="reveal">Reveal</option></select></label>
                      <div className="flex items-center gap-1.5 text-[11px] text-dim">
                        <label className="flex items-center gap-1">Weight <select value={word.fontWeight ?? 700} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, fontWeight: Number(event.target.value) as 400 | 500 | 600 | 700 | 800 } : one))} className="rounded border border-line bg-card px-1.5 py-1 text-ink"><option value={400}>Regular</option><option value={500}>Medium</option><option value={600}>Semibold</option><option value={700}>Bold</option><option value={800}>Extra bold</option></select></label>
                        <button type="button" aria-pressed={Boolean(word.italic)} onClick={() => setWords(current => current.map(one => one.id === word.id ? { ...one, italic: !one.italic } : one))} className={cn("rounded border px-2 py-1 font-serif italic", word.italic ? "border-accent bg-accent/10 text-accent" : "border-line text-dim")}>I</button>
                        <button type="button" aria-pressed={Boolean(word.underline)} onClick={() => setWords(current => current.map(one => one.id === word.id ? { ...one, underline: !one.underline } : one))} className={cn("rounded border px-2 py-1 underline", word.underline ? "border-accent bg-accent/10 text-accent" : "border-line text-dim")}>U</button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-dim">
                        <label className="flex items-center gap-1">Align <select value={word.align ?? "center"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, align: event.target.value as "left" | "center" | "right" } : one))} className="rounded border border-line bg-card px-1.5 py-1 text-ink"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
                        <label className="flex items-center gap-1">Stroke <input type="color" value={word.strokeColor ?? "#000000"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, strokeColor: event.target.value, strokeWidth: 2 } : one))} className="h-6 w-7 rounded border border-line bg-card" /></label>
                        <label className="flex items-center gap-1">Width <input type="number" min={0} max={12} step={1} value={word.strokeWidth ?? 0} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, strokeWidth: Math.max(0, Math.min(12, event.currentTarget.valueAsNumber || 0)) } : one))} className="w-12 rounded border border-line bg-card p-1 text-ink" /></label>
                        <label className="flex items-center gap-1">BG <input type="color" value={word.background ?? "#000000"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, background: event.target.value } : one))} className="h-6 w-7 rounded border border-line bg-card" /></label>
                        {word.background ? <button type="button" onClick={() => setWords(current => current.map(one => one.id === word.id ? { ...one, background: undefined } : one))} className="underline">Clear BG</button> : null}
                        <label className="flex items-center gap-1">Letter <input type="number" min={-8} max={24} step={1} value={word.letterSpacing ?? 0} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, letterSpacing: Math.max(-8, Math.min(24, event.currentTarget.valueAsNumber || 0)) } : one))} className="w-12 rounded border border-line bg-card p-1 text-ink" /></label>
                        <label className="flex items-center gap-1">Line <input type="number" min={0.8} max={3} step={0.1} value={word.lineSpacing ?? 1.2} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, lineSpacing: Math.max(0.8, Math.min(3, event.currentTarget.valueAsNumber || 1.2)) } : one))} className="w-12 rounded border border-line bg-card p-1 text-ink" /></label>
                        <label className="flex items-center gap-1">Shadow <input type="color" value={word.shadowColor ?? "#000000"} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, shadowColor: event.target.value } : one))} className="h-6 w-7 rounded border border-line bg-card" /></label>
                        <label className="flex items-center gap-1">Blur <input type="number" min={0} max={48} step={1} value={word.shadowBlur ?? 14} onChange={event => setWords(current => current.map(one => one.id === word.id ? { ...one, shadowBlur: Math.max(0, Math.min(48, event.currentTarget.valueAsNumber || 0)) } : one))} className="w-12 rounded border border-line bg-card p-1 text-ink" /></label>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] text-dim">Presets</span>
                        {[{ label: "Minimal", style: { font: "Manrope", size: 48, fontWeight: 500 as const, color: "#ffffff", background: undefined, strokeColor: undefined, strokeWidth: 0 } }, { label: "Cinematic", style: { font: "Georgia", size: 64, fontWeight: 700 as const, color: "#fff7ed", italic: true, shadowColor: "#000000", shadowBlur: 18 } }, { label: "Subtitle", style: { font: "Arial", size: 32, fontWeight: 600 as const, color: "#ffffff", background: "#000000", strokeWidth: 0 } }, { label: "Neon", style: { font: "Arial", size: 56, fontWeight: 800 as const, color: "#67e8f9", strokeColor: "#0e7490", strokeWidth: 2, shadowColor: "#22d3ee", shadowBlur: 20 } }, { label: "Lower third", style: { font: "Manrope", size: 30, fontWeight: 700 as const, color: "#ffffff", background: "#111827", shadowColor: "#000000", shadowBlur: 8, align: "left" as const } }, { label: "Social", style: { font: "Manrope", size: 42, fontWeight: 800 as const, color: "#ffffff", background: "#ec4899", strokeWidth: 0, shadowColor: "#000000", shadowBlur: 10 } }, { label: "Bold heading", style: { font: "Manrope", size: 72, fontWeight: 800 as const, color: "#ffffff", strokeColor: "#000000", strokeWidth: 3, shadowColor: "#000000", shadowBlur: 12 } }, { label: "Credits", style: { font: "Georgia", size: 34, fontWeight: 500 as const, color: "#f8fafc", italic: true, align: "center" as const, shadowColor: "#000000", shadowBlur: 14 } }].map(preset => <button key={preset.label} type="button" className="rounded border border-line px-2 py-0.5 text-[10.5px] text-dim hover:text-ink" onClick={() => setWords(current => current.map((one, spot) => spot === index ? { ...one, ...preset.style } : one))}>{preset.label}</button>)}
                        {WORD_SIZES.map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() =>
                              setWords((current) =>
                                current.map((one, spot) =>
                                  spot === index ? { ...one, size } : one,
                                ),
                              )
                            }
                            aria-pressed={word.size === size}
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition-colors duration-150",
                              word.size === size
                                ? "border-accent bg-accent text-on-accent"
                                : "border-line bg-card text-dim hover:text-ink",
                            )}
                          >
                            {size}
                          </button>
                        ))}
                        {WORD_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() =>
                              setWords((current) =>
                                current.map((one, spot) =>
                                  spot === index ? { ...one, color } : one,
                                ),
                              )
                            }
                            aria-label={`Colour ${color}`} title={`Colour ${color}`}
                            style={{ backgroundColor: color }}
                            className={cn(
                              "size-5 rounded-full border",
                              word.color === color ? "border-accent" : "border-line",
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-[12px] text-dim">
                    Words sit over the clip. Drag on the picture to place them.
                  </p>
                )}
                <button
                  type="button"
                  onClick={addWords}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
                >
                  <Plus className="size-3.5" aria-hidden /> Add words
                </button>
                <div className="mt-2 border-t border-line pt-2" aria-label="Emoji library">
                  <p className="mb-1 text-[11px] font-semibold text-dim">Emoji</p>
                  <div className="flex flex-wrap gap-1">{EMOJI_LIBRARY.map(emoji => <button key={emoji} type="button" onClick={() => addEmoji(emoji)} className="grid size-8 place-items-center rounded border border-line text-lg hover:border-accent" aria-label={`Add emoji ${emoji}`}>{emoji}</button>)}</div>
                </div>
                <div className="mt-2 border-t border-line pt-2" aria-label="Sticker library">
                  <p className="mb-1 text-[11px] font-semibold text-dim">Stickers</p>
                  <div className="flex flex-wrap gap-1">{STICKER_LIBRARY.map(sticker => <button key={sticker.label} type="button" onClick={() => addSticker(sticker.emoji)} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10.5px] hover:border-accent" aria-label={`Add sticker ${sticker.label}`}><span className="text-base">{sticker.emoji}</span>{sticker.label}</button>)}</div>
                </div>
                <div className="mt-2 border-t border-line pt-2" aria-label="Project template library">
                  <p className="mb-1 text-[11px] font-semibold text-dim">Templates</p>
                  <div className="flex flex-wrap gap-1">{TEMPLATE_LIBRARY.map(template => <button key={template.key} type="button" onClick={() => applyTemplate(template)} className="rounded border border-line px-1.5 py-1 text-[10.5px] hover:border-accent" aria-label={`Apply template ${template.label}`}>{template.label}</button>)}</div>
                  <div className="mt-2 space-y-1.5" aria-label="Saved project templates">
                    {savedTemplates.length ? <div className="flex flex-wrap gap-1">{savedTemplates.map(template => <span key={template.id} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-1"><button type="button" onClick={() => applySavedTemplate(template)} className="text-[10.5px] hover:text-accent" aria-label={`Apply saved template ${template.name}`}>{template.name}</button><button type="button" onClick={() => removeSavedTemplate(template.id)} className="text-dim hover:text-bad" aria-label={`Delete saved template ${template.name}`}>×</button></span>)}</div> : <p className="text-[10px] text-dim">Save a reusable style for this browser.</p>}
                    <div className="flex gap-1"><input value={templateName} onChange={event => setTemplateName(event.target.value)} placeholder="Template name" className="min-w-0 flex-1 rounded border border-line bg-card px-2 py-1 text-[10.5px] text-ink" aria-label="New template name" maxLength={48} /><button type="button" onClick={saveCurrentTemplate} className="rounded border border-line px-2 py-1 text-[10.5px] hover:border-accent" aria-label="Save current style as template">Save</button></div>
                  </div>
                </div>
                <div className="mt-2 border-t border-line pt-2" aria-label="Animated elements library">
                  <p className="mb-1 text-[11px] font-semibold text-dim">Animated elements</p>
                  <div className="flex flex-wrap gap-1">{ANIMATED_ELEMENT_LIBRARY.map(element => <button key={element.label} type="button" onClick={() => addAnimatedElement(element)} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10.5px] hover:border-accent" aria-label={`Add animated element ${element.label}`}><span className="text-base">{element.emoji}</span>{element.label}</button>)}</div>
                </div>
              </div>
            ) : null}

            {toolPanel === "looks" ? (
              <div className="rounded-[12px] border border-line bg-card p-3">
                <div className="flex flex-wrap gap-1.5">
                  {LOOKS.map((one) => (
                    <button
                      key={one.key}
                      type="button"
                      onClick={() => setLook(one.key)}
                      aria-pressed={look === one.key}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
                        look === one.key
                          ? "border-accent bg-accent text-on-accent"
                          : "border-line bg-card text-dim hover:text-ink",
                      )}
                    >
                      <span aria-hidden className="inline-block h-5 w-8 rounded border border-white/30 bg-[linear-gradient(135deg,#f472b6_0%,#fbbf24_45%,#38bdf8_100%)] align-middle" style={{ filter: one.css === "none" ? undefined : one.css }} />
                      <span>{one.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {toolPanel === "transitions" ? (
              <div className="space-y-2.5 rounded-[12px] border border-line bg-card p-3">
                <p className="text-[11px] text-dim">Select two overlapping visual clips, choose a transition, or drag a library item onto either side of a compatible clip boundary.</p>
                <div className="flex flex-wrap gap-1.5" aria-label="Transition library">
                  {(["dissolve", "cross-dissolve", "fade", "dip-black", "dip-white", "slide-left", "slide-right", "slide-up", "slide-down", "zoom-in", "zoom-out", "blur", "push", "spin", "wipe", "flash"] as const).map(kind => <button key={kind} type="button" disabled={normalizedSelected.length !== 2} onClick={() => addNormalizedTransition(kind)} className="rounded border border-line px-2 py-1 text-[10.5px] capitalize text-dim hover:border-accent hover:text-ink disabled:opacity-40" aria-label={`Add ${kind} transition`}>{kind.replaceAll("-", " ")}</button>)}
                </div>
                {selectedTransition ? <div className="space-y-2 border-t border-line pt-2 text-[11px] text-dim">
                  <label className="flex items-center justify-between gap-2"><span>Duration (seconds)</span><input type="number" min={0.05} max={Math.max(0.05, selectedTransition.duration * 4)} step={0.05} value={selectedTransition.duration} onChange={event => setNormalizedTransitionDuration(Number(event.target.value))} className="w-20 rounded border border-line bg-card px-2 py-1 text-ink" aria-label="Transition duration" /></label>
                  <p>Active: {selectedTransition.kind.replaceAll("-", " ")} · {selectedTransition.duration.toFixed(2)}s</p>
                  <button type="button" onClick={removeNormalizedTransitions} className="rounded border border-line px-2 py-1 text-[10.5px] text-dim hover:text-ink" aria-label="Remove selected transition">Remove transition</button>
                </div> : null}
              </div>
            ) : null}

            {toolPanel === "sound" ? (
              <div className="space-y-2.5 rounded-[12px] border border-line bg-card p-3">
                <label className="flex items-center gap-2 border-b border-line pb-2 text-[11.5px] text-dim">
                  <span className="w-20 font-semibold">Master volume</span>
                  <input type="range" min={0} max={1} step={0.05} value={masterGain} onChange={(event) => { stop(); setMasterGain(Number(event.target.value)); }} className="h-4 min-w-0 flex-1 accent-[var(--accent)]" aria-label="Master volume" />
                  <output className="w-8 text-right tabular-nums">{Math.round(masterGain * 100)}%</output>
                </label>
                {activeAudioPeak > 1 ? <p role="status" className="rounded border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[11px] text-amber-700">Potential clipping at playhead ({Math.round(activeAudioPeak * 100)}% summed gain). Lower a track or master volume.</p> : null}
                <div className="space-y-1" aria-label="Audio level meter">
                  <div className="flex items-center justify-between text-[11px] text-dim"><span>Playhead level</span><output>{Math.round(activeAudioPeak * 100)}%</output></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className={cn("h-full rounded-full transition-[width]", activeAudioPeak > 1 ? "bg-[var(--bad)]" : "bg-accent")} style={{ width: `${Math.min(1, activeAudioPeak) * 100}%` }} /></div>
                </div>
                <div className="space-y-1 border-b border-line pb-2" aria-label="Original clip audio">
                  <p className="text-[11px] font-semibold text-dim">Original clip audio</p>
                  {pieces.map(piece => <div key={piece.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[11px] text-dim">{piece.file.name}</span>
                      <input type="range" min={0} max={1} step={0.05} value={piece.gain ?? 1} onChange={event => { if (primaryPieceLocked(piece.id)) { setError("Unlock the primary video track before changing audio."); return; } stop(); const gain = Number(event.target.value); setPieces(current => current.map(one => one.id === piece.id ? { ...one, gain } : one)); }} aria-label={`Level for original clip ${piece.file.name}`} className="h-4 w-24 accent-[var(--accent)]" />
                      <output className="w-8 text-right text-[10px] tabular-nums text-dim">{Math.round((piece.gain ?? 1) * 100)}%</output>
                    </div>
                    <label className="block text-[10px] text-dim">Pan {Math.round((piece.pan ?? 0) * 100)}%
                      <input type="range" min={-1} max={1} step={0.05} value={piece.pan ?? 0} onChange={event => { if (primaryPieceLocked(piece.id)) { setError("Unlock the primary video track before changing audio."); return; } stop(); const pan = Math.max(-1, Math.min(1, Number(event.target.value))); setPieces(current => current.map(one => one.id === piece.id ? { ...one, pan } : one)); }} aria-label={`Pan for original clip ${piece.file.name}`} className="block w-full accent-[var(--accent)]" />
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-dim">
                      {(["fadeIn", "fadeOut"] as const).map(key => <label key={key}>{key === "fadeIn" ? "Fade in" : "Fade out"}
                        <input type="number" min={0} max={pieceRun(piece)} step={0.1} value={piece[key] ?? 0} onChange={event => { if (primaryPieceLocked(piece.id)) { setError("Unlock the primary video track before changing audio."); return; } stop(); const value = Math.max(0, Math.min(pieceRun(piece), Number(event.target.value) || 0)); setPieces(current => current.map(one => one.id === piece.id ? { ...one, [key]: value } : one)); }} aria-label={`${key === "fadeIn" ? "Fade in" : "Fade out"} for original clip ${piece.file.name}`} className="w-full rounded border border-line bg-card px-1.5 py-0.5 text-ink" />
                      </label>)}
                    </div>
                  </div>)}
                </div>
                <label className="flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink">
                  <Music2 className="size-3.5" aria-hidden />
                  {music.length ? "Add another track" : "Sound behind it"}
                    <input
                    type="file"
                    accept="audio/*"
                    multiple
                    className="sr-only"
                    onChange={(event) => {
                      for (const file of Array.from(event.target.files ?? [])) addLayer(file, "music");
                      event.target.value = "";
                    }}
                  />
                </label>
                {music.map((layer) => (
                  <div key={layer.id} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-dim">
                      {layer.file.name}
                    </span>
                    {(() => {
                      const peak = cachedWaveformPeakAt(layer.file, at - layer.at, 160);
                      return peak == null ? null : <output className="w-9 text-right text-[10px] tabular-nums text-dim" aria-label={`Waveform peak for ${layer.file.name}`}>{Math.round(peak * 100)}%</output>;
                    })()}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={prepareKeyframes(layer.keyframes ?? [], layer.gain)(atRef.current)}
                      onChange={(event) => setLayerGainAtTime(layer.id, Number(event.target.value))}
                      aria-label={`Level for ${layer.file.name}`}
                      title={`Level for ${layer.file.name}`}
                      className="h-4 w-[84px] accent-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMusic((current) =>
                          current.filter((one) => one.id !== layer.id),
                        )
                      }
                      aria-label="Take this track off" title="Take this track off"
                      className="inline-flex size-7 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>
                  <label className="block text-[11px] text-dim">Pan {Math.round(prepareKeyframes(layer.panKeyframes ?? [], layer.pan ?? 0)(atRef.current) * 100)}%
                    <input type="range" min={-1} max={1} step={0.05} value={prepareKeyframes(layer.panKeyframes ?? [], layer.pan ?? 0)(atRef.current)} aria-label={`Pan for ${layer.file.name}`} onChange={event => { const pan = Number(event.target.value); stop(); setLayerPanAtTime(layer.id, pan); }} className="block w-full accent-[var(--accent)]" />
                  </label>
                  <label className="block text-[11px] text-dim">
                    Start at {clock(layer.at)}
                    <input type="range" min={0} max={Math.max(0, total)} step={0.1} value={Math.min(layer.at, total)}
                      aria-label={`Start time for ${layer.file.name}`}
                      onChange={(event) => { const at = Number(event.target.value); stop(); setMusic(current => current.map(one => one.id === layer.id ? moveAudioLayer(one, at) : one)); }}
                      className="block w-full accent-[var(--accent)]" />
                  </label>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-dim">
                    <label>Source trim {clock(layer.sourceStart ?? 0)}
                      <input type="range" min={0} max={Math.max(0, (layer.sourceDuration ?? (layer.sourceStart ?? 0) + layer.seconds) - layer.seconds)} step={0.1} value={Math.min(layer.sourceStart ?? 0, Math.max(0, (layer.sourceDuration ?? (layer.sourceStart ?? 0) + layer.seconds) - layer.seconds))} aria-label={`Source trim start for ${layer.file.name}`} onChange={event => { const next = Number(event.target.value); stop(); setMusic(current => current.map(one => one.id === layer.id ? trimAudioLayer(one, "start", next - (one.sourceStart ?? 0), total, one.sourceDuration) : one)); }} className="block w-full accent-[var(--accent)]" />
                    </label>
                    <label>Length {clock(layer.seconds)}
                      <input type="range" min={0.05} max={Math.max(0.05, Math.min(Math.max(0.05, total - layer.at), Math.max(0.05, (layer.sourceDuration ?? (layer.sourceStart ?? 0) + layer.seconds) - (layer.sourceStart ?? 0))))} step={0.1} value={Math.min(layer.seconds, Math.max(0.05, Math.min(Math.max(0.05, total - layer.at), Math.max(0.05, (layer.sourceDuration ?? (layer.sourceStart ?? 0) + layer.seconds) - (layer.sourceStart ?? 0)))))} aria-label={`Trimmed length for ${layer.file.name}`} onChange={event => { const next = Number(event.target.value); stop(); setMusic(current => current.map(one => one.id === layer.id ? trimAudioLayer(one, "end", next - one.seconds, total, one.sourceDuration) : one)); }} className="block w-full accent-[var(--accent)]" />
                    </label>
                  </div>
                  <AudioWaveform file={layer.file} />
                  <div className="flex gap-2 text-[11px] text-dim">
                    {(["fadeIn", "fadeOut"] as const).map(key => <label key={key} className="min-w-0 flex-1">
                      {key === "fadeIn" ? "Fade in (s)" : "Fade out (s)"}
                      <input type="number" min={0} max={layer.seconds} step={0.1} value={layer[key] ?? 0}
                        aria-label={`${key === "fadeIn" ? "Fade in" : "Fade out"} for ${layer.file.name}`}
                        className="w-full rounded border border-line bg-card px-2 py-1 text-ink"
                        onChange={event => { const value = Math.max(0, Math.min(layer.seconds, Number(event.target.value) || 0)); stop(); setMusic(current => current.map(one => one.id === layer.id ? { ...one, [key]: value } : one)); }} />
                    </label>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => toggleLayerGainKeyframe(layer.id)} className={cn("text-[11px] underline", (layer.keyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "text-accent" : "text-dim")} aria-label={`${(layer.keyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} gain keyframe for ${layer.file.name}`}>Gain keyframe at {clock(atRef.current)}</button>{(() => { const frame = (layer.keyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setLayerGainKeyframeInterpolation(layer.id, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label={`Gain keyframe interpolation for ${layer.file.name}`}><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>
                  <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => toggleLayerPanKeyframe(layer.id)} className={cn("text-[11px] underline", (layer.panKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "text-accent" : "text-dim")} aria-label={`${(layer.panKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} pan keyframe for ${layer.file.name}`}>Pan keyframe at {clock(atRef.current)}</button>{(() => { const frame = (layer.panKeyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setLayerPanKeyframeInterpolation(layer.id, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label={`Pan keyframe interpolation for ${layer.file.name}`}><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>
                  {music.findIndex(one => one.id === layer.id) > 0 ? <button type="button" onClick={() => crossfadeMusic(music.findIndex(one => one.id === layer.id))} className="text-[11px] text-accent underline">Crossfade with previous</button> : null}
                  </div>
                ))}

                <div className="flex items-center gap-2 border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={() => setRecording(true)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
                  >
                    <Mic className="size-3.5" aria-hidden />
                    {voice ? "Record again" : "Voice over"}
                  </button>
                  {voice ? (
                    <>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={prepareKeyframes(voice.keyframes ?? [], voice.gain)(atRef.current)}
                        onChange={(event) => setLayerGainAtTime(voice.id, Number(event.target.value))}
                        aria-label="Voice level" title="Voice level"
                        className="h-4 min-w-0 flex-1 accent-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setVoice(null)}
                        aria-label="Take the voice off" title="Take the voice off"
                        className="inline-flex size-7 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </>
                  ) : null}
                </div>
                {voice && <label className="block text-[11px] text-dim">
                  Voice starts at {clock(voice.at)}
                  <input type="range" min={0} max={Math.max(0, total)} step={0.1} value={Math.min(voice.at, total)}
                    aria-label="Voice start time"
                  onChange={(event) => { const at = Number(event.target.value); stop(); setVoice(current => current ? moveAudioLayer(current, at) : current); }}
                    className="block w-full accent-[var(--accent)]" />
                </label>}
                {voice && <div className="grid grid-cols-2 gap-2 text-[11px] text-dim">
                  <label>Source trim {clock(voice.sourceStart ?? 0)}
                    <input type="range" min={0} max={Math.max(0, (voice.sourceDuration ?? (voice.sourceStart ?? 0) + voice.seconds) - voice.seconds)} step={0.1} value={Math.min(voice.sourceStart ?? 0, Math.max(0, (voice.sourceDuration ?? (voice.sourceStart ?? 0) + voice.seconds) - voice.seconds))} aria-label="Voice source trim start" onChange={event => { const next = Number(event.target.value); stop(); setVoice(current => current ? trimAudioLayer(current, "start", next - (current.sourceStart ?? 0), total, current.sourceDuration) : current); }} className="block w-full accent-[var(--accent)]" />
                  </label>
                  <label>Length {clock(voice.seconds)}
                    <input type="range" min={0.05} max={Math.max(0.05, Math.min(Math.max(0.05, total - voice.at), Math.max(0.05, (voice.sourceDuration ?? (voice.sourceStart ?? 0) + voice.seconds) - (voice.sourceStart ?? 0))))} step={0.1} value={Math.min(voice.seconds, Math.max(0.05, Math.min(Math.max(0.05, total - voice.at), Math.max(0.05, (voice.sourceDuration ?? (voice.sourceStart ?? 0) + voice.seconds) - (voice.sourceStart ?? 0)))))} aria-label="Trimmed voice length" onChange={event => { const next = Number(event.target.value); stop(); setVoice(current => current ? trimAudioLayer(current, "end", next - current.seconds, total, current.sourceDuration) : current); }} className="block w-full accent-[var(--accent)]" />
                  </label>
                </div>}
                {voice && <label className="block text-[11px] text-dim">Voice pan {Math.round(prepareKeyframes(voice.panKeyframes ?? [], voice.pan ?? 0)(atRef.current) * 100)}%
                  <input type="range" min={-1} max={1} step={0.05} value={prepareKeyframes(voice.panKeyframes ?? [], voice.pan ?? 0)(atRef.current)} aria-label="Voice pan" onChange={event => { const pan = Number(event.target.value); stop(); setLayerPanAtTime(voice.id, pan); }} className="block w-full accent-[var(--accent)]" />
                </label>}
                {voice && <div className="flex gap-2 text-[11px] text-dim">
                  {(["fadeIn", "fadeOut"] as const).map(key => <label key={key} className="min-w-0 flex-1">{key === "fadeIn" ? "Fade in (s)" : "Fade out (s)"}<input type="number" min={0} max={voice.seconds} step={0.1} value={voice[key] ?? 0} aria-label={`${key === "fadeIn" ? "Fade in" : "Fade out"} for voiceover`} className="w-full rounded border border-line bg-card px-2 py-1 text-ink" onChange={event => { const value = Math.max(0, Math.min(voice.seconds, Number(event.target.value) || 0)); stop(); setVoice(current => current ? { ...current, [key]: value } : current); }} /></label>)}
                </div>}
                {voice && <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => toggleLayerGainKeyframe(voice.id)} className={cn("text-[11px] underline", (voice.keyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "text-accent" : "text-dim")} aria-label={`${(voice.keyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} voice gain keyframe`}>Gain keyframe at {clock(atRef.current)}</button>{(() => { const frame = (voice.keyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setLayerGainKeyframeInterpolation(voice.id, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label="Voice gain keyframe interpolation"><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>}
                {voice && <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => toggleLayerPanKeyframe(voice.id)} className={cn("text-[11px] underline", (voice.panKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "text-accent" : "text-dim")} aria-label={`${(voice.panKeyframes ?? []).some(frame => Math.abs(frame.time - atRef.current) < 0.001) ? "Remove" : "Add"} voice pan keyframe`}>Pan keyframe at {clock(atRef.current)}</button>{(() => { const frame = (voice.panKeyframes ?? []).find(one => Math.abs(one.time - atRef.current) < 0.001); return frame ? <select value={frame.interpolation} onChange={event => setLayerPanKeyframeInterpolation(voice.id, event.target.value as KeyframeInterpolation)} className="rounded border border-line bg-card px-1 py-0.5 text-ink" aria-label="Voice pan keyframe interpolation"><option value="linear">linear</option><option value="ease-in">ease in</option><option value="ease-out">ease out</option><option value="ease-in-out">ease in/out</option><option value="hold">hold</option></select> : null; })()}</div>}
              </div>
            ) : null}

            {toolPanel === "cover" ? (
              <div className="space-y-2.5 rounded-[12px] border border-line bg-card p-3">
                <p className="text-[12px] leading-[1.45] text-dim">
                  The still the list and the player draw for this clip. The frame
                  under the playhead is the one it takes.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const list = piecesRef.current;
                    const panel = canvas.current;
                    if (!list.length || !panel) return;
                    stop();
                    const element = stageFor(list[pieceAt(list, atRef.current).index]);
                    if (element.seeking || element.readyState < 2) {
                      setError("Wait for the selected frame to load, then try again.");
                      return;
                    }
                    draw();
                    const generation = mediaGeneration.current;
                    setPendingImports(count => count + 1);
                    try {
                      panel.toBlob((blob) => {
                        if (!editorAlive.current) return;
                        setPendingImports(count => Math.max(0, count - 1));
                        if (generation !== mediaGeneration.current) return;
                        if (blob) void setCustomCover(new File([blob], "video-cover.jpg", { type: "image/jpeg" }));
                        else setError("That frame could not be taken.");
                      }, "image/jpeg", 0.9);
                    } catch {
                      setPendingImports(count => Math.max(0, count - 1));
                      setError("That frame could not be taken.");
                    }
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line px-3 text-[11.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
                >
                  <Check className="size-3.5" aria-hidden /> Use this frame
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center rounded border border-line px-2 py-1 text-[10.5px] text-dim hover:text-ink">
                    Upload cover
                    <input type="file" accept="image/*" className="sr-only" onChange={event => { setCustomCover(event.target.files?.[0] ?? null); event.target.value = ""; }} />
                  </label>
                  {cover ? <button type="button" onClick={() => { coverSourceRef.current = null; setCoverSignature(""); setCoverText(""); setCover(null); }} className="text-[10.5px] text-accent underline">Reset cover</button> : null}
                </div>
                {coverPreviewUrl ? <img src={coverPreviewUrl} alt="Current processed cover preview" className="max-h-40 w-full rounded border border-line object-contain bg-black" /> : null}
                {pieces.length ? <div className="space-y-1" aria-label="Cover frame thumbnail strip">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-dim">Choose frame</p>
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {pieces.map((piece, index) => <button key={`cover-frame-${piece.id}`} type="button" onClick={() => { stop(); setChosen(index); seek(runBefore(pieces, index)); }} aria-label={`Choose cover frame from ${piece.file.name}`} className={cn("relative size-14 shrink-0 overflow-hidden rounded border", index === chosen ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent")}>
                      <video src={piece.url} muted playsInline preload="metadata" className="size-full object-cover" aria-hidden />
                      <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 text-[9px] text-white">{clock(runBefore(pieces, index))}</span>
                    </button>)}
                  </div>
                </div> : null}
                {cover ? <p className="text-[11.5px] text-accent">Cover set: {cover.name}</p> : <p className="text-[11px] text-dim">No custom cover; the current composed frame will be offered.</p>}
                {coverIsStale ? <p role="alert" className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700">Timeline or canvas edits made this cover stale. Capture or upload a new cover before publishing.</p> : null}
                <label className="flex items-center justify-between gap-2 text-[11px] text-dim">
                  <span>Cover aspect</span>
                  <select value={coverAspect} onChange={event => void changeCoverAspect(event.target.value as CoverAspect)} aria-label="Cover aspect ratio" className="rounded border border-line bg-card px-2 py-1 text-ink">
                    <option value="source">Source</option>
                    <option value="1:1">1:1 square</option>
                    <option value="16:9">16:9 landscape</option>
                    <option value="9:16">9:16 portrait</option>
                  </select>
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-dim">
                  <span>Cover filter</span>
                  <select value={coverFilter} onChange={event => void changeCoverFilter(event.target.value as CoverFilter)} aria-label="Cover filter" className="rounded border border-line bg-card px-2 py-1 text-ink">
                    <option value="none">None</option>
                    <option value="grayscale">Grayscale</option>
                    <option value="sepia">Sepia</option>
                    <option value="contrast">High contrast</option>
                  </select>
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-dim">
                  <span>Cover text</span>
                  <input value={coverText} maxLength={120} onChange={event => void changeCoverText(event.target.value)} placeholder="Optional title" aria-label="Cover text" className="w-40 rounded border border-line bg-card px-2 py-1 text-ink" />
                </label>
                <div className="space-y-2 border-t border-line pt-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-dim">Export settings</p>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Format</span>
                    <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value as "mp4" | "webm")} className="rounded border border-line bg-card px-2 py-1 text-ink">
                      <option value="mp4">MP4 (deterministic)</option>
                      {recorderType("webm") ? <option value="webm">WebM (browser)</option> : null}
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Quality</span>
                    <select value={exportQuality} onChange={(event) => { const settings = settingsForQuality(event.target.value); if (settings) { setExportVideoBitrate(settings.videoBitrate); setExportAudioBitrate(settings.audioBitrate); } }} className="rounded border border-line bg-card px-2 py-1 text-ink" aria-label="Export quality preset">
                      <option value="draft">Draft · 2 Mbps</option>
                      <option value="standard">Standard · 4 Mbps</option>
                      <option value="high">High · 8 Mbps</option>
                      <option value="master">Master · 16 Mbps</option>
                      <option value="custom">Custom</option>
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>File name</span>
                    <input value={exportName} onChange={(event) => setExportName(event.target.value)} placeholder="xelvic-edit" className="w-36 rounded border border-line bg-card px-2 py-1 text-ink" maxLength={96} />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Output size</span>
                    <select value={exportWidthSelectValue} onChange={(event) => { if (event.target.value !== "custom") setExportWidth(Number(event.target.value)); }} className="rounded border border-line bg-card px-2 py-1 text-ink">
                      {presetExportWidths.map((width) => <option key={width} value={width}>{width} × {Math.max(2, Math.round(width / (shape || 16 / 9) / 2) * 2)}</option>)}
                      <option value="custom">Custom</option>
                    </select>
                    {exportWidthSelectValue === "custom" && <input type="number" min={2} max={7680} step={2} value={exportWidth} onChange={(event) => { const width = Number(event.target.value); if (Number.isInteger(width) && width >= 2 && width <= 7680) setExportWidth(width % 2 ? width - 1 : width); }} aria-label="Custom output width" className="w-20 rounded border border-line bg-card px-2 py-1 text-ink" />}
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Canvas ratio</span>
                    <select value={canvasRatioSelectValue} onChange={(event) => { if (event.target.value === "source") setCanvasRatio(null); else if (event.target.value !== "custom") setCanvasRatio(Number(event.target.value)); }} className="rounded border border-line bg-card px-2 py-1 text-ink" aria-label="Canvas ratio">
                      <option value="source">Source ({sourceShape.toFixed(2)}:1)</option>
                      <option value={String(16 / 9)}>16:9</option>
                      <option value={String(9 / 16)}>9:16</option>
                      <option value="1">1:1</option>
                      <option value={String(4 / 5)}>4:5</option>
                      <option value={String(4 / 3)}>4:3</option>
                      <option value={String(3 / 4)}>3:4</option>
                      <option value={String(21 / 9)}>21:9</option>
                      <option value="custom">Custom</option>
                    </select>
                    <input type="number" min={0.1} max={10} step={0.01} value={canvasRatio ?? sourceShape} onChange={(event) => { const ratio = Number(event.target.value); if (Number.isFinite(ratio) && ratio >= 0.1 && ratio <= 10) setCanvasRatio(ratio); }} className="w-20 rounded border border-line bg-card px-2 py-1 text-ink" aria-label="Custom canvas ratio" />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Canvas background</span>
                    <input type="color" value={background.startsWith("#") ? background : "#000000"} onChange={(event) => setBackground(event.target.value)} className="h-7 w-10 rounded border border-line bg-card" aria-label="Canvas background color" />
                    <button type="button" className={cn("rounded border px-2 py-1 text-[10.5px]", background === "blur-video" ? "border-accent text-accent" : "border-line text-dim hover:text-ink")} onClick={() => setBackground(background === "blur-video" ? "#000000" : "blur-video")} aria-pressed={background === "blur-video"}>Blur video</button>
                    <label className="inline-flex cursor-pointer items-center rounded border border-line px-2 py-1 text-[10.5px] text-dim hover:text-ink">Image<input type="file" accept="image/*" className="sr-only" onChange={event => { void setBackgroundImage(event.target.files?.[0] ?? null); event.target.value = ""; }} /></label>
                    {background.startsWith("data:image/") && <button type="button" className="text-[10.5px] text-accent underline" onClick={() => setBackground("#000000")}>Clear image</button>}
                    <div className="flex gap-1"><button type="button" className="rounded border border-line px-1.5 py-1 text-[10px] text-dim hover:text-ink" onClick={() => setBackground("linear-gradient(135deg,#ff4d8d,#6c63ff)")}>Sunset</button><button type="button" className="rounded border border-line px-1.5 py-1 text-[10px] text-dim hover:text-ink" onClick={() => setBackground("linear-gradient(135deg,#0ea5e9,#14b8a6)")}>Ocean</button></div>
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Frame rate</span>
                    <select value={exportFps} onChange={(event) => setExportFps(Number(event.target.value))} className="rounded border border-line bg-card px-2 py-1 text-ink">
                      {[24, 25, 30, 50, 60].map((fps) => <option key={fps} value={fps}>{fps} fps</option>)}
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Video bitrate</span>
                    <select value={exportVideoBitrate} onChange={(event) => setExportVideoBitrate(Number(event.target.value))} className="rounded border border-line bg-card px-2 py-1 text-ink">
                      {[2_000_000, 4_000_000, 8_000_000, 16_000_000].map((bitrate) => <option key={bitrate} value={bitrate}>{bitrate / 1_000_000} Mbps</option>)}
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11.5px] text-dim">
                    <span>Audio bitrate</span>
                    <select value={exportAudioBitrate} onChange={(event) => setExportAudioBitrate(Number(event.target.value))} className="rounded border border-line bg-card px-2 py-1 text-ink">
                      {[96_000, 128_000, 192_000, 256_000].map((bitrate) => <option key={bitrate} value={bitrate}>{bitrate / 1_000} kbps</option>)}
                    </select>
                  </label>
                  <p className="text-[10.5px] text-dim">Estimated output: {estimatedSize} · {exportSecondsEstimate.toFixed(1)}s</p>
                </div>
              </div>
            ) : null}
          </aside>
          <div className="min-w-0 border-t border-line px-3 pb-3 lg:col-span-3 lg:px-5">
          {normalizedSelected.length > 0 && <div className="flex flex-wrap justify-end gap-1 py-1"><button type="button" className="rounded border border-accent/50 px-2 py-1 text-[11px] text-accent hover:bg-accent/10" onClick={() => rippleDeleteNormalizedSelection("same-track")} aria-label={`Ripple delete ${normalizedSelected.length} selected clips on the same track`}>Ripple same track</button><button type="button" className="rounded border border-accent/50 px-2 py-1 text-[11px] text-accent hover:bg-accent/10" onClick={() => rippleDeleteNormalizedSelection("linked-group")} aria-label={`Ripple delete ${normalizedSelected.length} selected clips and linked group`}>Ripple linked group</button></div>}
          <div className="mb-1 flex justify-end">
            <label className="flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[10px] text-dim" title="Timeline height">
              <span>Timeline</span>
              <select value={timelineHeight} onChange={event => setTimelineHeight(Number(event.target.value) as 260 | 360 | 480)} aria-label="Timeline height" className="bg-transparent text-ink outline-none">
                <option value={260}>Compact</option>
                <option value={360}>Standard</option>
                <option value={480}>Tall</option>
              </select>
            </label>
          </div>
          <div style={{ minHeight: timelineHeight }} className="overflow-auto rounded-md" onDragOver={event => { if (event.dataTransfer.types.includes("application/x-xelvic-piece")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }} onDrop={event => { event.preventDefault(); const pieceId = event.dataTransfer.getData("application/x-xelvic-piece"); if (pieceId) addPieceFromLibrary(pieceId); }}>
          <Timeline pieces={pieces} overlays={overlays} audioLayers={[...music, ...(voice ? [voice] : [])]} normalizedTimeline={normalizedTimeline} markers={markers} onAddMarker={addMarkerAt} onRemoveMarker={removeMarkerAt} inPoint={inPoint} outPoint={outPoint} onSetInPoint={(time) => setRangePoint("in", time)} onSetOutPoint={(time) => setRangePoint("out", time)} onClearRange={() => { setInPoint(undefined); setOutPoint(undefined); }} onTrackRename={(trackId, name) => setTrackNames(current => ({ ...current, [trackId]: name }))} trackCollapsed={trackCollapsed} onTrackCollapse={(trackId, collapsed) => setTrackCollapsed(current => ({ ...current, [trackId]: collapsed }))} onAddTrack={addNormalizedTrack} onTrackDelete={deleteNormalizedTrack} onTrackCloseGaps={closeNormalizedTrackGaps} normalizedSelected={normalizedSelected} onNormalizedSelect={(clipId, additive) => setNormalizedSelected(current => additive ? (current.includes(clipId) ? current.filter(id => id !== clipId) : [...current, clipId]) : [clipId])} onNormalizedDelete={deleteNormalizedSelection} onNormalizedRippleDelete={() => rippleDeleteNormalizedSelection("same-track")} onNormalizedDuplicate={duplicateNormalizedSelection} onNormalizedCopy={copyNormalizedSelection} onNormalizedPaste={pasteNormalizedClipboard} onNormalizedGroup={groupNormalizedSelection} onNormalizedUngroup={ungroupNormalizedSelection} onNormalizedSplit={splitNormalizedSelection} onAddTransition={addNormalizedTransition} onAddTransitionAt={(kind, outgoingId, incomingId) => { setNormalizedSelected([outgoingId, incomingId]); addNormalizedTransition(kind, [outgoingId, incomingId]); }} onTransitionDuration={setNormalizedTransitionDuration} onRemoveTransition={removeNormalizedTransitions} snapping={snapping} onSnappingChange={setSnapping} trackHeights={trackHeights} onTrackHeightChange={(trackId, height) => setTrackHeights(current => ({ ...current, [trackId]: Math.max(24, Math.min(112, height)) }))} onTrackClipMove={moveNormalizedClip} onTrackClipTrim={trimNormalizedClip} onTrackFlags={(trackId, flags) => setTrackFlags(current => ({ ...current, [trackId]: { ...(current[trackId] ?? {}), ...flags } }))} onTrackReorder={(trackId, delta) => setTrackOrder(current => { const ids = current.length ? [...current] : (normalizedProject?.composition.tracks.map(track => track.id) ?? []); const index = ids.indexOf(trackId); const target = index + delta; if (index < 0 || target < 0 || target >= ids.length) return ids; [ids[index], ids[target]] = [ids[target], ids[index]]; return ids; })} selected={chosen} at={at} onSelect={(index) => { setChosen(index); setTool("clips"); }} onSeek={(time) => { stop(); seek(time); }} onTrim={trimOnTimeline} onReorder={reorderOnTimeline} />
          </div>
          </div>
        </fieldset>
      </Modal>
      <SoundRecorder
        open={recording}
        onClose={() => setRecording(false)}
        onReady={(file) => addLayer(file, "voice")}
      />
      {showShortcuts ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowShortcuts(false); }}>
          <section id="studio-shortcuts-dialog" role="dialog" aria-modal="true" aria-labelledby="studio-shortcuts-title" className="w-full max-w-md rounded-xl border border-line bg-card p-4 text-ink shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="studio-shortcuts-title" className="text-sm font-semibold">Keyboard shortcuts</h2>
              <button type="button" onClick={() => setShowShortcuts(false)} aria-label="Close keyboard shortcuts" className="rounded border border-line px-2 py-1 text-xs text-dim hover:text-ink">Close</button>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-5 gap-y-2 text-xs text-dim">
              {[['Space', 'Play / pause'], ['← / →', 'Seek one frame'], ['Home / End', 'Jump to start / end'], ['M', 'Add timeline marker'], ['I / O', 'Set in / out point'], ['Ctrl/Cmd + Z', 'Undo'], ['Ctrl/Cmd + Shift + Z', 'Redo'], ['Ctrl/Cmd + B', 'Split primary clip'], ['Ctrl/Cmd + D', 'Duplicate primary clip'], ['Ctrl/Cmd + C / V', 'Copy / paste selected layers'], ['Shift + arrows', 'Nudge selected layer']].map(([key, description]) => <Fragment key={key}><dt className="font-mono text-ink">{key}</dt><dd>{description}</dd></Fragment>)}
            </dl>
          </section>
        </div>
      ) : null}
    </>
  );
}
