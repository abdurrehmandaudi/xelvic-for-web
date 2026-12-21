import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MdOutlineCloudOff } from "react-icons/md";
import { AppMark } from "@/components/icons/AppMark";
import { Blank } from "@/components/ui/Blank";
import { PageHeader } from "@/components/layout/Page";
import { count } from "@/utils/format";
import { errorMessage } from "@/utils/errors";
import { CollectionTile } from "@/features/saved/CollectionTile";
import { cardOf, SHELF_KINDS } from "@/features/saved/model";
import { useSaved } from "@/hooks/useSaved";
import { SAVED_SHELF_KEY } from "@/store/saved";
import { usePlayer } from "@/hooks/usePlayer";
import { usePreferences } from "@/hooks/usePreferences";
import { savedService } from "@/services/saved.service";
import type { SavedShelf, SavedThing } from "@/types/api";

/**
 * The shelf: everything this account put by, to look at again.
 *
 * Ported from `app/lib/screens/saved.dart`. One list rather than three tabs,
 * because that is what a shelf is: somebody saves a clip on the bus, a song in
 * the middle of a set, and a post they meant to answer, and a screen that made
 * them remember which one they were thinking of would have forgotten why they
 * pressed the bookmark in the first place. The three kinds are drawn as rows of
 * one shape and the only thing that differs is what the tap does.
 *
 * **The rows are the server's, not this screen's.** Every row has already been
 * through the gate the thing itself lives behind — see `apps/saved/services.py`
 * — so nothing here decides who may see what. That matters more than it sounds:
 * a shelf outlives the moment it was made, and a month later the account that
 * posted something may have gone private. A row kept here on the strength of
 * having once been openable would be a row that 404s when tapped.
 *
 * **The filter is the one thing this page decides for itself, and it decides
 * nothing about the shelf.** `GET /saved/` answers the whole shelf in one go,
 * so the chips narrow a list already in hand rather than asking a narrower
 * question, and tapping All puts it back exactly as the server ordered it. The
 * list stays one list; the chips are a lens over it and never a partition.
 */

/** What to open, and what to name it by — the id the store keys on. */
function idOf(thing: SavedThing) {
  return thing.drop?.id ?? thing.vibe?.id ?? thing.track?.id ?? "";
}

/**
 * The lens: every kind that is on the shelf, and the whole shelf, as chips.
 *
 * Counts rather than bare words, because the question a chip answers before it
 * is tapped is "is it worth tapping" — and a shelf of thirty with two songs on
 * it is a different shelf from one with twenty.
 */
function Filters({
  shelf,
  active,
  onPick,
}: {
  shelf: SavedThing[];
  active: string;
  onPick: (kind: string) => void;
}) {
  const { t } = usePreferences();
  const counts = new Map<string, number>();
  for (const thing of shelf) counts.set(thing.kind, (counts.get(thing.kind) ?? 0) + 1);

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center gap-2 px-4 pb-4 pt-2 md:px-7">
      <Chip label={t("All")} total={shelf.length} on={active === "all"} onTap={() => onPick("all")} />
      {SHELF_KINDS.map(({ kind, word }) =>
        (counts.get(kind) ?? 0) > 0 ? (
          <Chip
            key={kind}
            label={t(word)}
            total={counts.get(kind) ?? 0}
            on={active === kind}
            onTap={() => onPick(kind)}
          />
        ) : null,
      )}
    </div>
  );
}

/** One chip. Filled in the accent while it is the lens, a hairline while it is not. */
function Chip({
  label,
  total,
  on,
  onTap,
}: {
  label: string;
  total: number;
  on: boolean;
  onTap: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-pressed={on}
      className={`flex min-h-8 shrink-0 items-center rounded-full border px-3 transition-colors duration-150 ${
        on
          ? "border-accent-30 bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] text-accent"
          : "border-line bg-card text-dim hover:text-ink"
      }`}
    >
      <span className="text-[12.5px] font-medium">{label}</span>
      <span className="ml-1.5 text-[11px] tabular-nums opacity-70">{count(total)}</span>
    </button>
  );
}

