import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import {
  fallbackPreview,
  linksService,
  type LinkPreview,
} from "@/services/links.service";
import { EmojiText } from "@/features/emoji/EmojiText";
import { linkRuns } from "@/features/convo/link";
import {
  CompactPreview,
  PreviewBody,
  isHome,
} from "@/features/convo/PreviewBody";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

const ROUTES: Record<string, string> = {
  u: "/app/u",
  d: "/app/drops",
};

export function openTarget(url: string): { href: string; outside: boolean } | null {
  if (/^https?:\/\//i.test(url)) return { href: url, outside: true };
  const match = /^xelvic:\/\/([a-z]+)\/([^/?#]+)/i.exec(url);
  if (!match) return null;
  const path = ROUTES[match[1].toLowerCase()];
  if (!path) return null;
  return { href: `${path}/${encodeURIComponent(match[2])}`, outside: false };
}

function hostOf(url: string): string {
  return url.replace(/^[a-z]+:\/\//i, "").split("/")[0];
}

function usePreview(
  url: string,
  wait = 0,
  enabled = true,
  fresh = false,
): LinkPreview | null | undefined {
  const [preview, setPreview] = useState<LinkPreview | null | undefined>(
    undefined,
  );
  useEffect(() => {
    if (!enabled) {
      setPreview(null);
      return;
    }
    const control = new AbortController();
    let live = true;
    setPreview(undefined);
    const reach = () => {
      void linksService
        .unfurl(url, control.signal, fresh)
        .then((found) => {
          if (live) setPreview(found);
        })
        .catch(() => {
          if (live) setPreview(null);
        });
    };
    const timer = wait > 0 ? window.setTimeout(reach, wait) : null;
    if (timer === null) reach();
    return () => {
      live = false;
      if (timer !== null) window.clearTimeout(timer);
      control.abort();
    };
  }, [url, wait, enabled, fresh]);
  return preview;
}

function Shell({
  url,
  className,
  children,
}: {
  url: string;
  className?: string;
  children: React.ReactNode;
}) {
  const target = openTarget(url);
  const stop = (event: React.MouseEvent) => event.stopPropagation();
  const skin = cn(
    "block overflow-hidden transition-colors",
    target &&
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--convo-accent)_45%,transparent)]",
    className,
  );
  if (!target) return <div className={skin}>{children}</div>;
  if (target.outside) {
    return (
      <a
        href={target.href}
        target="_blank"
        rel="noopener noreferrer"
        className={skin}
        onClick={stop}
      >
        {children}
      </a>
    );
  }
  return (
    <Link to={target.href} className={skin} onClick={stop}>
      {children}
    </Link>
  );
}

function Skeleton() {
  return (
    <span className="flex min-h-[92px] animate-pulse">
      <span className="block size-[92px] shrink-0 bg-surface-2 sm:size-[104px]" />
      <span className="block flex-1 px-3 py-2.5">
        <span className="block h-3.5 w-full rounded-full bg-surface-2" />
        <span className="mt-2 block h-3 w-3/4 rounded-full bg-surface-2" />
        <span className="mt-4 block h-3 w-1/3 rounded-full bg-surface-2" />
      </span>
    </span>
  );
}

const CARD =
  "xelvic-link-in w-[320px] max-w-full overflow-hidden rounded-[10px] border border-line bg-card text-left shadow-sm";

export function LinkCard({
  url,
  preview: storedPreview,
  className,
}: {
  url: string;
  preview?: LinkPreview | null;
  className?: string;
}) {
  const [stale, setStale] = useState(false);
  const enrich =
    import.meta.env.DEV &&
    storedPreview !== undefined &&
    storedPreview !== null &&
    !storedPreview.image &&
    !storedPreview.logo;
  const fetchedPreview = usePreview(
    url,
    0,
    storedPreview === undefined || stale || enrich,
    stale,
  );
  const live =
    storedPreview === undefined || stale ? fetchedPreview : storedPreview;
  const found =
    live === undefined && stale
      ? storedPreview
      : live && enrich && fetchedPreview
        ? {
            ...live,
            image: live.image || fetchedPreview.image,
            logo: live.logo || fetchedPreview.logo,
          }
        : live;
  const preview = found === undefined ? undefined : found ?? fallbackPreview(url);
  const site = preview ? preview.site || hostOf(preview.url) : hostOf(url);
  return (
    <Shell
      url={url}
      className={cn(
        CARD,
        isHome(preview?.url ?? url) && "w-[360px]",
        "hover:brightness-[1.03]",
        className,
      )}
    >
      {preview === undefined ? (
        <Skeleton />
      ) : (
        <PreviewBody
          preview={preview}
          site={site}
          onBroken={() => setStale(true)}
        />
      )}
    </Shell>
  );
}

export function LinkDraft({
  url,
  onDrop,
  onPreview,
  className,
}: {
  url: string;
  onDrop: () => void;
  onPreview?: (preview: LinkPreview | null, status: "ready" | "fallback") => void;
  className?: string;
}) {
  const preview = usePreview(url, 450);
  useEffect(() => {
    if (preview !== undefined) {
      onPreview?.(preview, preview ? "ready" : "fallback");
    }
  }, [onPreview, preview, url]);
  const card = preview === undefined ? undefined : preview ?? fallbackPreview(url);
  const site = card ? card.site || hostOf(card.url) : hostOf(url);
  return (
    <div className={cn(CARD, "relative w-full", className)}>
      <button
        type="button"
        onClick={onDrop}
        className="absolute right-2 top-2 z-10 inline-flex size-6 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.55)] text-white backdrop-blur-sm transition hover:bg-[rgb(8_8_12_/_0.72)] active:scale-90"
        aria-label={tr("Remove the link preview")} title={tr("Remove the link preview")}
      >
        <X className="size-3.5" />
      </button>
      {card === undefined ? (
        <Skeleton />
      ) : (
        <CompactPreview preview={card} site={site} clear />
      )}
    </div>
  );
}

export function LinkText({ text, burst }: { text: string; burst?: number }) {
  const runs = linkRuns(text);
  if (runs.every((run) => !run.url)) {
    return <EmojiText text={text} burst={burst} />;
  }
  return (
    <>
      {runs.map((run, index) =>
        run.url ? (
          <LinkLine key={index} url={run.url}>
            {run.text}
          </LinkLine>
        ) : (
          <EmojiText key={index} text={run.text} burst={burst} />
        ),
      )}
    </>
  );
}

function LinkLine({
  url,
  children,
}: {
  url: string;
  children: React.ReactNode;
}) {
  return (
    <Shell
      url={url}
      className="inline break-all text-[var(--convo-accent)] hover:underline"
    >
      {children}
    </Shell>
  );
}

export default LinkCard;