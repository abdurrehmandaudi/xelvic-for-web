import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/utils/cn";

import type { Drop } from "@/types/api";
import { DropMenu } from "./DropMenu";
import { EditDrop } from "./EditDrop";
import { StatsSheet } from "./StatsSheet";
import { VibeSlide } from "./VibeSlide";
import { reportVibesShown } from "./reco";
import { useVibeEnd } from "@/hooks/useVibeEnd";
import { lockScroll } from "@/utils/scrollLock";
import { tr } from "@/i18n/live";

/**
 * Vibes: clips walked one at a time, filling the screen.
 *
 * Ported from `VibesScreen` in `screens/vibes.dart`. A swipe up is the next one
 * and a swipe down the last, which is the whole of the navigation — there is no
 * list and no grid, because a Vibe is watched rather than chosen. The shelf on
 * the Drops page is where one is *chosen*, and what it opens is this, turned so
 * that the one that was tapped is the first page and the rest of the shelf
 * below it.
 *
 * **Only one clip plays.** Every slide holds its own player and every player is
 * paused with the clip wound back to the beginning except the one in view; a
 * screen that left a dozen of them running would be a dozen decoders and a
 * machine that gets hot holding a list nobody is watching. Winding back is not
 * tidiness either — coming back to a clip that is already half-way through is
 * coming back to something somebody has not seen.
 *
 * **Nothing is drawn behind the controls.** The app had a flat scrim across the
 * top and took it away on 2026-10-14: a grey wash across the top inch of
 * somebody's clip to make three white icons legible is furniture over a
 * photograph. So the icons and the words carry their own shadow and the clip is
 * the screen. See `_float` at the top of `vibes.dart`.
 *
 * **This file is the walk, not the clip.** The clip — its rail, its scrubber,
 * its comment sheet, its caption — is `VibeSlide.tsx`, moved out on 2026-11-12
 * so the convo's Vibes panel could be the same experience rather than a second
 * drawing of one. What is left here is the chrome that belongs to a full-screen
 * screen: the portal, the bar over every page, the scroller, and the menu and
 * two sheets that belong to the clip in front rather than to a page.
 */

