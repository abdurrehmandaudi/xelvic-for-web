import { useCallback, useEffect, useId, useState } from "react";
import { Film, Headphones, Type } from "lucide-react";
import { cn } from "@/utils/cn";
import { Spinner } from "@/components/ui/Button";
import { AuthedImage } from "@/components/media/Media";
import { Modal } from "@/components/overlays/Modal";
import { VerifiedTick } from "@/components/icons/Tick";
import { dropsService, type RepostState } from "@/services/drops.service";
import { isMissingRoute } from "@/utils/errors";
import {
  canRepost,
  dropBase,
  dropIsSound,
  dropIsVibe,
  dropStill,
  repostTrouble,
} from "./model";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const THOUGHTS_MAX = 500;

export function RepostComposer({
  drop,
  open,
  onClose,
  onSaved,
}: {
  drop: Drop;
  open: boolean;
  onClose: () => void;
  onSaved?: (state: RepostState) => void;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [wasReposted, setWasReposted] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const field = useId();
  const base = dropBase(drop);

  const load = useCallback(async () => {
    setLoading(true);
    setTrouble(null);
    try {
      const state = await dropsService.repostStatus(base, drop.id);
      setText(state.thoughts ?? "");
      setWasReposted(state.reposted);
      setReady(true);
    } catch (error) {
      if (isMissingRoute(error)) setReady(true);
      else setTrouble(repostTrouble(error));
    } finally {
      setLoading(false);
    }
  }, [base, drop.id]);

  useEffect(() => {
    if (!open) return;
    setText("");
    setReady(false);
    setSending(false);
    setWasReposted(false);
    setFailure(null);
    void load();
  }, [open, load]);

  async function submit() {
    if (sending || !ready) return;
    setSending(true);
    setFailure(null);
    try {
      const state = await dropsService.repost(base, drop.id, text);
      onSaved?.(state);
      onClose();
    } catch (error) {
      setSending(false);
      setFailure(repostTrouble(error));
    }
  }

  const name = drop.author.name || drop.author.username;
  const words = drop.body.trim();
  const still = dropStill(drop);
  const picture = still?.content_url ? still : null;
  const allowed = canRepost(drop) || wasReposted;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={wasReposted ? "Edit repost" : "Repost with thoughts"}
      description={name}
      size="md"
    >
      <div className="px-4 pb-4 pt-3">
        {loading ? (
          <div className="flex flex-col items-center gap-3 py-7">
            <Spinner className="size-6 text-accent" />
            <p className="text-[13px] text-dim">{tr("Loading")}</p>
          </div>
        ) : trouble ? (
          <div className="flex flex-col items-center gap-2 py-4">
            <p className="text-center text-[13.5px] text-dim">{trouble}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="text-[13.5px] font-bold text-accent hover:underline"
            >
              {tr("Try again")}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-card p-2.5">
              <span className="flex size-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent">
                {picture ? (
                  <AuthedImage
                    src={picture.content_url}
                    alt=""
                    className="size-full"
                    imgClassName="size-full object-cover"
                  />
                ) : dropIsVibe(drop) ? (
                  <Film className="size-6" aria-hidden />
                ) : dropIsSound(drop) ? (
                  <Headphones className="size-6" aria-hidden />
                ) : (
                  <Type className="size-6" aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1">
                  <span className="truncate text-[13.5px] font-bold">{name}</span>
                  {drop.author.verified ? (
                    <VerifiedTick size={12} className="shrink-0" />
                  ) : null}
                  <span className="truncate text-[12px] text-dim">
                    @{drop.author.username}
                  </span>
                </span>
                <span
                  className={cn(
                    "mt-1 line-clamp-3 block text-[13px] leading-[1.35]",
                    words ? "text-ink" : "text-dim",
                  )}
                >
                  {words || "Original post"}
                </span>
              </span>
            </div>

            <label
              className="mt-3.5 block text-[12px] font-bold text-dim"
              htmlFor={field}
            >
              {tr("Thoughts")}
            </label>
            <textarea
              id={field}
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, THOUGHTS_MAX))}
              disabled={sending}
              rows={3}
              maxLength={THOUGHTS_MAX}
              placeholder={tr("Say something about this…")}
              className="mt-1.5 block max-h-40 min-h-[92px] w-full resize-y rounded-[14px] border border-line bg-card px-3.5 py-2.5 text-[15px] leading-[1.4] text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim focus:border-accent focus:shadow-field-focus focus:outline-none disabled:opacity-60"
            />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="text-[12px] leading-[1.35] text-dim">
                {tr("Leave empty for a plain repost.")}
              </p>
              <p className="num shrink-0 text-[12px] text-dim">
                {text.length}/{THOUGHTS_MAX}
              </p>
            </div>

            {failure ? (
              <p className="mt-2 text-[13px] leading-[1.35] text-[var(--bad)]">
                {failure}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => void submit()}
              disabled={sending || !allowed}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-accent text-[14.5px] font-bold text-on-accent transition-[transform,filter,opacity] duration-[160ms] ease-out-soft hover:brightness-[1.05] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {sending ? <Spinner className="size-[18px] text-on-accent" /> : null}
              {wasReposted ? "Update repost" : "Repost"}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
