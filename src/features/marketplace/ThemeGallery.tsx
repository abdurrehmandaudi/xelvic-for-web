import { useRef, type Touch, type TouchEvent } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { ThemeDesign } from "@/theme/catalog";
import { ThemePosters } from "./GalleryCards";
import { count, isOpen } from "@/theme/shop";
import { ThemeCover } from "./marks";
import { themePrice } from "./parts";
import { dotWindow } from "./galleryLayout";
import type { CatalogueTheme } from "./types";
import "./themeGallery.css";
import { tr } from "@/i18n/live";

interface GalleryProps {
  themes: ThemeDesign[];
  index: number;
  row: CatalogueTheme | null;
  dark: boolean;
  worn: boolean;
  opened: Set<string>;
  onSelect: (key: string) => void;
  onPreview: () => void;
}

export function ThemeGallery({ themes, index, row, dark, worn, opened, onSelect, onPreview }: GalleryProps) {
  const touch = useRef<Touch | null>(null);
  const current = themes[index];
  const length = themes.length;
  const price = themePrice(current, row);
  const owned = isOpen(current, opened, row ?? undefined);
  const step = (by: number) => onSelect(themes[(index + by + length) % length].key);

  function swipe(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || length < 2) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(36, Math.abs(dy) * 1.3)) step(dx < 0 ? 1 : -1);
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={tr("Themes")}
      className="theme-gallery"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || length < 2) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        // Keep keyboard focus on a stable control as posters move out of view.
        event.currentTarget.querySelector<HTMLButtonElement>(".theme-preview-action")?.focus({ preventScroll: true });
        step(event.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <div className="theme-gallery-wash" key={current.key} aria-hidden>
        <ThemeCover design={current} dark={dark} className="size-full object-cover" />
      </div>
      <div
        className="theme-track"
        onTouchStart={({ touches }) => { touch.current = touches.length === 1 ? touches[0] : null; }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={swipe}
      >
        {length > 1 && (
          <button type="button" aria-label={tr("Previous theme")} className="theme-step" onClick={() => step(-1)}>
            <ChevronLeft aria-hidden />
          </button>
        )}
        <ThemePosters
          themes={themes}
          index={index}
          dark={dark}
          row={row}
          onPick={key => key === current.key ? onPreview() : onSelect(key)}
        />
        {length > 1 && (
          <button type="button" aria-label={tr("Next theme")} className="theme-step" onClick={() => step(1)}>
            <ChevronRight aria-hidden />
          </button>
        )}
      </div>
      <div className="theme-summary">
        <div aria-live="polite" aria-atomic="true">
          <h2>{current.name}</h2>
          {current.mood && <p>{current.mood}</p>}
          <span className="sr-only">{index + 1} {tr("of")} {length}</span>
        </div>
        <div className="theme-actions">
          <span className="inline-flex items-center gap-1.5 font-extrabold">
            {worn ? "Wearing" : !price ? "Free" : owned ? "Owned" : (
              <><Sparkles className="size-[17px] fill-current text-amber-400" aria-hidden />{count(price)} {tr("sparks")}</>
            )}
          </span>
          <button type="button" className="theme-preview-action" onClick={onPreview}>
            {tr("Preview theme")} <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      {length > 1 && (
        <div className="theme-dots">
          {dotWindow(index, length).map((i) => (
            <button
              type="button"
              key={themes[i].key}
              aria-label={`Show ${themes[i].name}`}
              aria-current={i === index}
              tabIndex={-1}
              onClick={() => onSelect(themes[i].key)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
