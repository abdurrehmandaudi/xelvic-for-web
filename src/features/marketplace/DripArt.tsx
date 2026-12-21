import { useState, type CSSProperties } from "react";
import { ImageOff } from "lucide-react";
import { dripScene } from "./dripScenes";
import { figurePoses, type FigurePose } from "./model";
import { priceArm } from "./parts";
import type { DripCharacter as Figure } from "./types";

export function offerLabel(row: Figure) {
  const price = priceArm(row);
  return price.kind === "price" ? (price.price ? `${price.label} sparks` : "Free") : price.label;
}

export function lighting(row: Figure) {
  const { color, shade } = dripScene(row);
  return { "--light": color, "--shade": shade } as CSSProperties;
}

export function Artwork({ row, pose, thumbnail = false }: { row: Figure; pose: FigurePose; thumbnail?: boolean }) {
  const src = figurePoses(row)[pose];
  const [failed, setFailed] = useState<string>();
  if (!src || src === failed) return <ImageOff className="m-auto size-8 text-white/70" aria-hidden />;
  return (
    <img
      alt=""
      src={src}
      draggable={false}
      loading={thumbnail ? "lazy" : "eager"}
      onError={() => setFailed(src)}
      className="size-full object-contain object-bottom"
    />
  );
}

// Deterministic start positions keep the scene stable across wallet and shelf refreshes.
export function Particles({ effect }: { effect: ReturnType<typeof dripScene>["effect"] }) {
  return (
    <span className="drip-particles" data-effect={effect}>
      {Array.from({ length: effect === "rain" ? 46 : 23 }, (_, n) => (
        <i key={n} style={{
          left: `${(n * 37) % 100}%`,
          animationDelay: `-${(n * 1.73) % 8}s`,
          animationDuration: `${effect === "rain" ? 0.8 + n % 5 / 10 : 5 + n % 6}s`,
          scale: 0.55 + (n % 5) * 0.18,
        }} />
      ))}
    </span>
  );
}
