import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MdFavoriteBorder, MdOutlineCloudOff } from "react-icons/md";
import { AppMark } from "@/components/icons/AppMark";
import { Blank } from "@/components/ui/Blank";
import { PageHeader, Tabs } from "@/components/layout/Page";
import { dropsService } from "@/services/drops.service";
import { errorMessage } from "@/utils/errors";
import { CollectionTile } from "@/features/saved/CollectionTile";
import { cardOf } from "@/features/saved/model";
import { usePlayer } from "@/hooks/usePlayer";
import { usePreferences } from "@/hooks/usePreferences";
import type { SavedThing } from "@/types/api";

/**
 * Liked and responded: everything this account has put a heart on or left a
 * line under, in one place.
 *
 * Ported from `app/lib/screens/activity.dart`. Two tabs rather than the shelf's
 * filter row, because a like and a respond are two different things somebody
 * did and not two kinds of one thing they kept — which is also why the two
 * lists arrive as two lists from the server rather than being split here.
 *
 * **The rows have each been through the gate the thing lives behind**, exactly
 * as the shelf's have: a like on a post whose author has since gone private is
 * left out rather than drawn as a card that will not open. See
 * `apps/drops/activity.py`.
 *
 * **Nothing is written here.** A like is taken back where it was given — on the
 * thing itself — and this page is a record, not a second set of controls, so a
 * tap opens the thing and there is no button to undo anything from the list.
 * That is also why the row has no trailing glyph: the web used to draw a Play
 * or a Heart at the end of each row, which is a control that does nothing on a
 * page that is a record. The whole row is the tap.
 */

/** The same tap the shelf makes, because these are the same three things. */
function useOpen() {
  const navigate = useNavigate();
  const player = usePlayer();

  return function open(thing: SavedThing) {
    const card = cardOf(thing);
    if (card) {
      // Through the one door: a clip opens in the Vibes walk, where it plays,
      // rather than on a drop's page, which draws a still of it.
      if (thing.kind === "vibe") navigate(`/app/drops?vibe=${encodeURIComponent(card.id)}`);
      else navigate(`/app/drops/${card.id}`);
      return;
    }
    const track = thing.track;
    if (track) player.play(track, [track]);
  };
}

function List({ rows, onOpen, empty }: { rows: SavedThing[]; onOpen: (thing: SavedThing) => void; empty: ReactNode }) {
  if (!rows.length) return <>{empty}</>;
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-12 pt-3 md:px-7">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((thing, index) => (
          <CollectionTile
            key={`${thing.kind}-${thing.drop?.id ?? thing.vibe?.id ?? thing.track?.id ?? index}`}
            thing={thing}
            onOpen={() => onOpen(thing)}
            emptyIcon={MdFavoriteBorder}
          />
        ))}
      </div>
    </div>
  );
}

export function ActivityPage() {
  const { t } = usePreferences();
  const open = useOpen();
  const [tab, setTab] = useState<"felt" | "responded">("felt");

  const activity = useQuery({
    queryKey: ["activity", "mine"],
    queryFn: () => dropsService.activity(),
  });

  const felt = activity.data?.liked ?? [];
  const said = activity.data?.said ?? [];
  const rows = tab === "felt" ? felt : said;

  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-16">
      {/* The app's AppBar: the settings row's own words as the title, with the
          two tabs as its bottom — so `Felt & responded` is the page and `Felt`
          and `Responded` are the two halves of it. */}
      <PageHeader title={t("Felt & responded")} back>
        <div className="mx-auto w-full max-w-[1240px] px-4 pb-2 md:px-7">
          <Tabs
            tabs={[
              // No counts on the tabs: the app's `TabBar` carries bare words,
              // and a number here would be this page answering a question the
              // server did not ask it.
              { key: "felt", label: t("Felt") },
              { key: "responded", label: t("Responded") },
            ]}
            value={tab}
            onChange={(next) => setTab(next as "felt" | "responded")}
          />
        </div>
      </PageHeader>

      {activity.isLoading ? (
        <div className="flex items-center justify-center py-20">
          <span className="size-[22px] animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      ) : activity.isError ? (
        <Blank
          top="pt-20"
          icon={<MdOutlineCloudOff className="size-[46px]" aria-hidden />}
          title={t("That could not be read")}
          line={errorMessage(activity.error)}
          action={
            <button type="button" className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5 mt-4" onClick={() => void activity.refetch()}>
              {t("Try again")}
            </button>
          }
        />
      ) : (
        <List
          rows={rows}
          onOpen={open}
          empty={
            tab === "felt" ? (
              <Blank
                icon={<MdFavoriteBorder className="size-[46px]" aria-hidden />}
                title={t("Nothing felt yet")}
                line={t("Drops, Vibes and songs you heart show up here — so you can find your way back to them.")}
              />
            ) : (
              <Blank
                icon={<AppMark name="chat" className="size-[46px]" />}
                title={t("You have not responded anywhere")}
                line={t("The Drops and Vibes you leave a line on gather here.")}
              />
            )
          }
        />
      )}
    </div>
  );
}
