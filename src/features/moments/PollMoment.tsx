import { useEffect, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import { uploadAsset } from "@/utils/upload";
import { useToast } from "@/hooks/useToast";
import { momentsService } from "@/services/moments.service";
import type { Asset } from "@/types/api";
import {
  audienceIds,
  audienceLabel,
  AudienceSheet,
  EVERYONE,
  type Audience,
} from "./AudienceSheet";
import { tr } from "@/i18n/live";

/**
 * A moment that asks a question and counts the taps.
 *
 * Ported from `poll_moment.dart`. What leaves here is a single `poll` item put
 * up the way the composer puts one up — the question, the one-or-many choice,
 * and the options. There is no upload unless an option carries a picture, so
 * the send is one call and not a bar.
 *
 * Its own door beside Write, on the same rule: a poll is not a file off the
 * roll, so it is not reached by backing out of the picker.
 */

interface Option {
  key: number;
  text: string;
  image: File | null;
  preview: string | null;
}

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

function blankOption(key: number, text = ""): Option {
  return { key, text, image: null, preview: null };
}

let nextKey = 1;

export function PollMoment({
  open,
  onClose,
  onPosted,
}: {
  open: boolean;
  onClose: () => void;
  onPosted: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [multi, setMulti] = useState(false);
  const [audience, setAudience] = useState<Audience>(EVERYONE);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const pickers = useRef(new Map<number, HTMLInputElement | null>());

  useEffect(() => {
    if (!open) return;
    setQuestion("");
    setOptions([blankOption(nextKey++), blankOption(nextKey++)]);
    setMulti(false);
    setAudience(EVERYONE);
    setBusy(false);
  }, [open]);

  // A preview is an object URL the browser will not free on its own.
  const previews = useRef(new Set<string>());
  useEffect(
    () => () => {
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current.clear();
    },
    [],
  );

  const filled = options.filter((option) => option.text.trim());
  const ready = question.trim().length > 0 && filled.length >= MIN_OPTIONS;

  function setOption(key: number, change: Partial<Option>) {
    setOptions((current) => current.map((option) => (option.key === key ? { ...option, ...change } : option)));
  }

  function addOption() {
    if (options.length >= MAX_OPTIONS) return;
    setOptions((current) => [...current, blankOption(nextKey++)]);
  }

  function removeOption(key: number) {
    if (options.length <= MIN_OPTIONS) return;
    const gone = options.find((option) => option.key === key);
    if (gone?.preview) {
      URL.revokeObjectURL(gone.preview);
      previews.current.delete(gone.preview);
    }
    setOptions((current) => current.filter((option) => option.key !== key));
  }

  function givePicture(key: number, file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: tr("An option picture has to be a photo."), tone: "error" });
      return;
    }
    const previous = options.find((option) => option.key === key)?.preview;
    if (previous) {
      URL.revokeObjectURL(previous);
      previews.current.delete(previous);
    }
    const preview = URL.createObjectURL(file);
    previews.current.add(preview);
    setOption(key, { image: file, preview });
  }

  async function post() {
    if (busy) return;
    if (!ready) {
      toast({ title: tr("Write a question and at least two options."), tone: "error" });
      return;
    }
    setBusy(true);
    try {
      const lines: { text: string; image?: string }[] = [];
      for (const option of filled) {
        let image: Asset | null = null;
        if (option.image) image = await uploadAsset(option.image);
        lines.push({ text: option.text.trim(), ...(image ? { image: image.id } : {}) });
      }
      await momentsService.post({
        items: [
          {
            kind: "poll",
            poll: { question: question.trim(), multi_select: multi, options: lines },
          },
        ],
        audience: audience.mode,
        ...(audience.mode === "everyone" ? {} : { audience_users: audienceIds(audience) }),
      });
      toast({ title: tr("Your poll is up"), tone: "success" });
      onPosted();
      onClose();
    } catch (error) {
      toast({ title: tr("That poll did not post"), description: errorMessage(error), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={busy ? () => undefined : onClose}
        size="full"
        hideClose
        className="md:h-auto md:max-h-[min(100dvh-48px,880px)] md:max-w-[560px] md:rounded-[20px]"
      >
        <div className="flex min-h-[100dvh] flex-col bg-[var(--page)] md:min-h-0">
          <header className="flex items-center gap-1.5 border-b border-line px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-5 md:pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-dim transition-[background-color,color] duration-150 hover:bg-ink-6 hover:text-ink"
              aria-label={tr("Close")} title={tr("Close")}
            >
              <X className="size-5" />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">
              {tr("Ask a poll")}
            </h1>
            <button
              type="button"
              onClick={() => setAudienceOpen(true)}
              disabled={busy}
              className="rounded-full border border-line px-3 py-1.5 text-[12.5px] font-semibold text-dim transition-colors duration-150 hover:border-[color-mix(in_srgb,var(--ink)_22%,transparent)] hover:text-ink"
              aria-label={`Who this is for: ${audienceLabel(audience)}`}
              title={`Who this is for: ${audienceLabel(audience)}`}
            >
              {audienceLabel(audience)}
            </button>
            <Button onClick={() => void post()} loading={busy} disabled={!ready} size="sm">
              {tr("Put up")}
            </Button>
          </header>

          <div className="mx-auto w-full max-w-[560px] flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-5">
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={200}
              rows={2}
              autoFocus
              placeholder={tr("Ask something")}
              aria-label={tr("The question")} title={tr("The question")}
              className="block min-h-[82px] w-full resize-none rounded-control border border-line bg-card px-3.5 py-2.5 text-[16px] font-semibold leading-6 text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-normal placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus"
            />

            <div className="space-y-2.5">
              {options.map((option, index) => (
                <div key={option.key} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => pickers.current.get(option.key)?.click()}
                    aria-label={option.preview ? "Change this option's picture" : "Put a picture on this option"}
                    title={option.preview ? "Change this option's picture" : "Put a picture on this option"}
                    className={cn(
                      "relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border text-dim transition-colors duration-150",
                      option.preview ? "border-line" : "border-dashed border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-accent hover:text-accent",
                    )}
                  >
                    {option.preview ? (
                      <img src={option.preview} alt="" className="size-full object-cover" />
                    ) : (
                      <ImagePlus className="size-[17px]" />
                    )}
                  </button>
                  <input
                    ref={(node) => {
                      pickers.current.set(option.key, node);
                    }}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(event) => {
                      givePicture(option.key, event.target.files?.[0] ?? null);
                      event.target.value = "";
                    }}
                  />
                  <input
                    value={option.text}
                    onChange={(event) => setOption(option.key, { text: event.target.value })}
                    maxLength={80}
                    placeholder={`Option ${index + 1}`}
                    aria-label={`Option ${index + 1}`}
                    title={`Option ${index + 1}`}
                    className="h-11 min-w-0 flex-1 rounded-control border border-line bg-card px-3.5 text-[14px] text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus"
                  />
                  {options.length > MIN_OPTIONS ? (
                    <button
                      type="button"
                      onClick={() => removeOption(option.key)}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition-[background-color,color] duration-150 hover:bg-ink-6 hover:text-ink"
                      aria-label={`Remove option ${index + 1}`}
                      title={`Remove option ${index + 1}`}
                    >
                      <X className="size-4" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            {options.length < MAX_OPTIONS ? (
              <button
                type="button"
                onClick={addOption}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-control border border-dashed border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[13px] font-semibold text-dim transition-colors duration-150 hover:border-accent hover:text-accent"
              >
                <Plus className="size-4" /> {tr("Add option")}
              </button>
            ) : null}

            <div className="flex items-center gap-2 pt-1">
              <ChoiceChip label="One choice" on={!multi} onClick={() => setMulti(false)} />
              <ChoiceChip label="Many choices" on={multi} onClick={() => setMulti(true)} />
            </div>
            <p className="text-[11.5px] leading-5 text-dim">
              {multi
                ? "People may pick more than one answer."
                : "People may pick one answer, and tapping it again takes the answer back."}
            </p>
            {busy ? (
              <p className="flex items-center gap-2 text-[12px] text-dim">
                <LoaderCircle className="size-4 animate-spin" /> {tr("Putting it up...")}
              </p>
            ) : null}
          </div>
        </div>
      </Modal>

      <AudienceSheet
        open={audienceOpen}
        value={audience}
        onClose={() => setAudienceOpen(false)}
        onPick={setAudience}
      />
    </>
  );
}

function ChoiceChip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "h-8 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors duration-150",
        on
          ? "border-accent bg-[var(--accent-soft)] text-accent"
          : "border-line bg-card text-dim hover:border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:text-ink",
      )}
    >
      {label}
    </button>
  );
}