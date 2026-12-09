import { Link } from "react-router-dom";
import {
  Activity,
  Baby,
  BarChart3,
  BellOff,
  ChevronRight,
  Clapperboard,
  Clock3,
  Handshake,
  QrCode,
  Radio,
  Settings,
  ChartLine,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { useAuth } from "@/hooks/useAuth";

interface Row {
  to: string;
  label: string;
  note: string;
  icon: LucideIcon;
}

interface Group {
  title: string;
  rows: Row[];
}

const CREATOR_FLOOR = 2000;

export function MoreSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const deals =
    Boolean(user?.is_company) || (user?.followers_count ?? 0) >= CREATOR_FLOOR;
  const showcase = Boolean(user?.is_company);

  const groups: Group[] = [
    {
      title: "Explore",
      rows: [
        {
          to: "/app/kids",
          label: "Kids",
          note: "Pictures, clips and stories for children",
          icon: Baby,
        },
        {
          to: "/app/live",
          label: "Live",
          note: "Rooms that are on now",
          icon: Radio,
        },
        ...(deals
          ? [
              {
                to: "/app/deals",
                label: "Deals",
                note: "Work with creators and brands",
                icon: Handshake,
              },
            ]
          : []),
      ],
    },
    {
      title: "Create",
      rows: [
        {
          to: "/app/audio/studio",
          label: "Audio studio",
          note: "The numbers on the audio you made",
          icon: BarChart3,
        },
        {
          to: "/app/drops/vibes/studio",
          label: "Vibes studio",
          note: "How your clips are doing",
          icon: Clapperboard,
        },
        {
          to: "/app/insights",
          label: "Insights",
          note: "Your account, read in numbers",
          icon: ChartLine,
        },
        ...(showcase
          ? [
              {
                to: "/app/settings?section=showcase",
                label: "Showcase",
                note: "The products your profile shows",
                icon: Store,
              },
            ]
          : []),
      ],
    },
    {
      title: "Yours",
      rows: [
        {
          to: "/app/activity",
          label: "Activity",
          note: "Everything that happened on your account",
          icon: Activity,
        },
        {
          to: "/app/videos/watch-later",
          label: "Watch later",
          note: "Clips you kept for another time",
          icon: Clock3,
        },
        {
          to: "/app/drops/muted",
          label: "Muted",
          note: "People you asked not to hear",
          icon: BellOff,
        },
        {
          to: "/app/qr",
          label: "My QR code",
          note: "Let somebody scan to reach you",
          icon: QrCode,
        },
        {
          to: "/app/settings",
          label: "Settings",
          note: "Account, privacy and appearance",
          icon: Settings,
        },
      ],
    },
  ];

  return (
    <Modal open={open} onClose={onClose} title="More" size="sm">
      <div className="px-3 pb-4 pt-1">
        {groups.map((group) => (
          <section key={group.title}>
            <p className="px-2 pb-1 pt-3 text-[11.5px] font-medium text-dim">
              {group.title}
            </p>
            {group.rows.map((row) => (
              <Link
                key={row.to}
                to={row.to}
                onClick={onClose}
                className="flex items-center gap-3 rounded-[12px] px-2 py-2.5 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim">
                  <row.icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">
                    {row.label}
                  </span>
                  <span className="block truncate text-[11.5px] text-dim">
                    {row.note}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-dim" aria-hidden />
              </Link>
            ))}
          </section>
        ))}
      </div>
    </Modal>
  );
}