export function VibeViewer({
  vibes,
  index,
  onIndex,
  onClose,
  onRecord,
  onNeedMore,
  keepOrder = false,
}: {
  vibes: Drop[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** The bar's camera — a caller that can open the composer passes one. */
  onRecord?: () => void;
  /** A thumb nearing the end of the hand it was dealt — `Drops.vibeBatch`. */
  onNeedMore?: () => void;
  /**
   * Walk the list in its own serial order and merely *land* on `index`, rather
   * than turning the list so that clip is page zero.
   *
   * A feed shelf is the first case: somebody taps one clip out of a rail and
   * what they asked for is that clip, then the ones after it, then the ones
   * that were before — which is what [walk] turns for. A profile's grid is the
   * other: the tiles run newest first, and a walk that turned them would make
   * a swipe down from the tapped tile impossible and would start the oldest
   * tile over at the newest one. The phone keeps the same two answers
   * (`VibesScreen.keepOrder`), reported on 2026-11-20.
   */
  keepOrder?: boolean;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState(keepOrder ? index : 0);
  const [muted, setMuted] = useState(false);
  // The menu and the two sheets it can open, hoisted out of the slides: they
  // are about the clip in front, and a sheet drawn inside a snapped slide would
  // scroll away with it.
  const [menuOpen, setMenuOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  // Which clip has its player panel open, if any. Held by the walk rather than
  // by the slide for what it does to the walk: a panel over a clip is a thumb
  // off the list, and the list has to stop answering swipes while it is up — a
  // drag that moved the page under an open scrubber would take the thing being
  // scrubbed away mid-gesture. See `_playerFor` in `vibes.dart`.
  const [playerFor, setPlayerFor] = useState<string | null>(null);
  // The one answer for the whole app, remembered across visits.
  const [ends, setEnds] = useVibeEnd();
  // The one-off line telling a first reader that the walk answers a swipe. It
  // says what the screen does once, for somebody who has not seen one of these
  // before, and then gets out of the way — `_hint`/`_hintGone`.
  const [hint, setHint] = useState(true);
  const queryClient = useQueryClient();

  /**
   * The shelf as it stood when the walk opened, and the clip it was turned to.
   *
   * Frozen rather than read again every render for the phone's reason
   * (`_ring` in `vibes.dart`): the shelf grows while the walk is being read —
   * the next hand lands at the shelf's *end*, which after a turn is the middle
   * of the walk — and a clip appended there would replace the clip somebody was
   * watching. What was handed over at the start is the turn; everything the
   * list has gained since goes after it.
   */
  const ring = useRef<{ ids: string[]; first: string | null } | null>(null);
  if (ring.current === null) {
    ring.current = {
      ids: vibes.map((one) => String(one.id)),
      first: vibes[index] ? String(vibes[index].id) : null,
    };
  }

  /**
   * The pages in front of the thumb: the tapped clip first on a shelf, the
   * list's own order when the caller asked to keep it.
   */
  const walk = useMemo(() => {
    const held = ring.current;
    if (keepOrder || !held?.first) return vibes;
    const byId = new Map(vibes.map((one) => [String(one.id), one]));
    const inside: Drop[] = [];
    for (const id of held.ids) {
      const row = byId.get(id);
      if (!row || inside.some((one) => String(one.id) === id)) continue;
      inside.push(row);
    }
    const after = vibes.filter(
      (one) => !inside.some((kept) => String(kept.id) === String(one.id)),
    );
    const start = inside.findIndex((one) => String(one.id) === held.first);
    if (start <= 0) return [...inside, ...after];
    return [...inside.slice(start), ...inside.slice(0, start), ...after];
  }, [vibes, keepOrder]);

  // A shelf that carries one clip twice, or a clip that was in the turn and
  // again in what came after, gives React two children with one key. Only the
  // repeat is suffixed, so a clip keeps its element as the list grows.
  const keys = useMemo(() => {
    const seen = new Map<string, number>();
    return walk.map((one) => {
      const id = String(one.id);
      const at = (seen.get(id) ?? 0) + 1;
      seen.set(id, at);
      return at === 1 ? id : `${id}#${at}`;
    });
  }, [walk]);

  const current = walk[at];

  // The page the walk is on, kept in step with the scroll rather than with the
  // prop alone: the prop says where it was *opened*, the scroll says where it
  // has been turned to since. Only a caller that kept the list's own order has
  // an index the walk can be moved to — a turned shelf is page zero by
  // definition, and following the prop there would jump to the middle of it.
  useEffect(() => {
    if (!keepOrder) return;
    setAt(index);
    pageAt.current = index;
  }, [index, keepOrder]);

  // A turned shelf opens on its first page; a walk that kept the order opens on
  // the page it was handed.
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTo({
      top: (keepOrder ? index : 0) * node.clientHeight,
      behavior: "auto",
    });
    // Only on the way in: a later change of `index` is the scroll's own doing
    // arriving back round, and scrolling to it again would fight the thumb.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The invite to swipe goes after a moment, and it never comes back: it is an
  // instruction and not a label.
  useEffect(() => {
    const timer = window.setTimeout(() => setHint(false), 2600);
    return () => window.clearTimeout(timer);
  }, []);

  // What the shelf drew is a signal of its own — `Reco.served(vibes,
  // surface: 'vibes')` — because "impressions" counts times drawn rather than
  // times watched, and a clip swiped past still reached somebody. Sent once
  // for the hand the walk opened on, as the app sends it once per page it is
  // handed.
  const served = useRef(false);
  useEffect(() => {
    if (served.current) return;
    served.current = true;
    reportVibesShown(vibes);
  }, [vibes]);

  // Four pages ahead of the thumb is where the next hand is asked for; the app
  // keeps a batch ahead and the walk is not supposed to run out.
  useEffect(() => {
    if (at + 5 >= walk.length) onNeedMore?.();
  }, [at, walk.length, onNeedMore]);

  const settle = useRef<number | null>(null);
  // The page the walk was last seen on, so a rest that landed on the page it
  // was already on is not a turn: the scroll announces every stop, including
  // the one the list was opened on.
  const pageAt = useRef(keepOrder ? index : 0);

  /**
   * Where the page the walk has come to sits in the list the caller handed
   * over.
   *
   * A turned walk's pages are not the caller's pages, and a caller that tracks
   * "which clip is in front" — the Flicks tab keeps a shelf index so it can
   * close on the right one — has to be told the shelf's own number and not the
   * walked one.
   */
  const shelfIndex = useCallback(
    (page: number) => {
      if (keepOrder) return page;
      const row = walk[page];
      if (!row) return 0;
      const at = vibes.findIndex((one) => String(one.id) === String(row.id));
      return at < 0 ? 0 : at;
    },
    [keepOrder, walk, vibes],
  );

  const turned = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    const page = Math.max(0, Math.min(walk.length - 1, Math.round(node.scrollTop / node.clientHeight)));
    setAt(page);
    if (pageAt.current === page) return;
    pageAt.current = page;
    onIndex(shelfIndex(page));
    // A turn is somebody who already knows how the walk answers, and a panel
    // belongs to the clip it was opened on.
    setHint(false);
    setPlayerFor(null);
  }, [walk.length, onIndex, shelfIndex]);

  /** Turn to the clip after this one, and answer whether there was one. */
  const nextPage = useCallback(() => {
    const node = scroller.current;
    if (!node || at + 1 >= walk.length) return false;
    node.scrollTo({ top: (at + 1) * node.clientHeight, behavior: "smooth" });
    return true;
  }, [at, walk.length]);

  useEffect(() => {
    // Counted, and this is one of the two effects that made counting necessary:
    // it re-runs as the walk moves and as the panels open, and each re-run used
    // to write back the value it had read before whatever opened meanwhile.
    const releaseScroll = lockScroll();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (document.querySelectorAll('[role="dialog"]').length > 1) return;
        event.preventDefault();
        // A player put down first: the panel is the thing on top of the walk,
        // and closing the whole screen from under it would be one answer to
        // two different questions.
        if (playerFor) {
          setPlayerFor(null);
          return;
        }
        onClose();
        return;
      }
      // The panel has the arrow keys' meaning while it is up: a drag across the
      // page under an open scrubber is the gesture the panel exists to refuse.
      if (playerFor) return;
      const node = scroller.current;
      if (!node) return;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        node.scrollTo({ top: (at + 1) * node.clientHeight, behavior: "smooth" });
      }
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        node.scrollTo({ top: Math.max(0, at - 1) * node.clientHeight, behavior: "smooth" });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      releaseScroll();
    };
  }, [at, onClose, playerFor]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.room = "dark";
    return () => {
      delete root.dataset.room;
    };
  }, []);

  return createPortal(
    // `h-[100dvh]` rather than `inset-0`: a fixed box with all four edges pinned
    // resolves against the *layout* viewport, which on a phone is the tall one —
    // so with a browser bar on screen the strip along the bottom (the caption,
    // the comment rail, the clip's own player panel) sat underneath it, and the
    // page's scroll is locked while the walk is up, so nothing could bring them
    // back. The children are `h-full`, so they follow this height.
    <div
      className="fixed inset-x-0 top-0 z-[79] h-[100dvh] bg-[var(--solid)] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={tr("Vibes")}
    >
      {/* A page rather than controls pinned to the edges of a desktop window.
          The clip is drawn as a card with its own corners and everything about
          it — the discs on its top corners, the rail down its edge, the words at
          its foot — is drawn on the card itself, so a wide window sees one
          object in the middle of the page instead of a rail and a caption
          stranded at the edges of two empty wings. On a phone the card is the
          screen and there is nothing to arrange. */}
      <div className="relative mx-auto h-full w-full max-w-[1240px] overflow-hidden">
      <div
        ref={scroller}
        onScroll={() => {
          // A frame's rest is what decides the page, not every pixel of the
          // journey: a debounce is the browser's answer to `settle` on a scroll
          // whose end it does not announce.
          if (settle.current) window.clearTimeout(settle.current);
          settle.current = window.setTimeout(turned, 90);
        }}
        // A panel over a clip stops the walk answering swipes. `overflow-hidden`
        // rather than a second scroll listener: the browser refuses the gesture
        // before a single pixel of it is read.
        className={cn(
          "no-scrollbar h-full snap-y snap-mandatory overscroll-contain",
          playerFor ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        {walk.map((vibe, page) => (
          <VibeSlide
            key={keys[page]}
            vibe={vibe}
            active={page === at}
            // The play-through line belongs at the foot of a clip that is being
            // watched, not at the top of the screen it is watched on — the same
            // answer the convo's Vibes panel gives. See `VibeSlide`.
            progressBottom
            // Only the clip in front and its two neighbours are asked for.
            // The first version mounted a player for every clip in the hand —
            // thirty downloads and thirty decoders for a walk that starts on
            // one — which is why opening Vibes took as long as it did.
            near={Math.abs(page - at) <= 2}
            muted={muted}
            onToggleMute={() => setMuted((value) => !value)}
            playerOpen={playerFor === String(vibe.id)}
            onPlayer={(open) => setPlayerFor(open ? String(vibe.id) : null)}
            ends={ends}
            onEnds={setEnds}
            onNext={nextPage}
            showHint={hint && page === at && page < walk.length - 1}
            onClose={onClose}
            onMenu={() => setMenuOpen(true)}
            onRecord={onRecord}
          />
        ))}
      </div>
      </div>

      {/* The menu and the two sheets it can open belong to the *walk* rather
          than to a page: the clip in front is the one they are about, and a
          sheet drawn inside a snapped slide would scroll away with it. */}
      {current ? (
        <>
          <DropMenu
            drop={current}
            open={menuOpen}
            placement="right"
            onClose={() => setMenuOpen(false)}
            onStats={() => setStatsOpen(true)}
            onEdit={() => setEditOpen(true)}
            onChanged={() => void queryClient.invalidateQueries({ queryKey: ["drops"] })}
          />
          <StatsSheet drop={current} open={statsOpen} onClose={() => setStatsOpen(false)} />
          <EditDrop
            drop={current}
            open={editOpen}
            onClose={() => setEditOpen(false)}
            onSaved={() => void queryClient.invalidateQueries({ queryKey: ["drops"] })}
          />
        </>
      ) : null}
    </div>,
    document.body,
  );
}

