import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crop,
  FlipHorizontal2,
  GripVertical,
  Grid3x3,
  Maximize2,
  Mic,
  MicOff,
  Minimize,
  Minimize2,
  MonitorOff,
  MonitorUp,
  MoreVertical,
  Phone,
  PhoneOff,
  PictureInPicture2,
  Settings2,
  Square,
  SwitchCamera,
  Volume2,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Button";
import { AudioSurface, VideoSurface } from "@/features/media/surfaces";
import { useCall } from "@/hooks/useCall";
import { useToast } from "@/hooks/useToast";
import type { CallQuality } from "./quality";
import { qualityLine } from "./quality";
import { askCallNotices, callNoticesAllowed, callNoticesSupported } from "./notice";
import { errorMessage } from "@/utils/errors";
import { cn } from "@/utils/cn";
import type { CallSeat } from "@/services/calls.service";
import type { UserCard } from "@/types/api";
import {
  callTitle,
  liveLine,
  otherSeats,
  personName,
  ringLine,
  seatIsHere,
  sourceChanged,
  waitingWord,
} from "./model";
import { AddPeople, CallMore } from "./CallSheets";
import { clampSpot, dockEdge, homeSpot, type Spot } from "./minibar";
import { tr } from "@/i18n/live";

const DRAG_SLOP = 6;

/** The most people one call holds — the server's ceiling, mirrored, not set. */
const MOST_ON_A_CALL = 4;

