import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  Heart,
  Mic,
  MicOff,
  Share2,
  Smile,
  SwitchCamera,
  Video,
  VideoOff,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import { errorMessage } from "@/utils/errors";
import { lockScroll } from "@/utils/scrollLock";
import { useAuth } from "@/hooks/useAuth";
import { useSocket, useSocketEvent } from "@/hooks/useSocket";
import { useToast } from "@/hooks/useToast";
import { liveService } from "@/services/live.service";
import { fromFrame, optimistic, settle, type Felt } from "./felt";
import type { LivePublisher } from "./publish";
import type { GoLiveInfo } from "./GoLive";
import { tr } from "@/i18n/live";

function elapsed(fromISO: string | null, at: number) {
  if (!fromISO) return "00:00";
  const start = Date.parse(fromISO);
  if (Number.isNaN(start)) return "00:00";
  let total = Math.floor((at - start) / 1000);
  if (total < 0) total = 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

function Glass({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--solid)_25%,transparent)] px-2.5 py-1 text-[11px] font-bold text-on-accent backdrop-blur">
      {children}
    </span>
  );
}

interface TalkLine {
  id: string;
  name: string;
  text: string;
}

interface Bubble {
  id: number;
  emoji: string;
}

const QUICK_EMOJI = ["❤️", "😂", "😮", "🔥", "👏"];

