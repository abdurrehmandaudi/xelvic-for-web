import { Link } from "react-router-dom";
import { Repeat2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { timeAgoShort } from "@/utils/format";
import type { RepostEntry } from "@/types/api";
import { DropCard } from "./DropCard";
import { hasThoughts, repostHeaderText, reposterName } from "./repost";

/**
 * One repost row in a feed or on a profile's Reposts tab.
 *
 * Three separate layers, in the order the server's shape puts them: who passed
 * it on ("`<Name>` reposted"), whatever they wrote (kept clearly apart from the
 * words of the post), and the untouched original card underneath. The original
 * keeps its own author, media and video player — a repost is a reference, never
 * a copy — so every action inside it acts on the original post.
 */
export function RepostCard({
  entry,
  onOpen,
  onRemoved,
  onChanged,
  read = true,
}: {
  entry: RepostEntry;
  onOpen?: () => void;
  onRemoved?: (id: string) => void;
  onChanged?: () => void;
  read?: boolean;
}) {
  const reposter = entry.reposter;
  const name = reposterName(reposter);
  const thoughts = entry.thoughts.trim();

  return (
    <article
      className="overflow-hidden rounded-[16px] border border-line bg-card transition duration-200 hover:shadow-[0_12px_32px_rgb(19_19_26_/_0.06)]"
      aria-label={repostHeaderText(reposter)}
    >
      <header className="flex items-center gap-2 px-3.5 pb-1.5 pt-2.5">
        <Repeat2 className="size-[15px] shrink-0 text-dim" aria-hidden />
        <Link
          to={`/profile/${encodeURIComponent(reposter.username)}`}
          className="flex min-w-0 items-center gap-2 rounded-full transition hover:opacity-85"
        >
          <Avatar user={reposter} size={24} />
          <span className="min-w-0 truncate text-[12px] font-bold" dir="auto">
            {name}
          </span>
        </Link>
        <span className="shrink-0 text-[12px] font-semibold text-dim">reposted</span>
        <time
          dateTime={entry.created_at}
          className="num ml-auto shrink-0 text-[10.5px] text-dim"
        >
          {timeAgoShort(entry.created_at)}
        </time>
      </header>

      {hasThoughts(entry) ? (
        <div className="px-3.5 pb-2.5 pt-0.5">
          <p
            dir="auto"
            className="whitespace-pre-wrap break-words border-l-2 border-[color-mix(in_srgb,var(--accent)_45%,var(--line))] pl-2.5 text-[14px] leading-[1.5] text-ink"
          >
            {thoughts}
          </p>
        </div>
      ) : null}

      <div className="border-t border-line">
        <DropCard
          drop={entry.original}
          embedded
          read={read}
          onOpen={onOpen}
          onRemoved={onRemoved}
          onChanged={onChanged}
        />
      </div>
    </article>
  );
}

export default RepostCard;
