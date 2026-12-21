import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clapperboard, Search } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { Blank } from "@/components/ui/Blank";
import { ErrorState } from "@/components/ui/States";
import { VibeViewer } from "@/features/drops/VibeViewer";
import { SearchSuggest } from "@/features/videos/SearchSuggest";
import {
  clipAuthor,
  clipLength,
  clipStill,
  clipTitle,
  clipViews,
  isWatchable,
} from "@/features/videos/model";
import { searchService } from "@/services/search.service";
import { useMiniVideo } from "@/hooks/useMiniVideo";
import { cn } from "@/utils/cn";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const SHELL = "mx-auto w-full max-w-[1600px] px-4 md:px-6";
const BACK =
  "inline-flex size-10 flex-none items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

export function VideoSearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const mini = useMiniVideo();
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  const [vibeAt, setVibeAt] = useState<number | null>(null);

  useEffect(() => {
    setDraft(q);
  }, [q]);

  useEffect(() => {
    const word = draft.trim();
    if (word === q) return;
    const timer = window.setTimeout(() => {
      setParams(word ? { q: word } : {}, { replace: true });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [draft, q, setParams]);

  const found = useQuery({
    queryKey: ["media-search", q],
    queryFn: () => searchService.media(q),
    enabled: q.length > 0,
    staleTime: 60_000,
  });

  const videos = useMemo(
    () => (found.data?.videos ?? []).filter((drop) => isWatchable(drop)),
    [found.data],
  );
  const vibes = useMemo(() => found.data?.vibes ?? [], [found.data]);
  const understood = found.data?.words ?? [];
  const renamed =
    understood.length > 0 &&
    understood.join(" ").toLowerCase() !== q.toLowerCase();

  function openClip(drop: Drop) {
    if (mini.drop && String(mini.drop.id) !== String(drop.id)) mini.stop();
    navigate(`/app/videos/w/${encodeURIComponent(String(drop.id))}`, {
      state: { drop, more: videos },
    });
  }

  function openVibe(drop: Drop) {
    const at = vibes.findIndex((row) => String(row.id) === String(drop.id));
    setVibeAt(at < 0 ? 0 : at);
  }

  return (
    <div className="min-h-dvh text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className={cn(SHELL, "flex h-14 items-center gap-2")}>
          <Link to="/app/videos" aria-label={tr("Back to Flicks")} title={tr("Back to Flicks")} className={BACK}>
            <ArrowLeft className="size-[19px]" aria-hidden />
          </Link>
          <SearchSuggest
            clips={videos}
            initial={q}
            onDraft={setDraft}
            onSearch={(word) =>
              navigate(`/app/videos/search?q=${encodeURIComponent(word)}`, {
                replace: true,
              })
            }
            onOpenClip={openClip}
            className="min-w-0 flex-1 md:max-w-[640px]"
          />
        </div>
      </header>

      <main
        className={cn(
          SHELL,
          "pt-5 pb-[calc(104px+env(safe-area-inset-bottom,0px))] md:pt-7 md:pb-16",
        )}
      >
        <div className="mx-auto w-full max-w-[1100px]">
          {!q ? (
            <Blank
              icon={<Search className="size-11" />}
              title={tr("Search clips and vibes")}
              line="Try a word like funny, cricket or music."
            />
          ) : found.isLoading ? (
            <div className="space-y-5">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex gap-4">
                  <div className="aspect-video w-[220px] flex-none rounded-[10px] bg-line-58 sm:w-[260px]" />
                  <div className="min-w-0 flex-1 space-y-2 pt-1">
                    <div className="h-4 w-3/4 rounded-full bg-line-58" />
                    <div className="h-3.5 w-1/3 rounded-full bg-line-58" />
                    <div className="h-3 w-1/4 rounded-full bg-line-58" />
                  </div>
                </div>
              ))}
            </div>
          ) : found.isError ? (
            <ErrorState error={found.error} onRetry={() => void found.refetch()} />
          ) : !videos.length && !vibes.length ? (
            <Blank
              icon={<Clapperboard className="size-11" />}
              title={`Nothing for “${q}”`}
              line="Try another word, or a shelf from the Flicks tab."
            />
          ) : (
            <>
              {renamed ? (
                <p className="mb-4 text-[13px] text-dim">
                  {tr("Showing results for")}{" "}
                  <span className="text-ink">{understood.join(" ")}</span>
                </p>
              ) : null}

              {videos.length ? (
                <div className="space-y-5">
                  {videos.map((drop) => (
                    <ResultRow key={String(drop.id)} drop={drop} onOpen={() => openClip(drop)} />
                  ))}
                </div>
              ) : null}

              {vibes.length ? (
                <section className="mt-8">
                  <h2 className="mb-3 text-[16px] font-semibold">{tr("Vibes")}</h2>
                  <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-6 md:overflow-visible md:px-0">
                    {vibes.map((vibe) => (
                      <button
                        key={String(vibe.id)}
                        type="button"
                        onClick={() => openVibe(vibe)}
                        aria-label={`${clipAuthor(vibe)}, Vibe`} title={`${clipAuthor(vibe)}, Vibe`}
                        className="relative aspect-[9/16] w-[150px] flex-none overflow-hidden rounded-[12px] bg-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:w-[180px] md:w-auto md:min-w-0"
                      >
                        {clipStill(vibe) ? (
                          <AuthedImage
                            src={clipStill(vibe)}
                            alt=""
                            className="size-full object-cover"
                            quiet
                          />
                        ) : null}
                        <span className="absolute inset-x-3 bottom-3 truncate text-left text-[13px] font-semibold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.7)]">
                          {clipAuthor(vibe)}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </main>

      {vibeAt !== null && vibes.length ? (
        <VibeViewer
          vibes={vibes}
          index={Math.min(vibeAt, vibes.length - 1)}
          onIndex={setVibeAt}
          onClose={() => setVibeAt(null)}
        />
      ) : null}
    </div>
  );
}

function ResultRow({ drop, onOpen }: { drop: Drop; onOpen: () => void }) {
  const length = clipLength(drop.asset?.duration_ms);
  const still = clipStill(drop);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-3 text-left sm:flex-row sm:gap-4"
    >
      <span className="relative aspect-video w-full flex-none overflow-hidden rounded-[10px] bg-solid sm:w-[260px]">
        {still ? (
          <AuthedImage src={still} alt="" className="size-full object-cover" />
        ) : null}
        {length ? (
          <span className="absolute bottom-1.5 right-1.5 rounded-[4px] bg-[color-mix(in_srgb,var(--solid)_80%,transparent)] px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">
            {length}
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-semibold leading-snug text-ink">
          {clipTitle(drop)}
        </span>
        <span className="mt-1 block truncate text-[13px] text-dim">
          {clipAuthor(drop)}
        </span>
        <span className="block truncate text-[13px] text-dim">{clipViews(drop)}</span>
      </span>
    </button>
  );
}

export default VideoSearchPage;