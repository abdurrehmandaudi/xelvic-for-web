import { useEffect, useState } from "react";
import { Repeat2 } from "lucide-react";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import type { Drop } from "@/types/api";
import { RepostDialog, type RepostState } from "./RepostDialog";
import { canRepost } from "./repost";

/**
 * The repost action on a Drop card or a Vibe rail.
 *
 * The button shows the live count and its own state; pressing it opens the
 * one composer where a plain repost, a repost with thoughts, an edit or an
 * undo all live. My own post never draws it — the server refuses a self
 * repost, and an action that can only fail is not an action.
 */
export function RepostControl({
  drop,
  variant = "card",
  className,
  onChanged,
}: {
  drop: Drop;
  variant?: "card" | "rail";
  className?: string;
  onChanged?: (state: RepostState) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reposted, setReposted] = useState(Boolean(drop.reposted));
  const [reposts, setReposts] = useState(drop.reposts ?? 0);
  const [thoughts, setThoughts] = useState("");

  useEffect(() => {
    setReposted(Boolean(drop.reposted));
    setReposts(drop.reposts ?? 0);
  }, [drop.id, drop.reposted, drop.reposts]);

  if (!canRepost(drop)) return null;

  const label = reposted
    ? `Reposted, ${count(reposts)}. Edit or undo repost`
    : `Repost, ${count(reposts)}`;

  function apply(next: RepostState) {
    setReposted(next.reposted);
    setReposts(next.reposts);
    setThoughts(next.thoughts);
    onChanged?.(next);
  }

  const dialog = (
    <RepostDialog
      drop={drop}
      open={open}
      onClose={() => setOpen(false)}
      reposted={reposted}
      thoughts={thoughts}
      onSync={(next) => {
        setReposted(next.reposted);
        setReposts(next.reposts);
        setThoughts(next.thoughts);
      }}
      onChanged={(next) => {
        apply(next);
      }}
    />
  );

  if (variant === "rail") {
    return (
      <>
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={label}
            title={reposted ? "Reposted" : "Repost"}
            aria-haspopup="dialog"
            className="flex h-9 w-9 flex-col items-center justify-center gap-1 rounded-full px-1.5 py-1 text-white drop-shadow-[0_0_6px_rgba(0,0,0,0.4)] transition hover:bg-white/15 active:scale-95"
          >
            <Repeat2
              className={cn("size-[25px]", reposted ? "text-accent" : "text-white")}
              strokeWidth={2}
              aria-hidden
            />
          </button>
          <span className="-mt-1.5 text-[13px] font-extrabold">{count(reposts)}</span>
        </div>
        {dialog}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={reposted ? "Reposted" : "Repost"}
        aria-haspopup="dialog"
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-[20px] px-2.5 py-1.5 text-[12.5px] font-bold transition",
          reposted ? "text-accent" : "text-dim hover:text-ink",
          className,
        )}
      >
        <Repeat2 className="size-[19px]" aria-hidden />
        <span className="num">{count(reposts)}</span>
      </button>
      {dialog}
    </>
  );
}

export default RepostControl;
