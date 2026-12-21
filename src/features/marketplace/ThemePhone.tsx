import {
  BatteryFull, Bookmark, ChevronLeft, ChevronRight, Compass, Ellipsis, Heart, House,
  Menu, MessageCircle, Plus, Send, Settings, ShoppingBag, Signal, Smile, UserRound, Video, Wifi,
} from "lucide-react";
import { Backdrop } from "@/components/layout/Backdrop";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { coverFor } from "@/theme/shelf";
import { tr } from "@/i18n/live";

export const previewScreens = [
  { label: "Home", Icon: House },
  { label: "Chat", Icon: MessageCircle },
  { label: "Menu", Icon: Menu },
] as const;

export type PreviewScreen = typeof previewScreens[number]["label"];

interface PhoneProps {
  screen: PreviewScreen;
  name: string;
  pose?: string | null;
  photo?: string;
  cover?: string;
}

function Home({ name, portrait }: { name: string; portrait: string }) {
  const { design, resolvedDark, styled } = useTheme();
  const post = coverFor(design, resolvedDark) || styled.art.moments || portrait;
  return (
    <>
      <div className="tp-row tp-home-head"><strong>{tr("xelvic")}</strong><Heart /><Send /></div>
      <div className="tp-stories">
        {[portrait, styled.art.moments, styled.art.convo, styled.art.audio, post].map((src, i) =>
          <span key={i}>{src ? <img src={src} alt="" /> : <UserRound />}</span>
        )}
      </div>
      <div className="tp-post tp-glass">
        <div className="tp-row"><Portrait src={portrait} /><b>{name}</b><Ellipsis /></div>
        <div className="tp-photo">{post ? <img src={post} alt="" /> : <Heart />}</div>
        <div className="tp-row"><Heart /><MessageCircle /><Send /><Bookmark className="ml-auto" /></div>
        <p>{tr("A little moment from today ✨")}</p>
      </div>
    </>
  );
}

function Portrait({ src }: { src?: string }) {
  return <span className="tp-portrait">{src ? <img alt="" src={src} /> : <UserRound />}</span>;
}

function Chat({ name, portrait, pose }: Pick<PhoneProps, "name" | "pose"> & { portrait: string }) {
  return (
    <>
      <div className="tp-row tp-glass tp-chat-head">
        <ChevronLeft /><Portrait src={portrait} /><b>{name}</b><Video /><Ellipsis />
      </div>
      <div className="tp-messages">
        <p className="tp-glass">{tr("Look at that sky ✨")}</p>
        <p>{tr("It’s beautiful!")}</p>
        <p className="tp-glass">{tr("Coffee tomorrow?")}</p>
        <p>{tr("See you at 10 ☕")}</p>
      </div>
      {pose && <img className="tp-chat-pose" src={pose} alt="" />}
      <div className="tp-row tp-composer tp-glass"><Plus /><b>{tr("Message…")}</b><Smile /><Send /></div>
    </>
  );
}

function PreviewMenu({ photo, cover }: Pick<PhoneProps, "photo" | "cover">) {
  const { user } = useAuth();
  return (
    <>
      <div className="tp-row tp-menu-head"><ChevronLeft />{tr("Menu")}<Settings /></div>
      <div className="tp-user">
        {cover && <img className="tp-cover" alt="" src={cover} />}
        <Portrait src={photo} />
        <b>{user?.name || user?.username || "You"}</b>
      </div>
      {["Profile", "Saved", "Marketplace", "Settings"].map((label, i) => {
        const Icon = [UserRound, Bookmark, ShoppingBag, Settings][i];
        return <div className="tp-row tp-glass tp-link" key={label}><Icon /><b>{label}</b><ChevronRight /></div>;
      })}
    </>
  );
}

/** Decorative sample content. The backgrounds and colours come from the live theme preview. */
export function ThemePhone({ screen, name, pose, photo, cover }: PhoneProps) {
  const { design, resolvedDark, backdropFor, chatBackdrop } = useTheme();
  const portrait = design.profile || coverFor(design, resolvedDark);
  const backdrop = screen === "Chat" ? chatBackdrop : backdropFor(screen === "Home" ? "moments" : "convo");
  return (
    <div className="tp-phone" aria-hidden>
      <div className="tp-display" key={screen}>
        <Backdrop backdrop={backdrop} position="absolute" />
        <div className="tp-row tp-status">9:41<Signal className="ml-auto" /><Wifi /><BatteryFull /></div>
        {screen === "Home" && <Home name={name} portrait={portrait} />}
        {screen === "Chat" && <Chat name={name} portrait={portrait} pose={pose} />}
        {screen === "Menu" && <PreviewMenu photo={photo} cover={cover} />}
        {screen !== "Chat" && (
          <div className="tp-row tp-glass tp-nav"><House /><Compass /><Plus /><MessageCircle /><UserRound /></div>
        )}
      </div>
    </div>
  );
}
