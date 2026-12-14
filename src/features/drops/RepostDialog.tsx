import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, LoaderCircle, Repeat2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { AuthedImage } from "@/components/media/Media";
import { dropsService } from "@/services/drops.service";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import type { Drop } from "@/types/api";
import { dropBase, dropIsVibe } from "./model";
import {
  MAX_REPOST_THOUGHTS,
  repostErrorText,
  thoughtsWithinLimit,
} from "./repost";

export interface RepostState {
  reposted: boolean;
  reposts: number;
  thoughts: string;
}

/**
 * Repost with thoughts — the one composer for passing a Drop or Vibe on.
 *
 * The main action always opens here so a repost with no words is one tap and a
 * repost with words is the same dialog. Already-reposted opens on the current
 * words, where they can be edited or cleared (an empty body clears them) and
 * Undo takes the repost back. The original is shown with its own author and
 * media so attribution stays on the original creator, never the reposter.
 */
export function RepostDialog({
  drop,
  open,
  onClose,
  reposted,
  thoughts,
  onSync,
  onChanged,
}: {
  drop: Drop;
  open: boolean;
  onClose: () => void;
  reposted: boolean;
  thoughts: string;
  /** The server's fresh status, folded back into the control's count/state. */
  onSync: (state: RepostState) => void;
  onChanged: (state: RepostState) => void;
}) {
  const base = dropBase(drop);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(thoughts);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState<"save" | "undo" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setDraft(thoughts);
    setActionError(null);
    setLoadError(null);
    setLoading(true);
    dropsService
      .repostStatus(base, drop.id)
      .then((answer) => {
        if (!alive) return;
        const next: RepostState = {
          reposted: Boolean(answer.reposted),
          reposts: answer.reposts ?? 0,
          thoughts: answer.thoughts ?? "",
        };
        setDraft(next.thoughts);
        onSync(next);
      })
      .catch((error) => {
        if (alive) setLoadError(repostErrorText(error));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // `thoughts` seeds the field once per opening; the status read is the
    // authoritative copy and including it here would refetch as `onSync` folds
    // the answer back into the parent's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, base, drop.id, tick]);

  const trimmed = draft.trim();
  const tooLong = !thoughtsWithinLimit(draft);
  const changed = trimmed !== thoughts.trim();
  const busyNow = busy !== null || loading;
  const canSave = !busyNow && !tooLong && (!reposted || changed);
  const author = drop.author;
  const authorName = author.name || author.username;
  const kind = dropIsVibe(drop) ? "Vibe" : "Drop";
  const still = drop.asset?.thumbnail_url ?? drop.asset?.content_url ?? null;

  async function save() {
    if (busy || loading) return;
    if (!thoughtsWithinLimit(draft)) {
      setActionError(`Thoughts can be up to ${MAX_REPOST_THOUGHTS} characters.`);
      return;
    }
    setBusy("save");
    setActionError(null);
    try {
      const answer = await dropsService.repost(base, drop.id, trimmed);
      const next: RepostState = {
        reposted: Boolean(answer.reposted),
        reposts: answer.reposts ?? 0,
        thoughts: answer.thoughts ?? "",
      };
      onChanged(next);
      void queryClient.invalidateQueries({ queryKey: ["profile-reposts"] });
      toast({
        title: reposted
          ? trimmed
            ? "Repost updated."
            : "Thoughts cleared."
          : trimmed
            ? "Reposted with your thoughts."
            : "Reposted.",
        tone: "success",
      });
      onClose();
    } catch (error) {
      setActionError(repostErrorText(error));
    } finally {
      setBusy(null);
    }
  }

  async function undo() {
    if (busy || loading) return;
    setBusy("undo");
    setActionError(null);
    try {
      const answer = await dropsService.undoRepost(base, drop.id);
      const next: RepostState = {
        reposted: false,
        reposts: answer.reposts ?? 0,
        thoughts: "",
      };
      onChanged(next);
      void queryClient.invalidateQueries({ queryKey: ["profile-reposts"] });
      toast({ title: "Repost undone.", tone: "success" });
      onClose();
    } catch (error) {
      setActionError(repostErrorText(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={reposted ? "Edit repost" : "Repost"}
      description={
        reposted
          ? "Update your thoughts or take the repost back."
          : "Share this on your profile, with an optional thought."
      }
      size="md"
    >
      <div className="space-y-3.5 px-4 pb-4 pt-3">
        {/* The original, with its own creator and media, never the reposter. */}
        <div className="flex gap-3 rounded-[16px] border border-line bg-[color-mix(in_srgb,var(--ink)_2%,var(--card))] p-3">
          {still ? (
            <AuthedImage
              src={still}
              alt=""
              className="size-16 shrink-0 overflow-hidden rounded-[12px]"
              imgClassName="size-full object-cover"
              quiet
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Avatar user={author} size={24} />
              <span className="min-w-0 truncate text-[12.5px] font-extrabold" dir="auto">
                {authorName}
              </span>
              <span className="truncate text-[11.5px] text-dim">@{author.username}</span>
              <span className="ml-auto shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-accent">
                {kind}
              </span>
            </div>
            {drop.body?.trim() ? (
              <p
                className="mt-1.5 line-clamp-3 whitespace-pre-wrap break-words text-[12.5px] leading-5 text-dim"
                dir="auto"
              >
                {drop.body.trim()}
              </p>
            ) : (
              <p className="mt-1.5 text-[12px] italic text-dim">
                {kind === "Vibe" ? "A clip on Xelvic" : "A post on Xelvic"}
              </p>
            )}
          </div>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-[12px] border border-[color-mix(in_srgb,var(--bad)_26%,var(--line))] bg-[color-mix(in_srgb,var(--bad)_8%,var(--card))] px-3 py-2.5 text-[12.5px] text-ink"
          >
            <AlertTriangle className="size-4 shrink-0 text-[var(--bad)]" aria-hidden />
            <span className="min-w-0 flex-1">{loadError}</span>
            <button
              type="button"
              onClick={() => setTick((value) => value + 1)}
              className="shrink-0 rounded-full border border-line bg-card px-3 py-1 text-[11.5px] font-bold text-ink transition hover:bg-ink-6"
            >
              Retry
            </button>
          </div>
        ) : null}

        <div>
          <label
            htmlFor={`repost-thoughts-${drop.id}`}
            className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-dim"
          >
            Your thoughts (optional)
          </label>
          <textarea
            id={`repost-thoughts-${drop.id}`}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (actionError) setActionError(null);
            }}
            placeholder="Say something about this…"
            maxLength={MAX_REPOST_THOUGHTS}
            rows={3}
            dir="auto"
            autoFocus
            disabled={busy !== null || loading}
            aria-invalid={tooLong}
            aria-describedby={`repost-thoughts-count-${drop.id}`}
            className={cn(
              "w-full resize-none rounded-[14px] border border-line bg-card px-3.5 py-2.5 text-[14px] leading-6 text-ink outline-none transition-[border-color,box-shadow] placeholder:text-dim focus:border-accent focus:shadow-field-focus disabled:opacity-60",
              tooLong && "border-[var(--bad)]",
            )}
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] text-dim">
              {loading ? (
                <span className="inline-flex items-center gap-1.5">
                  <LoaderCircle className="size-3 animate-spin" aria-hidden />
                  Checking your repost…
                </span>
              ) : reposted ? (
                "Clear the words and save to make it a plain repost."
              ) : (
                "Leave empty for a plain repost."
              )}
            </span>
            <span
              id={`repost-thoughts-count-${drop.id}`}
              className={cn(
                "num shrink-0 text-[11px] tabular-nums",
                tooLong ? "font-bold text-[var(--bad)]" : "text-dim",
              )}
            >
              {draft.length}/{MAX_REPOST_THOUGHTS}
            </span>
          </div>
        </div>

        {actionError ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[12px] border border-[color-mix(in_srgb,var(--bad)_26%,var(--line))] bg-[color-mix(in_srgb,var(--bad)_8%,var(--card))] px-3 py-2.5 text-[12.5px] leading-5 text-ink"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--bad)]" aria-hidden />
            <span>{actionError}</span>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {reposted ? (
            <Button
              variant="danger"
              size="md"
              className="mr-auto"
              loading={busy === "undo"}
              disabled={busyNow}
              onClick={() => void undo()}
              icon={<Repeat2 className="size-4" aria-hidden />}
            >
              Undo repost
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="md"
            disabled={busy !== null}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            size="md"
            loading={busy === "save"}
            disabled={!canSave}
            onClick={() => void save()}
            icon={<Repeat2 className="size-4" aria-hidden />}
          >
            {reposted ? "Update" : "Repost"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
