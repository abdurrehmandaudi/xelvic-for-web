import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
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
  X,
  type LucideIcon,
} from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/cn";
import { usePreferences } from "@/hooks/usePreferences";
import { tr } from "@/i18n/live";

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

function useMoreGroups(): Group[] {
  const { user } = useAuth();
  const deals =
    Boolean(user?.is_company) || (user?.followers_count ?? 0) >= CREATOR_FLOOR;
  const showcase = Boolean(user?.is_company);

  return [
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
          label: "Wave studio",
          note: "The numbers on the Wave you made",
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
}

function MoreRows({
  onNavigate,
  dense = false,
}: {
  onNavigate?: () => void;
  dense?: boolean;
}) {
  const groups = useMoreGroups();
  const { t } = usePreferences();

  return (
    <div className={cn(dense ? "px-2 pb-3 pt-1" : "px-3 pb-4 pt-1")}>
      {groups.map((group) => (
        <section key={t(group.title)}>
          <p className="px-2 pb-1 pt-3 text-[11.5px] font-medium text-dim">
            {t(group.title)}
          </p>
          {group.rows.map((row) => (
            <Link
              key={row.to}
              to={row.to}
              onClick={onNavigate}
              className="flex items-center gap-3 rounded-[12px] px-2 py-2.5 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim">
                <row.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {t(row.label)}
                </span>
                <span className="block truncate text-[11.5px] text-dim">
                  {t(row.note ?? "")}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-dim" aria-hidden />
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}

export function MoreSheet({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate?: () => void;
}) {
  const { t } = usePreferences();
  return (
    <Modal open={open} onClose={onClose} title={t("More")} size="sm">
      <MoreRows
        onNavigate={() => {
          onNavigate?.();
          onClose();
        }}
      />
    </Modal>
  );
}

/**
 * The desktop's second shelf, docked beside the sidebar.
 *
 * The sidebar's own rows stop at the five tabs and the small list under them;
 * everything past that lives here, in a column that slides out from the rail
 * rather than a sheet over the page — the same rows `MoreSheet` draws on a
 * phone, but where a wide screen has room to keep them in view.
 */
export function MorePanel({
  open,
  onClose,
  onNavigate,
  rail = false,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate?: () => void;
  /** The sidebar is in its narrow chat shape, so the panel starts sooner. */
  rail?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (open) setShown(true);
  }, [open]);

  useEffect(() => {
    if (!shown) return;
    if (open) {
      let inner = 0;
      const outer = window.requestAnimationFrame(() => {
        inner = window.requestAnimationFrame(() => setLive(true));
      });
      return () => {
        window.cancelAnimationFrame(outer);
        window.cancelAnimationFrame(inner);
      };
    }
    setLive(false);
    const timer = window.setTimeout(() => setShown(false), 240);
    return () => window.clearTimeout(timer);
  }, [shown, open]);

  if (!shown) return null;

  return createPortal(
    <>
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={tr("More")}
        className={cn(
          "fixed inset-y-0 z-40 flex w-[320px] max-w-[calc(100vw-96px)] flex-col border-r border-line bg-card transition-[transform,opacity] duration-200 ease-out",
          rail ? "left-[76px]" : "left-[88px] lg:left-[240px]",
          live ? "translate-x-0 opacity-100" : "-translate-x-3 opacity-0",
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-[-0.01em]">{tr("More")}</p>
            <p className="truncate text-[11.5px] text-dim">
              {tr("Everything else in Xelvic")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("Close")}
            title={tr("Close")}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <X className="size-[16px]" />
          </button>
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <MoreRows dense onNavigate={onNavigate} />
        </div>
      </aside>
    </>,
    document.body,
  );
}
