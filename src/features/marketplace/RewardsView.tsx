import { useEffect, useState } from "react";
import { Gift, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { useToast } from "@/hooks/useToast";
import {
  useCatalogue,
  useGifts,
  useMarket,
  useScratchGift,
} from "@/hooks/useMarketplace";
import { designForKey } from "./model";
import type { GiftReveal, GiftRow } from "./types";

function itemName(reveal: GiftReveal): string {
  const item = reveal.item ?? {};
  const name = String(item.name ?? reveal.gift.name ?? "").trim();
  return name || "Gift";
}

function itemPicture(reveal: GiftReveal): string {
  const item = reveal.item ?? {};
  if (reveal.gift.kind === "character") {
    return String(item.wait ?? item.typing ?? item.bio ?? "");
  }
  return String(item.cover ?? item.face ?? "");
}

function RewardCard({ gift, onOpen }: { gift: GiftRow; onOpen: () => void }) {
  const kind = gift.kind === "character" ? "Figure" : "Theme";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-left transition hover:brightness-[1.02]"
    >
      <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] text-accent">
        <Gift className="size-[21px]" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[11.5px] font-bold text-dim">{kind}</span>
        <span className="truncate text-[15px] font-extrabold text-ink">
          {gift.name || "Gift card"}
        </span>
      </span>
      <span className="shrink-0 text-[12px] font-bold text-accent">Scratch</span>
    </button>
  );
}

function ScratchSheet({
  gift,
  onClose,
}: {
  gift: GiftRow;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const market = useMarket();
  const scratch = useScratchGift();
  const catalogue = useCatalogue();
  const [reveal, setReveal] = useState<GiftReveal | null>(null);
  const [trouble, setTrouble] = useState("");
  const [wearing, setWearing] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const open = () => {
    if (scratch.isPending) return;
    setTrouble("");
    scratch.mutate(gift.id, {
      onSuccess: (answer) => setReveal(answer),
      onError: () =>
        setTrouble("Could not open this card. Try again in a moment."),
    });
  };

  const wear = async () => {
    if (!reveal || wearing) return;
    const key = reveal.gift.key || String(reveal.item?.key ?? "");
    if (!key) return;
    setWearing(true);
    try {
      if (reveal.gift.kind === "character") {
        await market.wearFigure(key);
      } else {
        await market.wearTheme(key);
      }
      toast({ title: `${itemName(reveal)} is on.`, tone: "success" });
      onClose();
    } catch {
      toast({ title: "That did not work", tone: "error" });
    } finally {
      setWearing(false);
    }
  };

  const design =
    reveal && !reveal.gift.kind.includes("character")
      ? designForKey(catalogue.data?.themes ?? [], reveal.gift.key)
      : null;
  const picture = reveal ? design?.cover || itemPicture(reveal) : "";
  const name = reveal ? design?.name || itemName(reveal) : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gift card"
      className="fixed inset-0 z-50 grid place-items-center bg-[rgb(8_8_12_/_0.55)] p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] rounded-[20px] border border-line bg-card p-4 shadow-[0_18px_50px_rgba(17,17,26,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-extrabold text-ink">
            {reveal ? name : gift.name || "Gift card"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close" title="Close"
            className="grid size-7 place-items-center rounded-full bg-surface-2 text-dim transition hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {reveal ? (
          <>
            <div className="mt-3 overflow-hidden rounded-[14px] border border-line bg-surface-2">
              {picture ? (
                <img
                  src={picture}
                  alt=""
                  className={cn(
                    "w-full",
                    reveal.gift.kind === "character"
                      ? "max-h-[220px] object-contain"
                      : "aspect-[4/3] object-cover",
                  )}
                />
              ) : (
                <span className="grid h-[160px] place-items-center text-accent">
                  <Gift className="size-9" aria-hidden />
                </span>
              )}
            </div>
            <p className="mt-3 text-[12.5px] leading-[1.5] text-dim">
              {reveal.already
                ? "This card was already open. It is yours."
                : "It is yours. Put it on whenever you like."}
            </p>
            <button
              type="button"
              onClick={() => void wear()}
              disabled={wearing}
              className="mt-3 w-full rounded-full bg-accent py-2.5 text-[13.5px] font-bold text-[var(--on-accent)] transition active:scale-[0.99] disabled:opacity-60"
            >
              {wearing ? "Putting it on..." : "Wear it"}
            </button>
          </>
        ) : (
          <>
            <div className="mt-3 grid h-[180px] place-items-center rounded-[14px] border border-dashed border-[color-mix(in_srgb,var(--accent)_40%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_7%,var(--card))]">
              <span className="flex flex-col items-center gap-2 text-accent">
                <Gift className="size-9" aria-hidden />
                <span className="text-[12.5px] font-bold text-dim">
                  A gift is waiting
                </span>
              </span>
            </div>
            {trouble ? (
              <p className="mt-3 text-[12.5px] text-[color:var(--bad)]">
                {trouble}
              </p>
            ) : null}
            <button
              type="button"
              onClick={open}
              disabled={scratch.isPending}
              className="mt-3 w-full rounded-full bg-accent py-2.5 text-[13.5px] font-bold text-[var(--on-accent)] transition active:scale-[0.99] disabled:opacity-60"
            >
              {scratch.isPending ? "Opening..." : "Scratch to open"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function RewardsView() {
  const gifts = useGifts();
  const [open, setOpen] = useState<GiftRow | null>(null);
  const rows = gifts.data ?? [];
  const trouble = gifts.isError;

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center px-5 pt-12 text-center">
        <Gift
          className="size-10 text-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
          aria-hidden
        />
        <h2 className="mt-3.5 text-[16px] font-extrabold text-ink">
          No gift cards yet
        </h2>
        <p className="mt-2 max-w-[300px] text-[13px] leading-[1.5] text-dim">
          Gift cards appear here when someone sends you a theme or a figure.
          Scratch one open to keep it.
        </p>
        {trouble ? (
          <>
            <p className="mt-4 text-[12.5px] text-[color:var(--bad)]">
              That did not load.
            </p>
            <button
              type="button"
              onClick={() => void gifts.refetch()}
              className="mt-1.5 text-[13px] font-bold text-accent"
            >
              Try again
            </button>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((gift) => (
        <RewardCard
          key={gift.id}
          gift={gift}
          onOpen={() => setOpen(gift)}
        />
      ))}
      {open ? <ScratchSheet gift={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}