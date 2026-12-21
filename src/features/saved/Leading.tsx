import type { IconType } from "react-icons";
import { MdOutlineBookmarkBorder } from "react-icons/md";
import { AuthedImage } from "@/components/media/Media";
import { CoverArt, seedOf, trackIsPodcast } from "@/features/audio/parts";
import { cardOf, kindIcon } from "@/features/saved/model";
import type { SavedThing } from "@/types/api";

export function SavedRowLeading({
  thing,
  emptyIcon: EmptyIcon = MdOutlineBookmarkBorder,
}: {
  thing: SavedThing;
  /** The mark for a row with no card at all. `bookmark_border` on the shelf, `favorite_border` on activity. */
  emptyIcon?: IconType;
}) {
  const card = cardOf(thing);
  const track = thing.track;

  if (track) {
    const cover = track.cover?.thumbnail_url || track.cover?.content_url || track.cover_url;
    const fallback = (
      <CoverArt seed={seedOf(track.seed)} podcast={trackIsPodcast(track)} size={46} radius={18} />
    );
    return (
      <span className="size-[46px] shrink-0 overflow-hidden rounded-[10px]">
        {cover ? (
          <AuthedImage src={cover} alt="" className="size-full object-cover" fallback={fallback} />
        ) : (
          fallback
        )}
      </span>
    );
  }

  const still = card?.asset?.thumbnail_url;
  if (still) {
    return (
      <span className="size-[46px] shrink-0 overflow-hidden rounded-[10px]">
        <AuthedImage
          src={still}
          alt=""
          className="size-full object-cover"
          fallback={<Glyph thing={thing} EmptyIcon={EmptyIcon} />}
        />
      </span>
    );
  }

  return <Glyph thing={thing} EmptyIcon={EmptyIcon} />;
}

/**
 * What stands in for a picture a drop never had — the same bargain initials make
 * for a face, and the same one the card in the feed makes.
 */
function Glyph({ thing, EmptyIcon }: { thing: SavedThing; EmptyIcon: IconType }) {
  const Icon = cardOf(thing) ? kindIcon(thing) : EmptyIcon;
  return (
    <span className="flex size-[46px] shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-[color-mix(in_srgb,var(--ink)_34%,transparent)]">
      <Icon className="size-[26px]" aria-hidden />
    </span>
  );
}
