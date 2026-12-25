import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Heart,
  ImageOff,
  MapPin,
  MessageCircle,
  Repeat2,
  Share2,
} from "lucide-react";
import { absoluteImage, PUBLIC_ROUTES } from "@/seo";
import { copyText, shareLinkForDrop } from "@/config/share";
import type { Asset, Drop } from "@/types/api";
import { count } from "@/utils/format";
import { PublicAvatar, signInHref } from "./PublicShell";

/**
 * One post, read by somebody who is not signed in.
 *
 * The same facts the feed draws are here — the person, the words, the picture
 * or clip, the place, the counts — but nothing that writes. Like, comment and
 * follow lead to the sign-in door with this address as `next`, so the visitor
 * lands back on the post they were reading.
 *
 * The public payload is deliberately smaller than a signed-in card: its
 * counters arrive as `felt`/`responds` and it has no reader flags. This view
 * reads both spellings so a public post never shows a wrong zero. Long words,
 * right-to-left scripts and multi-picture runs all stay inside the card.
 */

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function publicPictures(drop: Drop): Asset[] {
  const run = [drop.asset, ...(drop.gallery ?? [])].filter(
    (item): item is Asset => Boolean(item),
  );
  const seen = new Set<string>();
  return run.filter((item, index) => {
    const key = String(item.id ?? item.content_url ?? index);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function PublicImage({
  image,
  alt,
  eager,
}: {
  image: Asset;
  alt: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = absoluteImage(image.content_url) ?? absoluteImage(image.thumbnail_url);
  if (!src || failed) {
    return (
      <div className="flex min-h-44 w-full items-center justify-center rounded-[16px] bg-[color-mix(in_srgb,var(--accent)_9%,var(--card))] text-dim">
        <ImageOff className="size-6" aria-hidden />
        <span className="sr-only">This file could not be shown.</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className="max-h-[70vh] w-full rounded-[16px] bg-[color-mix(in_srgb,var(--ink)_4%,var(--card))] object-contain"
      onError={() => setFailed(true)}
    />
  );
}

function PublicMedia({ drop }: { drop: Drop }) {
  const asset = drop.asset;
  const clip = drop.clip_urls ? Object.values(drop.clip_urls)[0] : undefined;
  const label = drop.body.trim().slice(0, 120) || "A post on Xelvic";

  if (drop.kind === "video" || drop.kind === "vibe") {
    const source =
      absoluteImage(asset?.content_url) ?? absoluteImage(clip?.content_url ?? null);
    const poster =
      absoluteImage(asset?.thumbnail_url) ??
      absoluteImage(clip?.thumbnail_url ?? null) ??
      undefined;
    if (source) {
      return (
        <video
          controls
          playsInline
          preload="metadata"
          poster={poster}
          className="max-h-[70vh] w-full rounded-[16px] bg-black object-contain"
        >
          <source src={source} />
        </video>
      );
    }
    return poster ? (
      <img
        src={poster}
        alt={drop.body.trim().slice(0, 120) || "A vibe on Xelvic"}
        loading="lazy"
        className="max-h-[70vh] w-full rounded-[16px] bg-black object-contain"
      />
    ) : (
      <div className="flex aspect-video items-center justify-center rounded-[16px] bg-[color-mix(in_srgb,var(--ink)_5%,var(--card))] text-xs text-dim">
        This clip could not be shown.
      </div>
    );
  }

  if (drop.kind === "audio" || asset?.kind === "audio" || asset?.kind === "voice") {
    const source = absoluteImage(asset?.content_url);
    return source ? (
      <audio controls src={source} className="w-full" />
    ) : (
      <p className="text-xs text-dim">This audio could not be shown.</p>
    );
  }

  if (drop.kind === "image" || asset?.kind === "image" || (drop.gallery?.length ?? 0) > 0) {
    const images = publicPictures(drop);
    if (!images.length) return null;
    return (
      <div className={images.length > 1 ? "grid grid-cols-1 gap-1.5 sm:grid-cols-2" : ""}>
        {images.map((image, index) => (
          <PublicImage
            key={String(image.id ?? image.content_url ?? index)}
            image={image}
            alt={label}
            eager={index === 0}
          />
        ))}
      </div>
    );
  }

  return null;
}

function PublicPoll({ drop }: { drop: Drop }) {
  const poll = drop.poll;
  if (!poll?.options?.length) return null;
  return (
    <ul className="space-y-2">
      {poll.options.map((option) => (
        <li key={option.id}>
          <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-card px-3.5 py-2.5 text-sm">
            <span className="min-w-0 truncate" dir="auto">
              {option.text}
            </span>
            {typeof option.votes === "number" ? (
              <span className="text-xs text-dim">{count(option.votes)}</span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function ShareButton({ drop }: { drop: Drop }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function share() {
    const url = shareLinkForDrop(drop);
    setFailed(false);
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: drop.author.name || drop.author.username || "Xelvic",
          text: url,
          url,
        });
        return;
      }
      const didCopy = await copyText(url);
      if (didCopy) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } else {
        setFailed(true);
      }
    } catch (error) {
      // A dismissed sheet is not worth shouting about; a failed copy still has
      // the address to show.
      if ((error as DOMException)?.name !== "AbortError") setFailed(true);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void share()}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-semibold text-dim transition-colors hover:bg-ink-6 hover:text-ink"
    >
      <Share2 className="size-[18px]" aria-hidden />
      <span>{copied ? "Link copied" : failed ? "Copy failed" : "Share"}</span>
    </button>
  );
}

export function PublicPostView({
  drop,
  kind,
  authed,
}: {
  drop: Drop;
  kind: "drop" | "vibe";
  authed: boolean;
}) {
  const path = kind === "vibe" ? PUBLIC_ROUTES.vibe(drop.id) : PUBLIC_ROUTES.drop(drop.id);
  const next = path;
  const author = drop.author;
  const authorName = author.name || author.username;
  const likes = drop.likes ?? drop.felt ?? 0;
  const comments = drop.comments ?? drop.responds ?? 0;
  const openInApp =
    kind === "vibe"
      ? `/drops?vibe=${encodeURIComponent(drop.id)}`
      : `/drops/${encodeURIComponent(drop.id)}`;

  return (
    <article className="mx-auto w-full max-w-[680px] overflow-hidden rounded-[22px] border border-line bg-card shadow-[0_8px_24px_rgb(19_19_26_/_0.04)]">
      <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
        <Link to={PUBLIC_ROUTES.profile(author.username)} aria-label={`Open ${authorName}'s profile`}>
          <PublicAvatar src={absoluteImage(author.avatar)} name={authorName} size={44} />
        </Link>
        <div className="min-w-0">
          <Link
            to={PUBLIC_ROUTES.profile(author.username)}
            className="block truncate text-sm font-extrabold tracking-[-0.01em] hover:underline"
            dir="auto"
          >
            {authorName}
          </Link>
          <p className="truncate text-xs text-dim" dir="ltr">@{author.username}</p>
        </div>
        {author.is_private ? (
          <span className="ml-auto rounded-full bg-ink-6 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-dim">
            Private
          </span>
        ) : null}
      </div>

      {drop.body.trim() ? (
        <p
          dir="auto"
          className="whitespace-pre-wrap break-words px-4 pb-3 text-[15px] leading-7 sm:px-5"
        >
          {drop.body}
        </p>
      ) : null}

      <div className="px-2 sm:px-3">
        <PublicMedia drop={drop} />
        {drop.poll ? (
          <div className="px-2 pb-2">
            <PublicPoll drop={drop} />
          </div>
        ) : null}
      </div>

      {drop.place || drop.created_at ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-3 text-xs text-dim sm:px-5">
          {drop.place ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="break-words" dir="auto">{drop.place}</span>
            </span>
          ) : null}
          {drop.created_at ? <time dateTime={drop.created_at}>{when(drop.created_at)}</time> : null}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-1 px-4 pb-3 sm:px-5">
        {authed ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-dim">
            <Heart className="size-[18px]" aria-hidden /> {count(likes)}
          </span>
        ) : (
          <Link
            to={signInHref(next)}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-semibold text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <Heart className="size-[18px]" aria-hidden /> {count(likes)}
          </Link>
        )}
        {authed ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-dim">
            <MessageCircle className="size-[18px]" aria-hidden /> {count(comments)}
          </span>
        ) : (
          <Link
            to={signInHref(next)}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-semibold text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <MessageCircle className="size-[18px]" aria-hidden /> {count(comments)}
          </Link>
        )}
        {typeof drop.reposts === "number" && drop.reposts > 0 ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-semibold text-dim">
            <Repeat2 className="size-[18px]" aria-hidden /> {count(drop.reposts)}
          </span>
        ) : null}
        <ShareButton drop={drop} />
      </div>

      {authed ? (
        <div className="flex flex-wrap items-center justify-center gap-2 border-t border-line px-4 py-3 text-center text-xs text-dim sm:px-5">
          <span>Open Xelvic to felt, respond and follow.</span>
          <Link
            to={openInApp}
            className="font-bold text-accent hover:underline"
          >
            Open in Xelvic
          </Link>
        </div>
      ) : (
        <div className="border-t border-line bg-[color-mix(in_srgb,var(--accent)_6%,var(--card))] px-4 py-3 text-center text-xs leading-5 text-dim sm:px-5">
          <Link to={signInHref(next)} className="font-bold text-accent hover:underline">
            Sign in to Xelvic
          </Link>{" "}
          to felt, respond and keep. New here? Get the app on{" "}
          <a
            href="https://play.google.com/store/apps/details?id=com.xelvic.app"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-ink underline decoration-line underline-offset-2 hover:decoration-accent"
          >
            Google Play
          </a>{" "}
          or the{" "}
          <a
            href="https://apps.apple.com/in/app/xelvic/id6823874635"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-ink underline decoration-line underline-offset-2 hover:decoration-accent"
          >
            App Store
          </a>
          .
        </div>
      )}
    </article>
  );
}

/** One square in a public profile's shelf. */
export function PublicDropTile({ drop }: { drop: Drop }) {
  const isVibe = drop.kind === "vibe";
  const path = isVibe ? PUBLIC_ROUTES.vibe(drop.id) : PUBLIC_ROUTES.drop(drop.id);
  const image =
    absoluteImage(drop.asset?.thumbnail_url) ??
    absoluteImage(drop.asset?.content_url) ??
    absoluteImage(drop.gallery?.[0]?.thumbnail_url) ??
    absoluteImage(drop.gallery?.[0]?.content_url);
  const text = drop.body.trim().split(/\r?\n/)[0] ?? "";

  return (
    <Link
      to={path}
      className="group relative block aspect-square overflow-hidden rounded-[14px] border border-line bg-[color-mix(in_srgb,var(--accent)_7%,var(--card))]"
    >
      {image ? (
        <img
          src={image}
          alt={text || "A post on Xelvic"}
          loading="lazy"
          className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
      ) : (
        <span
          className="flex size-full items-center justify-center px-3 text-center text-[13px] font-semibold leading-5 text-dim"
          dir="auto"
        >
          {text || (isVibe ? "A vibe" : "A drop")}
        </span>
      )}
      {isVibe ? (
        <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white">
          Vibe
        </span>
      ) : null}
    </Link>
  );
}
