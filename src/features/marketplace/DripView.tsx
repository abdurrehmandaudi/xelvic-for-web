// Drip — the shelf where a person chooses the figure their convos see.
//
// The card carousel previews a figure. Only the detail page
// can buy or wear it. Prices and ownership come from `/drip/`.
//
// **A figure is pictures and nothing else.** There is nothing to dress it in, no
// parts to choose and no layers to stack: the shop sells the whole thing, as the
// moments it is ever seen in — waiting, typing, and the `bio` pose a profile
// stands in. That is why the figure's page has one control on it and it is not a
// wardrobe: it is a switch between those pictures.
//
// Nothing here is priced by the browser and nothing here decides what may be
// worn. A tap sends a key, the server answers, and the shelf is redrawn from
// that answer — which is also why this file is so thin: nearly every rule in
// this feature is a rule about money, and money is the server's.

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, CloudOff, Sparkle, Zap } from "lucide-react";
import { cn } from "@/utils/cn";
import { Spinner } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import {
  FIGURE_POSES,
  figureArt,
  type FigurePose,
} from "./model";
import { DripStage, StageScene } from "./DripStage";
import { dripScene } from "./dripScenes";
import { priceArm } from "./parts";
import { useDripShelf, useMarket, useMarketWallet } from "@/hooks/useMarketplace";
import { count } from "@/theme/shop";
import type { DripCharacter } from "./types";
import { tr } from "@/i18n/live";

/** One form of a count, in the form the words ask for. See `drip.dart`'s `_count`. */
function countdown(one: string, many: string, n: number): string {
  return n === 1 ? one : many.replace("{n}", String(n));
}

/**
 * How long this figure is still here, said the way a person says it — "2 days
 * left", "1 hr left" — or null when it is not on a clock.
 *
 * The one place the web turns two dates into the sentence that goes on a tile,
 * and it is here because two readers want the same answer: the tile that draws
 * it, and the ticker that decides whether anything on the shelf still needs
 * redrawing. A second copy of these rules would be a second chance to disagree
 * about when a figure ends.
 *
 * Everything rounds **down**, and that is not tidiness: a countdown is read as a
 * promise about how long is left, and "2 days left" with two days and one second
 * on the clock is a promise the shop keeps while "1 day left" with one day and
 * twenty-three hours is not. Rounding up would make every label a small lie at
 * the top of its own range.
 *
 * Null is the answer in three cases, and all three are the tile saying nothing
 * rather than saying "over": a figure with no end, one whose window has not
 * opened yet, and one whose window has closed. A tile that read "ended" would be
 * the shop pointing at something it is no longer offering.
 */
export function timeLeft(row: DripCharacter, now: number): string | null {
  if (!row.ends_at) return null;
  const ends = Date.parse(row.ends_at);
  if (!Number.isFinite(ends)) return null;
  if (row.starts_at) {
    const starts = Date.parse(row.starts_at);
    if (Number.isFinite(starts) && now < starts) return null;
  }
  if (now >= ends) return null;
  const left = ends - now;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (left >= 2 * day) return countdown("1 day left", "{n} days left", Math.floor(left / day));
  if (left >= day) return "1 day left";
  if (left >= hour) return countdown("1 hr left", "{n} hr left", Math.floor(left / hour));
  if (left >= minute) return countdown("1 min left", "{n} min left", Math.floor(left / minute));
  return "ending";
}

/**
 * The clock the shelf reads, ticking only while something on it is on a clock.
 *
 * A page of figures that are here for good has no sentence on it that changes by
 * itself, and a timer left running for nobody is a wake-up every minute on a
 * machine that has better things to do. A minute is the shortest unit the labels
 * have, so a minute is what it ticks at: "1 hr left" becoming "59 min left" is
 * the whole of its job.
 */
function useShelfClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** One error's own words — the server's when it gave any. */
function troubleText(error: unknown): string {
  return error instanceof Error ? error.message : "That did not go through. Try again.";
}

// ---------------------------------------------------------------------------
// The shelf
// ---------------------------------------------------------------------------

/**
 * The Drip aisle of the marketplace: every figure, what it costs, and which one
 * is on.
 *
 * A **body** and not a page: the marketplace owns the title, the way out and the
 * strip above it, and this is what is under them. That is the whole of the merge
 * the app made — two headers, two titles and two ways back is what made the two
 * aisles read as two apps instead of two shelves.
 */
