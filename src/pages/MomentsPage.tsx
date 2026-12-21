import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  ImagePlus,
  LoaderCircle,
  PenLine,
  Plus,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { AuthedImage } from "@/components/media/Media";
import { PageHeader } from "@/components/layout/Page";
import { CameraCapture } from "@/features/camera/CameraCapture";
import { AddToMemories } from "@/features/moments/AddToMemories";
import { ComposeMoment } from "@/features/moments/ComposeMoment";
import { memoryAsMoment } from "@/features/moments/memory";
import { MomentViewer } from "@/features/moments/MomentViewer";
import { PollMoment } from "@/features/moments/PollMoment";
import { ShareMoment, type MomentPick } from "@/features/moments/ShareMoment";
import { TextMoment } from "@/features/moments/TextMoment";
import { momentRingFor, railStill } from "@/features/moments/rail";
import { SuggestShelf } from "@/features/drops/SuggestShelf";
import {
  loadSuggestState,
  nextSuggestKind,
  rememberShown,
} from "@/features/drops/suggest";
import { FaceDialog, SheetRow } from "@/features/profile/parts";
import { SensitiveVeil } from "@/features/drops/SensitiveVeil";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { momentsService } from "@/services/moments.service";
import { Modal } from "@/components/overlays/Modal";
import type { Moment, TrayMoment, UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

const HOLD_MS = 480;

const RAIL_TRACK =
  "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 md:-mx-7 md:scroll-px-7 md:px-7";

const RAIL_HEIGHT = "h-[240px] sm:h-[280px] lg:h-[320px]";

const TILE_BOX =
  "h-full shrink-0 snap-start rounded-[16px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] ring-1 ring-inset ring-[color-mix(in_srgb,var(--ink)_12%,transparent)]";

function hoursLeft(
  value: string | undefined,
  now: number,
): { text: string; soon: boolean } | null {
  if (!value) return null;
  const until = new Date(value).getTime();
  if (Number.isNaN(until)) return null;
  const mins = Math.floor((until - now) / 60000);
  if (mins <= 0) return null;
  if (mins < 60) return { text: `${Math.max(1, mins)}m`, soon: true };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { text: `${hours}h`, soon: false };
  return { text: `${Math.floor(hours / 24)}d`, soon: false };
}

function MinePanel({
  count,
  onOpen,
  onAdd,
}: {
  count: number;
  onOpen: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="relative aspect-[7/10] h-full shrink-0 snap-start">
      <button
        type="button"
        onClick={onAdd}
        aria-label={tr("Add your moment")}
        title={tr("Add your moment")}
        className="group relative flex h-full w-full flex-col items-center justify-center gap-5 overflow-hidden rounded-[16px] border border-dashed border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--accent)_2.5%,var(--card))] px-5 text-center transition-[background-color,transform] duration-300 ease-out-soft hover:bg-[color-mix(in_srgb,var(--accent)_5%,var(--card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 text-accent opacity-[0.14]"
        >
          <svg
            viewBox="0 0 200 112"
            preserveAspectRatio="none"
            className="size-full"
          >
            <path
              d="M0 74C34 30 78 24 112 46c30 20 56 22 88-6v72H0z"
              fill="currentColor"
            />
          </svg>
        </span>
        <span
          aria-hidden="true"
          className="relative block w-[75%] max-w-[320px] select-none"
        >
          <svg
            viewBox="0 0 220 150"
            fill="none"
            className="h-auto w-full overflow-visible"
          >
            {/* Background Card */}
            <g transform="rotate(13 122 65)">
              <rect
                x="76"
                y="15"
                width="98"
                height="110"
                rx="13"
                fill="var(--accent)"
                fillOpacity="0.10"
              />
            </g>

            {/* Video Card */}
            <g transform="rotate(13 158 88)">
              <rect
                x="108"
                y="49"
                width="103"
                height="83"
                rx="13"
                fill="var(--accent)"
                fillOpacity="0.25"
              />

              {/* Play Button Background */}
              <circle
                cx="159.5"
                cy="90.5"
                r="17"
                fill="var(--card)"
                fillOpacity="0.75"
              />

              {/* Play Icon */}
              <path
                d="M155 82.5L168 90.5L155 98.5V82.5Z"
                fill="var(--accent)"
                fillOpacity="0.45"
                strokeLinejoin="round"
              />
            </g>

            {/* Front Photo Card */}
            <g transform="rotate(-12 68 82)">
              <rect
                x="8"
                y="37"
                width="120"
                height="90"
                rx="13"
                fill="var(--card)"
              />

              {/* Photo Card Background and Border */}
              <rect
                x="8"
                y="37"
                width="120"
                height="90"
                rx="13"
                fill="var(--accent)"
                fillOpacity="0.045"
                stroke="var(--accent)"
                strokeOpacity="0.20"
                strokeWidth="2.5"
              />

              {/* Sun */}
              <circle
                cx="88"
                cy="65"
                r="10"
                fill="var(--accent)"
                fillOpacity="0.23"
              />

              {/* Mountains */}
              <path
                d="M24 109L48 78Q51 74 55 78L76 99L88 86Q91 83 95 87L115 109Z"
                fill="var(--accent)"
                fillOpacity="0.22"
              />
            </g>
          </svg>
        </span>
        <span className="relative flex size-14 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-300 ease-out-soft group-hover:scale-105">
          <Plus className="size-7" strokeWidth={2.2} />
        </span>
        <span className="relative flex flex-col items-center gap-1.5">
          <span className="text-[18px] font-bold tracking-[-0.3px] text-ink">
            {tr("Add your moment")}
          </span>
          <span className="flex flex-col text-[12.5px] leading-[1.5] text-dim">
            <span>{tr("A picture, a clip or a note.")}</span>
            <span>{tr("It stays up for a day.")}</span>
          </span>
        </span>
      </button>
      {count ? (
        <button
          type="button"
          onClick={onOpen}
          className="absolute right-3.5 top-3.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] px-3 py-1.5 text-[11.5px] font-semibold tabular-nums text-ink backdrop-blur-sm transition hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]"
        >
          {tr("View yours ·")} {count}
        </button>
      ) : null}
    </div>
  );
}

function RailCard({
  row,
  ring,
  opening,
  now,
  onOpen,
  onHold,
}: {
  row: TrayMoment;
  ring: string | null;
  opening: boolean;
  now: number;
  onOpen: () => void;
  onHold: () => void;
}) {
  const name = row.author?.name || row.author?.username || "Moment";
  const first = name.split(" ")[0];
  const cover = railStill(row);
  const left = hoursLeft(row.expires_at, now);
  const timer = useRef<number | null>(null);
  const held = useRef(false);

  const stop = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  useEffect(() => stop, []);

  return (
    <button
      type="button"
      onClick={() => {
        // The press that became a hold has already done its work; this click is
        // the browser finishing the same gesture, not a second one.
        if (held.current) {
          held.current = false;
          return;
        }
        onOpen();
      }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={() => {
        held.current = false;
        stop();
        timer.current = window.setTimeout(() => {
          held.current = true;
          onHold();
        }, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      disabled={opening}
      className={cn(
        TILE_BOX,
        "group relative block aspect-[6/9] touch-manipulation select-none overflow-hidden text-start transition-transform duration-300 ease-out-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        row.silenced && "opacity-[0.55]",
      )}
      aria-label={`${first}, ${row.count ?? 1} moments${row.seen ? ", already watched" : ""}${left ? `, ${left.text} left` : ""}`}
      title={`${first}, ${row.count ?? 1} moments${row.seen ? ", already watched" : ""}${left ? `, ${left.text} left` : ""}`}
    >
      <SensitiveVeil
        sensitive={row.sensitive}
        cover={row.cover ?? null}
        frame={{ width: "100%", height: "100%" }}
      >
        {cover ? (
          <AuthedImage
            src={cover}
            alt={`${first}'s moment`}
            className={cn(
              "h-full w-full object-cover transition-transform duration-[600ms] ease-out-soft group-hover:scale-[1.04]",
              row.seen && "saturate-[0.85]",
            )}
          />
        ) : null}
      </SensitiveVeil>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
      {/* A face still to watch wears the ring, in the colour they wear; a face
          that has nothing new wears nothing at all. Over the cover, so a marked
          day still says whether there is anything to open. */}
      {ring ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-[3px] rounded-[13px] border-2"
          style={{ borderColor: ring }}
        />
      ) : null}
      <span className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
        {row.sensitive ? null : (
          <Avatar user={row.author} name={name} size={22} />
        )}
        <span
          className={cn(
            "truncate text-[12.5px] font-semibold drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]",
            row.seen ? "text-white/70" : "text-white",
          )}
        >
          {first}
        </span>
        {(row.count ?? 1) > 1 ? (
          <span className="ps-0.5 text-[11px] font-medium tabular-nums text-white/55">
            {row.count}
          </span>
        ) : null}
        {left ? (
          <span
            className={cn(
              "ms-auto ps-1.5 text-[11px] font-semibold tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]",
              left.soon
                ? "text-accent"
                : row.seen
                  ? "text-white/45"
                  : "text-white/75",
            )}
          >
            {left.text}
          </span>
        ) : null}
      </span>
      {opening ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
          <LoaderCircle className="size-5 animate-spin" />
        </span>
      ) : null}
    </button>
  );
}

function BoardSkeleton() {
  const shimmer =
    "relative overflow-hidden bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']";
  return (
    <section className="pt-5" aria-hidden>
      <div className={cn(shimmer, "h-4 w-24 rounded-full")} />
      <div className={cn(RAIL_TRACK, RAIL_HEIGHT)}>
        <div
          className={cn(
            shimmer,
            "aspect-[9/10] h-full shrink-0 rounded-[20px]",
          )}
        />
        {[0, 1, 2, 3].map((at) => (
          <div
            key={at}
            className={cn(
              shimmer,
              "aspect-[3/4] h-full shrink-0 rounded-[16px]",
            )}
          />
        ))}
      </div>
    </section>
  );
}

function MomentRail({
  mine,
  others,
  designs,
  dark,
  opening,
  now,
  onMine,
  onAdd,
  onOpen,
  onHold,
}: {
  mine: Moment[];
  others: TrayMoment[];
  designs: Parameters<typeof momentRingFor>[1];
  dark: boolean;
  opening: string | null;
  now: number;
  onMine: () => void;
  onAdd: () => void;
  onOpen: (row: TrayMoment) => void;
  onHold: (row: TrayMoment) => void;
}) {
  const unseen = others.filter((row) => !row.seen).length;
  return (
    <section className="pt-3">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 mb-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.2px]">{tr("Up now")}</h2>
        {others.length ? (
          <p className="text-[12px] tabular-nums text-dim">
            {unseen
              ? `${unseen} of ${others.length} still to watch`
              : "All watched"}
          </p>
        ) : null}
      </div>
      <div className={cn(RAIL_TRACK, RAIL_HEIGHT)}>
        <MinePanel count={mine.length} onOpen={onMine} onAdd={onAdd} />
        {others.map((row) => (
          <RailCard
            key={row.id || row.author?.username}
            row={row}
            ring={momentRingFor(row, designs, dark)}
            opening={opening === row.id}
            now={now}
            onOpen={() => onOpen(row)}
            onHold={() => onHold(row)}
          />
        ))}
      </div>
    </section>
  );
}

export function MomentsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { themes, shelf, resolvedDark } = useTheme();
  const [viewer, setViewer] = useState<{
    moments: Moment[];
    startId?: string;
  } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [picks, setPicks] = useState<MomentPick[] | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [sheetFor, setSheetFor] = useState<TrayMoment | null>(null);
  const [faceFor, setFaceFor] = useState<UserCard | null>(null);
  const [keepOpen, setKeepOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const ticker = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(ticker);
  }, []);

  const account = user?.username ?? "";
  const suggestMemory = useMemo(() => loadSuggestState(account), [account]);

  const designs = useMemo(() => [...themes, ...shelf], [themes, shelf]);

  useEffect(() => {
    if (params.get("compose") !== "1") return;
    setComposeOpen(true);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("compose");
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);

  // "New Memory" on my own profile's shelf comes here, because a Memory is made
  // out of moments and this is where they are. The picking comes first — there
  // is no day named, so `AddToMemories` opens on what has run out its day.
  useEffect(() => {
    if (params.get("memories") !== "1") return;
    setKeepOpen(true);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("memories");
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);

  // A row in Alerts that names a Memory lands here. A Memory has no by-id read
  // of its own — the shelf is the only list the server offers — so the shelf is
  // asked and the Memory it names is opened out of it, through the same
  // `memoryAsMoment` the profile's shelf uses.
  const memoryOpened = useRef("");
  useEffect(() => {
    const id = params.get("memory");
    if (!id || memoryOpened.current === id) return;
    memoryOpened.current = id;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("memory");
        return next;
      },
      { replace: true },
    );
    setOpening(id);
    void momentsService
      .memories()
      .then((response) => {
        const memory = (response.memories ?? []).find(
          (row) => String(row.id) === id,
        );
        if (!memory) {
          toast({
            title: tr("That Memory is no longer on your shelf"),
            tone: "info",
          });
          return;
        }
        // A Memory of a playlist is not a walk: it opens where that playlist is.
        if (memory.playlist) {
          navigate(
            `/app/audio/${encodeURIComponent(String(memory.playlist.id))}`,
          );
          return;
        }
        if (memory.sensitive && !memory.openable) {
          toast({
            title: tr("This is sensitive content you cannot open."),
            tone: "error",
          });
          return;
        }
        if (!(memory.items ?? []).length) {
          toast({
            title: tr("There is nothing left on this shelf."),
            tone: "info",
          });
          return;
        }
        setViewer({
          moments: [
            memoryAsMoment(memory, user ?? null, true, user?.username ?? ""),
          ],
        });
      })
      .catch((error) => {
        toast({
          title: tr("Could not open that Memory"),
          description: errorMessage(error),
          tone: "error",
        });
      })
      .finally(() => setOpening(null));
  }, [params, setParams, toast, navigate, user]);

  const tray = useQuery({
    queryKey: ["moments-tray"],
    queryFn: () => momentsService.tray(),
  });
  const mine = useQuery({
    queryKey: ["moments-mine"],
    queryFn: () => momentsService.mine(),
  });

  const mineMoments = useMemo(() => mine.data?.moments ?? [], [mine.data]);
  // `answered` leads, and on this server it is always empty — see `TrayView`,
  // which sends it empty and hands those people to the two lists behind. It is
  // drawn because the rail's own order is what it is: the ones still to watch
  // first, the watched ones after them, and the ones this reader asked to be
  // shown last at the very back.
  const others = useMemo(
    () => [
      ...(tray.data?.answered ?? []),
      ...(tray.data?.unseen ?? []),
      ...(tray.data?.seen ?? []),
      ...(tray.data?.silenced ?? []),
    ],
    [tray.data],
  );
  const hasMoments = mineMoments.length > 0 || others.length > 0;

  function refreshMoments() {
    void queryClient.invalidateQueries({ queryKey: ["moments-tray"] });
    void queryClient.invalidateQueries({ queryKey: ["moments-mine"] });
  }

  /** The "+" door: the camera, and then straight up through the reach sheet. */
  function openAdd() {
    setPicks(null);
    setCameraOpen(true);
  }

  function openMine() {
    if (mineMoments.length) {
      setViewer({ moments: mineMoments });
      return;
    }
    openAdd();
  }

  async function openTray(row: TrayMoment) {
    const username = row.author?.username || user?.username;
    if (!username) return;
    if (row.mine && mineMoments.length) {
      setViewer({ moments: mineMoments, startId: row.id });
      return;
    }
    setOpening(row.id);
    try {
      const response = await momentsService.byUser(username);
      if (!response.moments?.length) {
        toast({ title: tr("That moment has already gone"), tone: "info" });
        void tray.refetch();
        return;
      }
      setViewer({ moments: response.moments, startId: row.id });
    } catch (error) {
      toast({
        title: tr("Could not open that moment"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setOpening(null);
    }
  }

  /** Show this person's day last, or put it back in the rail's own order. */
  async function toggleSilence(row: TrayMoment) {
    const author = row.author;
    if (!author) return;
    const silent = !row.silenced;
    try {
      await momentsService.silence(author.id, silent);
      toast({
        title: silent
          ? `Muted @${author.username}`
          : `Unmuted @${author.username}`,
        tone: "success",
      });
      refreshMoments();
    } catch (error) {
      toast({
        title: tr("Could not reach that"),
        description: errorMessage(error),
        tone: "error",
      });
    }
  }

  const momentOpened = useRef("");
  useEffect(() => {
    const id = params.get("moment");
    if (!id || momentOpened.current === id) return;
    momentOpened.current = id;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("moment");
        return next;
      },
      { replace: true },
    );
    setOpening(id);
    void momentsService
      .detail(id)
      .then(async (response) => {
        if (!response.moment) return;
        const author = response.moment.author?.username;
        if (author) {
          try {
            const day = await momentsService.byUser(author);
            if (day.moments?.length) {
              setViewer({ moments: day.moments, startId: id });
              return;
            }
          } catch {
            // The one moment is still a real answer when the day is not.
          }
        }
        setViewer({ moments: [response.moment], startId: id });
      })
      .catch((error) => {
        toast({
          title: tr("That moment is not there any more"),
          description: errorMessage(error),
          tone: "error",
        });
      })
      .finally(() => setOpening(null));
  }, [params, setParams, toast]);

  const deepOpened = useRef("");
  useEffect(() => {
    const username = params.get("user");
    if (!username || deepOpened.current === username) return;
    deepOpened.current = username;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("user");
        return next;
      },
      { replace: true },
    );
    const row = others.find((item) => item.author?.username === username);
    if (row?.mine && mineMoments.length) {
      setViewer({ moments: mineMoments, startId: row.id });
      return;
    }
    setOpening(username);
    void momentsService
      .byUser(username)
      .then((response) => {
        if (response.moments?.length)
          setViewer({ moments: response.moments, startId: row?.id });
        else toast({ title: tr("Nothing is up right now"), tone: "info" });
      })
      .catch((error) => {
        toast({
          title: tr("Could not open those moments"),
          description: errorMessage(error),
          tone: "error",
        });
      })
      .finally(() => setOpening(null));
  }, [params, setParams, others, mineMoments, toast]);

  return (
    <div className="pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-24">
      <PageHeader
        title={tr("Moments")}
        actions={
          <>
            <button
              type="button"
              className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94]"
              onClick={() => setPollOpen(true)}
              title={tr("Ask a poll")}
              aria-label={tr("Ask a poll")}
            >
              <BarChart3 className="size-[18px]" />
            </button>
            <button
              type="button"
              className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94]"
              onClick={() => setTextOpen(true)}
              title={tr("Write a note")}
              aria-label={tr("Write a note")}
            >
              <PenLine className="size-[18px]" />
            </button>
            <button
              type="button"
              className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94]"
              onClick={openAdd}
              title={tr("Add to your moments")}
              aria-label={tr("Add to your moments")}
            >
              <ImagePlus className="size-[18px]" />
            </button>
          </>
        }
      />

      <div className="mx-auto w-full max-w-[1240px] px-4 md:px-7">
        {tray.isLoading && !mineMoments.length && !others.length ? (
          <BoardSkeleton />
        ) : hasMoments ? (
          <MomentRail
            mine={mineMoments}
            others={others}
            designs={designs}
            dark={resolvedDark}
            opening={opening}
            now={now}
            onMine={openMine}
            onAdd={openAdd}
            onOpen={(row) => void openTray(row)}
            onHold={(row) => setSheetFor(row)}
          />
        ) : (
          <section className="pt-5">
            <div className="flex flex-col items-start gap-4 rounded-[16px] border border-line bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold tracking-[-0.2px]">
                  {tray.isError
                    ? "No answer from the server"
                    : "Nothing up right now"}
                </h2>
                <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-dim">
                  {tray.isError
                    ? "Your moments could not be reached. Try again in a moment."
                    : "What your people put up today shows here for a day, and then it goes."}
                </p>
              </div>
              {tray.isError ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void tray.refetch()}
                >
                  {tr("Try again")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  icon={<Plus className="size-4" aria-hidden />}
                  onClick={openAdd}
                >
                  {tr("Add to your moments")}
                </Button>
              )}
            </div>
          </section>
        )}

        <SuggestShelf
          kind={nextSuggestKind(suggestMemory)}
          wide
          limit={6}
          className="mt-8"
          onShown={(kind) => rememberShown(account, kind)}
        />
      </div>

      {/* A hold on a face in the rail: the picture, the way to their page, and
          the switch that shows their day last. One gesture on one card is how a
          reader reaches everything the card can do. */}
      <Modal
        open={Boolean(sheetFor)}
        onClose={() => setSheetFor(null)}
        size="sm"
        hideClose
      >
        <div className="pb-2">
          <div className="flex items-center gap-3 px-4 pb-3 pt-4">
            <Avatar user={sheetFor?.author} size={40} />
            <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold">
              {sheetFor?.author?.name || sheetFor?.author?.username}
            </span>
          </div>
          <SheetRow
            icon={<UserRound className="size-5" />}
            label="View picture"
            onClick={() => {
              setFaceFor(sheetFor?.author ?? null);
              setSheetFor(null);
            }}
          />
          <SheetRow
            icon={<UserRound className="size-5" />}
            label="Visit profile"
            onClick={() => {
              const username = sheetFor?.author?.username;
              setSheetFor(null);
              if (username) navigate(`/app/u/${username}`);
            }}
          />
          <SheetRow
            icon={
              sheetFor?.silenced ? (
                <Volume2 className="size-5" />
              ) : (
                <VolumeX className="size-5" />
              )
            }
            label={sheetFor?.silenced ? "Unmute" : "Mute"}
            line="Shown last on this rail."
            onClick={() => {
              const row = sheetFor;
              setSheetFor(null);
              if (row) void toggleSilence(row);
            }}
          />
        </div>
      </Modal>

      <FaceDialog
        open={Boolean(faceFor)}
        onClose={() => setFaceFor(null)}
        user={faceFor ?? undefined}
      />

      <ShareMoment
        open={Boolean(picks?.length)}
        picks={picks ?? []}
        onClose={() => setPicks(null)}
        onPosted={refreshMoments}
      />

      <TextMoment
        open={textOpen}
        onClose={() => setTextOpen(false)}
        onPosted={refreshMoments}
      />
      <PollMoment
        open={pollOpen}
        onClose={() => setPollOpen(false)}
        onPosted={refreshMoments}
      />
      <ComposeMoment
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onPosted={refreshMoments}
      />

      {/* No `moment`, so the picking comes first: this is the "New Memory" card
          on my own profile, which is a door onto the shelf rather than onto one
          day of it. */}
      <AddToMemories
        open={keepOpen}
        onClose={() => setKeepOpen(false)}
        onDone={refreshMoments}
      />

      {viewer ? (
        <MomentViewer
          moments={viewer.moments}
          startId={viewer.startId}
          onClose={() => setViewer(null)}
          onChanged={refreshMoments}
        />
      ) : null}

      <CameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onPosted={refreshMoments}
        onMediaReady={(file, kind) => {
          setCameraOpen(false);
          setPicks([{ file, kind }]);
        }}
      />
    </div>
  );
}
