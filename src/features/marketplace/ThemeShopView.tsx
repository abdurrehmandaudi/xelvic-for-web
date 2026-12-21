import { useState } from "react";
import { LayoutGrid, Monitor, Moon, Palette, Sun, Zap } from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { ThemeGallery } from "./ThemeGallery";
import { focusedTheme, galleryThemes } from "./galleryLayout";
import { ThemePreviewPage } from "./ThemePreviewPage";
import { ThemeMixer } from "./ThemeMixer";
import { useTheme } from "@/hooks/useTheme";
import type { ThemeDesign } from "@/theme/catalog";
import { paletteOf } from "@/theme/shelf";
import { count, isOpen } from "@/theme/shop";
import { CharacterMark, markSizeFor, Pose, ThemeCover } from "./marks";
import { figurePreviewPose, rowForKey } from "./model";
import { themePrice } from "./parts";
import { depth, useTilt } from "./tilt";
import { useCatalogue, useMarketWallet } from "@/hooks/useMarketplace";
import type { CatalogueTheme } from "./types";
import { tr } from "@/i18n/live";

export function ThemeShopView({ initialKey = null }: { initialKey?: string | null }) {
  const { selectedDesign, mode, setMode, resolvedDark, shelf } = useTheme();
  const { data: catalogue } = useCatalogue();
  const wallet = useMarketWallet();
  const rows = catalogue?.themes ?? [];
  const opened = new Set(wallet.data?.owned ?? []);
  const earned = wallet.data?.earned ?? 0;
  const balance = wallet.data?.balance ?? 0;
  const [focusKey, setFocusKey] = useState(initialKey);
  const [panel, setPanel] = useState<"browse" | "mix" | null>(null);
  const [lineup, setLineup] = useState(false);
  const [preview, setPreview] = useState<ThemeDesign | null>(null);

  const themes = galleryThemes(shelf);
  const focused = focusedTheme(themes, focusKey, selectedDesign.key);

  if (preview) {
    return (
      <ThemePreviewPage
        design={preview}
        lineup={lineup}
        onLayout={setLineup}
        row={rowForKey(rows, preview.key)}
        opened={opened}
        earned={earned}
        balance={balance}
        onClose={() => setPreview(null)}
      />
    );
  }

  return (
    <div className="theme-shop -mx-4 -my-4 md:-mx-6">
      <div className="theme-toolbar">
        <div className="theme-modes" role="group" aria-label={tr("Appearance")}>
          {modes.map(({ key, Icon, label }) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
              <Icon aria-hidden /> {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPanel("mix")}>
            <Palette aria-hidden /> {tr("Mix your own")}
          </button>
          <button type="button" onClick={() => setPanel("browse")} disabled={!themes.length}>
            <LayoutGrid aria-hidden /> {tr("Browse all")}
          </button>
        </div>
      </div>

      {focused ? (
        <ThemeGallery
          themes={themes}
          index={themes.indexOf(focused)}
          row={rowForKey(rows, focused.key)}
          dark={resolvedDark}
          worn={selectedDesign.key === focused.key}
          opened={opened}
          onSelect={setFocusKey}
          onPreview={() => {
            setFocusKey(focused.key);
            setPreview(focused);
          }}
        />
      ) : (
        <p className="py-16 text-center text-dim">{tr("No themes available right now.")}</p>
      )}

      <Modal open={panel === "browse"} onClose={() => setPanel(null)} title={tr("Browse all themes")} size="xl">
        <div className="grid grid-cols-2 gap-3 p-4 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {shelf.map((entry) => (
            <ThemeCard
              key={entry.key}
              design={entry}
              row={rowForKey(rows, entry.key)}
              worn={selectedDesign.key === entry.key}
              opened={opened}
              dark={resolvedDark}
              onOpen={() => {
                setFocusKey(entry.key);
                setPanel(null);
              }}
            />
          ))}
        </div>
      </Modal>
      {panel === "mix" && <ThemeMixer onClose={() => setPanel(null)} />}
    </div>
  );
}

const modes = [
  { key: "light", Icon: Sun, label: "Light" },
  { key: "dark", Icon: Moon, label: "Dark" },
  { key: "system", Icon: Monitor, label: "System" },
] as const;

/** Browse all selects a poster in the gallery without opening a purchase. */
function ThemeCard({
  design,
  row,
  worn,
  opened,
  dark,
  onOpen,
}: {
  design: ThemeDesign;
  row: CatalogueTheme | null;
  worn: boolean;
  opened: Set<string>;
  dark: boolean;
  onOpen: () => void;
}) {
  const facts = row ? { price: row.price, owned: row.owned } : undefined;
  const open = isOpen(design, opened, facts);
  const price = themePrice(design, row);
  const figure = row ? figurePreviewPose(row) : null;
  const tilt = useTilt(9, 8);

  return (
    <button
      {...tilt}
      type="button"
      onClick={onOpen}
      aria-label={open ? design.name : `${design.name}, ${count(price)} sparks`} title={open ? design.name : `${design.name}, ${count(price)} sparks`}
      className="relative block aspect-[0.72] w-full rounded-[18px] bg-[color-mix(in_srgb,var(--ink)_10%,var(--card))] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      <span className="absolute inset-0 overflow-hidden rounded-[18px]" aria-hidden>
        <ThemeCover design={design} dark={dark} className="size-full object-cover" />
        <span
          className="absolute inset-x-0 bottom-0 h-[78px]"
          style={{ background: "linear-gradient(to bottom, rgb(var(--solid-rgb) / 0), rgb(var(--solid-rgb) / 0.72))" }}
        />
      </span>
      <span className="absolute left-2 top-2 block" style={depth(34)}>
        <CharacterMark design={design} row={row} palette={paletteOf(design, dark)} size={markSizeFor(row, true)} />
      </span>
      {figure ? (
        <span className="absolute bottom-7 right-1.5 block" style={depth(26)}>
          <Pose src={figure} size={46} />
        </span>
      ) : null}
      {open ? null : (
        <span
          className="absolute right-[7px] top-[7px] flex items-center gap-0.5 rounded-[8px] px-[7px] py-[3px] text-[10px] font-extrabold text-white"
          style={{ background: "rgb(var(--solid-rgb) / 0.55)", ...depth(46) }}
        >
          <Zap className="size-[11px]" aria-hidden />
          {count(price)}
        </span>
      )}
      <span className="absolute inset-x-2.5 bottom-[9px] truncate text-[13px] font-extrabold text-white" style={depth(18)}>
        {design.name}
      </span>
      {worn ? (
        <>
          <span
            className="pointer-events-none absolute inset-0 rounded-[18px] border-[2.5px] border-[var(--accent)]"
            style={depth(40)}
            aria-hidden
          />
          <span className="absolute right-[7px] top-[7px] rounded-[8px] bg-[var(--accent)] px-[7px] py-[3px] text-[9px] font-extrabold text-[var(--on-accent)]" style={depth(48)}>
            {tr("Wearing")}
          </span>
        </>
      ) : null}
    </button>
  );
}
