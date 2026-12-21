import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { LayoutGrid, Pause, Play } from "lucide-react";
import { dripScene } from "./dripScenes";
import { Modal } from "@/components/overlays/Modal";
import { Artwork, Particles, lighting, offerLabel } from "./DripArt";
import { DripCards } from "./DripCards";
import type { FigurePose } from "./model";
import type { DripCharacter } from "./types";
import "./dripStage.css";
import "./dripCards.css";
import { tr } from "@/i18n/live";

type Figure = DripCharacter;

/** The full-size waiting, typing and bio preview on the character detail page. */
export function StageScene({ row, pose = "wait" }: {
  row: Figure;
  pose?: FigurePose;
}) {
  const scene = dripScene(row);
  return (
    <span className="drip-scene" style={lighting(row)}>
      <span className="drip-landscape" aria-hidden>
        <img src={scene.image} alt="" draggable={false} />
        <span className="drip-beams" />
        <Particles effect={scene.effect} />
        <span className="drip-performer">
          <span className="drip-podium"><i /><i /></span>
          <span key={pose} className="drip-art"><Artwork row={row} pose={pose} /></span>
        </span>
      </span>
    </span>
  );
}

export function DripStage({ rows, selected, onSelect, onOpen, remaining, profile }: {
  profile: ReactNode;
  rows: Figure[];
  selected: Figure;
  onSelect: (key: string) => void;
  onOpen: () => void;
  remaining: string | null;
}) {
  const index = rows.indexOf(selected);
  const stage = useRef<HTMLElement>(null);
  const [browse, setBrowse] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const multiple = rows.length > 1;
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let inView = true;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Restart the slideshow only on an explicit Play after manual browsing.
  function select(key: string) {
    setPaused(true);
    onSelect(key);
  }

  const advance = useEffectEvent(() => {
    const el = stage.current;
    if (el?.querySelector(".drip-card:focus-visible, .drip-deck[data-dragging]")) return;
    if (window.matchMedia("(hover: hover)").matches && el?.querySelector(".drip-card:hover")) return;
    onSelect(rows[(index + 1) % rows.length].key);
  });

  useEffect(() => {
    if (!multiple || reduced || paused || !visible || browse) return;
    const id = window.setInterval(advance, 5400);
    return () => window.clearInterval(id);
  }, [multiple, reduced, paused, visible, browse, selected.key]);

  return (
    <section
      ref={stage}
      className="drip-stage"
      aria-label={tr("Drip character showcase")}
      aria-roledescription="carousel"
      data-paused={!visible || browse}
      style={lighting(selected)}
      onKeyDown={(event) => {
        if (browse || !multiple || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        const next = (index + direction + rows.length) % rows.length;
        if ((event.target as HTMLElement).closest(".drip-card")) {
          stage.current?.querySelector<HTMLButtonElement>(`[data-card-index="${next}"]`)?.focus({ preventScroll: true });
        }
        select(rows[next].key);
      }}
    >
      {profile}
      <div className="drip-browse">
        {multiple && !reduced && (
          <button className="drip-play" type="button" aria-label={paused ? "Play slideshow" : "Pause slideshow"}
            onClick={() => setPaused(!paused)}>
            {paused ? <Play /> : <Pause />}
          </button>
        )}
        <button type="button" onClick={() => setBrowse(true)} aria-label={tr("Browse all characters")}>
          <LayoutGrid aria-hidden />{tr("Browse all")}
        </button>
      </div>
      <DripCards rows={rows} index={index} remaining={remaining} onSelect={select} onOpen={onOpen} />
      <Modal open={browse} onClose={() => setBrowse(false)} title={tr("Browse all characters")} size="xl">
        <div className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-4 md:grid-cols-6">
          {rows.map(row => (
            <button
              key={row.key}
              type="button"
              aria-pressed={row.key === selected.key}
              className="flex min-w-0 flex-col gap-1 text-left"
              onClick={() => { select(row.key); setBrowse(false); }}
            >
              <span
                className="flex aspect-[4/5] w-full overflow-hidden rounded-xl bg-cover bg-center pt-2"
                style={{ backgroundImage: `url(${dripScene(row).image})`, outline: row.key === selected.key ? "2px solid var(--accent)" : undefined }}
              >
                <Artwork row={row} pose="wait" thumbnail />
              </span>
              <strong className="w-full truncate text-[12px]">{row.name}</strong>
              <span className="text-[11px] text-dim">{offerLabel(row)}</span>
            </button>
          ))}
        </div>
      </Modal>
    </section>
  );
}
