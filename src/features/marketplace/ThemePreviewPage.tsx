import { useEffect, useEffectEvent, useState } from "react";
import {
  ArrowLeft, Check, Columns3, Maximize2, Moon, RefreshCw, Smartphone, Sparkles, Sun, Zap,
} from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { useMarket } from "@/hooks/useMarketplace";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import type { ThemeDesign } from "@/theme/catalog";
import { coverFor } from "@/theme/shelf";
import { canOpen, count, isOpen } from "@/theme/shop";
import { fetchAsFile } from "@/utils/fetchAsFile";
import { CharacterMark, characterFor } from "./marks";
import { drawnGender, figureOnChat, hasFigure, isLive, themePoses } from "./model";
import { themePrice } from "./parts";
import { previewScreens, ThemePhone, type PreviewScreen } from "./ThemePhone";
import type { CatalogueTheme, FigurePick } from "./types";
import "./themePreview.css";
import { tr } from "@/i18n/live";

interface PreviewProps {
  design: ThemeDesign;
  row: CatalogueTheme | null;
  opened: Set<string>;
  earned: number;
  balance: number;
  lineup: boolean;
  onLayout: (lineup: boolean) => void;
  onClose: () => void;
}

export function ThemePreviewPage({
  design, row, opened, earned, balance, lineup, onLayout, onClose,
}: PreviewProps) {
  const { previewDesign, clearPreview, setPreviewDark, equip, setMode, resolvedDark,
    selectedDesign, styled, palette } = useTheme();
  const market = useMarket();
  const { toast } = useToast();
  const [screen, setScreen] = useState<PreviewScreen>("Chat");
  const [expanded, setExpanded] = useState(false);
  const [usePhoto, setUsePhoto] = useState(false);
  const [useCover, setUseCover] = useState(false);
  const [choice, setChoice] = useState<FigurePick>("");
  const [applying, setApplying] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);

  // A catalogue refresh must not reset the Light/Dark switch while previewing.
  const startPreview = useEffectEvent((next: ThemeDesign) => previewDesign(next));
  useEffect(() => {
    startPreview(design);
    return clearPreview;
  }, [design, clearPreview]);

  const both = row && hasFigure(row, "boy") && hasFigure(row, "girl");
  const gender = choice || (row ? drawnGender(row) : "");
  const poses = themePoses(design.key, row, gender);
  const name = characterFor(design, row).name;
  const photo = row?.face || design.profile;
  const cover = row?.face_cover || design.profileCover;
  const current = styled.design;
  const colours = [palette.accent, (resolvedDark ? current.light : current.dark).accent, palette.dim, palette.ink, palette.page];
  const live = !row || isLive(row);
  const owned = isOpen(design, opened, row ?? undefined);
  const price = themePrice(design, row);
  const wearing = selectedDesign.key === design.key;
  const canBuy = live && canOpen(design, opened, earned, balance, row ?? undefined);
  const ready = !wearing && !applying && live && (owned || canBuy);

  async function apply() {
    if (!ready) return;
    setApplying(true);
    setTrouble(null);
    const warnings: string[] = [];
    try {
      // Ownership in this render predates the purchase. Only continue after the server accepts it.
      if (!owned) await market.buyTheme(design.key);
      if (both && gender) {
        try {
          await market.pickFigure(design.key, gender);
        } catch {
          warnings.push("Could not save the character choice.");
        }
      }
      if (!await equip(design, { silent: true })) {
        previewDesign(design);
        setPreviewDark(resolvedDark);
        return;
      }
      setMode(resolvedDark ? "dark" : "light");
      if (usePhoto && photo) {
        try {
          await market.useThemeFace(await fetchAsFile(photo, `theme-face-${design.key}.jpg`));
        } catch {
          warnings.push("Could not set the theme photo.");
        }
      }
      if (useCover && cover) {
        try {
          await market.useThemeCover(await fetchAsFile(cover, `theme-cover-${design.key}.jpg`));
        } catch {
          warnings.push("Could not set the theme cover.");
        }
      }
      toast({ title: `${design.name} is on.`, description: warnings.join(" ") || undefined });
      onClose();
    } catch (error) {
      setTrouble(error instanceof Error ? error.message : "Could not apply this theme. Please try again.");
    } finally {
      setApplying(false);
    }
  }

  const label = wearing ? "Wearing this theme"
    : !live ? "Unavailable"
    : owned ? <><Check />{tr("Apply theme")}</>
    : canBuy ? <>{tr("Buy for")} <Zap className="fill-current" />{count(price)}</>
    : price > balance ? <>{tr("Need")} <Zap className="fill-current" />{count(price - balance)} {tr("more")}</>
    : "Not open yet";

  const screenPicker = (
    <div className="tp-segments tp-screens" role="group" aria-label={tr("Preview screen")}>
      {previewScreens.map(({ label, Icon }) => (
        <button type="button" key={label} aria-pressed={screen === label} onClick={() => setScreen(label)}>
          <Icon aria-hidden />{label}
        </button>
      ))}
    </div>
  );

  function phone(page: PreviewScreen) {
    return (
      <ThemePhone
        screen={page}
        name={name}
        pose={figureOnChat(row?.figure_placement) ? (lineup ? poses?.typing : poses?.wait) : null}
        photo={usePhoto ? photo : undefined}
        cover={useCover ? cover : undefined}
      />
    );
  }

  const portrait = lineup ? poses?.wait : poses?.typing;
  const character = (
    <div className="tp-character">
      {portrait ? <img key={portrait} src={portrait} alt={name} /> :
        <CharacterMark design={design} row={row} palette={palette} size={96} />}
      {!lineup && <span><Sparkles aria-hidden />{name}</span>}
    </div>
  );
  const art = styled.chatWall || styled.art.drops || styled.art.convo || coverFor(design, resolvedDark);
  const background = (
    <>
      {art && <img src={art} alt="" className="tp-scenery" />}
      <div className="tp-stars" aria-hidden>
        {[8, 77, 33, 91, 15, 56, 83, 40].map((left, i) =>
          <span key={left} style={{ left: left + "%", top: (7 + i * 37 % 83) + "%", animationDelay: -i * .4 + "s" }}>✦</span>
        )}
      </div>
    </>
  );

  return (
    <div className="theme-preview -mx-4 -my-4 md:-mx-6" data-layout={lineup ? "lineup" : "spotlight"}>
      <div className="tp-toolbar">
        <button type="button" className="tp-back" aria-label={tr("Back to themes")} onClick={onClose} disabled={applying}>
          <ArrowLeft aria-hidden /><span>{tr("Theme preview")}</span>
        </button>
        <div className="tp-segments" role="group" aria-label={tr("Preview mode")}>
          <button type="button" aria-pressed={!resolvedDark} onClick={() => setPreviewDark(false)} disabled={applying}>
            <Sun aria-hidden />{tr("Light")}
          </button>
          <button type="button" aria-pressed={resolvedDark} onClick={() => setPreviewDark(true)} disabled={applying}>
            <Moon aria-hidden />{tr("Dark")}
          </button>
        </div>
        <div className="tp-segments" role="group" aria-label={tr("Preview layout")}>
          <button type="button" aria-pressed={!lineup} onClick={() => onLayout(false)}>
            <Smartphone aria-hidden />{tr("Spotlight")}
          </button>
          <button type="button" aria-pressed={lineup} onClick={() => onLayout(true)}>
            <Columns3 aria-hidden />{tr("Lineup")}
          </button>
        </div>
      </div>

      <div className="tp-body">
        {lineup && background}
        <div className="tp-intro">
          {lineup ? character : <div className="tp-badge"><Sparkles aria-hidden />{name}{tr("’s world")}</div>}
          <div>
            <h2>{design.name}</h2>
            {design.mood && <p>{design.mood}</p>}
          </div>
          <div className="tp-swatches" aria-hidden>
            {colours.map((color, i) => <span key={i} style={{ background: color }} />)}
          </div>
        </div>

        {lineup ? (
          <div className="tp-lineup">
            {previewScreens.map(({ label, Icon }) => (
              <button key={label} type="button" aria-label={`Enlarge ${label}`} onClick={() => {
                setScreen(label);
                setExpanded(true);
              }}>
                {phone(label)}
                <span className="tp-caption"><Icon aria-hidden />{label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="tp-stage">
            {background}
            <div className="tp-orbit" />
            <button className="tp-expand" type="button" aria-label={tr("Enlarge preview")} onClick={() => setExpanded(true)}>
              <Maximize2 aria-hidden />
            </button>
            <div className="tp-feature">{phone(screen)}{character}</div>
            {screenPicker}
          </div>
        )}

        <div className="tp-actions">
          {!lineup && (both || photo || cover) && <h3>{tr("Profile options")}</h3>}
          {both && (
            <div className="tp-segments" role="group" aria-label={tr("Character")}>
              {(["boy", "girl"] as const).map(key => (
                <button key={key} type="button" disabled={applying} aria-pressed={gender === key} onClick={() => setChoice(key)}>
                  {key === "boy" ? "Boy" : "Girl"}
                </button>
              ))}
            </div>
          )}
          {photo && <PictureOption label="Photo" src={photo} checked={usePhoto} disabled={applying} onChange={setUsePhoto} />}
          {cover && <PictureOption label="Cover" src={cover} checked={useCover} disabled={applying} onChange={setUseCover} />}
          <div className="tp-decision">
            {trouble && <p role="alert">{trouble}</p>}
            <button type="button" disabled={!ready} onClick={() => void apply()}>
              {applying ? <><RefreshCw className="animate-spin" aria-hidden />{tr("Applying…")}</> : label}
            </button>
          </div>
        </div>
      </div>

      <Modal open={expanded} onClose={() => setExpanded(false)} title={`${design.name} · ${screen}`} size="md">
        <div className="tp-enlarged">{phone(screen)}{screenPicker}</div>
      </Modal>
    </div>
  );
}

function PictureOption({ label, src, checked, disabled, onChange }: {
  label: string;
  src: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-label={`Use theme ${label.toLowerCase()}`} aria-checked={checked} className="tp-option"
      disabled={disabled} onClick={() => onChange(!checked)}>
      <img src={src} alt="" /><div><span>{tr("Use theme")} </span>{label.toLowerCase()}</div><span aria-hidden />
    </button>
  );
}
