import { useState } from "react";
import { Zap } from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { Spinner } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { usePreferences } from "@/hooks/usePreferences";
import { useToast } from "@/hooks/useToast";
import { count } from "@/theme/shop";
import { logoPlateShelf, plateCanOpen, plateIsOpen, plateOnShelf, type LogoPlate } from "./model";
import { useCatalogue, useMarket, useMarketWallet } from "@/hooks/useMarketplace";
import { Plate } from "./LogoArt";
import { LogoGallery } from "./LogoGallery";
import { depth, useTilt } from "./tilt";
import { tr } from "@/i18n/live";

export function LogoShopView({ initialKey }: { initialKey?: string | null }) {
  const { data: catalogue } = useCatalogue();
  const wallet = useMarketWallet();
  const market = useMarket();
  const preferences = usePreferences();
  const { toast } = useToast();
  const [selected, setSelected] = useState(initialKey);
  const [browsing, setBrowsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<LogoPlate | null>(null);

  const shelf = logoPlateShelf(catalogue?.logos ?? []);
  const opened = wallet.data?.owned_logos ?? [];
  const balance = wallet.data?.balance ?? 0;
  const worn = preferences.logo || "pink";

  // Browsing is local. Only the explicit Wear action or a completed purchase
  // writes to preferences and the account.
  const current = plateOnShelf(shelf, selected) ?? plateOnShelf(shelf, worn) ?? shelf[0];
  if (!current) return <p className="p-6 text-center text-dim">{tr("No logos available.")}</p>;

  async function wear(plate: LogoPlate) {
    setSaving(true);
    const previous = preferences.logo;
    preferences.setLogo(plate.key);
    try {
      await market.wearLogo(plate.key);
      toast({ title: `${plate.name} is on`, tone: "success" });
    } catch (error) {
      preferences.setLogo(previous);
      toast({
        title: tr("That logo did not save"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function apply(plate: LogoPlate) {
    if (saving || worn === plate.key) return;
    if (plateIsOpen(plate, opened)) {
      await wear(plate);
      return;
    }
    setSheet(plate);
  }

  return (
    <>
      <LogoGallery
        shelf={shelf}
        plate={current}
        wearing={worn === current.key}
        owned={plateIsOpen(current, opened)}
        busy={saving}
        select={setSelected}
        browse={() => setBrowsing(true)}
        apply={() => void apply(current)}
      />
      <Modal open={browsing} onClose={() => setBrowsing(false)} size="lg" title={tr("Browse logos")}>
        <div className="grid grid-cols-3 gap-4 p-5 sm:grid-cols-4">
          {shelf.map(plate => (
            <PlateTile
              key={plate.key}
              plate={plate}
              wearing={worn === plate.key}
              open={plateIsOpen(plate, opened)}
              onTap={() => {
                setSelected(plate.key);
                setBrowsing(false);
              }}
            />
          ))}
        </div>
      </Modal>

      <BuySheet
        key={sheet?.key}
        plate={sheet}
        balance={balance}
        opened={opened}
        busy={saving}
        onClose={() => setSheet(null)}
        onBought={async (plate) => {
          setSheet(null);
          await wear(plate);
        }}
        onBuy={async (plate) => {
          await market.buyLogo(plate.key);
          return true;
        }}
      />
    </>
  );
}

function PlateTile({
  plate,
  wearing,
  open,
  onTap,
}: {
  plate: LogoPlate;
  wearing: boolean;
  open: boolean;
  onTap: () => void;
}) {
  const tilt = useTilt(12, 10);
  return (
    <button
      {...tilt}
      type="button"
      onClick={onTap}
      aria-label={open ? plate.name : `${plate.name}, locked`} title={open ? plate.name : `${plate.name}, locked`}
      aria-pressed={wearing}
      className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      <span className="relative block aspect-square [transform-style:preserve-3d]">
        <span
          className="absolute inset-0 border-2 border-line bg-[var(--accent-soft)]"
          style={{ borderRadius: "22%", transform: "translateZ(-8px)" }}
          aria-hidden
        />
        <span
          className="absolute inset-0 overflow-hidden border-2"
          style={{ borderRadius: "22%", borderColor: "var(--line)", transform: "translateZ(6px)" }}
        >
          <Plate plate={plate} />
          {open ? null : (
            <span
              className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-[8px] px-1.5 py-[3px] text-[10px] font-extrabold text-white"
              style={{ background: "rgb(var(--solid-rgb) / 0.55)" }}
            >
              <Zap className="size-[11px]" aria-hidden />
              {count(plate.price)}
            </span>
          )}
          {wearing ? (
            <span
              className="pointer-events-none absolute inset-0 border-[2.5px] border-[var(--accent)]"
              style={{ borderRadius: "22%" }}
              aria-hidden
            />
          ) : null}
        </span>
      </span>
      <span
        className={cn(
          "mt-1.5 block truncate text-[12.5px]",
          wearing ? "font-extrabold text-[var(--accent)]" : "font-semibold text-ink",
        )}
        style={depth(10)}
      >
        {wearing ? `${plate.name} · on` : plate.name}
      </span>
    </button>
  );
}

function BuySheet({
  plate,
  balance,
  opened,
  busy,
  onClose,
  onBuy,
  onBought,
}: {
  plate: LogoPlate | null;
  balance: number;
  opened: string[];
  busy: boolean;
  onClose: () => void;
  onBuy: (plate: LogoPlate) => Promise<boolean>;
  onBought: (plate: LogoPlate) => Promise<void>;
}) {
  const [working, setWorking] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);

  if (!plate) return null;
  const can = plateCanOpen(plate, opened, balance);
  const left = plate.price - balance;

  async function keep() {
    if (!plate || working) return;
    setWorking(true);
    setTrouble(null);
    try {
      const done = await onBuy(plate);
      if (!done) {
        setWorking(false);
        setTrouble("That logo is not open to buy just now.");
        return;
      }
      setWorking(false);
      await onBought(plate);
    } catch (error) {
      setWorking(false);
      setTrouble(error instanceof Error ? error.message : "That logo is not open to buy just now.");
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (working) return;
        setTrouble(null);
        onClose();
      }}
      title={plate.name}
      description={`${count(plate.price)} ${plate.price === 1 ? "spark" : "sparks"} · you have ${count(balance)}`}
      footer={
        <button
          type="button"
          onClick={() => void keep()}
          disabled={!can || working || busy}
          className="flex min-h-11 w-full items-center justify-center rounded-[13px] bg-[var(--button)] text-[14.5px] font-bold text-[var(--button-text)] transition disabled:opacity-45"
        >
          {working ? (
            <Spinner className="size-[18px] text-[var(--button-text)]" />
          ) : can ? (
            `Buy for ${count(plate.price)}`
          ) : (
            `Need ${count(left)} more`
          )}
        </button>
      }
    >
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="block size-11 shrink-0 overflow-hidden rounded-[22%]">
          <Plate plate={plate} />
        </span>
        <p className="min-w-0 flex-1 text-[12.5px] leading-5 text-dim">
          {tr("A logo is worn in the corner of every screen, and changes the moment it is bought.")}
        </p>
      </div>
      {trouble ? <p className="px-5 pb-4 text-[12px] text-[var(--bad)]">{trouble}</p> : null}
    </Modal>
  );
}
