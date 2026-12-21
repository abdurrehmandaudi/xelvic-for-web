import { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Camera,
  ChartColumn,
  Check,
  Images,
  MapPin,
  Music2,
  ShieldAlert,
  Type,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { ApiError, errorMessage } from "@/utils/errors";
import { uploadAsset } from "@/utils/upload";
import { useToast } from "@/hooks/useToast";
import { momentsService } from "@/services/moments.service";
import type { UserCard } from "@/types/api";
import { CameraCapture } from "@/features/camera/CameraCapture";
import { PartChooser } from "@/features/audio/PartChooser";
import { SoundPicker, type PickedSound } from "@/features/audio/SoundPicker";
import { hasWindow, soundWindowLabel, type SoundWindow } from "@/features/audio/audioWindow";
import { fetchAudioFile } from "@/features/audio/soundBits";
import {
  audienceIds,
  AudienceMenu,
  EVERYONE,
  MentionSheet,
  type Audience,
} from "./AudienceSheet";
import { MomentEditor } from "./MomentEditor";
import { MomentPlaceSheet } from "./MomentPlaceSheet";
import { tr } from "@/i18n/live";

type PieceKind = "image" | "video" | "note" | "poll";

interface PollDraft {
  question: string;
  options: string[];
  multi: boolean;
}

interface Piece {
  key: string;
  kind: PieceKind;
  file?: File;
  url?: string;
  body?: string;
  poll?: PollDraft;
  people: UserCard[];
  place: string;
}

let serial = 0;
const nextKey = () => `p${(serial += 1)}`;

function firstField(fields: Record<string, string | string[]>): string {
  for (const value of Object.values(fields ?? {})) {
    const line = Array.isArray(value) ? value.find((row) => String(row).trim()) : value;
    if (line && String(line).trim()) return String(line).trim();
  }
  return "";
}

export function ComposeMoment({
  open,
  onClose,
  onPosted,
  seed = [],
}: {
  open: boolean;
  onClose: () => void;
  onPosted: () => void;
  seed?: File[];
}) {
  const { toast } = useToast();
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [audience, setAudience] = useState<Audience>(EVERYONE);
  const [sensitive, setSensitive] = useState(false);
  const [writing, setWriting] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [notePeople, setNotePeople] = useState<UserCard[]>([]);
  const [sound, setSound] = useState<{ track: PickedSound; startMs: number; endMs: number } | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [partTrack, setPartTrack] = useState<PickedSound | null>(null);
  const [partFrom, setPartFrom] = useState({ startMs: 0, endMs: 0 });
  const [partOpen, setPartOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editing, setEditing] = useState<{ files: File[]; key: string | null } | null>(null);
  const [mentionFor, setMentionFor] = useState<string | null>(null);
  const [placeFor, setPlaceFor] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multi, setMulti] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const piecesRef = useRef<Piece[]>([]);
  piecesRef.current = pieces;
  const seedRef = useRef<File[]>([]);

  useEffect(() => {
    seedRef.current = seed;
  }, [seed]);

  useEffect(() => {
    if (!open) return;
    piecesRef.current.forEach((piece) => {
      if (piece.url) URL.revokeObjectURL(piece.url);
    });
    setPieces(
      seedRef.current.map((file) => ({
        key: nextKey(),
        kind: file.type.startsWith("video/") ? ("video" as const) : ("image" as const),
        file,
        url: URL.createObjectURL(file),
        people: [],
        place: "",
      })),
    );
    setAudience(EVERYONE);
    setSensitive(false);
    setWriting(false);
    setNoteText("");
    setNotePeople([]);
    setSound(null);
    setEditing(null);
    setMentionFor(null);
    setPlaceFor(null);
    setPollOpen(false);
    setQuestion("");
    setOptions(["", ""]);
    setMulti(false);
    setBusy(false);
    setStage("");
    setProgress(0);
  }, [open]);

  useEffect(() => {
    if (!writing) return;
    const timer = window.setTimeout(() => noteBox.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [writing]);

  useEffect(
    () => () => {
      piecesRef.current.forEach((piece) => {
        if (piece.url) URL.revokeObjectURL(piece.url);
      });
    },
    [],
  );

  const ready = pieces.length > 0;
  const pollReady =
    question.trim().length > 0 &&
    options.filter((option) => option.trim()).length >= 2 &&
    new Set(options.map((option) => option.trim().toLowerCase()).filter(Boolean)).size >= 2;
  const mentioned = mentionFor === "note" ? notePeople : pieces.find((piece) => piece.key === mentionFor)?.people ?? [];
  const placing = placeFor ? pieces.find((piece) => piece.key === placeFor) ?? null : null;
  const span = useMemo(() => (sound ? soundWindowLabel(sound.startMs, sound.endMs) : ""), [sound]);

  function addFiles(files: File[]) {
    if (!files.length) return;
    setEditing({ files, key: null });
  }

  function seat(files: File[], key: string | null) {
    if (key) {
      const file = files[0];
      if (!file) return;
      setPieces((current) =>
        current.map((piece) =>
          piece.key === key
            ? {
                ...piece,
                file,
                url: URL.createObjectURL(file),
                kind: file.type.startsWith("video/") ? "video" : "image",
              }
            : piece,
        ),
      );
      return;
    }
    setPieces((current) => [
      ...current,
      ...files.slice(0, 8 - current.length).map((file) => ({
        key: nextKey(),
        kind: file.type.startsWith("video/") ? ("video" as const) : ("image" as const),
        file,
        url: URL.createObjectURL(file),
        people: [],
        place: "",
      })),
    ]);
  }

  function writeNote() {
    const body = noteText.trim();
    if (!body) return;
    setPieces((current) => [
      ...current,
      { key: nextKey(), kind: "note", body, people: notePeople, place: "" },
    ]);
    setNoteText("");
    setNotePeople([]);
    setWriting(false);
  }

  function addPoll() {
    if (!pollReady) return;
    setPieces((current) => [
      ...current,
      {
        key: nextKey(),
        kind: "poll",
        poll: { question: question.trim(), options: options.map((option) => option.trim()).filter(Boolean), multi },
        people: [],
        place: "",
      },
    ]);
    setQuestion("");
    setOptions(["", ""]);
    setMulti(false);
    setPollOpen(false);
  }

  function forget(key: string) {
    setPieces((current) =>
      current.filter((piece) => {
        if (piece.key !== key) return true;
        if (piece.url) URL.revokeObjectURL(piece.url);
        return false;
      }),
    );
  }

  function patch(key: string, next: Partial<Piece>) {
    setPieces((current) => current.map((piece) => (piece.key === key ? { ...piece, ...next } : piece)));
  }

  async function musicKeys() {
    const chosen = sound;
    if (!chosen) return null;
    const id =
      chosen.track.assetId ??
      String((await uploadAsset(await fetchAudioFile(chosen.track), { kind: "audio" })).id);
    return {
      sound: id,
      ...(chosen.track.assetId
        ? {}
        : {
            sound_source_kind: chosen.track.source === "drop" ? "drop" : "track",
            sound_source_id: String(chosen.track.id),
          }),
      ...(hasWindow(chosen.startMs, chosen.endMs)
        ? { sound_start_ms: Math.round(chosen.startMs), sound_end_ms: Math.round(chosen.endMs) }
        : {}),
    };
  }

  async function post() {
    if (busy || !pieces.length) return;
    setBusy(true);
    setProgress(0);
    setStage("");
    try {
      const music = await musicKeys();
      const items: Record<string, unknown>[] = [];
      for (const [index, piece] of pieces.entries()) {
        setStage(`${index + 1} of ${pieces.length}`);
        setProgress(index / pieces.length);
        if (piece.kind === "poll" && piece.poll) {
          items.push({
            kind: "poll",
            poll: {
              question: piece.poll.question,
              multi_select: piece.poll.multi,
              options: piece.poll.options.map((option) => ({ text: option })),
            },
          });
          continue;
        }
        if (piece.kind === "note") {
          items.push({
            kind: "text",
            body: piece.body ?? "",
            ...(piece.place ? { place: piece.place } : {}),
            ...(piece.people.length ? { mentions: piece.people.map((person) => person.id) } : {}),
            ...(music ?? {}),
          });
          continue;
        }
        if (!piece.file) continue;
        const asset = await uploadAsset(piece.file);
        items.push({
          kind: piece.kind,
          asset: asset.id,
          ...(piece.place ? { place: piece.place } : {}),
          ...(piece.people.length ? { mentions: piece.people.map((person) => person.id) } : {}),
          ...(music ?? {}),
        });
        setProgress((index + 1) / pieces.length);
      }
      setStage("Putting it up");
      await momentsService.post({
        items,
        audience: audience.mode,
        ...(audience.mode === "everyone" ? {} : { audience_users: audienceIds(audience) }),
        ...(sensitive ? { sensitive: true } : {}),
      });
      toast({ title: tr("Your moment is up"), tone: "success" });
      onPosted();
      onClose();
    } catch (error) {
      const said = error instanceof ApiError ? firstField(error.fields) : "";
      toast({
        title: tr("That moment did not post"),
        description: said ? `${errorMessage(error)} ${said}` : errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(false);
      setStage("");
      setProgress(0);
    }
  }

  function openPart(track: PickedSound, from = { startMs: 0, endMs: 0 }) {
    setPartTrack(track);
    setPartFrom(from);
    setPartOpen(true);
  }

  function applyPart(window: SoundWindow) {
    if (!partTrack) return;
    setSound({ track: partTrack, startMs: window.startMs, endMs: window.endMs });
    setPartOpen(false);
    setPartTrack(null);
  }

  const choices = [
    { key: "camera", icon: Camera, label: "Camera", run: () => setCameraOpen(true) },
    { key: "clip", icon: Video, label: "Clip", run: () => setCameraOpen(true) },
    { key: "gallery", icon: Images, label: "Gallery", run: () => input.current?.click() },
    { key: "note", icon: Type, label: "Note", run: () => setWriting((value) => !value) },
    { key: "poll", icon: ChartColumn, label: "Poll", run: () => setPollOpen(true) },
    { key: "audio", icon: Music2, label: "Audio", run: () => setSoundOpen(true) },
  ];

  return (
    <>
      <Modal
        open={open}
        onClose={busy ? () => undefined : onClose}
        size="full"
        hideClose
        className="md:h-auto md:max-h-[min(100dvh-48px,880px)] md:max-w-[560px] md:rounded-[20px]"
      >
        <div className="flex h-full min-h-0 flex-col bg-[var(--page)] md:bg-card">
          <header className="flex items-center gap-1.5 border-b border-line px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-4 md:pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label={tr("Close")} title={tr("Close")}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-dim transition hover:bg-ink-5 disabled:opacity-40"
            >
              <X className="size-5" aria-hidden />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{tr("New moment")}</h1>
            <AudienceMenu value={audience} onPick={setAudience} disabled={busy} compact />
            <Button onClick={() => void post()} loading={busy} disabled={!ready} size="sm">
              {tr("Put up")}
            </Button>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {busy ? (
              <div>
                <span className="block h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  <span className="block h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
                </span>
                <p className="mt-1.5 text-[12px] text-dim">
                  {stage ? `Uploading ${stage}` : "Putting it up"}
                </p>
              </div>
            ) : null}

            {pieces.map((piece) => (
              <div key={piece.key} className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (piece.file) setEditing({ files: [piece.file], key: piece.key });
                  }}
                  disabled={busy || !piece.file}
                  aria-label={piece.file ? `Edit ${piece.kind}` : piece.kind}
                  title={piece.file ? `Edit ${piece.kind}` : piece.kind}
                  className="relative block size-[68px] shrink-0 overflow-hidden rounded-[12px] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
                >
                  {piece.url && piece.kind === "image" ? (
                    <img src={piece.url} alt="" className="size-full object-cover" />
                  ) : piece.url && piece.kind === "video" ? (
                    <video src={piece.url} className="size-full object-cover" muted playsInline preload="metadata" />
                  ) : piece.kind === "note" ? (
                    <span className="line-clamp-4 p-2 text-left text-[11px] leading-[1.3] text-ink">{piece.body}</span>
                  ) : (
                    <span className="flex size-full flex-col p-2 text-left">
                      <ChartColumn className="size-[18px] text-accent" aria-hidden />
                      <span className="mt-1 line-clamp-3 text-[11px] leading-[1.3] text-ink">{piece.poll?.question}</span>
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="pt-1 text-[13px] font-semibold text-dim">
                    {piece.kind === "note"
                      ? "A note"
                      : piece.kind === "poll"
                        ? piece.poll?.multi
                          ? "Pick many"
                          : "Pick one"
                        : piece.kind === "video"
                          ? "Clip"
                          : "Picture"}
                  </p>
                  {piece.kind !== "poll" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setMentionFor(piece.key)}
                        disabled={busy}
                        className="flex w-full items-center gap-1 text-left"
                      >
                        <AtSign className="size-[13px] shrink-0 text-accent" aria-hidden />
                        <span className={cn("truncate text-[11.5px]", piece.people.length ? "text-ink" : "text-dim")}>
                          {piece.people.length ? piece.people.map((person) => `@${person.username}`).join(", ") : "Name people"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlaceFor(piece.key)}
                        disabled={busy}
                        className="flex w-full items-center gap-1 text-left"
                      >
                        <MapPin className="size-[13px] shrink-0 text-accent" aria-hidden />
                        <span className={cn("truncate text-[11.5px]", piece.place ? "text-ink" : "text-dim")}>
                          {piece.place || "Add a place"}
                        </span>
                        {piece.place ? (
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label={tr("Take the place off")} title={tr("Take the place off")}
                            onClick={(event) => {
                              event.stopPropagation();
                              patch(piece.key, { place: "" });
                            }}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter" && event.key !== " ") return;
                              event.stopPropagation();
                              patch(piece.key, { place: "" });
                            }}
                            className="flex size-6 shrink-0 items-center justify-center rounded-full text-dim transition hover:text-ink"
                          >
                            <X className="size-3.5" aria-hidden />
                          </span>
                        ) : null}
                      </button>
                    </>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => forget(piece.key)}
                  disabled={busy}
                  aria-label={tr("Take it out")} title={tr("Take it out")}
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition hover:text-ink disabled:opacity-40"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ))}

            {writing ? (
              <div className="rounded-[14px] border border-line bg-card p-3">
                <textarea
                  ref={noteBox}
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  rows={3}
                  maxLength={2200}
                  placeholder={tr("Write it in the frame...")}
                  className="w-full resize-none border-0 bg-transparent text-[17px] font-semibold leading-[1.3] outline-none placeholder:font-normal placeholder:text-dim"
                />
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMentionFor("note")}
                    className="flex min-w-0 flex-1 items-center gap-1 text-left"
                  >
                    <AtSign className="size-[13px] shrink-0 text-accent" aria-hidden />
                    <span className={cn("truncate text-[11.5px]", notePeople.length ? "text-ink" : "text-dim")}>
                      {notePeople.length ? notePeople.map((person) => `@${person.username}`).join(", ") : "Name people"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={writeNote}
                    disabled={!noteText.trim()}
                    aria-label={tr("Add the note")} title={tr("Add the note")}
                    className="flex size-9 items-center justify-center rounded-full text-accent transition hover:bg-[var(--accent-soft)] disabled:text-dim"
                  >
                    <Check className="size-5" aria-hidden />
                  </button>
                </div>
              </div>
            ) : null}

            {sound ? (
              <div className="flex items-center gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-2">
                <Music2 className="size-[18px] shrink-0 text-accent" aria-hidden />
                <button
                  type="button"
                  onClick={() => openPart(sound.track, { startMs: sound.startMs, endMs: sound.endMs })}
                  disabled={busy}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-[13px] font-semibold">
                    {sound.track.title}
                    {span ? ` · ${span}` : ""}
                  </span>
                  <span className="block truncate text-[11.5px] text-dim">{sound.track.artist}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSound(null)}
                  disabled={busy}
                  aria-label={tr("Take the audio off")} title={tr("Take the audio off")}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSoundOpen(true)}
                disabled={busy}
                className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-accent transition hover:opacity-80"
              >
                <Music2 className="size-[17px]" aria-hidden /> {tr("Add audio")}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSensitive((value) => !value)}
              aria-pressed={sensitive}
              disabled={busy}
              className="flex w-full items-start gap-2.5 rounded-[12px] border border-line bg-card p-3 text-left transition"
            >
              <ShieldAlert className={cn("mt-0.5 size-[17px] shrink-0", sensitive ? "text-accent" : "text-dim")} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold">{tr("Mark as sensitive")}</span>
                <span className="mt-0.5 block text-[12px] leading-[1.35] text-dim">
                  {tr("Adult, violent or graphic. Readers are asked before it is drawn.")}
                </span>
              </span>
              <span className={cn("shrink-0 text-[12.5px] font-bold", sensitive ? "text-accent" : "text-dim")}>
                {sensitive ? "Turn off" : "Turn on"}
              </span>
            </button>
          </div>

          <div className="border-t border-line px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 md:pb-2">
            <div className="flex items-stretch justify-evenly">
              {choices.map((choice) => {
                const Icon = choice.icon;
                const active =
                  (choice.key === "note" && writing) ||
                  (choice.key === "audio" && Boolean(sound));
                return (
                  <button
                    key={choice.key}
                    type="button"
                    onClick={choice.run}
                    disabled={busy}
                    className={cn(
                      "flex w-full flex-col items-center gap-1 rounded-[12px] py-2 transition hover:bg-ink-5 disabled:opacity-40",
                      active && "bg-[var(--accent-soft)]",
                    )}
                  >
                    <Icon className={cn("size-[22px]", active ? "text-accent" : "text-ink")} aria-hidden />
                    <span className="text-[11.5px] text-dim">{choice.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        multiple
        className="sr-only"
        onChange={(event) => {
          addFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />

      <MentionSheet
        open={mentionFor !== null}
        chosen={mentioned}
        onClose={() => setMentionFor(null)}
        onPick={(people) => {
          if (mentionFor === "note") setNotePeople(people);
          else if (mentionFor) patch(mentionFor, { people });
        }}
      />

      <MomentPlaceSheet
        open={placing !== null}
        current={placing?.place || null}
        onClose={() => setPlaceFor(null)}
        onPick={(place) => {
          if (placeFor) patch(placeFor, { place });
        }}
      />

      {editing ? (
        <MomentEditor
          files={editing.files}
          onDone={(files) => {
            const key = editing.key;
            setEditing(null);
            seat(files, key);
          }}
        />
      ) : null}

      <CameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onPosted={onPosted}
        onMediaReady={(file, kind) => {
          setCameraOpen(false);
          setPieces((current) => [
            ...current,
            {
              key: nextKey(),
              kind,
              file,
              url: URL.createObjectURL(file),
              people: [],
              place: "",
            },
          ]);
        }}
      />

      <SoundPicker
        open={soundOpen}
        selectedId={sound ? String(sound.track.id) : null}
        onClose={() => setSoundOpen(false)}
        onPick={(track) => {
          setSoundOpen(false);
          openPart(track);
        }}
      />

      <PartChooser
        open={partOpen}
        track={partTrack}
        knownDurationMs={(partTrack?.seconds ?? 0) * 1000}
        initialStartMs={partFrom.startMs}
        initialEndMs={partFrom.endMs}
        onApply={applyPart}
        onClose={() => {
          setPartOpen(false);
          setPartTrack(null);
        }}
      />

      <Modal
        open={pollOpen}
        onClose={() => setPollOpen(false)}
        title={tr("Ask a poll")}
        description="It goes up as one piece of this moment."
        size="sm"
      >
        <div className="space-y-3 px-4 pb-4">
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            rows={2}
            maxLength={200}
            placeholder={tr("What do you want to ask?")}
            className="w-full resize-none rounded-[14px] border border-line bg-paper p-3.5 text-[16px] font-semibold leading-6 outline-none transition placeholder:font-normal placeholder:text-dim focus:border-accent focus:shadow-field-focus"
          />
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                value={option}
                onChange={(event) =>
                  setOptions((current) => current.map((row, at) => (at === index ? event.target.value : row)))
                }
                maxLength={80}
                placeholder={`Option ${index + 1}`}
                className="h-11 min-w-0 flex-1 rounded-control border border-line bg-card px-3 text-[14px] outline-none transition focus:border-accent focus:shadow-field-focus"
              />
              {options.length > 2 ? (
                <button
                  type="button"
                  onClick={() => setOptions((current) => current.filter((_, at) => at !== index))}
                  aria-label={`Remove option ${index + 1}`} title={`Remove option ${index + 1}`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>
          ))}
          {options.length < 6 ? (
            <button
              type="button"
              onClick={() => setOptions((current) => [...current, ""])}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-control border border-dashed border-line text-[13.5px] font-semibold text-dim transition hover:border-accent hover:text-accent"
            >
              {tr("Add option")}
            </button>
          ) : null}
          <div className="flex gap-2">
            {[
              { key: false, label: "Pick one" },
              { key: true, label: "Pick many" },
            ].map((row) => (
              <button
                key={String(row.key)}
                type="button"
                onClick={() => setMulti(row.key)}
                aria-pressed={multi === row.key}
                className={cn(
                  "h-8 flex-1 rounded-full border px-3.5 text-[12.5px] font-semibold transition",
                  multi === row.key
                    ? "border-accent bg-[var(--accent-soft)] text-accent"
                    : "border-line bg-card text-dim hover:text-ink",
                )}
              >
                {row.label}
              </button>
            ))}
          </div>
          <Button onClick={addPoll} disabled={!pollReady} className="w-full">
            {tr("Add poll")}
          </Button>
        </div>
      </Modal>
    </>
  );
}
