import type { ThemeDesign } from "@/theme/catalog";
import { coverFor, paletteOf } from "@/theme/shelf";
import { posterOffset } from "./galleryLayout";
import { IconTile } from "./LogoArt";
import { CharacterMark, ThemeCover } from "./marks";
import type { LogoPlate } from "./model";
import type { CatalogueTheme } from "./types";

interface CardsProps {
  index: number;
  onPick: (key: string) => void;
}

interface ThemePostersProps extends CardsProps {
  themes: ThemeDesign[];
  dark: boolean;
  row: CatalogueTheme | null;
}

export function ThemePosters({ themes, index, dark, row, onPick }: ThemePostersProps) {
  const length = themes.length;
  return themes.map((theme, i) => {
    const offset = posterOffset(i, index, length);
    const distance = Math.abs(offset);
    // Keep one invisible poster on either side ready to slide in.
    if (distance > 3) return null;
    const hidden = distance > (length === 4 ? 1 : 2);
    const palette = paletteOf(theme, dark);
    return (
      <button
        type="button"
        key={theme.key}
        aria-hidden={hidden}
        aria-current={distance === 0}
        aria-label={distance ? theme.name : `Preview ${theme.name}`}
        tabIndex={distance ? -1 : 0}
        className="theme-poster"
        style={{
          backgroundColor: palette.page,
          zIndex: 4 - distance,
          transform: `translateX(${Math.sign(offset) * [0, 90, 159, 212][distance]}%) rotateY(${-offset * 16}deg) scale(${1 - distance * 0.155})`,
        }}
        onClick={() => onPick(theme.key)}
      >
        {coverFor(theme, dark) ? (
          <ThemeCover design={theme} dark={dark} className="size-full object-cover" />
        ) : (
          <CharacterMark design={theme} row={distance ? null : row} palette={palette} size={84} />
        )}
        <span>{theme.name}</span>
      </button>
    );
  });
}

export function LogoCards({ shelf, index, onPick }: CardsProps & { shelf: LogoPlate[] }) {
  return (
    <div className="xl-row">
      {shelf.map((item, i) => {
        const offset = posterOffset(i, index, shelf.length);
        const d = Math.abs(offset);
        if (d > 3) return null;
        const hidden = d > (shelf.length === 4 ? 1 : 2);
        const x = Math.sign(offset) * [0, 95, 157, 192][d];
        return (
          <button
            key={item.key}
            type="button"
            aria-current={!d}
            aria-hidden={hidden}
            aria-label={d ? `Show ${item.name}` : `Preview ${item.name}`}
            tabIndex={d ? -1 : 0}
            onClick={() => onPick(item.key)}
            style={{
              zIndex: 4 - d,
              opacity: hidden ? 0 : [1, .94, .62][d],
              pointerEvents: hidden ? "none" : undefined,
              transform: `translateX(${x}%) perspective(840px) rotateY(${-offset * 23}deg) rotateZ(${offset * 4}deg) scale(${[1, .73, .55, .37][d]})`,
            }}
          >
            <IconTile plate={item} />
          </button>
        );
      })}
    </div>
  );
}
