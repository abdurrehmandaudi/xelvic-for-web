import { useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight, Layers, Palette } from "lucide-react";
import { useCatalogue } from "@/hooks/useMarketplace";
import { usePreferences } from "@/hooks/usePreferences";
import { useTheme } from "@/hooks/useTheme";
import { tr } from "@/i18n/live";
import { LogoCards, ThemePosters } from "@/features/marketplace/GalleryCards";
import { logoLight } from "@/features/marketplace/LogoArt";
import { ThemeCover } from "@/features/marketplace/marks";
import { focusedTheme, galleryThemes, spotlightUrl } from "@/features/marketplace/galleryLayout";
import { logoPlateShelf, plateOnShelf, rowForKey } from "@/features/marketplace/model";
import { useShelfSwipe } from "@/features/marketplace/useShelfSwipe";
import "@/features/marketplace/themeGallery.css";
import "@/features/marketplace/logoShop.css";
import "./convoMarketplace.css";

interface ShelfProps {
  tab: "themes" | "logos";
  items: { key: string; name: string }[];
  index: number;
  select: (key: string) => void;
  style?: CSSProperties;
  background: ReactNode;
  children: (pick: (key: string) => void) => ReactNode;
}

function ConvoShelf({ tab, items, index, select, style, background, children }: ShelfProps) {
  const navigate = useNavigate();
  const themes = tab === "themes";
  const title = themes ? tr("Themes") : tr("Logos");
  const current = items[index];
  const step = (delta: number) => select(items[(index + delta + items.length) % items.length].key);
  const gestures = useShelfSwipe(items.length, step);
  return (
    <section
      className="convo-shelf"
      aria-roledescription="carousel"
      aria-label={title}
      data-design={themes ? "Themes" : "Cover Flow"}
      style={style}
      onKeyDown={event => {
        if (items.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLAnchorElement>(".convo-preview")?.focus({ preventScroll: true });
        step(event.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      {background}
      <span className="sr-only" aria-live="polite">{current.name}</span>
      <div className="convo-stage">
        <div {...gestures} className="convo-swipe">
          <div className={themes ? "theme-track" : "xl-scene"}>
            {children(key => navigate(spotlightUrl(tab, key)))}
          </div>
        </div>
        {items.length > 1 && (
          <>
            <button type="button" className="theme-step" onClick={() => step(-1)}
              aria-label={themes ? tr("Previous theme") : tr("Previous logo")}>
              <ChevronLeft aria-hidden />
            </button>
            <button type="button" className="theme-step" onClick={() => step(1)}
              aria-label={themes ? tr("Next theme") : tr("Next logo")}>
              <ChevronRight aria-hidden />
            </button>
          </>
        )}
      </div>
      <Link className="convo-preview" to={spotlightUrl(tab, current.key)} aria-label={`${tr("Preview")} ${current.name}`}>
        {tr("Preview")} <ArrowUpRight aria-hidden />
      </Link>
    </section>
  );
}

export function ConvoMarketplace() {
  const { selectedDesign, resolvedDark, shelf } = useTheme();
  const { logo } = usePreferences();
  const { data } = useCatalogue();
  const [tab, setTab] = useState<ShelfProps["tab"]>("themes");
  const [themeKey, setThemeKey] = useState<string | null>(null);
  const [logoKey, setLogoKey] = useState<string>();
  const themes = galleryThemes(shelf);
  const theme = focusedTheme(themes, themeKey, selectedDesign.key);
  const logos = logoPlateShelf(data?.logos ?? []);
  const plate = plateOnShelf(logos, logoKey) ?? plateOnShelf(logos, logo || "pink") ?? logos[0];

  const active = !theme ? "logos" : !plate ? "themes" : tab;

  return (
    <div className="convo-market">
      <div className="convo-switch" role="group" aria-label={tr("Marketplace")} data-tab={active}>
        <button type="button" aria-pressed={active === "themes"} disabled={!theme} onClick={() => setTab("themes")}>
          <Palette aria-hidden />{tr("Themes")}
        </button>
        <button type="button" aria-pressed={active === "logos"} disabled={!plate} onClick={() => setTab("logos")}>
          <Layers aria-hidden />{tr("Logos")}
        </button>
      </div>
      {active === "themes" && theme && (
        <ConvoShelf
          tab="themes" items={themes} index={themes.indexOf(theme)} select={setThemeKey}
          background={
            <div key={theme.key} className="theme-gallery-wash" aria-hidden>
              <ThemeCover design={theme} dark={resolvedDark} className="size-full object-cover" />
            </div>
          }
        >
          {pick => (
            <ThemePosters
              themes={themes} index={themes.indexOf(theme)} dark={resolvedDark}
              row={rowForKey(data?.themes ?? [], theme.key)} onPick={pick}
            />
          )}
        </ConvoShelf>
      )}
      {active === "logos" && plate && (
        <ConvoShelf
          tab="logos" items={logos} index={logos.indexOf(plate)} select={setLogoKey}
          style={logoLight(plate)}
          background={<div className="xl-sky" aria-hidden />}
        >
          {pick => <LogoCards shelf={logos} index={logos.indexOf(plate)} onPick={pick} />}
        </ConvoShelf>
      )}
      {!theme && !plate && <p>{tr("No previews available")}</p>}
    </div>
  );
}
