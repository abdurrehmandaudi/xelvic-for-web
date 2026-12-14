import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Download,
  ImageDown,
  Moon,
  RefreshCw,
  Sun,
  Upload,
} from "lucide-react";
import { Spinner } from "@/components/ui/Button";
import { publicService } from "@/services/public.service";
import { errorMessage } from "@/utils/errors";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import type { Drop } from "@/types/api";
import {
  copyText,
  downloadBlob,
  nativeFileShareSupported,
  previewFilename,
  SHARE_THEMES,
  shareKindOf,
  shareLinkForDrop,
  type ShareTheme,
} from "@/config/share";

/**
 * The generated 1200×630 share card, previewed in the sheet.
 *
 * The image comes from the tokenless public preview route in the theme the
 * person chose; loading, an error and a retry all stay inside the card so a
 * preview that fails never closes the sheet or pretends a blank box is the
 * card. Downloading writes a PNG and records nothing — nobody was sent
 * anything. Sharing the file through the browser's own sheet records the
 * hand-off only once `navigator.share` resolves, exactly as the text share
 * does; where the browser cannot attach files, the fallback downloads the PNG
 * and copies the canonical link and still records no share.
 */
export function ShareImage({
  drop,
  recordShare,
  onDone,
}: {
  drop: Drop;
  /** Writes one real out-of-app hand-off (`where: "sheet"`). */
  recordShare: () => Promise<void>;
  /** Called after a successful native share of the image. */
  onDone?: () => void;
}) {
  const kind = shareKindOf(drop);
  const canonical = shareLinkForDrop(drop);
  const { toast } = useToast();
  const [theme, setTheme] = useState<ShareTheme>("light");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<"download" | "share" | null>(null);

  const preview = useQuery<Blob>({
    queryKey: ["share-preview", kind, String(drop.id), theme],
    queryFn: () => publicService.previewForShare(kind, String(drop.id), theme),
    retry: false,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    const blob = preview.data;
    if (!blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [preview.data]);

  async function currentBlob(): Promise<Blob> {
    if (preview.data) return preview.data;
    const answer = await preview.refetch();
    if (!answer.data) {
      throw answer.error ?? new Error("The preview image could not be drawn.");
    }
    return answer.data;
  }

  async function download() {
    if (busy) return;
    setBusy("download");
    try {
      const blob = await currentBlob();
      downloadBlob(blob, previewFilename(kind, String(drop.id), theme));
      toast({
        title: "Image downloaded.",
        description: "The PNG is in this computer's downloads. It is not counted as a share.",
        tone: "success",
      });
    } catch (error) {
      toast({
        title: "Could not download the image.",
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  async function shareImage() {
    if (busy) return;
    setBusy("share");
    try {
      const blob = await currentBlob();
      const filename = previewFilename(kind, String(drop.id), theme);
      const file = new File([blob], filename, { type: "image/png" });
      const authorName = drop.author.name || drop.author.username;
      const title = authorName ? `${authorName} on Xelvic` : "Xelvic";
      if (nativeFileShareSupported(file)) {
        try {
          await navigator.share({ files: [file], title, text: canonical });
        } catch (error) {
          if ((error as DOMException)?.name === "AbortError") return;
          throw error;
        }
        try {
          await recordShare();
        } catch {
          // The browser's sheet already handed the file on; a count that could
          // not be written is not a failed share.
        }
        toast({ title: "Image shared.", tone: "success" });
        onDone?.();
        return;
      }
      // No file sharing in this browser: bring the PNG down and put the
      // canonical link on the clipboard. Neither counts as a share.
      downloadBlob(blob, filename);
      const copied = await copyText(canonical);
      toast({
        title: copied
          ? "Image downloaded and link copied."
          : "Image downloaded. Copy the link manually.",
        description: copied ? canonical : `The link is ${canonical}`,
        tone: "success",
      });
    } catch (error) {
      toast({
        title: "Could not share the image.",
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  const fetching = preview.isFetching;
  const disabled = fetching || busy !== null;

  return (
    <section
      aria-labelledby="share-image-heading"
      className="mx-4 mb-2 rounded-[16px] border border-line bg-card p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-accent">
            <ImageDown className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 id="share-image-heading" className="text-[13px] font-extrabold">
              Share as image
            </h3>
            <p className="text-[11px] text-dim">1200 × 630 PNG for chats and stories.</p>
          </div>
        </div>
        <div
          role="group"
          aria-label="Preview theme"
          className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-[color-mix(in_srgb,var(--ink)_3%,var(--card))] p-0.5"
        >
          {SHARE_THEMES.map((option) => {
            const on = theme === option.key;
            const Icon = option.key === "light" ? Sun : Moon;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setTheme(option.key)}
                aria-pressed={on}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition",
                  on
                    ? "bg-accent text-on-accent"
                    : "text-dim hover:bg-ink-6 hover:text-ink",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="relative mt-2.5 overflow-hidden rounded-[12px] border border-line bg-[color-mix(in_srgb,var(--ink)_5%,var(--card))]"
        style={{ aspectRatio: "1200 / 630" }}
        aria-busy={fetching}
      >
        {preview.isError && !preview.isFetching ? (
          <div
            role="alert"
            className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center"
          >
            <AlertTriangle className="size-5 text-[var(--bad)]" aria-hidden />
            <p className="text-[12px] font-semibold text-ink">
              Could not draw the preview image.
            </p>
            <p className="line-clamp-2 max-w-[36ch] text-[11px] leading-4 text-dim">
              {errorMessage(preview.error)}
            </p>
            <button
              type="button"
              onClick={() => void preview.refetch()}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-[11.5px] font-bold text-ink transition hover:border-accent/35 hover:bg-accent-5"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Retry
            </button>
          </div>
        ) : previewUrl ? (
          <>
            <img
              src={previewUrl}
              alt={`Share preview of ${drop.author.name || drop.author.username}'s ${kind}`}
              className="h-full w-full object-cover"
            />
            {fetching ? (
              <span className="absolute inset-0 flex items-center justify-center bg-[rgb(8_8_12_/_0.28)]">
                <Spinner className="size-5 text-white" />
              </span>
            ) : null}
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-dim">
            <Spinner className="size-5 text-accent" />
            <span className="text-[11.5px]">Drawing your preview…</span>
          </div>
        )}
      </div>

      <p
        className="mt-2 truncate text-[11px] text-dim"
        title={canonical}
      >
        {canonical}
      </p>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void shareImage()}
          disabled={disabled}
          className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full border border-transparent bg-accent px-3.5 py-2 text-[12.5px] font-extrabold text-on-accent transition hover:brightness-105 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy === "share" ? (
            <Spinner className="size-4 text-on-accent" />
          ) : (
            <Upload className="size-4" aria-hidden />
          )}
          Share image
        </button>
        <button
          type="button"
          onClick={() => void download()}
          disabled={disabled}
          className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full border border-line bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-ink transition hover:border-accent/35 hover:bg-accent-5 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy === "download" ? (
            <Spinner className="size-4" />
          ) : (
            <Download className="size-4" aria-hidden />
          )}
          Download PNG
        </button>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-4 text-dim">
        Sharing the file counts as a share; downloading or copying the link on its own does not.
      </p>
    </section>
  );
}

export default ShareImage;
