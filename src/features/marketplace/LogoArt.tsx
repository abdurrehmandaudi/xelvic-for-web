import { useState, type CSSProperties } from "react";
import { ImageOff } from "lucide-react";
import type { LogoPlate } from "./model";

const lighting: Record<string, string> = {
  pink: "#ff287f", rose: "#fd395f", peach: "#ff894e", gold: "#efa329",
  lime: "#96cb2f", mint: "#21d990", teal: "#02bdad", sky: "#04bafa",
  azure: "#2976ff", violet: "#8656ff", fuchsia: "#df39ed", midnight: "#7888a3",
};

export function logoLight(plate: LogoPlate) {
  return { "--xl-hue": lighting[plate.key.toLowerCase()] ?? "var(--accent)" } as CSSProperties;
}

export function Plate({ plate }: { plate: LogoPlate }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [plate.picture, plate.fallback].find(url => url && !failed.includes(url));
  if (!src) {
    return <span className="flex size-full items-center justify-center bg-[var(--accent-soft)]" aria-hidden><ImageOff /></span>;
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(previous => [...previous, src])}
      className="size-full object-cover"
    />
  );
}

export function IconTile({ plate }: { plate: LogoPlate }) {
  return (
    <span className="xl-icon" style={logoLight(plate)}>
      <Plate key={plate.picture} plate={plate} />
    </span>
  );
}
