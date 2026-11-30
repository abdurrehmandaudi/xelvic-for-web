import { useEffect, useMemo, useRef, useState } from "react";
import {
  BUNDLED_POSES,
  figurePoses,
  CLASSIC_FIGURE,
  type FigureArt,
} from "@/features/marketplace/model";
import { useDripShelf, useCatalogue } from "@/hooks/useMarketplace";
import { cn } from "@/utils/cn";

/**
 * A bio with the person's figure standing beside it, saying it.
 *
 * Ported from `PosedBio` in `app/lib/screens/widgets.dart`. A bio is normally a
 * paragraph under a name, read as something the page is stating; this draws it
 * as something *said* — the sentence in a bubble, the figure that says it at the
 * bubble's right, both stood on the same floor. The owner asked for it on
 * 2026-10-02: *"profile me jo bio hai aisa likhe ki charector bio ko bol raha"*.
 *
 * The figure is the one the person is actually wearing. The chain is the
 * convo's, unchanged — the Drip key, then the app's own figure. The app has one
 * more rung the web cannot take: a theme's bundled figure. The web's catalogue
 * carries the figure's *name* but not its pictures, so an account wearing no
 * shop figure falls back to the bundled one rather than to the theme's own.
 * That is a limit of the assets this build ships, not a different rule, and the
 * lens is recorded in `XELVIC_FEATURE_PARITY_MATRIX.md`.
 *
 * The sentence arrives *written* rather than printed. The typing is the app's:
 * 34 ms a letter, capped at 2.6 s however long the bio is, and skipped entirely
 * for a reader who asked for less motion. The writing figure stands in its
 * `typing` pose while letters are still arriving and its `wait` pose after, and
 * there is only ever one figure on the page — the app had two stacked once and
 * the owner reported the double image on 2026-10-03.
 */
const THEME_FIGURES = new Set([
  "pink",
  "catgirl",
  "kitsune",
  "shojo",
  "idol",
  "mecha",
  "ronin",
  "shinobi",
  "toon",
  "bubblegum",
  "dino",
  "windup",
  "cutlass",
  "astro",
  "teddy",
  "animeblue",
  "alone",
]);

export function usePosedFigure(
  character?: string | null,
  show?: boolean | null,
  theme?: string | null,
  source?: string | null,
) {
  const shelf = useDripShelf();
  const catalogue = useCatalogue();
  const themeKey = (theme ?? "").trim().toLowerCase();

  const chosen = useMemo<FigureArt | null>(() => {
    const key = (character ?? shelf.data?.worn ?? "").trim();
    if (!key) return null;
    if (key === CLASSIC_FIGURE) return BUNDLED_POSES;
    const row = shelf.data?.characters?.find((entry) => entry.key === key);
    return row ? figurePoses(row) : null;
  }, [character, shelf.data]);

  const themed = useMemo<FigureArt | null>(() => {
    if (!themeKey) return null;
    const row = catalogue.data?.themes?.find((entry) => entry.key === themeKey);
    if (row) {
      const wait = row.character_wait;
      const typing = row.character_typing;
      const bio = row.character_bio;
      if (wait || typing || bio) {
        return {
          wait: wait ?? typing ?? bio,
          typing: typing ?? wait ?? bio,
          bio: bio ?? wait ?? typing,
        };
      }
    }
    if (!THEME_FIGURES.has(themeKey)) return null;
    return {
      wait: `/themes/${themeKey}/wait.png`,
      typing: `/themes/${themeKey}/typing.png`,
      bio: `/themes/${themeKey}/wait.png`,
    };
  }, [themeKey, catalogue.data]);

  const art = useMemo<FigureArt>(() => {
    const by = source ?? shelf.data?.figure_source ?? "chosen";
    const picked = by === "theme" ? themed ?? chosen : chosen ?? themed;
    return picked ?? BUNDLED_POSES;
  }, [source, shelf.data, chosen, themed]);

  /**
   * Null means "read the shelf". A session that has not answered yet reads as
   * shown, which is the app's own default (`show_character` ships on), so the
   * figure does not pop in a moment after the page.
   */
  const shows = show ?? shelf.data?.show_character ?? true;

  return { art, shows };
}

export function PosedBio({
  text,
  character,
  show,
  theme,
  source,
  className,
}: {
  /** What the figure is saying. */
  text: string;
  /**
   * The Drip key the person wears, or null on my own page — which is the one
   * page that must read the shelf live, because the session's copy of my
   * account is what it was when I signed in.
   */
  character?: string | null;
  /**
   * Whether a figure stands beside the sentence at all. Null means "ask the
   * shelf" — my own page, where the switch is live. Somebody else's page passes
   * their `show_character`, because whether a figure introduces them is their
   * choice and not mine.
   */
  show?: boolean | null;
  /** The theme the page belongs to, for the figure a theme brings. */
  theme?: string | null;
  /** Their answer about which of the two figures is drawn. */
  source?: string | null;
  className?: string;
}) {
  const { art, shows } = usePosedFigure(character, show, theme, source);

  const letters = useMemo(() => Array.from(text), [text]);
  const [written, setWritten] = useState(0);
  const asked = useRef(false);

  useEffect(() => {
    // A new sentence starts again. The app rebuilds the controller for the
    // same reason: this widget is drawn once per profile and the text is that
    // profile's.
    asked.current = false;
    setWritten(0);
  }, [text]);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || letters.length === 0) {
      setWritten(letters.length);
      return;
    }
    // `_writeTime`: a letter is 34 ms and the whole sentence is capped at 2.6 s,
    // so a long bio comes faster rather than making the reader wait longer.
    const total = Math.min(letters.length * 34, 2600);
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const share = Math.min(1, (now - started) / total);
      setWritten(Math.round(share * letters.length));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [letters.length]);

  const writing = written < letters.length;

  return (
    <div className={cn("flex items-end gap-2.5 px-[18px] pt-3", className)}>
      <div className="min-w-0 flex-1 px-[13px] py-1">
        <p className="whitespace-pre-wrap text-[15px] font-semibold leading-7 text-[color-mix(in_srgb,var(--ink)_85%,transparent)]">
          {Array.from(text).slice(0, written).join("")}
        </p>
      </div>
      {shows ? (
        <img
          src={writing ? art.typing ?? art.wait ?? art.bio ?? "" : art.bio ?? art.wait ?? ""}
          alt=""
          aria-hidden
          width={92}
          height={92}
          className="h-[92px] w-[92px] shrink-0 object-contain"
          draggable={false}
        />
      ) : null}
    </div>
  );
}

export function PosedFigure({
  character,
  show,
  theme,
  source,
  className,
}: {
  character?: string | null;
  show?: boolean | null;
  theme?: string | null;
  source?: string | null;
  className?: string;
}) {
  const { art, shows } = usePosedFigure(character, show, theme, source);
  if (!shows) return null;

  return (
    <img
      src={art.bio ?? art.wait ?? art.typing ?? ""}
      alt=""
      aria-hidden
      className={cn("object-contain", className)}
      draggable={false}
    />
  );
}