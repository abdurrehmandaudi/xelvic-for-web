import type { CSSProperties, PointerEvent } from "react";
import { useShelfSwipe } from "./useShelfSwipe";
import { Sparkle } from "lucide-react";
import { Artwork, lighting, offerLabel, Particles } from "./DripArt";
import { dripScene } from "./dripScenes";
import { posterOffset } from "./galleryLayout";
import type { DripCharacter } from "./types";

interface Props {
  rows: DripCharacter[];
  index: number;
  remaining: string | null;
  onSelect: (key: string) => void;
  onOpen: () => void;
}

// Only the inner foil tilts. The hit area stays fixed under the pointer.
function tilt(e: PointerEvent<HTMLButtonElement>) {
  if (e.pointerType !== "mouse" || e.buttons) return;
  const card = e.currentTarget;
  const bounds = card.getBoundingClientRect();
  const x = (e.clientX - bounds.left) / bounds.width - .5;
  const y = (e.clientY - bounds.top) / bounds.height - .5;
  card.style.setProperty("--pitch", `${-y * 12}deg`);
  card.style.setProperty("--turn", `${x * 16}deg`);
}

export function DripCards({ rows, index, remaining, onSelect, onOpen }: Props) {
  const current = rows[index];
  const scene = dripScene(current);
  const gestures = useShelfSwipe(rows.length, direction => {
    onSelect(rows[(index + direction + rows.length) % rows.length].key);
  });

  return (
    <div {...gestures} className="drip-deck">
      <img key={scene.image} className="drip-atmosphere" src={scene.image} alt="" draggable={false} />
      <Particles effect={scene.effect} />
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {current.name}, {offerLabel(current)}
      </span>
      <div className="drip-hand">
        {rows.map((row, i) => {
          const offset = posterOffset(i, index, rows.length);
          const distance = Math.abs(offset);
          // Keep one card just outside each edge ready for the next step.
          if (distance > 3) return null;
          const hidden = distance > (rows.length === 4 ? 1 : 2);
          const active = offset === 0;
          const theme = dripScene(row);
          const offer = offerLabel(row);
          return (
            <button
              key={row.key}
              className="drip-card"
              data-card-index={i}
              type="button"
              data-depth={distance}
              aria-label={active ? `View details for ${row.name}, ${offer}` : `Show ${row.name}`}
              aria-current={active}
              aria-hidden={hidden}
              tabIndex={active ? 0 : -1}
              onPointerMove={active ? tilt : undefined}
              style={{
                ...lighting(row),
                "--side": Math.sign(offset),
                zIndex: 4 - distance,
              } as CSSProperties}
              onClick={() => active ? onOpen() : onSelect(row.key)}
            >
              <span className="dc-body">
                <span className="dc-frame">
                  <img src={theme.image} draggable={false} alt="" />
                  {active && <Particles key={theme.effect} effect={theme.effect} />}
                </span>
                <span className="dc-stamp" aria-hidden>
                  N&deg; {String(i + 1).padStart(2, "0")} <Sparkle fill="currentColor" />
                </span>
                <span className="dc-figure"><Artwork row={row} pose="wait" /></span>
                <span className="dc-caption">
                  <strong title={row.name}>{row.name}</strong>
                  <span>{offer}{active && remaining && ` · ${remaining}`}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