export function CallOverlay() {
  const call = useCall();
  const { toast } = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [layout, setLayout] = useState<"spotlight" | "grid">("grid");
  const [fit, setFit] = useState<"fit" | "fill">("fit");
  const [focus, setFocus] = useState<string | null>(null);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [full, setFull] = useState(false);
  const [notices, setNotices] = useState(() => callNoticesAllowed());
  const [inPicture, setInPicture] = useState(false);
  const [minimized, setMinimized] = useState(false);
  /**
   * Where the small window has been dragged to, or `null` while it is still
   * drawn by its opening rule in the corner.
   *
   * Kept here and not in the engine for the phone's reason
   * (`call_window.dart`): where somebody parked a window is not a fact about
   * the call — it is sent nowhere, it is forgotten when the call ends, and
   * nothing else has an opinion about it.
   */
  const [miniSpot, setMiniSpot] = useState<Spot | null>(null);
  /** The edge the window was pushed into, or `null` while it floats. */
  const [dock, setDock] = useState<"left" | "right" | null>(null);
  /** The window's own size, measured once it is on the page. */
  const [miniSize, setMiniSize] = useState({ width: 0, height: 0 });
  /** The page's own size, so a rotation or a resized window re-places the bar. */
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 0 : window.innerWidth,
    height: typeof window === "undefined" ? 0 : window.innerHeight,
  }));
  const miniRef = useRef<HTMLDivElement>(null);
  /** The raw drag, before it is clamped for drawing — this is what docks. */
  const spotNow = useRef<Spot | null>(null);
  /** A press that is being held, and whether it has become a drag yet. */
  const dragFrom = useRef<{ x: number; y: number; spot: Spot } | null>(null);
  const dragMoved = useRef(false);
  /** A drag ends as a click in some browsers; that click is not a press. */
  const swallow = useRef(false);
  /** The far end's picture shape (height ÷ width), or 0 until the browser says. */
  const shapeSeen = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  /** The one picture on screen, for the corner-of-the-screen window. */
  const pictureRef = useRef<HTMLVideoElement | null>(null);
  const takePicture = useCallback((element: HTMLVideoElement | null) => {
    pictureRef.current = element;
  }, []);

  const live = call.phase === "live";

  // A call's view choices belong to that call. They used to live in this
  // component for as long as the tab did, so a "Fill" somebody chose once kept
  // cropping every call after it — and a shared screen drawn to fill a phone
  // held upright is only its middle, which is the owner's report of 2026-11-06.
  // The next call opens at the default the screen's own comment states.
  useEffect(() => {
    if (call.phase !== "idle" && call.phase !== "over") return;
    setFit("fit");
    setLayout("grid");
    setFocus(null);
    setMoreOpen(false);
    setAdding(false);
    setMinimized(false);
    setMiniSpot(null);
    setDock(null);
    spotNow.current = null;
    shapeSeen.current = 0;
  }, [call.phase]);

  // A drag that was still in the air when the screen went away — a call that
  // ended, a page that was left — must not leave the page with its text
  // unselectable.
  useEffect(() => () => {
    document.body.style.userSelect = "";
  }, []);

  // A bar dragged to a corner is still inside the first screen it met unless
  // the page tells it otherwise: a rotation, a window being narrowed and a
  // keyboard opening all move the edge it was kept clear of.
  useEffect(() => {
    const measure = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);

  // The window's own size, for the clamp. Measured rather than assumed: the
  // bar is a row of things whose widths depend on the call — a video call
  // carries a picture and a camera button that an audio call does not.
  useEffect(() => {
    if (!minimized) return;
    const element = miniRef.current;
    if (!element) return;
    const measure = () => {
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      setMiniSize((seen) =>
        seen.width === width && seen.height === height ? seen : { width, height },
      );
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [minimized, dock]);

  /**
   * The far end's picture changed shape.
   *
   * A camera does not change its own frame mid-call, so a picture that does is
   * the far end switching what it sends — a camera for a screen, or back. A
   * screen is wide and the stage is usually upright, so drawn to fill it shows
   * its middle alone. The picture therefore returns to "fit" — the whole
   * picture, letterboxed — the moment the far end's frame changes shape.
   */
  function remoteShapeChanged(tall: number) {
    const before = shapeSeen.current;
    shapeSeen.current = tall;
    if (sourceChanged(before, tall)) setFit("fit");
  }

  /**
   * A press on the small window, before it has become a drag.
   *
   * The bar is measured at the moment the press lands rather than read back
   * from `miniSpot`: until it has been moved it is placed by CSS, and its
   * rectangle is the only thing that knows where that is.
   */
  function startMiniDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = miniRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    dragFrom.current = {
      x: event.clientX,
      y: event.clientY,
      spot: { left: rect.left, top: rect.top },
    };
    spotNow.current = { left: rect.left, top: rect.top };
    dragMoved.current = false;
    swallow.current = false;
  }

  function moveMiniDrag(event: React.PointerEvent<HTMLDivElement>) {
    const from = dragFrom.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!dragMoved.current) {
      // A few pixels of travel is how a press on the bar's own buttons stays a
      // press: a finger that never moves never becomes a drag.
      if (Math.hypot(dx, dy) < DRAG_SLOP) return;
      dragMoved.current = true;
      swallow.current = true;
      // A drag with a mouse otherwise drags a selection out of the page under
      // it, and a page with its text selected is a page somebody has to click
      // again before it works.
      document.body.style.userSelect = "none";
      // Captured, so the window keeps following the pointer after it leaves
      // its own rectangle — which happens almost immediately.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    // Added to where the press began, not to where it is now: two pointer
    // moves can arrive inside one frame, and a delta added to a stale base
    // makes the window lag behind the finger.
    const spot = { left: from.spot.left + dx, top: from.spot.top + dy };
    spotNow.current = spot;
    setMiniSpot(spot);
  }

  function endMiniDrag(event: React.PointerEvent<HTMLDivElement>) {
    const from = dragFrom.current;
    dragFrom.current = null;
    document.body.style.userSelect = "";
    if (!from || !dragMoved.current) return;
    dragMoved.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    // The raw spot, not the drawn one: drawing is clamped, so a clamped spot
    // could never report a shove into an edge.
    const spot = spotNow.current;
    if (!spot) return;
    const edge = dockEdge(spot, miniSize, viewport);
    if (edge) setDock(edge);
  }

  /**
   * A drag is not a press on whatever it started over.
   *
   * A captured pointer ends its press on the bar rather than on the button it
   * began on, so the button usually never hears about it. This is for the
   * browser that still delivers the click: it is stopped here instead of
   * muting somebody's microphone because their finger slipped.
   */
  function keepDragFromPressing(event: React.MouseEvent<HTMLDivElement>) {
    if (!swallow.current) return;
    swallow.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [live]);

  // The clock is on the tab's own title, so a call that is running can be seen
  // from the tab bar of every other window — the same reason the phone puts it
  // on the lock screen.
  const titleBefore = useRef<string | null>(null);
  useEffect(() => () => {
    if (titleBefore.current !== null) {
      document.title = titleBefore.current;
      titleBefore.current = null;
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Whether the picture is in the corner window is the browser's answer and not
  // this tab's: it can be closed from the window itself, and a label that said
  // "Leave picture in picture" after that would be a button that lies.
  useEffect(() => {
    const onEnter = () => setInPicture(true);
    const onLeave = () => setInPicture(false);
    document.addEventListener("enterpictureinpicture", onEnter);
    document.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      document.removeEventListener("enterpictureinpicture", onEnter);
      document.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, []);

  useEffect(() => {
    if (live) return;
    if (titleBefore.current === null) return;
    document.title = titleBefore.current;
    titleBefore.current = null;
  }, [live]);

  const seats = otherSeats(call.party, call.selfId).filter(seatIsHere);
  const others = seats.length ? seats : otherSeats(call.party, call.selfId);
  const lead = others[0] ?? null;
  const title = live
    ? callTitle(call.party, call.selfId, call.kind)
    : lead
      ? personName(lead)
      : "Calling...";
  const here = others.filter((seat) => seat.state === "joined");
  const line = live
    ? liveLine({
        kind: call.kind,
        here: here.length,
        seconds: call.since === null ? 0 : (now - call.since) / 1000,
      })
    : call.phase === "over"
      ? call.note
      : !lead
        ? "Calling..."
        : ringLine({
            phase: call.phase,
            seat: lead,
            kind: call.kind,
            answered: call.since !== null,
          });

  // The clock, on the tab's own title: a call that is running can be seen from
  // every other window's tab bar, which is the only place a browser has for the
  // phone's lock screen.
  useEffect(() => {
    if (!live) return;
    if (titleBefore.current === null) titleBefore.current = document.title;
    document.title = `${line} · ${title}`;
  }, [live, line, title]);

  if (call.phase === "idle") return null;

  const video = call.kind === "video";
  const selfStream = call.engine.selfStream();

  // A call somebody has put aside to read a message or look something up. The
  // phone has three sizes for a call — a page, a window and a small mark — and
  // this is the window: the picture if there is one, the clock, and the three
  // things somebody might need without coming back (the microphone, the camera
  // and the red button). Tapping it returns to the call.
  //
  // It moves. The phone's window can be dragged anywhere and pushed against an
  // edge, where it folds to a tab; this one follows the same rules through
  // `minibar.ts`, and it is the answer to "minimize karne par use drag aur drop
  // nahi kar pa raha hoon". A drag is read from pointer events on the bar
  // itself, and it only becomes a drag after six pixels of travel — anything
  // less is a press on one of the buttons inside it.
  //
  // The sound is carried by `<audio>` elements here rather than by the picture:
  // the full screen's `<video>` elements are gone while this is up, and a call
  // that went quiet because its screen was out of the way would be a call
  // somebody thinks has dropped. They are drawn beside the window rather than
  // inside it, so folding the window into an edge tab does not take the voice
  // with it.
  if (minimized) {
    const showing = others.find((seat) => seat.user === focus) ?? others[0] ?? null;
    const picture = showing
      ? call.engine.streamFor(showing.user)?.getVideoTracks().length
        ? call.engine.streamFor(showing.user)
        : null
      : null;
    const sound = others.map((seat) => (
      <AudioSurface key={seat.user} stream={call.engine.streamFor(seat.user)} />
    ));

    // Folded against an edge: one tab, at the height it was let go at, and a
    // press brings the window back. A press and not a drag, for the phone's own
    // reason (`call_window.dart`): a browser's and a device's back gesture both
    // own the strip along the edge, and a tab that had to be dragged out of it
    // would fight them for every pull.
    if (dock) {
      const leant = clampSpot(
        miniSpot ?? homeSpot(miniSize, viewport),
        { width: 28, height: 64 },
        viewport,
      );
      return (
        <>
          {sound}
          <button
            type="button"
            onClick={() => setDock(null)}
            aria-label={tr("Back to the call")}
            title={tr("Back to the call")}
            style={{ top: leant.top }}
            className={cn(
              "fixed z-[95] flex h-16 w-7 items-center justify-center bg-[#080b11]/95 text-white/70 shadow-2xl ring-1 ring-white/15 backdrop-blur transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
              dock === "left" ? "left-0 rounded-r-2xl" : "right-0 rounded-l-2xl",
            )}
          >
            {dock === "left" ? (
              <ChevronRight className="size-4" aria-hidden />
            ) : (
              <ChevronLeft className="size-4" aria-hidden />
            )}
          </button>
        </>
      );
    }

    // Drawn where it was dragged to, clamped so it can always be reached. Until
    // it has been moved it keeps its opening rule — the bottom right corner,
    // or the whole width of a phone — in the classes below.
    const placed = miniSpot ? clampSpot(miniSpot, miniSize, viewport) : null;
    return (
      <>
        {sound}
        <div
          ref={miniRef}
          role="group"
          aria-label={tr("Call in progress")}
          onPointerDown={startMiniDrag}
          onPointerMove={moveMiniDrag}
          onPointerUp={endMiniDrag}
          onPointerCancel={endMiniDrag}
          onClickCapture={keepDragFromPressing}
          style={placed ? { left: placed.left, top: placed.top } : undefined}
          className={cn(
            "fixed z-[95] flex max-w-[calc(100vw-1.5rem)] touch-none select-none items-center gap-1.5 rounded-2xl bg-[#080b11]/95 p-2 text-white shadow-2xl ring-1 ring-white/15 backdrop-blur sm:max-w-[440px]",
            placed
              ? "cursor-grab active:cursor-grabbing"
              : "inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto sm:inset-x-auto sm:right-4",
          )}
        >
          <span
            className="grid h-9 w-4 shrink-0 place-items-center text-white/25"
            aria-hidden
            title={tr("Drag to move")}
          >
            <GripVertical className="size-4" />
          </span>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1 text-left transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label={tr("Back to the call")} title={tr("Back to the call")}
          >
            <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10">
              {picture ? (
                <VideoSurface
                  stream={picture}
                  muted
                  mirror={call.remoteMirrored}
                  className="size-full object-cover"
                />
              ) : (
                <Phone className="size-5 text-white/70" aria-hidden />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold">{title}</span>
              <span className="block truncate text-[11px] font-semibold tabular-nums text-white/60">
                {line}
              </span>
            </span>
          </button>
          <MiniButton
            label={call.muted ? "Unmute" : "Mute"}
            onClick={() => call.engine.toggleMute()}
          >
            {call.muted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
          </MiniButton>
          {video ? (
            <MiniButton
              label={call.cameraOn ? "Turn camera off" : "Turn camera on"}
              onClick={() => call.engine.toggleCamera()}
            >
              {call.cameraOn ? <Video className="size-5" aria-hidden /> : <VideoOff className="size-5" aria-hidden />}
            </MiniButton>
          ) : null}
          <MiniButton label="Hang up" tone="red" onClick={() => void call.engine.hangUp()}>
            <PhoneOff className="size-5" aria-hidden />
          </MiniButton>
        </div>
      </>
    );
  }

  // Drawn once the server has said the call is up. Every other phase is the
  // hero below, because a ringing call has nothing to show but a face.
  const staged = live && video;
  const focused = others.find((seat) => seat.user === focus) ?? lead;
  const rail = others.filter((seat) => seat.user !== focused?.user);
  // One picture on screen and no more. In a grid of four there is no single
  // picture to lift into a corner window, and offering to lift one of them
  // would be offering something this screen cannot answer.
  const onePicture = others.length === 1 || layout === "spotlight";
  // Whether a picture is arriving at all — the Mirror pill turns over what the
  // other side is sending, so it is offered once there is something to turn
  // over. The engine publishes as tracks arrive, so this keeps up on its own.
  const arriving = others.some(
    (seat) => (call.engine.streamFor(seat.user)?.getVideoTracks().length ?? 0) > 0,
  );

  // "Add someone" follows the server's own rule rather than inventing one: only
  // the person who placed the call may, and only while there is a seat left
  // under the ceiling. The picker skips everybody already on it, so the same
  // face cannot be offered twice.
  const onCall = (call.party?.members ?? []).filter(seatIsHere);
  const canAdd =
    call.phase === "live" && call.engine.iAmHost && onCall.length < MOST_ON_A_CALL;

  /** The browser's own corner window, for looking at something else meanwhile. */
  function togglePicture() {
    const element = pictureRef.current;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture().catch(() => undefined);
      return;
    }
    if (!element || typeof element.requestPictureInPicture !== "function") return;
    void element.requestPictureInPicture().catch(() => {
      toast({
        title: tr("The picture would not come out of the page."),
        description: tr("This browser refused the corner window."),
        tone: "error",
      });
    });
  }

  function accept() {
    call.engine.pickUp().catch((error: unknown) => {
      toast({
        title: tr("That call could not be answered."),
        description: errorMessage(error),
        tone: "error",
      });
    });
  }

  async function askForNotices() {
    const answer = await askCallNotices();
    setNotices(answer === "granted");
    if (answer === "granted") {
      call.engine.refreshNotice();
      return;
    }
    if (answer === "blocked") {
      toast({
        title: tr("Call notifications are turned off for this site."),
        description: tr("Your browser will not ask again — the switch is in its site settings."),
        tone: "error",
      });
    }
  }

  function bringIn(person: UserCard) {
    setAdding(false);
    void call.engine.bringIn(person.id).catch((error: unknown) => {
      toast({
        title: tr("Could not add them."),
        description: errorMessage(error),
        tone: "error",
      });
    });
  }

  function toggleFull() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void rootRef.current?.requestFullscreen?.().catch(() => undefined);
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-3 sm:p-6" role="presentation">
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={live ? "Call" : "Calling"}
        className={cn(
          "call-stage relative flex w-full flex-col overflow-hidden rounded-[30px] border border-white/10 text-white shadow-[0_40px_120px_-40px_rgb(0_0_0_/_0.85)]",
          staged
            ? "h-[90dvh] max-h-[calc(100dvh-1.5rem)] max-w-[1000px]"
            : "h-[90vh] max-w-[430px]",
        )}
      >
      {staged ? (
        <>
          {/* The picture is the screen. Everything the call needs — who is on
              it, how it is going, and the controls — floats over it on two
              scrims, so there is no band of chrome eating the stage the way a
              row under the picture does. */}
          <div className="absolute inset-0 overflow-hidden">
            {others.length === 0 ? (
              <div className="grid h-full place-items-center">
                <Spinner className="size-7 text-white/60" />
              </div>
            ) : layout === "grid" && others.length > 1 ? (
              <div
                className={cn(
                  "grid h-full w-full auto-rows-fr gap-2 p-2 pb-36",
                  others.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2",
                )}
              >
                {others.map((seat) => (
                  <RemoteTile
                    key={seat.user}
                    seat={seat}
                    stream={call.engine.streamFor(seat.user)}
                    fit={fit}
                    featured
                    mirror={call.remoteMirrored}
                    onShape={remoteShapeChanged}
                    onElement={onePicture ? takePicture : undefined}
                  />
                ))}
              </div>
            ) : (
              <>
                {focused ? (
                  <RemoteTile
                    seat={focused}
                    stream={call.engine.streamFor(focused.user)}
                    fit={fit}
                    featured
                    bare
                    mirror={call.remoteMirrored}
                    onShape={remoteShapeChanged}
                    onElement={takePicture}
                  />
                ) : null}
                {rail.length ? (
                  <div className="absolute left-3 top-1/2 z-10 flex max-h-[calc(100%-9rem)] -translate-y-1/2 flex-col gap-2 overflow-y-auto">
                    {rail.map((seat) => (
                      <button
                        key={seat.user}
                        type="button"
                        onClick={() => setFocus(seat.user)}
                        className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-white/20 opacity-85 shadow-lg transition hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:h-20 sm:w-32"
                        aria-label={`Show ${personName(seat)}`} title={`Show ${personName(seat)}`}
                      >
                        <RemoteTile
                          seat={seat}
                          stream={call.engine.streamFor(seat.user)}
                          fit="fill"
                          mirror={call.remoteMirrored}
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}

            {selfStream && (call.cameraOn || call.sharing) ? (
              <SelfView
                stream={selfStream}
                mirror={!call.sharing && call.mirrored}
                label={call.sharing ? "Your screen" : "You"}
              />
            ) : null}
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 via-black/30 to-transparent px-4 pb-16 pt-3">
            <div className="pointer-events-auto flex items-start justify-between gap-3">
              <div className="min-w-0 pt-0.5">
                <p className="truncate text-[16px] font-bold tracking-[-0.2px] drop-shadow">
                  {title}
                </p>
                <p className="text-[12px] font-semibold tabular-nums text-white/70">
                  {line}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <QualityPill quality={call.quality} />
                <ChromeButton
                  label="More"
                  active={moreOpen}
                  expanded={moreOpen}
                  onClick={() => {
                    setAdding(false);
                    setMoreOpen((open) => !open);
                  }}
                >
                  <MoreVertical className="size-5" aria-hidden />
                </ChromeButton>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
        <div className="flex shrink-0 items-center justify-between px-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <ChromeButton label="Minimize" onClick={() => setMinimized(true)}>
            <ChevronLeft className="size-5 rotate-[-90deg]" aria-hidden />
          </ChromeButton>
          <div className="flex items-center gap-2">
            <ChromeButton
              label="More"
              active={moreOpen}
              expanded={moreOpen}
              onClick={() => {
                setAdding(false);
                setMoreOpen((open) => !open);
              }}
            >
              <MoreVertical className="size-5" aria-hidden />
            </ChromeButton>
            <ChromeButton
              label={full ? "Exit full screen" : "Full screen"}
              onClick={toggleFull}
            >
              {full ? (
                <Minimize2 className="size-5" aria-hidden />
              ) : (
                <Maximize2 className="size-5" aria-hidden />
              )}
            </ChromeButton>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          {others.length > 0 ? (
            <div className="relative flex items-center justify-center">
              {call.phase === "ringing" || call.phase === "dialling" ? (
                <>
                  {[0, 0.8, 1.6].map((delay) => (
                    <span
                      key={delay}
                      className="pointer-events-none absolute inset-0 m-auto size-[112px] rounded-full border-2 border-[color-mix(in_srgb,var(--accent)_60%,transparent)] animate-call-ring"
                      style={{ animationDelay: `${delay}s` }}
                      aria-hidden
                    />
                  ))}
                </>
              ) : null}
              {others.length > 1 ? (
                <div className="flex max-w-[360px] flex-wrap items-start justify-center gap-x-4 gap-y-3">
                  {others.slice(0, 6).map((seat) => (
                    <div
                      key={seat.user}
                      className="flex w-[72px] flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          "grid place-items-center rounded-full transition-opacity",
                          seat.state !== "joined" && "opacity-45",
                        )}
                      >
                        <Avatar user={seat} size={56} />
                      </span>
                      {seat.state !== "joined" ? (
                        <span className="text-[11.5px] font-semibold text-white/60">
                          {waitingWord(seat)}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center">
                  {others.map((seat) => (
                    <span
                      key={seat.user}
                      className="grid place-items-center rounded-full ring-2 ring-[color-mix(in_srgb,var(--accent)_55%,transparent)] shadow-[0_0_70px_-12px_color-mix(in_srgb,var(--accent)_85%,transparent)]"
                    >
                      <Avatar user={seat} size={112} />
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid size-24 place-items-center rounded-full bg-white/10">
              <Phone className="size-9 text-white/70" aria-hidden />
            </div>
          )}
          <div className="max-w-[420px]">
            <p className="text-[26px] font-bold tracking-[-0.4px]">
              {title}
            </p>
            {live ? (
              <span className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5">
                <LevelBars level={call.quality.level} />
                <span className="text-[14px] font-bold tabular-nums text-white">
                  {line}
                </span>
              </span>
            ) : (
              <p
                className={cn(
                  "mt-1.5 text-[14px] font-semibold",
                  call.phase === "over" ? "text-white/80" : "text-white/60",
                )}
              >
                {line}
              </p>
            )}
            <QualityPill quality={call.quality} quiet />
            {call.mediaError ? (
              <p className="mt-2 text-[12px] font-medium text-amber-300/90">
                {call.mediaError}
              </p>
            ) : null}
          </div>
          {/* The sound of everybody who is not this tab, in a call with no
              picture of its own. Drawn rather than heard: an `<audio>` with no
              controls is exactly the element media is supposed to play in. */}
          {others.map((seat) => (
            <AudioSurface
              key={seat.user}
              stream={call.engine.streamFor(seat.user)}
            />
          ))}
        </div>
        </>
      )}

      {/* A ring the browser refused is a call nobody heard. One tap starts it
          for real; the pill is only there because a sound was actually
          blocked, never as decoration. */}
      {call.ringBlocked ? (
        <button
          type="button"
          onClick={() => call.engine.allowRing()}
          className="mx-4 mb-2 flex items-center justify-center gap-2 rounded-2xl bg-amber-400/15 px-4 py-2.5 text-[12.5px] font-semibold text-amber-200 ring-1 ring-amber-300/30 transition hover:bg-amber-400/25"
        >
          <Bell className="size-4" aria-hidden />
          {tr("Your browser blocked the ring — tap to hear it")}
        </button>
      ) : null}

      {/* A ring that cannot be answered from the notification surface is a ring
          that only reaches a tab somebody is already looking at. Offered once,
          on the ring, and never asked for on its own. */}
      {call.phase === "ringing" && !notices && callNoticesSupported() ? (
        <button
          type="button"
          onClick={() => void askForNotices()}
          className="mx-4 mb-2 flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-[12.5px] font-semibold text-white/85 ring-1 ring-white/15 transition hover:bg-white/15"
        >
          <Bell className="size-4" aria-hidden />
          {tr("Show calls as notifications so you can answer from anywhere")}
        </button>
      ) : null}

      <div
        className={cn(
          "shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2",
          staged &&
            "relative z-20 mt-auto bg-gradient-to-t from-black/85 via-black/55 to-transparent pb-4 pt-20",
        )}
      >
        {live && call.sharing ? (
          <p className="mx-auto mb-2 max-w-[420px] rounded-2xl bg-sky-400/15 px-4 py-2 text-center text-[12.5px] font-semibold text-sky-200 ring-1 ring-sky-300/25">
            {tr("You are sharing your screen")}
          </p>
        ) : null}

        {staged && call.mediaError ? (
          <p className="mx-auto mb-2 max-w-[420px] text-center text-[12px] font-medium text-amber-300/90">
            {call.mediaError}
          </p>
        ) : null}

        {devicesOpen ? (
        <DevicePanel
          cameras={call.devices.cameras}
          mics={call.devices.mics}
          speakers={call.devices.speakers}
          cameraId={call.cameraId}
          micId={call.micId}
          speakerId={call.speakerId}
          onCamera={(id) =>
            void call.engine.useCamera(id).catch((error: unknown) => {
              toast({
                title: tr("That camera would not open."),
                description: errorMessage(error),
                tone: "error",
              });
            })
          }
          onMic={(id) =>
            void call.engine.useMicrophone(id).catch((error: unknown) => {
              toast({
                title: tr("That microphone would not open."),
                description: errorMessage(error),
                tone: "error",
              });
            })
          }
          onSpeaker={(id) => call.engine.useSpeaker(id)}
          onClose={() => setDevicesOpen(false)}
        />
      ) : null}

      {moreOpen && !adding ? (
          <CallMore
            canAdd={canAdd}
            onAdd={() => {
              setMoreOpen(false);
              setAdding(true);
            }}
            onMinimise={() => {
              setMoreOpen(false);
              setMinimized(true);
            }}
            onClose={() => setMoreOpen(false)}
          />
        ) : null}

        {staged ? (
          <div className="mx-auto mb-2 flex w-fit flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/10 bg-black/35 p-1.5 backdrop-blur-md">
            {others.length > 1 ? (
              <MiniButton
                active={layout === "grid"}
                label={layout === "grid" ? "Grid" : "Spotlight"}
                onClick={() =>
                  setLayout((one) => (one === "grid" ? "spotlight" : "grid"))
                }
              >
                {layout === "grid" ? (
                  <Grid3x3 className="size-4" aria-hidden />
                ) : (
                  <Square className="size-4" aria-hidden />
                )}
              </MiniButton>
            ) : null}
            {video ? (
              <MiniButton
                active={fit === "fill"}
                label={fit === "fit" ? "Fit" : "Fill"}
                onClick={() => setFit((one) => (one === "fit" ? "fill" : "fit"))}
              >
                <Crop className="size-4" aria-hidden />
              </MiniButton>
            ) : null}
            {video &&
            typeof navigator !== "undefined" &&
            navigator.mediaDevices &&
            "getDisplayMedia" in navigator.mediaDevices ? (
              <MiniButton
                active={call.sharing}
                label={call.sharing ? "Stop sharing" : "Share screen"}
                onClick={() =>
                  call.sharing
                    ? call.engine.stopSharing()
                    : void call.engine.shareScreen()
                }
              >
                {call.sharing ? (
                  <MonitorOff className="size-4" aria-hidden />
                ) : (
                  <MonitorUp className="size-4" aria-hidden />
                )}
              </MiniButton>
            ) : null}
            {call.devices.cameras.length > 1 ? (
              <MiniButton
                label="Flip camera"
                onClick={() => void call.engine.switchCamera()}
              >
                <SwitchCamera className="size-4" aria-hidden />
              </MiniButton>
            ) : null}
            {/* The mirror is about the pictures *arriving* here, not about this
                tab's own — so the dot waits until one has arrived, and stays
                whether or not this tab's own camera is on. */}
            {video && arriving ? (
              <MiniButton
                active={call.remoteMirrored}
                label="Mirror"
                onClick={() => call.engine.toggleRemoteMirror()}
              >
                <FlipHorizontal2 className="size-4" aria-hidden />
              </MiniButton>
            ) : null}
            {/* A call somebody wants to keep while they look at something else:
                the picture leaves the page into the browser's own corner
                window, and the call carries on. Offered only when there is one
                picture to move. */}
            {video &&
            onePicture &&
            typeof document !== "undefined" &&
            document.pictureInPictureEnabled ? (
              <MiniButton
                active={inPicture}
                label={inPicture ? "Leave picture" : "Picture in picture"}
                onClick={togglePicture}
              >
                <PictureInPicture2 className="size-4" aria-hidden />
              </MiniButton>
            ) : null}
            {/* The call kept, the screen given back. The phone's three sizes
                are a page, a window and a small mark; this is the window, and
                tapping it returns to the page. Without it a call somebody left
                to read a message could not be come back to at all — the
                owner's report of 2026-11-06. */}
            <MiniButton label="Minimize" onClick={() => setMinimized(true)}>
              <Minimize className="size-4" aria-hidden />
            </MiniButton>
            <MiniButton
              label={full ? "Exit full screen" : "Full screen"}
              onClick={toggleFull}
            >
              {full ? (
                <Minimize2 className="size-4" aria-hidden />
              ) : (
                <Maximize2 className="size-4" aria-hidden />
              )}
            </MiniButton>
          </div>
        ) : null}

        <div className="mx-auto flex w-full max-w-[420px] items-center justify-center">
          {call.phase === "ringing" ? (
            <div className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/10 p-1.5 shadow-[0_16px_40px_-16px_rgb(0_0_0_/_0.7)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => void call.engine.turnDown()}
                aria-label={tr("Decline")}
                title={tr("Decline")}
                className="group flex items-center gap-2.5 rounded-full py-1 pe-3.5 ps-1 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <span className="grid size-12 place-items-center rounded-full bg-[var(--bad)] text-white shadow-[0_6px_18px_-6px_var(--bad)] transition-transform duration-150 group-active:scale-95">
                  <PhoneOff className="size-5" aria-hidden />
                </span>
                <span className="text-[14px] font-bold">{tr("Decline")}</span>
              </button>
              <span className="h-8 w-px bg-white/15" aria-hidden />
              <button
                type="button"
                onClick={accept}
                aria-label={tr("Accept")}
                title={tr("Accept")}
                className="group flex items-center gap-2.5 rounded-full bg-[var(--good)] py-1 pe-4 ps-1 shadow-[0_10px_28px_-10px_var(--good)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
              >
                <span className="grid size-12 place-items-center rounded-full bg-white text-[var(--good)] transition-transform duration-150 group-active:scale-95">
                  <Phone className="size-5" aria-hidden />
                </span>
                <span className="text-[14px] font-bold text-white">{tr("Accept")}</span>
              </button>
            </div>
          ) : call.phase === "dialling" ? (
            <div className="flex w-full items-stretch justify-center gap-1 rounded-[16px] border border-white/15 bg-white/10 p-1 shadow-[0_16px_40px_-16px_rgb(0_0_0_/_0.7)] backdrop-blur-md">
              <CallButton
                tone={call.muted ? "on" : "soft"}
                label={call.muted ? "Unmute" : "Mute"}
                onClick={() => call.engine.toggleMute()}
                icon={
                  call.muted ? (
                    <MicOff className="size-6" aria-hidden />
                  ) : (
                    <Mic className="size-6" aria-hidden />
                  )
                }
              />
              <CallButton
                tone={devicesOpen ? "on" : "soft"}
                label="Devices"
                onClick={() => {
                  setDevicesOpen((open) => !open);
                  void call.engine.listDevices();
                }}
                icon={<Settings2 className="size-6" aria-hidden />}
              />
              <CallButton
                tone="red"
                label="Cancel"
                onClick={() => void call.engine.hangUp()}
                icon={<PhoneOff className="size-6" aria-hidden />}
              />
            </div>
          ) : call.phase === "live" ? (
            <div className="flex w-full items-stretch justify-center gap-1 rounded-[16px] border border-white/15 bg-white/10 p-1 shadow-[0_16px_40px_-16px_rgb(0_0_0_/_0.7)] backdrop-blur-md">
              <CallButton
                tone={video && call.cameraOn ? "on" : "soft"}
                label={video ? (call.cameraOn ? "Camera off" : "Camera on") : "Video"}
                onClick={() => call.engine.toggleCamera()}
                icon={
                  video && call.cameraOn ? (
                    <Video className="size-6" aria-hidden />
                  ) : (
                    <VideoOff className="size-6" aria-hidden />
                  )
                }
              />
              <CallButton
                tone={call.muted ? "on" : "soft"}
                label={call.muted ? "Unmute" : "Mute"}
                onClick={() => call.engine.toggleMute()}
                icon={
                  call.muted ? (
                    <MicOff className="size-6" aria-hidden />
                  ) : (
                    <Mic className="size-6" aria-hidden />
                  )
                }
              />
              <CallButton
                tone={devicesOpen ? "on" : "soft"}
                label="Devices"
                onClick={() => {
                  setDevicesOpen((open) => !open);
                  void call.engine.listDevices();
                }}
                icon={<Settings2 className="size-6" aria-hidden />}
              />
              <CallButton
                tone="red"
                label="Hang up"
                onClick={() => void call.engine.hangUp()}
                icon={<PhoneOff className="size-6" aria-hidden />}
              />
            </div>
          ) : null}
        </div>
      </div>

      {adding ? (
        <div className="absolute inset-0 z-30 flex flex-col justify-end p-2 sm:p-3">
          <div
            className="absolute inset-0 bg-black/45"
            onClick={() => setAdding(false)}
            aria-hidden
          />
          <div className="relative">
            <AddPeople
              skip={onCall.map((seat) => seat.user)}
              onPick={bringIn}
              onClose={() => setAdding(false)}
            />
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}

/** The link's strength as three bars, off the level the browser measured. */
function LevelBars({ level }: { level: "good" | "fair" | "weak" | "unknown" }) {
  const on = level === "weak" ? 1 : level === "fair" ? 2 : 3;
  const weak = level === "weak";
  return (
    <span className="flex items-end gap-[3px]" aria-hidden>
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-[3px] rounded-full",
            bar === 0 ? "h-[6px]" : bar === 1 ? "h-[9px]" : "h-[12px]",
            bar < on
              ? weak
                ? "bg-amber-300"
                : "bg-[var(--accent)]"
              : "bg-white/25",
          )}
        />
      ))}
    </span>
  );
}

/** What the browser says about the link, and only when it is saying something. */
function QualityPill({
  quality,
  quiet,
}: {
  quality: CallQuality;
  quiet?: boolean;
}) {
  const line = qualityLine(quality);
  if (!line) return null;
  const weak = quality.level === "weak";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
        quiet && "mt-2.5",
        weak
          ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/30"
          : "bg-white/10 text-white/70 ring-1 ring-white/15",
      )}
      title={
        quality.rttMs === null
          ? undefined
          : `${quality.rttMs} ms round trip${
              quality.lossPercent === null
                ? ""
                : ` · ${quality.lossPercent.toFixed(1)}% lost`
            }`
      }
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          weak ? "bg-amber-300" : "bg-white/45",
        )}
        aria-hidden
      />
      {line}
    </span>
  );
}

/**
 * One of the call's chrome circles: the chevron that puts it away, the
 * overflow, the size.
 *
 * The app draws this same disc for every one of them (`_dot` in `call.dart`) —
 * a wash with a hairline edge, the glyph on it rather than floating — so the
 * three read as one bar instead of three loose marks over the page.
 */
function ChromeButton({
  label,
  onClick,
  active,
  expanded,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
        active
          ? "border-white/40 bg-white/30 text-white"
          : "border-white/25 bg-white/15 text-white hover:bg-white/25",
      )}
    >
      {children}
    </button>
  );
}

/**
 * One round icon button, for the small window a call is kept in and for the
 * chrome over the pictures.
 *
 * The glyph is the whole control and the word is its name for a screen reader
 * and for a pointer that rests on it — the same shape the app draws for the
 * things a person reaches for once, rather than a row of words over somebody's
 * picture.
 */
function MiniButton({
  label,
  tone,
  active,
  onClick,
  children,
}: {
  label: string;
  tone?: "red";
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
        tone === "red"
          ? "border-transparent bg-[var(--bad)] text-white hover:brightness-110"
          : active
            ? "border-white/40 bg-white text-[var(--solid)]"
            : "border-white/25 bg-white/15 text-white hover:bg-white/25",
      )}
    >
      {children}
    </button>
  );
}

function CallButton({
  tone,
  label,
  icon,
  onClick,
}: {
  tone: "red" | "green" | "soft" | "on";
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  const disc =
    tone === "red"
      ? "bg-[var(--bad)] text-white ring-white/10 shadow-[0_6px_18px_-6px_var(--bad)]"
      : tone === "green"
        ? "bg-[var(--good)] text-white ring-white/10 shadow-[0_6px_18px_-6px_var(--good)]"
        : tone === "on"
          ? "bg-[var(--accent)] text-[var(--accent-ink)] ring-white/10 shadow-[0_6px_18px_-6px_var(--accent)]"
          : "bg-white/15 text-white ring-white/15 hover:bg-white/20";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="group flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-[18px] px-1 py-1.5 transition-[background-color,transform] duration-150 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
    >
      <span
        className={cn(
          "grid size-12 place-items-center rounded-full ring-1 transition-transform duration-150 group-active:scale-90",
          disc,
        )}
      >
        {icon}
      </span>
      <span className="max-w-full truncate text-[11px] font-semibold text-white/70 transition-colors group-hover:text-white">
        {label}
      </span>
    </button>
  );
}

/**
 * One other person's picture.
 *
 * `bare` is the spotlight itself, which is already on the call screen's own
 * background — a card behind a picture that is trying to be the screen is a
 * card drawn for nothing.
 */
function RemoteTile({
  seat,
  stream,
  fit,
  featured,
  bare,
  mirror,
  onShape,
  onElement,
}: {
  seat: CallSeat;
  stream: MediaStream | null;
  fit: "fit" | "fill";
  featured?: boolean;
  bare?: boolean;
  /**
   * Whether this picture is drawn turned over — the Mirror pill, which is about
   * the pictures arriving here and not about this tab's own. The owner's report
   * of 2026-11-06: *"mirror par click karne par jo flip ho raha hai wo mere
   * video card me raha hai jabki reciever user video card me hona chahiye"*.
   */
  mirror?: boolean;
  /** This picture's own shape, once the browser knows it. See
   * `remoteShapeChanged`. */
  onShape?: (tall: number) => void;
  /** Handed the picture element, when this tile is the only picture. */
  onElement?: (element: HTMLVideoElement | null) => void;
}) {
  const picture = stream?.getVideoTracks().length ? stream : null;
  return (
    <div
      className={cn(
        "relative h-full min-h-0 w-full overflow-hidden",
        bare ? "absolute inset-0" : "rounded-2xl bg-[#11161f]",
      )}
    >
      {picture ? (
        <VideoSurface
          stream={picture}
          onElement={onElement}
          onShape={onShape}
          mirror={mirror}
          className={cn(
            "absolute inset-0 h-full w-full",
            fit === "fill" ? "object-cover" : "object-contain",
          )}
        />
      ) : (
        // A face rather than a black rectangle with a spinner on it: a picture
        // on its way is somebody who is already here, and their face says so
        // while an empty tile says the call has failed.
        <div className="grid h-full w-full place-items-center">
          <span className="grid place-items-center rounded-full ring-2 ring-white/10">
            <Avatar user={seat} size={featured ? 88 : 48} />
          </span>
        </div>
      )}
      {stream && !picture ? <AudioSurface stream={stream} /> : null}
      {!bare ? (
        <span className="absolute bottom-2 left-2 max-w-[80%] truncate rounded-full bg-black/50 px-2.5 py-1 text-[11.5px] font-semibold text-white/90">
          {personName(seat)}
        </span>
      ) : null}
    </div>
  );
}

/**
 * This tab's own camera, small and out of the way.
 *
 * `mirror` here is the lens's own answer and nothing to do with the Mirror
 * pill, which turns over the pictures arriving rather than this one: the phone
 * mirrors this tile and only this tile.
 *
 * Draggable and resizable because it has to be: a laptop propped on a desk and
 * a phone held in a hand put the two pictures in different places, and a small
 * view pinned to one corner sits on top of somebody's face on one of them. The
 * corner it starts in is the bottom right — the one a call app has always used
 * — and the drag and the grip move it from there.
 */
/** How tall the self-view may get, however tall the camera's own frame is. */
const TALL_CAP = 320;

function SelfView({
  stream,
  mirror,
  label,
}: {
  stream: MediaStream;
  mirror: boolean;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [aspect, setAspect] = useState(4 / 3);
  const drag = useRef<{
    mode: "move" | "size";
    atX: number;
    atY: number;
    fromX: number;
    fromY: number;
    fromWidth: number;
  } | null>(null);

  // Placed once the stage has a size, and put back inside it whenever the
  // window changes shape — a self view dragged off the edge on a phone turned
  // sideways is a self view nobody can reach.
  useEffect(() => {
    const parent = box.current?.parentElement;
    if (!parent) return;
    const place = () => {
      const area = parent.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const next =
        width ||
        Math.round(Math.min(240, Math.max(96, area.width * 0.26)));
      if (!width) setWidth(next);
      const tall = Math.min(next / aspect, TALL_CAP);
      // Top right, just under the bar — the app's own home for it
      // (`_selfSpotHere` in `call.dart`), and the one corner the control pill
      // never reaches.
      setPos((was) =>
        was
          ? {
              x: Math.max(8, Math.min(was.x, Math.max(8, area.width - next - 8))),
              y: Math.max(8, Math.min(was.y, Math.max(8, area.height - tall - 8))),
            }
          : {
              x: Math.max(8, area.width - next - 12),
              y: 68,
            },
      );
    };
    place();
    const watcher = new ResizeObserver(place);
    watcher.observe(parent);
    return () => watcher.disconnect();
  }, [width, aspect]);

  function begin(mode: "move" | "size") {
    return (event: React.PointerEvent<HTMLDivElement>) => {
      const area = box.current?.parentElement?.getBoundingClientRect();
      if (!area || !pos) return;
      event.preventDefault();
      event.stopPropagation();
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
      drag.current = {
        mode,
        atX: event.clientX,
        atY: event.clientY,
        fromX: pos.x,
        fromY: pos.y,
        fromWidth: width,
      };
    };
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const held = drag.current;
    const area = box.current?.parentElement?.getBoundingClientRect();
    if (!held || !area) return;
    if (held.mode === "size") {
      const next = Math.max(
        88,
        Math.min(held.fromWidth + (event.clientX - held.atX), area.width * 0.62),
      );
      setWidth(Math.round(next));
      return;
    }
    const tall = Math.min(held.fromWidth / aspect, TALL_CAP);
    setPos({
      x: Math.max(
        8,
        Math.min(held.fromX + (event.clientX - held.atX), area.width - held.fromWidth - 8),
      ),
      y: Math.max(
        8,
        Math.min(held.fromY + (event.clientY - held.atY), area.height - tall - 8),
      ),
    });
  }

  function end(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current = null;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
  }

  const tall = width ? Math.min(width / aspect, TALL_CAP) : 120;

  return (
    <div
      ref={box}
      onPointerDown={begin("move")}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={cn(
        "absolute z-10 touch-none overflow-hidden rounded-2xl border border-white/20 bg-black/60 shadow-xl",
        "cursor-grab active:cursor-grabbing",
        pos ? "opacity-100" : "opacity-0",
      )}
      style={{
        left: pos?.x ?? 0,
        top: pos?.y ?? 0,
        width: width || 160,
        height: tall,
      }}
      aria-label={label}
    >
      <VideoSurface
        stream={stream}
        muted
        mirror={mirror}
        className="h-full w-full object-cover"
        onShape={(tallShape) => setAspect(tallShape)}
      />
      <span className="pointer-events-none absolute bottom-1 left-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-bold text-white/85">
        {label}
      </span>
      <div
        onPointerDown={begin("size")}
        className="absolute bottom-0 right-0 grid size-6 cursor-nwse-resize place-items-center rounded-tl-lg bg-white/25"
        aria-hidden
      >
        <span className="block size-1.5 rounded-full bg-white/80" />
      </div>
    </div>
  );
}

/** Which camera, microphone and speaker, when there is more than one of any. */
function DevicePanel({
  cameras,
  mics,
  speakers,
  cameraId,
  micId,
  speakerId,
  onCamera,
  onMic,
  onSpeaker,
  onClose,
}: {
  cameras: { id: string; label: string }[];
  mics: { id: string; label: string }[];
  speakers: { id: string; label: string }[];
  cameraId: string | null;
  micId: string | null;
  speakerId: string | null;
  onCamera: (id: string) => void;
  onMic: (id: string) => void;
  onSpeaker: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="mx-auto mb-2 w-full max-w-[420px] rounded-[16px] border border-white/15 bg-[var(--solid)] p-2 [color-scheme:dark]">
      <div className="mb-2 flex items-center justify-between">
        <p className="flex items-center gap-2 text-[15px] font-bold text-white">
          <Settings2 className="size-[18px] text-white/70" aria-hidden />
          {tr("Devices")}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={tr("Close")} title={tr("Close")}
          className="grid size-8 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <DeviceChoice
          label="Camera"
          icon={<Video className="size-5" aria-hidden />}
          devices={cameras}
          value={cameraId}
          onChange={onCamera}
        />
        <DeviceChoice
          label="Microphone"
          icon={<Mic className="size-5" aria-hidden />}
          devices={mics}
          value={micId}
          onChange={onMic}
        />
        <DeviceChoice
          label="Speaker"
          icon={<Volume2 className="size-5" aria-hidden />}
          devices={speakers}
          value={speakerId}
          onChange={onSpeaker}
        />
      </div>
      {cameras.length === 0 && mics.length === 0 ? (
        <p className="mt-2 text-[11.5px] font-medium text-white/50">
          {tr("Your browser is not showing any devices yet — it does that until the microphone has been allowed once.")}
        </p>
      ) : null}
    </div>
  );
}

function DeviceChoice({
  label,
  icon,
  devices,
  value,
  onChange,
}: {
  label: string;
  icon: ReactNode;
  devices: { id: string; label: string }[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 flex flex-col items-center gap-1.5 text-white/75">
        {icon}
        <span className="text-[12.5px] font-semibold">{label}</span>
      </span>
      <span className="relative block">
        <select
          value={value ?? ""}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          disabled={devices.length === 0}
          className="h-10 w-full appearance-none rounded-[8px] border border-white/15 bg-white/10 pl-3 pr-8 text-[12.5px] font-medium text-white outline-none transition-colors hover:bg-white/15 focus-visible:border-white/30 focus-visible:ring-2 focus-visible:ring-white/25 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-[var(--solid)] [&>option]:text-white"
        >
          {devices.length === 0 ? (
            <option value="">{tr("None found")}</option>
          ) : (
            <>
              <option value="">{tr("Default")}</option>
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.label}
                </option>
              ))}
            </>
          )}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/45"
          aria-hidden
        />
      </span>
    </label>
  );
}

/** One person's picture, attached the moment it arrives. */

export default CallOverlay;