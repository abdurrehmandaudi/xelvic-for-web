import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Check, PaintBucket, Paintbrush, Palette, PenLine, RotateCcw, SprayCan, type LucideIcon } from "lucide-react";
import { KID_HEART } from "@/features/kids/art";
import { KID, KID_PALETTE, kidHeading } from "@/features/kids/style";
import { coloringPlan, coloringStars, type ColorTool, type ColoringPlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";
import { kidPictureFor, type KidPiece, type KidPoint } from "@/features/kids/games/motifs";
import { tr } from "@/i18n/live";

interface Paint {
  cover: Map<number, number>;
  tint: Map<number, number>;
}

const VIEW = 360;
const STROKE = Math.max(1.2, VIEW * 0.012);
const DIGIT = Math.max(10, VIEW * 0.045);
const SPRAY_REACH = VIEW * 0.22;
const KIT_TOOLS: ColorTool[] = ["bucket", "brush", "spray", "pen"];
const TOOL_WORD: Record<ColorTool, string> = {
  bucket: "Bucket",
  brush: "Brush",
  spray: "Spray",
  pen: "Pen",
  kit: "Tool box",
};
const TOOL_MARK: Record<ColorTool, LucideIcon> = {
  bucket: PaintBucket,
  brush: Paintbrush,
  spray: SprayCan,
  pen: PenLine,
  kit: Palette,
};

function blank(): Paint {
  return { cover: new Map(), tint: new Map() };
}

function deal(plan: ColoringPlan): number[][] {
  return Array.from({ length: plan.pages }, (_, page) =>
    Array.from(
      { length: plan.regions },
      (_, at) => (at * 3 + page + Math.floor(Math.random() * 2)) % KID_PALETTE.length,
    ),
  );
}

function blend(hex: string, share: number): string {
  const held = Math.min(1, Math.max(0, share));
  if (held <= 0) return KID.card;
  const alpha = 0.18 + 0.82 * held;
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 0xff;
  const green = (value >> 8) & 0xff;
  const blue = value & 0xff;
  const mixed = (channel: number) => Math.round(channel * alpha + 255 * (1 - alpha));
  return `rgb(${mixed(red)}, ${mixed(green)}, ${mixed(blue)})`;
}

function regionUnder(pieces: KidPiece[], at: KidPoint): number | null {
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    if (pieces[i].contains(at.x, at.y)) return i;
  }
  return null;
}

function ToolPill({
  tool,
  chosen,
  onTap,
}: {
  tool: ColorTool;
  chosen: boolean;
  onTap?: () => void;
}) {
  const Mark = TOOL_MARK[tool];
  const ink = chosen ? "#FFFFFF" : KID.ink;
  return (
    <button
      type="button"
      onClick={onTap}
      aria-pressed={chosen}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 focus-visible:outline-none focus-visible:ring-2"
      style={{
        background: chosen ? KID.blue : KID.card,
        color: ink,
        cursor: onTap ? "pointer" : "default",
      }}
    >
      <Mark size={18} color={ink} aria-hidden />
      <span style={kidHeading(14, ink)}>{TOOL_WORD[tool]}</span>
    </button>
  );
}