export function DripView() {
  const shelf = useDripShelf();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [openFigure, setOpenFigure] = useState<string | null>(null);
  const rows = shelf.data?.characters ?? [];
  const now = useShelfClock(rows.some((row) => timeLeft(row, Date.now()) !== null));
  const row = openFigure ? (rows.find((figure) => figure.key === openFigure) ?? null) : null;

  if (row) {
    // The figure's own page, opened over the shelf and left by going back —
    // which is what the app's push does. It re-reads the row off the shelf every
    // render, because keeping and wearing both change it.
    return <FigurePage row={row} onClose={() => setOpenFigure(null)} />;
  }

  if (rows.length === 0 && shelf.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-[22px] text-accent" />
      </div>
    );
  }

  if (rows.length === 0) {
    const loading = shelf.isLoading;
    return (
      <div className="mx-auto max-w-[320px] py-14 text-center">
        <CloudOff className="mx-auto size-[34px] text-[color-mix(in_srgb,var(--ink)_35%,transparent)]" aria-hidden />
        <p className="mt-3 text-[14.5px] font-bold text-ink">
          {loading ? "Loading the shelf..." : "The shelf did not load."}
        </p>
        <p className="mt-1.5 text-[12.5px] leading-[1.4] text-dim">
          {shelf.isError && !loading ? "Check your connection and try again." : "One moment."}
        </p>
        <button
          type="button"
          onClick={() => void shelf.refetch()}
          disabled={loading}
          className="mt-3.5 min-h-9 rounded-full px-3 text-[14px] font-bold text-accent disabled:opacity-40"
        >
          {tr("Try again")}
        </button>
      </div>
    );
  }

  const selected = rows.find((figure) => figure.key === selectedKey)
    ?? rows.find((figure) => figure.worn || figure.key === shelf.data?.worn)
    ?? rows[0];

  return (
    <div className="relative -mx-4 -my-4 flex h-[calc(100dvh-160px)] min-h-[300px] flex-col md:-mx-6 md:h-[calc(100dvh-62px)]">
      <DripStage
        profile={<ProfileSwitch show={shelf.data?.show_character ?? true} />}
        rows={rows}
        selected={selected}
        remaining={timeLeft(selected, now)}
        onSelect={setSelectedKey}
        onOpen={() => {
          setSelectedKey(selected.key);
          setOpenFigure(selected.key);
        }}
      />
    </div>
  );
}

/**
 * Whether a figure stands on my profile while my bio is said.
 *
 * The one control on this shelf that is not about *which* figure: a character on
 * a profile is a figure introducing somebody, and going without one is a real
 * choice. It is about the profile and not the convo — what stands in a chat
 * while I write is my face to another person.
 *
 * The server holds it, and not this browser, because the person the setting is
 * about is not the one holding the device: a figure switched off here has to be
 * off on everybody else's screen too, and only the server reaches those.
 */
