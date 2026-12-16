import { useEffect, useState } from "react";
import { ExternalLink, Globe, ImageOff, Play } from "lucide-react";
import type { LinkPreview } from "@/services/links.service";
import { instagramProfile, kindOf } from "@/features/convo/preview";
import { cn } from "@/utils/cn";

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function siteOf(preview: LinkPreview, fallback: string): string {
  return preview.site || hostOf(preview.url) || fallback;
}

export function isHome(url: string): boolean {
  try {
    const target = new URL(url);
    return (target.pathname === "/" || target.pathname === "") && !target.search;
  } catch {
    return false;
  }
}

export function SiteMark({
  url,
  site,
  logo,
}: {
  url: string;
  site: string;
  logo?: string;
}) {
  const [broken, setBroken] = useState(false);
  const origin = originOf(url);
  const source = logo || (origin ? `${origin}/favicon.ico` : "");
  const letter = site.replace(/^www\./i, "").charAt(0).toUpperCase();
  if (!source || broken) {
    return (
      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-[3px] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[9px] font-bold text-accent">
        {letter}
      </span>
    );
  }
  return (
    <img
      src={source}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="size-3.5 shrink-0 rounded-[3px] object-contain"
    />
  );
}

function DomainRow({
  preview,
  site,
  className,
}: {
  preview: LinkPreview;
  site: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 text-[11px] font-semibold text-dim",
        className,
      )}
    >
      <SiteMark url={preview.url} site={site} logo={preview.logo} />
      <span className="truncate">{site}</span>
      <ExternalLink className="ml-auto size-3.5 shrink-0" />
    </span>
  );
}

function Media({
  image,
  className,
  onBroken,
}: {
  image: string;
  className?: string;
  onBroken?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [image]);
  if (broken) {
    return (
      <span
        className={cn(
          "grid w-full place-items-center bg-surface-2 text-dim",
          className,
        )}
      >
        <ImageOff className="size-5" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "relative block w-full overflow-hidden bg-surface-2",
        className,
      )}
    >
      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          setBroken(true);
          onBroken?.();
        }}
        className="absolute inset-0 size-full object-cover"
      />
    </span>
  );
}

function PlayBadge() {
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center">
      <span className="grid size-11 place-items-center rounded-full bg-[rgb(8_8_12_/_0.6)] text-white backdrop-blur-sm">
        <Play className="size-4 translate-x-px" fill="currentColor" />
      </span>
    </span>
  );
}

function Avatar({
  image,
  name,
  onBroken,
}: {
  image: string;
  name: string;
  onBroken?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [image]);
  if (image && !broken) {
    return (
      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          setBroken(true);
          onBroken?.();
        }}
        className="size-14 shrink-0 rounded-full bg-surface-2 object-cover"
      />
    );
  }
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[17px] font-semibold text-dim">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function ProfileCard({
  preview,
  site,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  onBroken?: () => void;
}) {
  const { name, handle, stats } = instagramProfile(preview);
  return (
    <span className="flex flex-col gap-2.5 p-3">
      <span className="flex items-center gap-3">
        <Avatar image={preview.image} name={name || site} onBroken={onBroken} />
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 break-words text-[13px] font-semibold leading-[1.3] text-ink">
            {name || site}
          </span>
          {handle ? (
            <span className="truncate text-[12px] leading-[1.4] text-dim">
              @{handle}
            </span>
          ) : null}
        </span>
      </span>
      {stats.length ? (
        <span className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-semibold text-dim">
          {stats.map((stat) => (
            <span key={stat}>{stat}</span>
          ))}
        </span>
      ) : preview.description ? (
        <span className="line-clamp-2 text-[12px] leading-[1.4] text-dim">
          {preview.description}
        </span>
      ) : null}
      <DomainRow preview={preview} site={site} />
    </span>
  );
}

function VideoCard({
  preview,
  site,
  play,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  play?: boolean;
  onBroken?: () => void;
}) {
  return (
    <span className="flex flex-col">
      {preview.image ? (
        <span className="relative block">
          <Media image={preview.image} className="aspect-video" onBroken={onBroken} />
          {play === false ? null : <PlayBadge />}
        </span>
      ) : null}
      <span className="flex flex-col gap-1 p-3">
        <span className="line-clamp-2 break-words text-[13px] font-semibold leading-[1.35] text-ink">
          {preview.title || site}
        </span>
        {preview.author ? (
          <span className="truncate text-[12px] leading-[1.4] text-dim">
            {preview.author}
          </span>
        ) : null}
        {preview.description ? (
          <span className="line-clamp-2 text-[12px] leading-[1.4] text-dim">
            {preview.description}
          </span>
        ) : null}
        <DomainRow preview={preview} site={site} className="mt-1.5" />
      </span>
    </span>
  );
}

