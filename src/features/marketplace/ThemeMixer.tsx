import { useState, type CSSProperties } from "react";
import {
  Check, Plus, Compass, Heart, House, Layers, MessageCircle, Moon, Orbit,
  Send, Shapes, Smartphone, Sun, UserRound, Waypoints,
} from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { inkOn } from "@/features/convo/skin";
import { useTheme } from "@/hooks/useTheme";
import { TONES } from "@/theme/catalog";
import { mixedDesign, paletteOf, TONES_MOST, tonesIn } from "@/theme/shelf";
import { pickTone } from "./mixPalette";
import { MixSculpture } from "./MixSculpture";
import "./themeMixer.css";
import { tr } from "@/i18n/live";

const scenes = [
  { id: "pearl", name: "Liquid Pearl", Icon: Orbit },
  { id: "knot", name: "Silk Knot", Icon: Waypoints },
  { id: "stack", name: "Glass Stack", Icon: Layers },
] as const;

type Scene = typeof scenes[number]["id"];

export function ThemeMixer({ onClose }: { onClose: () => void }) {
  const { selectedDesign, resolvedDark, setDesign } = useTheme();
  const [scene, setScene] = useState<Scene>("pearl");
  const [dark, setDark] = useState(resolvedDark);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(() => {
    const worn = tonesIn(selectedDesign, resolvedDark);
    // A poster has no swatches. Start with a sample without replacing the worn design.
    return worn.length ? worn : [TONES[0], TONES[6], TONES[5]];
  });
  const [many, setMany] = useState(picked.length > 1);
  const design = mixedDesign(picked);
  const palette = paletteOf(design, dark);
  const paint = dark ? "pill" : "on";
  const colors = picked.map(tone => tone[paint]);
  const style = {
    "--mix-base": palette.card, "--mix-sub": palette.page, "--mix-text": palette.ink,
    "--mix-edge": palette.line, "--mix-quiet": palette.dim,
    "--mix-first": colors[0], "--mix-last": colors[colors.length - 1],
    "--mix-mid": colors.length === 2 ? "color-mix(in srgb, var(--mix-first), var(--mix-last))" : colors[1] || colors[0],
  } as CSSProperties;

  async function apply() {
    setSaving(true);
    try {
      if (await setDesign(design.key)) onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={tr("Mix your own")} onClose={onClose} size="lg" className={dark ? "mix-dialog mix-night" : "mix-dialog"}>
      <div className="mix-studio" style={style} data-scene={scene}>
        <div className="mix-controls">
          <div className="mix-segments mix-scenes" role="group" aria-label={tr("3D design")}>
            {scenes.map(({ id, name, Icon }) => (
              <button type="button" key={id} aria-pressed={scene === id}
                onClick={() => { setScene(id); setPreview(false); }}>
                <Icon aria-hidden />{name}
              </button>
            ))}
          </div>
          <button type="button" className="mix-appearance" aria-label={tr("Dark preview")}
            aria-pressed={dark} onClick={() => setDark(!dark)}>
            <Sun aria-hidden /><Moon aria-hidden />
          </button>
        </div>
        <div className="mix-layout">
          <div className="mix-stage" key={scene}>
            <div className="mix-object">
              {preview
                ? <MixPhone colors={colors} />
                : <MixSculpture scene={scene} colors={colors} />}
            </div>
            <div className="mix-label" aria-live="polite">
              <span>{tr("Your mix")}</span>
              <h3>{design.name}</h3>
            </div>
          </div>
          <div className="mix-panel">
            <div className="mix-segments" role="group" aria-label={tr("Colour selection")}>
              <button type="button" aria-pressed={!many} disabled={saving}
                onClick={() => { setPicked(picked.slice(0, 1)); setMany(false); }}>{tr("One colour")}</button>
              <button type="button" aria-pressed={many} disabled={saving}
                onClick={() => setMany(true)}>{tr("Mix up to")} {TONES_MOST}</button>
            </div>
            <div className="mix-count">{tr("Colours")} <small>{picked.length} / {many ? TONES_MOST : 1}</small></div>
            <div className="mix-swatches" role="group" aria-label={tr("Colours")}>
              {TONES.map(tone => {
                const index = picked.findIndex(item => item.name === tone.name);
                return (
                  <button type="button" key={tone.name} aria-label={tone.name} aria-pressed={index >= 0}
                    disabled={saving} style={{ "--swatch": tone[paint] } as CSSProperties}
                    onClick={() => setPicked(current => pickTone(current, tone, many))}>
                    <b aria-hidden style={{ color: inkOn(tone[paint]) }}>
                      {index >= 0 && (many ? index + 1 : <Check />)}
                    </b>
                    {tone.name}
                  </button>
                );
              })}
            </div>
            <div className="mix-recipe">
              <div className="mix-strip" />
              <div>{tr("Primary colour")} <strong>{picked[0].name} {colors[0]}</strong></div>
            </div>
            <div className="mix-actions">
              <button type="button" onClick={() => setPreview(!preview)} aria-pressed={preview}>
                {preview ? <Shapes aria-hidden /> : <Smartphone aria-hidden />}
                {preview ? "Back to 3D" : "Preview theme"}
              </button>
              <button type="button" onClick={apply} disabled={saving}>
                <Check aria-hidden />{saving ? "Applying…" : "Apply"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

const messages = [["Ren", "See you at 10!", 2], ["Yumi", "Good morning ☀", 1], ["Nya", "Sent a photo", 3]] as const;

function MixPhone({ colors }: { colors: string[] }) {
  return (
    <div className="mix-phone" aria-hidden>
      <div><strong>{tr("xelvic")}</strong><Heart /><Send /></div>
      <section>
        {tr("Messages")}
        {messages.map(([name, text, count], i) => {
          const color = colors[i % colors.length];
          return (
            <div key={name} style={{ "--swatch": color } as CSSProperties}>
              <b>{name[0]}</b>
              <span>{name}<small>{text}</small></span>
              <em style={{ color: inkOn(color) }}>{count}</em>
            </div>
          );
        })}
      </section>
      <div><House /><Compass /><Plus /><MessageCircle /><UserRound /></div>
    </div>
  );
}
