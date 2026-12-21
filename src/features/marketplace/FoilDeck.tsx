import { useId, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Gift } from "lucide-react";
import { tr } from "@/i18n/live";
import medal from "./foilMedal.svg";
import { posterOffset } from "./galleryLayout";
import { useShelfSwipe } from "./useShelfSwipe";
import type { GiftRow } from "./types";

export function RewardArtwork({ pictures }: { pictures: string[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = pictures.find(url => !failed.includes(url));
  return src ? (
    <img draggable={false} src={src} alt="" onError={() => setFailed(prev => [...prev, src])} />
  ) : <Gift aria-hidden />;
}

// Only the central medal scratches. Dragging the rest of the card moves the
// deck instead. Erase the foil directly, without a React update per sample.
function ScratchMedal({ pictures, onOpen }: { pictures: string[]; onOpen: () => void }) {
  const id = useId();
  const trace = useRef<SVGPathElement>(null);
  const pointer = useRef<number | null>(null);
  const path = useRef("");

  function draw(event: PointerEvent<HTMLSpanElement>) {
    if (event.pointerId !== pointer.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round((event.clientX - rect.left) * 200 / rect.width);
    const y = Math.round((event.clientY - rect.top) * 200 / rect.height);
    if (path.current.length > 12000) return;
    path.current += (path.current ? "L" : "M") + x + " " + y;
    trace.current?.setAttribute("d", path.current);
  }

  function reset() {
    pointer.current = null;
    path.current = "";
    trace.current?.removeAttribute("d");
  }

  return (
    <span
      className="foil-medal foil-scratch"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        draw(event);
      }}
      onPointerMove={draw}
      onPointerUp={event => {
        if (pointer.current !== event.pointerId) return;
        pointer.current = null;
        // Touch browsers can suppress the follow-up click after a drag.
        if (path.current.includes("L")) onOpen();
      }}
      onPointerCancel={reset}
      onLostPointerCapture={() => { if (pointer.current !== null) reset(); }}
    >
      <span className="foil-under"><RewardArtwork pictures={pictures} /></span>
      <svg viewBox="0 0 200 200" aria-hidden>
        <defs>
          <mask id={id}>
            <rect width="200" height="200" fill="white" />
            <path ref={trace} fill="none" stroke="black" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round" />
          </mask>
        </defs>
        <image href={medal} width="200" height="200" mask={`url(#${id})`} />
      </svg>
    </span>
  );
}

interface DeckProps {
  rows: GiftRow[];
  index: number;
  pictures: string[];
  opening: boolean;
  onSelect: (id: string) => void;
  onOpen: () => void;
}

function tilt(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== "mouse" || event.buttons) return;
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - .5;
  const y = (event.clientY - rect.top) / rect.height - .5;
  button.style.setProperty("--foil-x", `${-y * 15}deg`);
  button.style.setProperty("--foil-y", `${x * 23}deg`);
  button.style.setProperty("--glint", `${50 - x * 105}%`);
}

function rest(event: PointerEvent<HTMLButtonElement>) {
  for (const prop of ["--foil-x", "--foil-y", "--glint"]) event.currentTarget.style.removeProperty(prop);
}

export function FoilDeck({ rows, index, pictures, opening, onSelect, onOpen }: DeckProps) {
  const step = (delta: number) => {
    if (!opening && rows.length > 1) onSelect(rows[(index + delta + rows.length) % rows.length].id);
  };
  const gestures = useShelfSwipe(opening ? 0 : rows.length, step);
  return (
    <div className="foil-stage" data-opening={opening}>
      <div
        {...gestures}
        className="foil-swipe"
        onClickCapture={event => {
          // Scratch gestures bypass the swipe handler, including its click suppression.
          if (!(event.target as Element).closest(".foil-scratch")) gestures.onClickCapture(event);
        }}
      >
        <div className="foil-fan">
          {rows.map((gift, i) => {
            const offset = posterOffset(i, index, rows.length);
            if (Math.abs(offset) > 2) return null;
            const active = offset === 0;
            const hidden = Math.abs(offset) > 1;
            const kind = gift.kind === "character" ? tr("Figure gift") : tr("Theme gift");
            return (
              <button
                key={gift.id}
                type="button"
                className="foil-slot"
                data-position={offset}
                data-color={i % 3}
                aria-current={active}
                aria-hidden={hidden}
                tabIndex={active ? 0 : -1}
                disabled={opening || hidden}
                aria-label={`${active ? tr("Scratch to open") : kind} · ${gift.name || i + 1}`}
                onPointerMove={active ? tilt : undefined}
                onPointerLeave={rest}
                onClick={() => active ? onOpen() : onSelect(gift.id)}
              >
                <span className="foil-face" aria-hidden>
                  <strong>xelvic</strong>
                  <small>{String(i + 1).padStart(2, "0")}</small>
                  {active ? <ScratchMedal pictures={pictures} onOpen={onOpen} /> : (
                    <img className="foil-medal" src={medal} alt="" draggable={false} />
                  )}
                  <span className="foil-kind">{kind}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {rows.length > 1 && (
        <>
          <button className="foil-prev" type="button" disabled={opening} aria-label={tr("Previous gift")} onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button className="foil-next" type="button" disabled={opening} aria-label={tr("Next gift")} onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </>
      )}
    </div>
  );
}

// No demo gifts or active controls when the inbox is empty.
export function EmptyFoilDeck() {
  return (
    <div className="foil-empty" aria-hidden>
      {[-1, 1, 0].map(position => (
        <span key={position} className="foil-slot" data-position={position} data-color={(position + 3) % 3}>
          <span className="foil-face"><img className="foil-medal" src={medal} alt="" draggable={false} /></span>
        </span>
      ))}
    </div>
  );
}
