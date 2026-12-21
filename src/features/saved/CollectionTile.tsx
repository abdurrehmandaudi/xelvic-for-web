import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { MdOutlineBookmarkBorder } from "react-icons/md";
import { SavedRowLeading } from "@/features/saved/Leading";
import { cardOf, kindOf } from "@/features/saved/model";
import { trackLine, trackUnder } from "@/features/audio/parts";
import { usePreferences } from "@/hooks/usePreferences";
import { ago } from "@/utils/format";
import type { SavedThing } from "@/types/api";

export function CollectionTile({
  thing,
  onOpen,
  trailing,
  emptyIcon,
}: {
  thing: SavedThing;
  onOpen: () => void;
  trailing?: ReactNode;
  emptyIcon?: IconType;
}) {
  const { t } = usePreferences();
  const card = cardOf(thing);
  const track = thing.track;

  const title = track
    ? trackLine(track)
    : card?.mine
      ? t("You")
      : card?.author.name || card?.author.username || "";
  const line = track ? trackUnder(track) : (card?.body ?? "").trim();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full w-full items-start gap-3 rounded-[12px] border border-line bg-card p-2.5 pr-4 text-left transition-colors duration-150 hover:border-[color-mix(in_srgb,var(--ink)_14%,var(--line))] hover:bg-[color-mix(in_srgb,var(--ink)_2%,var(--card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
      >
        <SavedRowLeading thing={thing} emptyIcon={emptyIcon ?? MdOutlineBookmarkBorder} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14.5px] font-semibold leading-5 ${trailing ? "pr-7" : ""}`}>{title}</span>
          {line ? (
            <span className="line-clamp-2 text-[12.5px] leading-[1.45] text-dim">
              {line}
            </span>
          ) : null}
          <span className=" flex items-center gap-1.5 text-[11.5px] text-dim">
            {t(kindOf(thing))}
            <span className="size-[3px] rounded-full bg-current opacity-50" aria-hidden />
            {ago(thing.at)}
          </span>
        </span>
      </button>
      {trailing ? <div className="absolute right-2 top-2">{trailing}</div> : null}
    </div>
  );
}