function MediaCard({
  preview,
  site,
  creator,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  creator?: string;
  onBroken?: () => void;
}) {
  const title = preview.title || site;
  const mine = creator?.trim().toLowerCase();
  const showCreator = Boolean(mine) && mine !== title.trim().toLowerCase();
  return (
    <span className="flex flex-col">
      {preview.image ? (
        <Media image={preview.image} className="aspect-video" onBroken={onBroken} />
      ) : null}
      <span className="flex flex-col gap-1 p-3">
        {showCreator ? (
          <span className="truncate text-[12px] font-semibold leading-[1.4] text-dim">
            {creator}
          </span>
        ) : null}
        <span className="line-clamp-2 break-words text-[13px] font-semibold leading-[1.35] text-ink">
          {title}
        </span>
        {preview.description ? (
          <span className="line-clamp-2 text-[12px] leading-[1.4] text-dim">
            {preview.description}
          </span>
        ) : null}
        <DomainRow preview={preview} site={site} className="mt-1.5" />
      </span>
    </span>
  );
}

function ImageCard({
  preview,
  site,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  onBroken?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [preview.image]);
  return (
    <span className="flex flex-col">
      {preview.image && !broken ? (
        <img
          src={preview.image}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setBroken(true);
            onBroken?.();
          }}
          className="max-h-[260px] w-full bg-surface-2 object-contain"
        />
      ) : null}
      <span className="p-3">
        <DomainRow preview={preview} site={site} />
      </span>
    </span>
  );
}

function LogoTile({ logo }: { logo?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [logo]);
  return (
    <span className="flex size-[92px] shrink-0 items-center justify-center bg-surface-2 sm:size-[104px]">
      {logo && !broken ? (
        <img
          src={logo}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="size-full object-contain"
        />
      ) : (
        <Globe className="size-6 text-dim" />
      )}
    </span>
  );
}

export function CompactPreview({
  preview,
  site,
  className,
  clear,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  className?: string;
  clear?: boolean;
  onBroken?: () => void;
}) {
  const title = preview.title || site;
  const sparse = !preview.image;
  return (
    <span className={cn("flex min-h-[92px]", className)}>
      {preview.image ? (
        <Media
          image={preview.image}
          className="size-[92px] shrink-0 sm:size-[104px]"
          onBroken={onBroken}
        />
      ) : (
        <LogoTile logo={preview.logo} />
      )}
      <span
        className={cn(
          "flex min-w-0 flex-1 flex-col px-3 py-2.5",
          clear && "pr-9",
          sparse && "justify-center",
        )}
      >
        <span className="line-clamp-2 break-words text-[13px] font-semibold leading-[1.35] text-ink">
          {title}
        </span>
        {preview.description ? (
          <span className="mt-1 line-clamp-2 break-words text-[12px] leading-[1.35] text-dim">
            {preview.description}
          </span>
        ) : null}
        <span
          className={cn(
            "flex items-center gap-1.5 text-[11px] font-semibold text-dim",
            sparse ? "pt-2" : "mt-auto pt-1.5",
          )}
        >
          <SiteMark url={preview.url} site={site} logo={preview.logo} />
          <span className="truncate">{site}</span>
          <ExternalLink className="ml-auto size-3.5 shrink-0" />
        </span>
      </span>
    </span>
  );
}

export function PreviewBody({
  preview,
  site: given,
  onBroken,
}: {
  preview: LinkPreview;
  site: string;
  onBroken?: () => void;
}) {
  const site = siteOf(preview, given);
  if (isHome(preview.url)) {
    return (
      <CompactPreview preview={preview} site={site} onBroken={onBroken} />
    );
  }
  switch (kindOf(preview, preview.url)) {
    case "profile":
      return <ProfileCard preview={preview} site={site} onBroken={onBroken} />;
    case "video":
      return <VideoCard preview={preview} site={site} onBroken={onBroken} />;
    case "reel":
      return (
        <VideoCard preview={preview} site={site} play={false} onBroken={onBroken} />
      );
    case "post":
      return (
        <MediaCard
          preview={preview}
          site={site}
          creator={
            hostOf(preview.url).endsWith("instagram.com")
              ? instagramProfile(preview).name
              : preview.author
          }
          onBroken={onBroken}
        />
      );
    case "article":
    case "website":
      return (
        <MediaCard
          preview={preview}
          site={site}
          creator={preview.author}
          onBroken={onBroken}
        />
      );
    case "image":
      return <ImageCard preview={preview} site={site} onBroken={onBroken} />;
    case "generic":
      return (
        <CompactPreview preview={preview} site={site} onBroken={onBroken} />
      );
    default:
      return null;
  }
}