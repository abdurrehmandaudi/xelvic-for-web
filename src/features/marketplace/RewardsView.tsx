import { useRef, useState, type CSSProperties } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { Spinner } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import { useTheme } from "@/hooks/useTheme";
import { useCatalogue, useGifts, useMarket, useScratchGift } from "@/hooks/useMarketplace";
import { tr } from "@/i18n/live";
import { EmptyFoilDeck, FoilDeck, RewardArtwork } from "./FoilDeck";
import { afterGift, rewardDetails } from "./rewardDeck";
import type { GiftReveal, GiftRow } from "./types";
import "./foilDeck.css";

interface Opening {
  rows: GiftRow[];
  index: number;
  reveal?: GiftReveal;
}

function Confetti() {
  return (
    <div className="foil-burst" aria-hidden>
      {Array.from({ length: 32 }, (_, i) => (
        <i key={i} style={{
          "--dx": `${(i % 2 ? 1 : -1) * (10 + i * 17 % 35)}cqw`,
          "--dy": `-${8 + i * 13 % 29}cqh`,
          animationDelay: `${(i * 37) % 170}ms`,
        } as CSSProperties} />
      ))}
    </div>
  );
}

export function RewardsView() {
  const gifts = useGifts();
  const { data: catalogue } = useCatalogue();
  const scratch = useScratchGift();
  const market = useMarket();
  const { setDesign } = useTheme();
  const { toast } = useToast();
  const [selected, setSelected] = useState<string>();
  const [opening, setOpening] = useState<Opening>();
  const [wearing, setWearing] = useState(false);
  const [trouble, setTrouble] = useState("");
  const busy = useRef(false);

  // The scratch mutation refreshes the inbox before resolving. Hold the deck
  // still through that refresh, including when its last card disappears.
  const inbox = gifts.data ?? [];
  const rows = opening?.rows ?? inbox;
  const index = opening?.index ?? Math.max(0, rows.findIndex(gift => gift.id === selected));
  const reveal = opening?.reveal;
  const pending = !!opening && !reveal;
  const current = reveal?.gift ?? rows[index];
  const details = current && rewardDetails(current, catalogue, reveal);
  const count = reveal ? inbox.filter(gift => gift.id !== current.id).length : rows.length;

  function select(id: string) {
    if (opening) return;
    setTrouble("");
    setSelected(id);
  }

  async function open() {
    if (!current || busy.current || opening) return;
    busy.current = true;
    setTrouble("");
    setOpening({ rows, index });
    try {
      // Run the request and the first half of the flip together.
      const turn = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? undefined
        : new Promise<void>(resolve => window.setTimeout(resolve, 380));
      const [result] = await Promise.all([scratch.mutateAsync(current.id), turn]);
      setOpening({ rows, index, reveal: result });
    } catch {
      setOpening(undefined);
      setTrouble(tr("Could not open this card. Try again in a moment."));
    } finally {
      busy.current = false;
    }
  }

  function close() {
    setSelected(afterGift(rows, current.id));
    setOpening(undefined);
    setTrouble("");
  }

  async function wear() {
    if (!reveal || !details.key || busy.current) return;
    busy.current = true;
    setWearing(true);
    try {
      if (details.figure) {
        await market.wearFigure(details.key);
      } else if (!await setDesign(details.key, { silent: true })) {
        return;
      }
      toast({ title: `${details.name} is on.`, tone: "success" });
      close();
    } catch {
      toast({ title: tr("That did not work"), tone: "error" });
    } finally {
      busy.current = false;
      setWearing(false);
    }
  }

  const kind = details?.figure ? tr("Figure gift") : tr("Theme gift");
  const number = String(index + 1).padStart(2, "0");
  return (
    <section
      className="foil-shop -mx-4 -my-4 md:-mx-6"
      aria-label={tr("Rewards")}
      data-color={index % 3}
      onKeyDown={event => {
        if (event.key === "Escape" && reveal && !wearing) close();
        if (opening || rows.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        select(rows[(index + delta + rows.length) % rows.length].id);
      }}
    >
      <header className="foil-head">
        <strong>xelvic</strong>
        <span>{tr("Rewards")}</span>
        {!!count && <small>{count} {tr("unopened")}</small>}
        {reveal && (
          <button type="button" className="foil-close" aria-label={tr("Close")} onClick={close} disabled={wearing} autoFocus>
            <X />
          </button>
        )}
      </header>

      {!current ? (
        <div className="foil-message" role="status">
          <EmptyFoilDeck />
          {gifts.isLoading ? <Spinner className="size-6 text-accent" /> : gifts.isError ? (
            <>
              <h2>{tr("That did not load.")}</h2>
              <button type="button" className="foil-cta" onClick={() => void gifts.refetch()}>{tr("Try again")}</button>
            </>
          ) : (
            <>
              <h2>{tr("No gift cards yet")}</h2>
              <p>{tr("Gift cards appear here when someone sends you a theme or a figure. Scratch one open to keep it.")}</p>
            </>
          )}
        </div>
      ) : (
        <>
          {reveal ? (
            <div className="foil-stage">
              <div className="foil-prize" data-figure={details.figure} role="img" aria-label={details.name}>
                <RewardArtwork pictures={details.pictures} />
              </div>
              {!reveal.already && <Confetti />}
            </div>
          ) : (
            <FoilDeck
              rows={rows}
              index={index}
              pictures={details.pictures}
              opening={pending}
              onSelect={select}
              onOpen={() => void open()}
            />
          )}

          <footer className="foil-foot">
            <div aria-live="polite" aria-atomic="true">
              <h2 title={details.name}>{reveal ? details.name : kind}</h2>
              {trouble ? <p role="alert">{trouble}</p> : (
                <p>{reveal
                  ? reveal.already ? tr("This card was already open. It is yours.") : tr("It is yours. Put it on whenever you like.")
                  : `${tr("Gift card")} ${number}`}</p>
              )}
            </div>
            {reveal ? (
              <button type="button" className="foil-cta" disabled={wearing || !details.key} onClick={() => void wear()}>
                {wearing ? <Spinner /> : <Check />}
                {wearing ? tr("Putting it on...") : tr("Wear it")}
              </button>
            ) : (
              <button type="button" className="foil-cta" onClick={() => void open()} disabled={pending}>
                {pending ? <Spinner /> : <Sparkles />}
                {pending ? tr("Opening...") : tr("Scratch to open")}
              </button>
            )}
          </footer>
        </>
      )}
    </section>
  );
}