export function ColoringGame({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;

  const plan = useMemo(() => coloringPlan(level), [level]);
  const wanted = useMemo(() => deal(plan), [plan]);
  const [page, setPage] = useState(0);
  const [colour, setColour] = useState(0);
  const [paint, setPaint] = useState<Paint>(blank);
  const [kitTool, setKitTool] = useState<ColorTool>("bucket");
  const [referenceUp, setReferenceUp] = useState(false);
  const [finished, setFinished] = useState(false);
  const [epoch, setEpoch] = useState(0);

  const colourRef = useRef(0);
  colourRef.current = colour;
  const finger = useRef<KidPoint>({ x: VIEW / 2, y: VIEW / 2 });
  const soak = useRef<number | null>(null);
  const told = useRef(false);

  const regions = useMemo(
    () => kidPictureFor({ level, page, pieces: plan.regions, size: VIEW }),
    [level, page, plan.regions],
  );

  const previews = useMemo(
    () =>
      plan.pages > 1
        ? Array.from({ length: plan.pages }, (_, at) =>
            kidPictureFor({ level, page: at, pieces: plan.regions, size: VIEW }),
          )
        : [],
    [level, plan.pages, plan.regions],
  );

  const cover = paint.cover;
  const tint = paint.tint;
  const targets = useMemo(
    () => (plan.target ? (wanted[page] ?? wanted[0] ?? []) : null),
    [page, plan.target, wanted],
  );

  const filledCount = useMemo(() => {
    let total = 0;
    cover.forEach((share) => {
      if (share >= 1) total += 1;
    });
    return total;
  }, [cover]);

  const matchedCount = useMemo(() => {
    if (!targets) return filledCount;
    let total = 0;
    cover.forEach((share, at) => {
      if (share >= 1 && at < targets.length && tint.get(at) === targets[at]) total += 1;
    });
    return total;
  }, [cover, filledCount, targets, tint]);

  const active = plan.tool === "kit" ? kitTool : plan.tool;
  const passes =
    active === "spray"
      ? plan.tool === "kit"
        ? 2
        : plan.passes
      : active === "pen"
        ? plan.tool === "kit"
          ? 3
          : plan.passes
        : 1;

  const stopSoak = useCallback(() => {
    if (soak.current !== null) {
      window.clearInterval(soak.current);
      soak.current = null;
    }
  }, []);

  const lay = useCallback((index: number, amount: number) => {
    const chosen = colourRef.current;
    setPaint((prev) => {
      const held = prev.tint.get(index) === chosen ? (prev.cover.get(index) ?? 0) : 0;
      const nextCover = new Map(prev.cover);
      nextCover.set(index, Math.min(1, Math.max(0, held + amount)));
      const nextTint = new Map(prev.tint);
      nextTint.set(index, chosen);
      return { cover: nextCover, tint: nextTint };
    });
  }, []);

  useEffect(() => {
    setPage(0);
    setColour(0);
    setPaint(blank());
    setKitTool("bucket");
    setFinished(false);
    told.current = false;
    setEpoch((at) => at + 1);
    stopSoak();
  }, [level, stopSoak]);

  useEffect(() => {
    if (!plan.referenceOnly) {
      setReferenceUp(false);
      return;
    }
    setReferenceUp(true);
    const id = window.setTimeout(() => setReferenceUp(false), plan.showMs ?? 5000);
    return () => window.clearTimeout(id);
  }, [epoch, page, plan.referenceOnly, plan.showMs]);

  useEffect(() => () => stopSoak(), [stopSoak]);

  const showPage = (next: number) => {
    if (next === page) return;
    stopSoak();
    setPage(next);
    setPaint(blank());
    setEpoch((at) => at + 1);
  };

  const reset = () => {
    stopSoak();
    setPaint(blank());
    setEpoch((at) => at + 1);
  };

  const sprayAt = (at: KidPoint) => {
    let aimed = regionUnder(regions, at);
    if (aimed === null) {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < regions.length; i += 1) {
        const label = regions[i].label;
        const away = Math.hypot(label.x - at.x, label.y - at.y);
        if (away < best) {
          best = away;
          aimed = i;
        }
      }
    }
    if (aimed === null) return;
    const bite = 1 / passes;
    for (let i = 0; i < regions.length; i += 1) {
      if (i === aimed) {
        lay(i, bite);
        continue;
      }
      const label = regions[i].label;
      const away = Math.hypot(label.x - at.x, label.y - at.y);
      if (away < SPRAY_REACH) lay(i, bite * 0.5 * (1 - away / SPRAY_REACH));
    }
  };

  const press = (at: KidPoint) => {
    if (finished) return;
    if (active === "bucket" || active === "brush") {
      const region = regionUnder(regions, at);
      if (region !== null) lay(region, 1);
      return;
    }
    if (active === "spray") sprayAt(at);
  };

  const drag = (at: KidPoint) => {
    if (finished || active !== "brush") return;
    const region = regionUnder(regions, at);
    if (region !== null) lay(region, 1);
  };

  const soakStart = () => {
    stopSoak();
    if (finished || active !== "pen") return;
    soak.current = window.setInterval(() => {
      const region = regionUnder(regions, finger.current);
      if (region === null) return;
      lay(region, 1 / passes);
    }, 140);
  };

  const pointOf = (event: ReactPointerEvent<SVGSVGElement>): KidPoint => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * VIEW) / box.width,
      y: ((event.clientY - box.top) * VIEW) / box.height,
    };
  };

  const done = () => {
    if (told.current || filledCount < plan.regions) return;
    told.current = true;
    stopSoak();
    setReferenceUp(false);
    setFinished(true);
    onFinish({
      stars: coloringStars(plan, matchedCount),
      headline: "All coloured in!",
      sticker: KID_HEART,
      seed: 5,
      detail: plan.target ? (
        <span
          className="inline-flex items-center rounded-full px-3.5 py-[7px]"
          style={{ background: KID.card, ...kidHeading(16) }}
        >
          {matchedCount} {tr("of")} {plan.regions}
        </span>
      ) : undefined,
    });
  };

  const fillAt = (at: number): string => {
    const share = cover.get(at) ?? 0;
    const chosen = tint.get(at);
    if (share <= 0 || chosen === undefined) return KID.card;
    return blend(KID_PALETTE[chosen], share);
  };

  const numbersVisible = plan.target && !plan.referenceOnly && !finished;
  const asked = wanted[page] ?? [];
  const ready = filledCount >= plan.regions;

  return (
    <div className="relative mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-2 pb-2 pt-1">
      <div className="flex min-h-11 items-center justify-center pb-2">
        <span
          className="rounded-full px-3.5 py-[7px]"
          style={{ background: KID.card, ...kidHeading(16) }}
        >
          {matchedCount} {tr("of")} {plan.regions}
        </span>
      </div>

      {plan.pages > 1 ? (
        <div className="flex justify-center gap-2.5 pb-2.5">
          {previews.map((preview, at) => (
            <button
              key={at}
              type="button"
              onClick={() => showPage(at)}
              aria-label={`Page ${at + 1}`}
              aria-pressed={at === page}
              className="rounded-full border-[3px] p-[7px] focus-visible:outline-none focus-visible:ring-2"
              style={{
                width: 48,
                height: 48,
                background: KID.card,
                borderColor: at === page ? KID.blue : "transparent",
              }}
            >
              <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="block size-full" role="img" aria-hidden>
                {preview.map((region, index) => (
                  <path
                    key={index}
                    d={region.path}
                    fill={KID.card}
                    stroke={KID.ink}
                    strokeWidth={10}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
            </button>
          ))}
        </div>
      ) : null}

      <div className="mx-auto w-full max-w-[420px] md:max-w-[520px]">
        <div
          className="overflow-hidden rounded-[24px] border-2"
          style={{
            background: KID.card,
            borderColor: KID.line,
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
          }}
        >
          <svg
            viewBox={`0 0 ${VIEW} ${VIEW}`}
            className="block h-auto w-full"
            style={{ touchAction: "none" }}
            role="img"
            aria-label={tr("Coloring page")}
            onPointerDown={(event) => {
              const point = pointOf(event);
              finger.current = point;
              event.currentTarget.setPointerCapture(event.pointerId);
              press(point);
              soakStart();
            }}
            onPointerMove={(event) => {
              const point = pointOf(event);
              finger.current = point;
              drag(point);
            }}
            onPointerUp={() => stopSoak()}
            onPointerCancel={() => stopSoak()}
          >
            {regions.map((region, at) => (
              <path
                key={at}
                d={region.path}
                fill={fillAt(at)}
                stroke={KID.ink}
                strokeWidth={STROKE}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {numbersVisible
              ? regions.map((region, at) => {
                  const share = cover.get(at) ?? 0;
                  if (share >= 1 && tint.get(at) === targets?.[at]) return null;
                  return (
                    <text
                      key={`digit-${at}`}
                      x={region.label.x}
                      y={region.label.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={KID.ink}
                      fillOpacity={0.55}
                      style={{
                        fontFamily: "Fredoka, Manrope Variable, ui-sans-serif, sans-serif",
                        fontWeight: 700,
                        fontSize: DIGIT,
                      }}
                    >
                      {(targets?.[at] ?? 0) + 1}
                    </text>
                  );
                })
              : null}
          </svg>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {plan.tool === "kit" ? (
          KIT_TOOLS.map((tool) => (
            <ToolPill
              key={tool}
              tool={tool}
              chosen={tool === kitTool}
              onTap={() => setKitTool(tool)}
            />
          ))
        ) : (
          <ToolPill tool={plan.tool} chosen />
        )}
      </div>

      <div className="mt-1.5">
        {[0, 1].map((row) => (
          <div key={row} className="flex justify-center">
            {[0, 1, 2, 3].map((column) => {
              const at = row * 4 + column;
              return (
                <button
                  key={at}
                  type="button"
                  onClick={() => setColour(at)}
                  aria-label={`Colour ${at + 1}`}
                  aria-pressed={colour === at}
                  className="flex items-center justify-center focus-visible:outline-none focus-visible:ring-2"
                  style={{ width: 48, height: 48 }}
                >
                  <span
                    className="block rounded-full border-[3px]"
                    style={{
                      width: 30,
                      height: 30,
                      background: KID_PALETTE[at],
                      borderColor: colour === at ? KID.ink : "transparent",
                    }}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-1.5 flex justify-center gap-2.5">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-12 min-w-[140px] items-center justify-center gap-1.5 rounded-full border-2 px-4 focus-visible:outline-none focus-visible:ring-2"
          style={{ borderColor: KID.line, background: KID.card, ...kidHeading(16) }}
        >
          <RotateCcw size={19} aria-hidden />
          {tr("Start over")}
        </button>
        <button
          type="button"
          onClick={done}
          disabled={!ready}
          className="inline-flex min-h-12 min-w-[140px] items-center justify-center gap-1.5 rounded-full px-4 focus-visible:outline-none focus-visible:ring-2"
          style={{
            background: ready ? KID.blue : KID.line,
            color: ready ? "#FFFFFF" : KID.quiet,
            ...kidHeading(17, ready ? "#FFFFFF" : KID.quiet),
          }}
        >
          <Check size={20} aria-hidden />
          {tr("Done")}
        </button>
      </div>

      {referenceUp ? (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center"
          style={{ background: "rgba(234, 244, 255, 0.97)" }}
        >
          <div
            className="overflow-hidden"
            style={{
              width: "min(300px, 82vw)",
              aspectRatio: "1 / 1",
              borderRadius: 24,
              background: KID.card,
              boxShadow: "0 14px 40px rgba(0, 0, 0, 0.18)",
            }}
          >
            <svg
              viewBox={`0 0 ${VIEW} ${VIEW}`}
              className="block size-full"
              role="img"
              aria-label={tr("The finished page")}
            >
              {regions.map((region, at) => (
                <path
                  key={at}
                  d={region.path}
                  fill={KID_PALETTE[asked[at] ?? 0]}
                  stroke={KID.ink}
                  strokeWidth={STROKE}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </svg>
          </div>
        </div>
      ) : null}
    </div>
  );
}