export function SavedPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const player = usePlayer();
  const { t } = usePreferences();
  const { toggle } = useSaved();
  const [filter, setFilter] = useState("all");

  const shelf = useQuery({
    queryKey: SAVED_SHELF_KEY,
    // Asked on every visit rather than only when the list is empty: this is the
    // one place the whole shelf is on screen, and a stale row here is a row
    // about a thing that may no longer be openable.
    queryFn: () => savedService.shelf(),
  });

  const rows = useMemo(() => shelf.data?.items ?? [], [shelf.data]);

  /**
   * Which kinds are actually on the shelf. A kind nobody has put by gets no
   * chip: a row of five where three are empty is a row that lies about the
   * shelf behind it.
   */
  const kinds = useMemo(() => new Set(rows.map((thing) => thing.kind)), [rows]);

  /**
   * A lens that names a kind which has just been pruned off the shelf falls
   * back to the whole shelf rather than to nothing. This is reachable in one
   * gesture — filter to Music, take the last song off — and the screen must not
   * be left showing an empty list over a shelf that still has things on it.
   */
  const lens = kinds.has(filter) ? filter : "all";
  const shown = lens === "all" ? rows : rows.filter((thing) => thing.kind === lens);

  function open(thing: SavedThing) {
    const card = cardOf(thing);
    if (card) {
      if (thing.kind === "vibe") navigate(`/app/drops?vibe=${encodeURIComponent(card.id)}`);
      else navigate(`/app/drops/${card.id}`);
      return;
    }
    const track = thing.track;
    if (track) player.play(track, [track]);
  }

  /**
   * Take one row off, and say why when the server refuses.
   *
   * The row goes at once and the ask follows, which is the app's order — but
   * the whole list is put back if the ask fails, not the single row where this
   * screen thought it belonged, because the order is the server's and this
   * screen only ever read it. The store's [toggle] is the write; this only
   * restores what the read had.
   */
  async function prune(thing: SavedThing) {
    const previous = queryClient.getQueryData<SavedShelf>(SAVED_SHELF_KEY);
    const id = idOf(thing);
    if (!id) return;

    queryClient.setQueryData<SavedShelf>(SAVED_SHELF_KEY, (current) =>
      current
        ? {
            ...current,
            items: current.items.filter(
              (row) => !(row.kind === thing.kind && idOf(row) === id),
            ),
          }
        : current,
    );

    const now = await toggle(thing.kind, id, false);
    // `false` is the answer both to a removal that worked and to one that did
    // not, so the store's own set is the honest question: a take-off that
    // failed has already put `kind:id` back there.
    if (now !== false) {
      queryClient.setQueryData<SavedShelf>(SAVED_SHELF_KEY, previous);
      return;
    }
    // A removal that worked still gets a read, because the shelf the server
    // sends back is shorter by one and this list is now a guess about which
    // one. Cheap, and it is the same read the page already makes on arrival.
    void queryClient.invalidateQueries({ queryKey: SAVED_SHELF_KEY });
  }

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <PageHeader title={t("Saved")} back />

      {shelf.isLoading ? (
        <div className="flex flex-1 items-center justify-center py-20">
          <span className="size-[22px] animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      ) : shelf.isError ? (
        // The three ways an empty page is not the same page: still being read,
        // refused, and genuinely nothing. Only the last one is somebody's shelf.
        <div className="flex flex-1 items-center justify-center">
          <Blank
            top=""
            icon={<MdOutlineCloudOff className="size-[46px]" aria-hidden />}
            title={t("The shelf could not be read")}
            line={errorMessage(shelf.error)}
            action={
              <button type="button" className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5 mt-4" onClick={() => void shelf.refetch()}>
                {t("Try again")}
              </button>
            }
          />
        </div>
      ) : !rows.length ? (
        <div className="flex flex-1 items-center justify-center">
          <Blank
            top=""
            icon={<AppMark name="bookmark" className="size-[46px]" />}
            title={t("Nothing put by yet")}
            // The app's sentence, with one word moved: it says "on this phone",
            // which is true on a phone and false in a browser. The promise it
            // is making — the shelf is the account's and not the device's — is
            // the part worth keeping, so the device word is the only change.
            line={t("Save a drop, a Vibe or a song and it waits here — on this device and on every other one you sign in on.")}
          />
        </div>
      ) : (
        <>
          {kinds.size > 1 ? <Filters shelf={rows} active={lens} onPick={setFilter} /> : null}
          <div className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-12 pt-1 md:px-7">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((thing) => (
                <CollectionTile
                  key={`${thing.kind}-${idOf(thing)}`}
                  thing={thing}
                  onOpen={() => open(thing)}
                  trailing={
                    <button
                      type="button"
                      onClick={() => void prune(thing)}
                      title={t("Take it off your shelf")}
                      aria-label={t("Take it off your shelf")}
                      className="inline-flex size-9 items-center justify-center rounded-full text-accent transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]"
                    >
                      <AppMark name="bookmark-filled" className="size-[18px]" />
                    </button>
                  }
                />
              ))}
            </div>
            {shelf.data?.more ? (
              <p className="px-2 pb-1 pt-5 text-center text-[12.5px] leading-[1.45] text-dim">
                {t("That is as far back as the shelf is read in one go. Take something off and the rest of it moves up.")}
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