function ProfileSwitch({ show }: { show: boolean }) {
  const market = useMarket();
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [said, setSaid] = useState<boolean | null>(null);
  const on = said ?? show;

  useEffect(() => {
    if (said !== null && show === said) setSaid(null);
  }, [show, said]);

  async function flip(next: boolean) {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    setSaid(next);
    try {
      await market.showFigure(next);
    } catch (error) {
      setSaid(null);
      setTrouble(troubleText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="drip-profile">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={tr("A figure on your profile")}
        title={tr("A figure on your profile")}
        disabled={busy}
        onClick={() => void flip(!on)}
        className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-black/35 px-3.5 py-2 text-[12.5px] font-semibold text-white backdrop-blur transition-colors duration-150 hover:bg-black/50 disabled:opacity-50"
      >
        <span
          className={cn(
            "flex size-[18px] items-center justify-center rounded-[5px] border transition-colors duration-150",
            on ? "border-white bg-white text-[#0b0d16]" : "border-white/60 text-transparent",
          )}
          aria-hidden
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
        {tr("On your profile")}
      </button>
      {trouble ? (
        <p className="mt-2 max-w-[260px] text-[11.5px] leading-[1.35] text-[#ffb4b4]">{trouble}</p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One figure
// ---------------------------------------------------------------------------

/**
 * A figure's own page: what it looks like in each moment, and the one decision —
 * keep it, wear it, or take it off.
 *
 * Opened over the shelf rather than beside it, because it is about one figure
 * and it is left by going back.
 */
function FigurePage({ row, onClose }: { row: DripCharacter; onClose: () => void }) {
  // Waiting first, because that is the one somebody else sees most of the time
  // and so the one that has to be liked.
  const [moment, setMoment] = useState<FigurePose>("wait");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const market = useMarket();
  const wallet = useMarketWallet();
  const { toast } = useToast();

  const worn = row.worn;
  const kept = row.owned;
  // Only a figure that has a bio sheet draws three sides: a side that showed the
  // waiting picture under the name of a different pose would be the shop
  // describing art it does not have.
  const moments = FIGURE_POSES.filter((pose) => pose !== "bio" || figureArt(row, "bio") !== null);

  async function wear() {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    try {
      // Buy first when there is nothing kept, then wear — in that order, because
      // the purchase is what earns the wearing. Neither step is optimistic: the
      // shelf is redrawn from the server's own answer.
      if (!kept) await market.buyFigure(row.key);
      await market.wearFigure(row.key);
      toast({ title: `${row.name} is on.`, tone: "success" });
    } catch (error) {
      setTrouble(troubleText(error));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Take the figure off and go back to what this account had before it opened
   * this shop.
   *
   * An empty key and not the classic one: "take it off" means *nothing chosen*,
   * which a convo draws as the theme's character — or as the app's own, for a
   * theme that carries none. Sending `classic` here would be putting the app's
   * figure on somebody who asked for their own back.
   */
  async function takeOff() {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    try {
      await market.wearFigure("");
      toast({ title: tr("Taken off."), tone: "success" });
    } catch (error) {
      setTrouble(troubleText(error));
    } finally {
      setBusy(false);
    }
  }

  const price = priceArm(row);
  const priceLabel = price.kind === "price" ? `${price.label} sparks` : price.label;
  const balance = wallet.data?.balance ?? 0;

  return (
    <div className="drip-detail relative -mx-4 -mb-4 -mt-4 h-[calc(100dvh-160px)] overflow-hidden bg-[#090c14] text-white md:-mx-6 md:h-[calc(100dvh-62px)]">
      <StageScene row={row} pose={moment} />

      <div className="absolute inset-0 z-10 flex flex-col p-4 md:p-7">
        <div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/30 text-white backdrop-blur transition-colors duration-150 hover:bg-black/50"
            aria-label={tr("Back")}
            title={tr("Back")}
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        </div>

        <div className="mt-auto w-full max-w-[440px] pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-white/75">
            <Sparkle className="size-3.5" fill="currentColor" aria-hidden />
            {dripScene(row).title}
          </span>

          <h1 className="mt-2 text-[clamp(30px,6cqw,54px)] font-semibold leading-[1.02] text-white">
            {row.name}
          </h1>
          {row.tagline ? (
            <p className="mt-1.5 max-w-[380px] text-[13px] leading-[1.45] text-white/70">{row.tagline}</p>
          ) : null}

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-white">
              {row.owned || row.worn ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Sparkle className="size-3.5" fill="currentColor" aria-hidden />}
              {priceLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[12.5px] text-white/75">
              <Zap className="size-3.5" aria-hidden />
              {count(balance)} {tr("in wallet")}
            </span>
          </div>

          {moments.length > 1 ? (
            <div className="mt-4 inline-flex rounded-full border border-white/20 bg-black/30 p-1 backdrop-blur">
              {moments.map((pose) => {
                const on = moment === pose;
                return (
                  <button
                    key={pose}
                    type="button"
                    onClick={() => setMoment(pose)}
                    aria-pressed={on}
                    className={cn(
                      "h-8 rounded-full px-3.5 text-[12.5px] transition-colors duration-150",
                      on ? "bg-white font-semibold text-[#0b0d16]" : "font-medium text-white/70 hover:text-white",
                    )}
                  >
                    {pose === "wait" ? "Waiting" : pose === "typing" ? "Typing" : "Bio"}
                  </button>
                );
              })}
            </div>
          ) : null}

          <p className="mt-4 hidden max-w-[380px] text-[12px] leading-[1.5] text-white/55 sm:block">
            {tr("This is what stands in your convos — waiting while somebody sits on one of your places, and typing while you write to them.")}
          </p>

          {trouble ? (
            <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-[1.4] text-[#ffb4b4]">
              <AlertTriangle className="mt-px size-4 shrink-0" aria-hidden />
              {trouble}
            </p>
          ) : null}

          <div className="mt-4">
            {worn ? (
              <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-white/20 bg-black/30 px-4 py-3 backdrop-blur">
                <CheckCircle2 className="size-4 shrink-0 text-white" aria-hidden />
                <p className="min-w-0 flex-1 text-[13px] font-semibold text-white">{tr("This is the one you are wearing.")}</p>
                <button
                  type="button"
                  onClick={() => void takeOff()}
                  disabled={busy}
                  className="min-h-8 shrink-0 rounded-full px-2 text-[13px] font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline disabled:opacity-40"
                >
                  {tr("Take it off")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void wear()}
                disabled={busy}
                className="min-h-[50px] w-full rounded-[14px] bg-accent text-[15px] font-semibold text-[var(--on-accent)] transition-opacity disabled:opacity-60"
              >
                {busy
                  ? "One moment..."
                  : row.price === 0
                    ? "Wear it — free"
                    : kept
                      ? "Wear it"
                      : `Keep it · ${row.price} sparks`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
