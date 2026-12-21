import { useState } from "react";
import {
  Check, ChevronLeft, ChevronRight, GalleryHorizontal, LayoutGrid,
  RotateCcw, Smartphone, Zap,
} from "lucide-react";
import { count } from "@/theme/shop";
import { LogoCards } from "./GalleryCards";
import { IconTile, logoLight } from "./LogoArt";
import { LogoPhone } from "./LogoPhone";
import type { LogoPlate } from "./model";
import { useShelfSwipe } from "./useShelfSwipe";
import "./logoShop.css";
import { tr } from "@/i18n/live";

const modes = [
  { name: "Cover Flow", icon: GalleryHorizontal },
  { name: "Live Preview", icon: Smartphone },
] as const;

type Mode = typeof modes[number]["name"];

interface GalleryProps {
  shelf: LogoPlate[];
  plate: LogoPlate;
  wearing: boolean;
  owned: boolean;
  busy: boolean;
  select: (key: string) => void;
  browse: () => void;
  apply: () => void;
}

function LogoStage({ shelf, plate, select, preview, phone, step }: Pick<GalleryProps, "shelf" | "plate" | "select"> & {
  preview: () => void;
  phone: boolean;
  step: (direction: number) => void;
}) {
  const gestures = useShelfSwipe(shelf.length, step);
  return (
    <div className="xl-show">
      <div {...gestures} className="xl-scene">
        {phone ? (
          <LogoPhone plate={plate} inApp={false} />
        ) : (
          <LogoCards shelf={shelf} index={shelf.indexOf(plate)} onPick={key => key === plate.key ? preview() : select(key)} />
        )}
      </div>
      {shelf.length > 1 && (
        <>
          <button type="button" className="xl-step xl-prev" aria-label={tr("Previous logo")} onClick={() => step(-1)}><ChevronLeft /></button>
          <button type="button" className="xl-step" aria-label={tr("Next logo")} onClick={() => step(1)}><ChevronRight /></button>
        </>
      )}
    </div>
  );
}

export function LogoGallery({ shelf, plate, wearing, owned, busy, select, browse, apply }: GalleryProps) {
  const [mode, setMode] = useState<Mode>("Cover Flow");
  const [phone, setPhone] = useState(false);
  const live = mode === "Live Preview";
  const step = (direction: number) => select(shelf[(shelf.indexOf(plate) + direction + shelf.length) % shelf.length].key);
  const page = Math.floor(shelf.indexOf(plate) / 12) * 12;
  const price = plate.isAppDefault ? "Free" : owned || wearing ? "Owned" :
    `${count(plate.price)} ${plate.price === 1 ? "spark" : "sparks"}`;

  return (
    <section
      className="xl-app -mx-4 -my-4 md:-mx-6"
      aria-label={tr("Xelvic logo showcase")}
      data-design={mode}
      data-phone={phone}
      style={logoLight(plate)}
      onKeyDown={event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div key={mode} className="xl-sky" aria-hidden />
      <div className="xl-brand"><b>{tr("xelvic")}</b><span>{tr("Logos")}</span></div>
      <div className="xl-modes" role="group" aria-label={tr("Logo view")}>
        {modes.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            aria-pressed={mode === name}
            onClick={() => { setMode(name); setPhone(false); }}
          >
            <Icon />{name}
          </button>
        ))}
      </div>
      <button type="button" className="xl-browse" aria-label={tr("Browse all logos")} onClick={browse}>
        <LayoutGrid /><span>{tr("Browse all")}</span>
      </button>

      {live ? <LogoPhone plate={plate} inApp={phone} /> :
        <LogoStage phone={phone} step={step} shelf={shelf} plate={plate} select={select} preview={() => setPhone(true)} />}

      <div className="xl-info">
        <div aria-live="polite" aria-atomic="true">
          <h2 className="xl-title" title={plate.name}>{plate.name}</h2>
          <div className="xl-price"><Zap />{price}</div>
        </div>
        {live && (
          <div className="xl-picks" role="group" aria-label={tr("Select a logo")}>
            {shelf.slice(page, page + 12).map(item => (
              <button type="button" key={item.key} aria-label={item.name} title={item.name}
                aria-pressed={plate === item} onClick={() => select(item.key)}>
                <IconTile plate={item} />
              </button>
            ))}
          </div>
        )}
        <div className="xl-actions">
          <button type="button" className="xl-try" onClick={() => setPhone(!phone)}>
            {phone ? <RotateCcw /> : <Smartphone />}
            {live ? (phone ? "Home screen" : "In app") : (phone ? "Back to 3D" : "Preview")}
          </button>
          <button type="button" className="xl-apply" disabled={busy || wearing} onClick={apply}>
            {wearing && <Check />}{busy ? "Saving…" : wearing ? "Wearing" : owned ? "Wear" : "Unlock"}
          </button>
        </div>
      </div>
    </section>
  );
}
