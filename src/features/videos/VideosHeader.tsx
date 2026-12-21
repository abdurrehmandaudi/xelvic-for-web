import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Clock,
  Music2,
  PauseCircle,
  PlayCircle,
  Plus,
  Radio,
  Video,
} from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { DropComposer } from "@/features/drops/DropComposer";
import { cn } from "@/utils/cn";
import { SearchSuggest } from "./SearchSuggest";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

export const VIDEOS_SHELL = "mx-auto w-full max-w-[1600px] px-4 md:px-6";

const ICON_BUTTON =
  "inline-flex size-10 flex-none items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";
const HEAD_BUTTON =
  "inline-flex size-10 flex-none items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";
const CREATE_BUTTON =
  "inline-flex h-10 w-10 flex-none items-center justify-center gap-2 rounded-full bg-accent text-[13.5px] font-semibold text-on-accent transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:w-auto sm:px-4";

function CreateDoor({
  icon,
  label,
  line,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  line: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[10px] px-3 py-3 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-ink">{label}</span>
        <span className="mt-px block text-[11.5px] text-dim">{line}</span>
      </span>
      <ChevronRight className="size-4 flex-none text-dim" aria-hidden />
    </button>
  );
}

export function VideosHeader({
  clips,
  onOpenClip,
  autoplay,
  children,
}: {
  clips: Drop[];
  onOpenClip: (drop: Drop) => void;
  autoplay?: { on: boolean; canHover: boolean; onToggle: () => void };
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [composer, setComposer] = useState<"vibe" | "video" | null>(null);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
      <div className={cn(VIDEOS_SHELL, "flex h-14 items-center gap-3")}>
        <Link
          to="/app/videos"
          className="flex-none text-[22px] font-semibold tracking-[-0.02em] transition-opacity hover:opacity-80"
        >
          {tr("Flicks")}
        </Link>

        <SearchSuggest
          clips={clips}
          onSearch={(word) =>
            navigate(`/app/videos/search?q=${encodeURIComponent(word)}`)
          }
          onOpenClip={onOpenClip}
          className="hidden min-w-0 flex-1 md:mx-auto md:block md:max-w-[460px]"
        />

        <div className="ml-auto flex flex-none items-center gap-1.5">
          {autoplay ? (
            <button
              type="button"
              onClick={autoplay.onToggle}
              aria-label={autoplay.on ? "Autoplay is on" : "Autoplay is off"}
              aria-pressed={autoplay.on}
              title={
                autoplay.on
                  ? autoplay.canHover
                    ? "Autoplay is on · hover a clip"
                    : "Autoplay is on"
                  : "Autoplay is off"
              }
              className={cn(
                HEAD_BUTTON,
                autoplay.on
                  ? "text-accent hover:bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]"
                  : "text-dim hover:bg-ink-6 hover:text-ink",
              )}
            >
              {autoplay.on ? (
                <PlayCircle className="size-[19px]" aria-hidden />
              ) : (
                <PauseCircle className="size-[19px]" aria-hidden />
              )}
            </button>
          ) : null}
          <Link
            to="/app/videos/watch-later"
            aria-label={tr("Watch later")}
            title={tr("Watch later")}
            className={ICON_BUTTON}
          >
            <Clock className="size-[19px]" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label={tr("Create")} title={tr("Create")}
            aria-haspopup="dialog"
            className={CREATE_BUTTON}
          >
            <Plus className="size-[18px]" aria-hidden />
            <span className="relative -top-[1px] hidden sm:inline">{tr("Create")}</span>
          </button>
        </div>
      </div>

      {children}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr("Create")}
        size="sm"
      >
        <div className="p-1.5 pb-2.5">
          <CreateDoor
            icon={<Music2 className="size-[18px]" />}
            label="Vibe"
            line="A short clip for the shelf."
            onClick={() => {
              setCreateOpen(false);
              setComposer("vibe");
            }}
          />
          <CreateDoor
            icon={<Video className="size-[18px]" />}
            label="Video"
            line="A clip for the Flicks tab."
            onClick={() => {
              setCreateOpen(false);
              setComposer("video");
            }}
          />
          <div className="mx-2 my-1 h-px bg-line" />
          <CreateDoor
            icon={<Radio className="size-[18px]" />}
            label="Go live"
            line="Broadcast now."
            onClick={() => {
              setCreateOpen(false);
              navigate("/app/live?go=1");
            }}
          />
        </div>
      </Modal>

      <DropComposer
        open={composer !== null}
        mode={composer ?? "drop"}
        onClose={() => setComposer(null)}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ["videos"] });
        }}
      />
    </header>
  );
}