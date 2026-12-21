import {
  BatteryFull, Bookmark, Camera, Clock, CloudSun, Compass, Ellipsis,
  Flower, Heart, House, Mail, MapPin, MessageCircle, Music, NotebookPen,
  Phone, Send, Signal, SquarePlus, UserRound, Wifi, type LucideIcon,
} from "lucide-react";
import { IconTile } from "./LogoArt";
import type { LogoPlate } from "./model";
import { tr } from "@/i18n/live";

const apps: [LucideIcon, string, string][] = [
  [Flower, "#ff805e", "Photos"], [Camera, "#72758b", "Camera"], [Music, "#e73266", "Music"],
  [CloudSun, "#4397ff", "Weather"], [MapPin, "#1eb990", "Maps"], [Clock, "#363347", "Clock"],
  [NotebookPen, "#e5a820", "Notes"],
];

function HomeScreen({ plate }: { plate: LogoPlate }) {
  return (
    <div className="xl-home">
      <div className="xl-widget"><CloudSun /><b>24°</b><span>{tr("Partly cloudy")}</span></div>
      <div className="xl-apps">
        <div className="xl-mini"><i><IconTile key={plate.key} plate={plate} /></i>{tr("Xelvic")}</div>
        {apps.map(([Icon, color, label]) => (
          <div key={label} className="xl-mini"><i style={{ background: color }}><Icon /></i>{label}</div>
        ))}
      </div>
      <div className="xl-dock">
        {[Phone, Compass, MessageCircle, Mail].map((Icon, index) => (
          <div key={index} className="xl-mini"><i style={{ background: index % 2 ? "#448aff" : "#39c875" }}><Icon /></i></div>
        ))}
      </div>
    </div>
  );
}

function Feed({ plate }: { plate: LogoPlate }) {
  return (
    <div className="xl-feed">
      <div className="xl-bar"><b><IconTile key={plate.key} plate={plate} /></b><strong>{tr("xelvic")}</strong><Heart /><Send /></div>
      <div className="xl-person"><span>R</span>{tr("Riya")}<Ellipsis /></div>
      <div className="xl-art"><i /><i /><i /><i /></div>
      <div className="xl-bar"><Heart /><MessageCircle /><Send /><Bookmark /></div>
      <b>{tr("Evening light")}</b>
      <div className="xl-nav"><House /><Compass /><SquarePlus /><MessageCircle /><UserRound /></div>
    </div>
  );
}

export function LogoPhone({ plate, inApp }: { plate: LogoPlate; inApp: boolean }) {
  return (
    <div className="xl-device" role="img" aria-label={`${plate.name} logo on the ${inApp ? "Xelvic feed" : "home screen"}`}>
      <div className="xl-phone" aria-hidden>
        <div className="xl-screen">
          <div className="xl-status"><b>9:41</b><span /><Signal /><Wifi /><BatteryFull /></div>
          {inApp ? <Feed plate={plate} /> : <HomeScreen plate={plate} />}
        </div>
      </div>
    </div>
  );
}
