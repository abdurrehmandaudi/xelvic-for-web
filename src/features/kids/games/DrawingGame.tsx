import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Brush,
  Check,
  ChevronLeft,
  Eraser,
  Pencil,
  Star,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { KID, KID_PALETTE, KidSticker, kidHeading } from "@/features/kids/style";
import { drawingPlan, drawingStars, worldOf } from "@/features/kids/tuning";
import { KID_DRAW_STAMPS } from "@/features/kids/art";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

interface Point {
  x: number;
  y: number;
}

interface StrokeMark {
  kind: "stroke";
  color: string;
  width: number;
  points: Point[];
}

interface StampMark {
  kind: "stamp";
  asset: string;
  x: number;
  y: number;
}

type Mark = StrokeMark | StampMark;

type Mode = "trace" | "free";

const SHEET_REFERENCE = 336;
const STAMP_SIZE = 76;
const SHEET_HEIGHT = "clamp(220px, 42vh, 420px)";
const QUIET_INK = "rgba(43, 42, 70, 0.3)";
const CORRIDOR_WASH = "rgba(47, 107, 255, 0.10)";
const GUIDE_PLAIN = "rgba(47, 107, 255, 0.65)";
const GUIDE_FADED = "rgba(47, 107, 255, 0.30)";
const SEGMENT_SAMPLES = 12;

const TRACE_ASK = "Trace the line to the star";
const FREE_TITLE = "Draw freely";
const DONE = "Done";
const UNDO = "Undo";
const CLEAR = "Clear";
const ERASE = "Erase";
const WIN_HEADLINE = "You reached the star!";
const WIN_STICKER = "/kids/kid_star.png";
const WIN_SEED = 21;

function makeGuide(segments: number): Point[] {
  const count = segments + 1;
  const points: Point[] = [];
  for (let at = 0; at < count; at += 1) {
    points.push({
      x: 0.12 + (0.76 * at) / (count - 1),
      y:
        at === 0
          ? 0.8
          : at === count - 1
            ? 0.22
            : 0.22 + Math.random() * 0.56,
    });
  }
  return points;
}

function distanceToSegment(px: number, py: number, a: Point, b: Point): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const length = abx * abx + aby * aby;
  if (length === 0) return Math.hypot(px - a.x, py - a.y);
  const raw = ((px - a.x) * abx + (py - a.y) * aby) / length;
  const t = Math.min(1, Math.max(0, raw));
  return Math.hypot(px - (a.x + abx * t), py - (a.y + aby * t));
}

function nearestDistance(px: number, py: number, line: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let at = 0; at < line.length; at += 1) {
    const next = at + 1 < line.length ? line[at + 1] : line[at];
    const distance = distanceToSegment(px, py, line[at], next);
    if (distance < best) best = distance;
  }
  return best;
}

function unitAt(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): Point {
  const box = canvas.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (clientX - box.left) / Math.max(1, box.width))),
    y: Math.min(1, Math.max(0, (clientY - box.top) / Math.max(1, box.height))),
  };
}

function isStamp(mark: Mark): mark is StampMark {
  return mark.kind === "stamp";
}

export function DrawingGame({ level, onFinish, onTimeout }: KidGameProps) {
  return (
    <DrawingBoard
      key={level}
      level={level}
      onFinish={onFinish}
      onTimeout={onTimeout}
    />
  );
}