export function ControlRoom({
  live,
  publisher,
  onFinished,
}: {
  live: GoLiveInfo;
  publisher: LivePublisher;
  onFinished: () => void;
}) {
  const state = useSyncExternalStore(publisher.subscribe, publisher.snapshot);
  const videoRef = useRef<HTMLVideoElement>(null);
  const queryClient = useQueryClient();
  const { status, send } = useSocket();
  const { toast } = useToast();
  const { user } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  const [askFinish, setAskFinish] = useState(false);
  const [ending, setEnding] = useState(false);
  const [talk, setTalk] = useState<TalkLine[]>([]);
  const [pinned, setPinned] = useState<string | null>(null);
  const [felt, setFelt] = useState<Felt>({ likes: 0, liked: false });
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [reactOpen, setReactOpen] = useState(false);
  const bubble = useRef(0);

  useEffect(() => lockScroll(), []);

  const row = useQuery({
    queryKey: ["live", live.id],
    queryFn: () => liveService.detail(live.id),
    refetchInterval: 20_000,
    retry: false,
  });

  useEffect(() => {
    if (!row.data) return;
    setFelt((current) => ({
      likes: row.data.likes ?? current.likes,
      liked: row.data.liked ?? current.liked,
    }));
  }, [row.data]);

  useSocketEvent(["room.update", "room.gone"], (frame) => {
    const data = frame.data as { room?: string } | undefined;
    if (data?.room && data.room !== live.id) return;
    void queryClient.invalidateQueries({ queryKey: ["live", live.id] });
  });

  useSocketEvent(["room.say"], (frame) => {
    const data = frame.data as
      | { room?: string; id?: string; name?: string; text?: string }
      | undefined;
    if (!data || data.room !== live.id) return;
    const line: TalkLine = {
      id: String(data.id ?? `${Date.now()}-${talk.length}`),
      name: String(data.name ?? "Somebody"),
      text: String(data.text ?? ""),
    };
    if (!line.text.trim()) return;
    setTalk((current) => [...current, line].slice(-20));
  });

  useSocketEvent(["live.pin"], (frame) => {
    const data = frame.data as { live?: string; message?: string | null } | undefined;
    if (!data || data.live !== live.id) return;
    setPinned(data.message ?? null);
  });

  useSocketEvent(["live.hide"], (frame) => {
    const data = frame.data as { live?: string; message?: string } | undefined;
    if (!data || data.live !== live.id || !data.message) return;
    setTalk((current) => current.filter((line) => line.id !== data.message));
  });

  useSocketEvent(["room.react"], (frame) => {
    const data = frame.data as { room?: string; emoji?: string } | undefined;
    if (!data || data.room !== live.id || !data.emoji) return;
    bubble.current += 1;
    const id = bubble.current;
    setBubbles((current) => [...current, { id, emoji: String(data.emoji) }]);
    window.setTimeout(
      () => setBubbles((current) => current.filter((one) => one.id !== id)),
      2400,
    );
  });

  useSocketEvent(["live.felt"], (frame) => {
    const data = frame.data as
      | { likes?: number; liked?: boolean; user?: string; live?: string }
      | undefined;
    if (!data || (data.live && data.live !== live.id)) return;
    setFelt((current) => fromFrame(current, data, String(user?.id ?? "")));
  });

  useEffect(() => {
    if (status !== "live") return;
    send({ action: "room.watch", room: live.id });
    return () => {
      send({ action: "room.watch", room: null });
    };
  }, [status, live.id, send]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const beat = window.setInterval(() => {
      void liveService.alive(live.id).catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(beat);
  }, [live.id]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = publisher.media;
    if (video && stream) video.srcObject = stream;
  }, [publisher, state.phase]);

  function react(emoji: string) {
    setReactOpen(false);
    if (status !== "live") return;
    send({ action: "room.react", room: live.id, emoji });
  }

  async function toggleFelt() {
    const on = !felt.liked;
    setFelt(optimistic(felt, on));
    try {
      const answer = await liveService.felt(live.id, on);
      setFelt((current) => settle(current, answer));
    } catch (error) {
      setFelt(felt);
      toast({ title: errorMessage(error), tone: "error" });
    }
  }

  async function share() {
    const url = `${window.location.origin}/app/live/${live.id}`;
    const text = `${user?.name || user?.username || "Somebody"} is live: ${
      live.title || "a live"
    }\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: live.title || "Live", text, url });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast({ title: tr("Link copied"), tone: "success" });
    } catch {
      return;
    }
  }

  async function finish() {
    if (ending) return;
    setAskFinish(false);
    setEnding(true);
    try {
      await liveService.end(live.id);
    } catch (error) {
      toast({ title: errorMessage(error), tone: "error" });
    }
    publisher.stop();
    onFinished();
  }

  const viewers = row.data?.viewers ?? 0;
  const lines = talk.filter((line) => line.id !== pinned).slice(-3);
  const pinnedLine = pinned ? talk.find((line) => line.id === pinned) : undefined;

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-solid text-on-accent">
      <video
        ref={videoRef}
        className={cn("absolute inset-0 h-full w-full object-cover", state.front && "-scale-x-100")}
        playsInline
        autoPlay
        muted
      />

      <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3">
        <span className="flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[11px] font-black tracking-[0.6px] text-on-accent">
          <span className="size-1.5 rounded-full bg-[var(--on-accent)] motion-safe:animate-pulse-live" />
          {tr("LIVE")}
        </span>
        <Glass>
          <span className="num">{elapsed(live.startedAt, now)}</span>
        </Glass>
        <span className="ml-auto flex items-center gap-1.5">
          <Glass>
            <Eye className="size-3.5" />
            {count(viewers)}
          </Glass>
          <Glass>
            <Heart className="size-3.5" />
            {count(felt.likes)}
          </Glass>
        </span>
      </div>

      <div className="absolute right-3 top-16 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void toggleFelt()}
          aria-pressed={felt.liked}
          aria-label={tr("Felt")} title={tr("Felt")}
          className={cn(
            "flex size-10 items-center justify-center rounded-full backdrop-blur transition",
            felt.liked
              ? "bg-accent text-on-accent"
              : "bg-[color-mix(in_srgb,var(--solid)_35%,transparent)] text-on-accent",
          )}
        >
          <Heart className={cn("size-[18px]", felt.liked && "fill-on-accent")} />
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setReactOpen((open) => !open)}
            aria-expanded={reactOpen}
            aria-label={tr("React")} title={tr("React")}
            className="flex size-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--solid)_35%,transparent)] text-on-accent backdrop-blur"
          >
            <Smile className="size-[18px]" />
          </button>
          {reactOpen ? (
            <div className="absolute right-0 top-12 flex gap-1 rounded-full bg-[color-mix(in_srgb,var(--solid)_70%,transparent)] p-1.5 backdrop-blur">
              {QUICK_EMOJI.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => react(emoji)}
                  className="flex size-9 items-center justify-center rounded-full text-[18px] transition hover:bg-[color-mix(in_srgb,var(--on-accent)_14%,transparent)]"
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-40 right-4 flex flex-col-reverse items-center gap-1">
        {bubbles.map((one) => (
          <span
            key={one.id}
            className="text-[26px] motion-safe:animate-live-rise"
            aria-hidden
          >
            {one.emoji}
          </span>
        ))}
      </div>

      {state.phase === "failed" ? (
        <div className="absolute inset-x-0 top-16 flex justify-center px-4">
          <span className="rounded-full bg-[color-mix(in_srgb,var(--solid)_70%,transparent)] px-3 py-1.5 text-[11.5px] font-bold text-on-accent backdrop-blur">
            {tr("Reconnecting...")}
          </span>
        </div>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3">
        <div className="flex max-w-[72%] flex-col items-start gap-1">
          {pinnedLine ? (
            <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--solid)_55%,transparent)] px-2.5 py-1.5 text-[11.5px] leading-[1.4] text-on-accent backdrop-blur">
              <span className="mr-1 rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-black text-on-accent">
                {tr("Pinned")}
              </span>
              <span className="font-bold">{pinnedLine.name}</span>{" "}
              {pinnedLine.text}
            </p>
          ) : null}
          {lines.map((line) => (
            <p
              key={line.id}
              className="rounded-[12px] bg-[color-mix(in_srgb,var(--solid)_45%,transparent)] px-2.5 py-1.5 text-[11.5px] leading-[1.4] text-on-accent backdrop-blur"
            >
              <span className="font-bold">{line.name}</span> {line.text}
            </p>
          ))}
          {!pinnedLine && !lines.length ? (
            <p className="text-[11.5px] text-on-accent/65">{tr("No responds yet.")}</p>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => void publisher.flip()}
            aria-label={tr("Flip camera")} title={tr("Flip camera")}
            className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--solid)_45%,transparent)] text-on-accent backdrop-blur"
          >
            <SwitchCamera className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => publisher.setCamera(!state.camera)}
            aria-label={state.camera ? "Turn camera off" : "Turn camera on"}
            title={state.camera ? "Turn camera off" : "Turn camera on"}
            className={cn(
              "flex size-11 items-center justify-center rounded-full backdrop-blur",
              state.camera
                ? "bg-[color-mix(in_srgb,var(--solid)_45%,transparent)] text-on-accent"
                : "bg-[color-mix(in_srgb,var(--solid)_25%,transparent)] text-on-accent/70",
            )}
          >
            {state.camera ? <Video className="size-5" /> : <VideoOff className="size-5" />}
          </button>
          <button
            type="button"
            onClick={() => publisher.setMic(!state.mic)}
            aria-label={state.mic ? "Mute microphone" : "Unmute microphone"}
            title={state.mic ? "Mute microphone" : "Unmute microphone"}
            className={cn(
              "flex size-11 items-center justify-center rounded-full backdrop-blur",
              state.mic
                ? "bg-[color-mix(in_srgb,var(--solid)_45%,transparent)] text-on-accent"
                : "bg-[color-mix(in_srgb,var(--solid)_25%,transparent)] text-on-accent/70",
            )}
          >
            {state.mic ? <Mic className="size-5" /> : <MicOff className="size-5" />}
          </button>
          <button
            type="button"
            onClick={() => void share()}
            aria-label={tr("Share")} title={tr("Share")}
            className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--solid)_45%,transparent)] text-on-accent backdrop-blur"
          >
            <Share2 className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => setAskFinish(true)}
            disabled={ending}
            className="ml-1 inline-flex h-11 items-center rounded-full bg-[var(--bad)] px-4 text-[12px] font-black tracking-[0.06em] text-on-accent transition active:scale-[0.98] disabled:opacity-60"
          >
            {tr("End")}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={askFinish}
        onClose={() => setAskFinish(false)}
        onConfirm={() => void finish()}
        title={tr("End the live?")}
        body="The broadcast stops right away and the picture comes down for everybody watching."
        note="A live is not recorded, so it cannot be brought back."
        confirmLabel="End live"
        cancelLabel="Keep going"
        destructive
        loading={ending}
      />
    </div>
  );
}

export default ControlRoom;