function DrawingBoard({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;

  const plan = useMemo(() => drawingPlan(level), [level]);
  const world = worldOf(level);
  const guide = useMemo(() => makeGuide(plan.segments), [plan]);
  const brushes = useMemo(
    () => (world < 2 ? [10] : world < 6 ? [4, 9, 16] : [3, 6, 11, 18]),
    [world],
  );
  const stamps = useMemo(
    () => KID_DRAW_STAMPS.slice(0, world < 2 ? 3 : world < 6 ? 6 : 10),
    [world],
  );

  const [mode, setMode] = useState<Mode>("trace");
  const [sheet, setSheet] = useState({ w: 0, h: 0 });
  const [faded, setFaded] = useState(false);
  const [coverage, setCoverage] = useState(0);
  const [off, setOff] = useState(0);
  const [finished, setFinished] = useState(false);

  const [marks, setMarks] = useState<Mark[]>([]);
  const [colour, setColour] = useState(0);
  const [brush, setBrush] = useState(() => (brushes.length > 1 ? 1 : 0));
  const [erasing, setErasing] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const tracePoints = useRef<Point[]>([]);
  const tracing = useRef(false);
  const live = useRef<StrokeMark | null>(null);
  const told = useRef(false);
  const ratio = useRef(1);
  const [startedAt] = useState(() => performance.now());

  const onLine = coverage >= 0.6;
  const stampPx = Math.round((STAMP_SIZE * sheet.w) / SHEET_REFERENCE);
  const percent = Math.round(coverage * 100);

  useEffect(() => {
    const guideMs = plan.guideMs;
    if (guideMs === null) return;
    const id = window.setTimeout(() => setFaded(true), guideMs);
    return () => window.clearTimeout(id);
  }, [plan]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const measure = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      ratio.current = dpr;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      setSheet({ w: width, h: height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(canvas);
    return () => watcher.disconnect();
  }, []);

  function draw() {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const context = canvas.getContext("2d");
    if (context === null) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    context.setTransform(ratio.current, 0, 0, ratio.current, 0, 0);
    context.clearRect(0, 0, width, height);
    if (width < 1 || height < 1) return;
    const unit = width / SHEET_REFERENCE;
    context.lineCap = "round";
    context.lineJoin = "round";

    if (mode === "trace") {
      const path = (points: Point[]) => {
        context.beginPath();
        context.moveTo(points[0].x * width, points[0].y * height);
        for (let at = 1; at < points.length; at += 1) {
          context.lineTo(points[at].x * width, points[at].y * height);
        }
        context.stroke();
      };

      context.strokeStyle = CORRIDOR_WASH;
      context.lineWidth = plan.corridor * unit * 2;
      path(guide);

      context.strokeStyle = faded ? GUIDE_FADED : GUIDE_PLAIN;
      context.lineWidth = Math.max(1.5, (faded ? 2 : 4) * unit);
      path(guide);

      const points = tracePoints.current;
      if (points.length >= 2) {
        context.strokeStyle = KID.ink;
        context.lineWidth = Math.max(5, 8 * unit);
        path(points);
      }
      return;
    }

    for (const mark of marks) {
      if (mark.kind !== "stroke" || mark.points.length === 0) continue;
      const ink = mark.width * unit;
      context.strokeStyle = mark.color;
      context.fillStyle = mark.color;
      context.lineWidth = ink;
      if (mark.points.length === 1) {
        context.beginPath();
        context.arc(
          mark.points[0].x * width,
          mark.points[0].y * height,
          ink / 2,
          0,
          Math.PI * 2,
        );
        context.fill();
        continue;
      }
      context.beginPath();
      context.moveTo(mark.points[0].x * width, mark.points[0].y * height);
      for (let at = 1; at < mark.points.length; at += 1) {
        context.lineTo(
          mark.points[at].x * width,
          mark.points[at].y * height,
        );
      }
      context.stroke();
    }
  }

  drawRef.current = draw;

  useEffect(() => {
    drawRef.current();
  });

  function measure() {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width < 1 || height < 1) return;
    const corridor = (plan.corridor * width) / SHEET_REFERENCE;
    const route = guide.map((point) => ({
      x: point.x * width,
      y: point.y * height,
    }));
    const drawn = tracePoints.current.map((point) => ({
      x: point.x * width,
      y: point.y * height,
    }));

    const samples: Point[] = [];
    for (let at = 0; at < route.length - 1; at += 1) {
      for (let step = 0; step < SEGMENT_SAMPLES; step += 1) {
        const share = step / SEGMENT_SAMPLES;
        samples.push({
          x: route[at].x + (route[at + 1].x - route[at].x) * share,
          y: route[at].y + (route[at + 1].y - route[at].y) * share,
        });
      }
    }
    samples.push(route[route.length - 1]);

    let covered = 0;
    for (const sample of samples) {
      if (nearestDistance(sample.x, sample.y, drawn) <= corridor) covered += 1;
    }
    let far = 0;
    for (const point of drawn) {
      if (nearestDistance(point.x, point.y, route) > corridor) far += 1;
    }

    setCoverage(samples.length === 0 ? 0 : covered / samples.length);
    setOff(drawn.length === 0 ? 0 : far / drawn.length);
  }

  function press(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);

    if (mode === "trace") {
      if (finished) return;
      tracePoints.current = [unitAt(canvas, event.clientX, event.clientY)];
      tracing.current = true;
      setCoverage(0);
      setOff(0);
      drawRef.current();
      return;
    }

    const at = unitAt(canvas, event.clientX, event.clientY);
    const chosen = stamp;
    if (chosen !== null) {
      setMarks((held) => [...held, { kind: "stamp", asset: chosen, x: at.x, y: at.y }]);
      return;
    }
    const stroke: StrokeMark = {
      kind: "stroke",
      color: erasing ? KID.card : KID_PALETTE[colour],
      width: brushes[brush],
      points: [at],
    };
    live.current = stroke;
    setMarks((held) => [...held, stroke]);
  }

  function drag(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (mode === "trace") {
      if (!tracing.current) return;
      tracePoints.current.push(
        unitAt(event.currentTarget, event.clientX, event.clientY),
      );
      drawRef.current();
      return;
    }
    const stroke = live.current;
    if (stroke === null) return;
    stroke.points.push(
      unitAt(event.currentTarget, event.clientX, event.clientY),
    );
    drawRef.current();
  }

  function release() {
    if (mode === "trace") {
      tracing.current = false;
      if (tracePoints.current.length < 2) return;
      measure();
      return;
    }
    live.current = null;
  }

  function done() {
    if (told.current || finished || !onLine) return;
    told.current = true;
    setFinished(true);
    const seconds = Math.floor((performance.now() - startedAt) / 1000);
    onFinish({
      stars: drawingStars(plan, coverage, off, seconds),
      headline: WIN_HEADLINE,
      sticker: WIN_STICKER,
      detail: (
        <span
          className="inline-flex rounded-full px-3.5 py-[7px]"
          style={{ background: KID.card, ...kidHeading(16) }}
        >
          {tr("On the line:")} {percent}%
        </span>
      ),
      seed: WIN_SEED,
    });
  }

  function pickColour(index: number) {
    setColour(index);
    setErasing(false);
    setStamp(null);
  }

  function toggleErase() {
    setErasing((held) => !held);
    setStamp(null);
  }

  function chooseStamp(asset: string) {
    setStamp((held) => (held === asset ? null : asset));
    setErasing(false);
  }

  function tool(
    Icon: LucideIcon,
    label: string,
    active: boolean,
    disabled: boolean,
    onTap: () => void,
  ) {
    return (
      <button
        type="button"
        onClick={onTap}
        disabled={disabled}
        aria-pressed={active}
        className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-[14px] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed"
        style={{
          background: active ? KID.purple : "transparent",
          color: disabled ? QUIET_INK : KID.ink,
        }}
      >
        <Icon size={20} aria-hidden />
        <span
          className="max-w-full truncate"
          style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.2 }}
        >
          {label}
        </span>
      </button>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-2 pb-2">
      {mode === "trace" ? (
        <p className="text-center" style={kidHeading(22)}>
          {TRACE_ASK}
        </p>
      ) : (
        <div className="mb-1 flex min-h-11 items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("trace")}
            aria-label={tr("Back")}
            title={tr("Back")}
            className="grid size-11 shrink-0 place-items-center rounded-full border-2 focus-visible:outline-none focus-visible:ring-2"
            style={{
              borderColor: KID.line,
              background: KID.card,
              color: KID.ink,
            }}
          >
            <ChevronLeft size={24} strokeWidth={2.6} aria-hidden />
          </button>
          <span className="min-w-0 flex-1 truncate text-center" style={kidHeading(22)}>
            {FREE_TITLE}
          </span>
          <span className="size-11 shrink-0" aria-hidden />
        </div>
      )}

      <div
        className="relative mt-2.5 w-full touch-none select-none overflow-hidden rounded-[24px]"
        style={{
          height: SHEET_HEIGHT,
          background: KID.card,
          border: `2px solid ${KID.line}`,
        }}
      >
        <div className="pointer-events-none absolute inset-0">
          {mode === "free"
            ? marks.filter(isStamp).map((mark, at) => (
                <span
                  key={`stamp-${at}`}
                  className="absolute"
                  style={{
                    left: `${mark.x * 100}%`,
                    top: `${mark.y * 100}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                >
                  <KidSticker src={mark.asset} size={stampPx} />
                </span>
              ))
            : null}
        </div>

        <canvas
          ref={canvasRef}
          className="absolute inset-0 size-full touch-none"
          onPointerDown={press}
          onPointerMove={drag}
          onPointerUp={release}
          onPointerCancel={release}
        />

        <div className="pointer-events-none absolute inset-0">
          {mode === "trace" ? (
            <>
              <span
                className="absolute"
                style={{
                  left: `${guide[0].x * 100}%`,
                  top: `${guide[0].y * 100}%`,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <Pencil size={28} color={KID.quiet} aria-hidden />
              </span>
              <span
                className="absolute"
                style={{
                  left: `${guide[guide.length - 1].x * 100}%`,
                  top: `${guide[guide.length - 1].y * 100}%`,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <Star size={34} color={KID.gold} fill={KID.gold} aria-hidden />
              </span>
            </>
          ) : null}
        </div>
      </div>

      {mode === "trace" ? (
        <>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full"
              style={{ background: KID.line }}
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${coverage * 100}%`, background: KID.blue }}
              />
            </div>
            <span style={kidHeading(15, KID.quiet)}>{tr("On the line:")} {percent}%</span>
          </div>

          <div className="mt-2 flex gap-2.5">
            <button
              type="button"
              onClick={() => setMode("free")}
              disabled={finished}
              className="flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border-2 px-3 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed"
              style={{
                borderColor: KID.line,
                background: KID.card,
                color: KID.ink,
                ...kidHeading(16),
              }}
            >
              <Brush size={19} aria-hidden />
              <span className="truncate">{FREE_TITLE}</span>
            </button>
            <button
              type="button"
              onClick={done}
              disabled={!onLine || finished}
              className="flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed"
              style={{
                background: onLine && !finished ? KID.blue : KID.line,
                ...kidHeading(17, onLine && !finished ? "#FFFFFF" : KID.quiet),
              }}
            >
              <Check size={20} aria-hidden />
              <span className="truncate">{DONE}</span>
            </button>
          </div>
        </>
      ) : (
        <div
          className="mt-3 rounded-[24px] p-1.5 pb-2"
          style={{ background: KID.card, border: `2px solid ${KID.line}` }}
        >
          {[0, 4].map((from) => (
            <div key={from} className="flex justify-center">
              {Array.from({ length: 4 }, (_, step) => from + step).map((index) => {
                const chosen = !erasing && stamp === null && colour === index;
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => pickColour(index)}
                    aria-label={`Colour ${index + 1}`}
                    aria-pressed={chosen}
                    className="grid size-12 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2"
                  >
                    <span
                      className="block rounded-full border-[3px]"
                      style={{
                        width: 30,
                        height: 30,
                        background: KID_PALETTE[index],
                        borderColor: chosen ? KID.ink : "transparent",
                      }}
                    />
                  </button>
                );
              })}
            </div>
          ))}

          <div className="mt-0.5 flex items-center gap-1">
            {brushes.map((width, index) => {
              const chosen = brush === index;
              const dot = Math.min(26, width + 8);
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setBrush(index)}
                  aria-label={`Brush ${index + 1}`}
                  aria-pressed={chosen}
                  className="grid size-12 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2"
                >
                  <span
                    className="grid size-[34px] place-items-center rounded-full border-2"
                    style={{
                      background: chosen ? KID.purple : "transparent",
                      borderColor: chosen ? KID.ink : "transparent",
                    }}
                  >
                    <span
                      className="block rounded-full"
                      style={{ width: dot, height: dot, background: KID.ink }}
                    />
                  </span>
                </button>
              );
            })}
            <span className="w-1" aria-hidden />
            {tool(Eraser, ERASE, erasing, false, toggleErase)}
            {tool(Undo2, UNDO, false, marks.length === 0, () =>
              setMarks((held) => held.slice(0, -1)),
            )}
            {tool(Trash2, CLEAR, false, marks.length === 0, () => setMarks([]))}
          </div>

          <div className="mt-1 flex h-[52px] gap-1 overflow-x-auto">
            {stamps.map((asset, index) => (
              <button
                key={asset}
                type="button"
                onClick={() => chooseStamp(asset)}
                aria-label={`Sticker ${index + 1}`}
                aria-pressed={stamp === asset}
                className="grid size-[52px] shrink-0 place-items-center rounded-[14px] focus-visible:outline-none focus-visible:ring-2"
                style={{ background: stamp === asset ? KID.purple : KID.sky }}
              >
                <KidSticker src={asset} size={36} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
