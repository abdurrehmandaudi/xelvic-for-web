import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, ListX } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { PageHeader } from "@/components/layout/Page";
import { Blank } from "@/components/ui/Blank";
import { Spinner } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";
import { videosService } from "@/services/videos.service";
import { useMiniVideo } from "@/hooks/useMiniVideo";
import { useToast } from "@/hooks/useToast";
import { clipLength, clipStill, clipTitle } from "@/features/videos/model";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

export function WatchLaterPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const mini = useMiniVideo();
  const { toast } = useToast();
  const [removing, setRemoving] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["videos", "later"],
    queryFn: () => videosService.later(),
    staleTime: 15_000,
  });

  const rows = useMemo(
    () =>
      (queue.data?.items ?? []).flatMap((item) =>
        item.kind === "drop" && item.drop ? [item.drop] : [],
      ),
    [queue.data],
  );

  async function remove(drop: Drop) {
    setRemoving(String(drop.id));
    try {
      await videosService.setLater({ kind: "drop", id: drop.id, on: false });
      await queryClient.invalidateQueries({ queryKey: ["videos", "later"] });
    } catch (error) {
      toast({
        title: tr("Could not take that off"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setRemoving(null);
    }
  }

  function open(drop: Drop) {
    if (mini.drop && String(mini.drop.id) !== String(drop.id)) mini.stop();
    navigate(`/app/videos/w/${encodeURIComponent(String(drop.id))}`, {
      state: { drop, more: rows },
    });
  }

  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] text-ink md:pb-16">
      <PageHeader title={tr("Watch later")} back />

      <main className="mx-auto w-full max-w-[680px]">
        {queue.isLoading ? (
          <div className="flex justify-center py-20">
            <Spinner />
          </div>
        ) : queue.isError ? (
          <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
        ) : !rows.length ? (
          <Blank
            icon={<Clock className="size-[46px]" />}
            title={tr("Nothing in Watch later yet")}
            line="Clips you put here wait for you."
          />
        ) : (
          <>
            {rows.map((drop) => {
              const length = clipLength(drop.asset?.duration_ms);
              const poster = clipStill(drop);
              return (
                <div
                  key={String(drop.id)}
                  className="flex items-start gap-2.5 py-2 pl-3 pr-1"
                >
                  <button
                    type="button"
                    onClick={() => open(drop)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="relative block h-[70px] w-[124px] shrink-0 overflow-hidden rounded-[10px] bg-solid">
                      {poster ? (
                        <AuthedImage src={poster} alt="" className="size-full object-cover" quiet />
                      ) : null}
                      {length ? (
                        <span className="absolute bottom-[5px] right-[5px] rounded-[4px] bg-black/72 px-1 py-px text-[11px] font-bold text-white">
                          {length}
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-[14.5px] font-bold leading-[1.2]">
                        {clipTitle(drop)}
                      </span>
                      <span className="mt-1 block truncate text-[12.5px] text-dim">
                        {drop.mine ? "You" : drop.author.name || drop.author.username}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(drop)}
                    disabled={removing === String(drop.id)}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-accent transition hover:bg-ink-6 disabled:opacity-50"
                    aria-label={`Take ${clipTitle(drop)} off Watch later`} title={`Take ${clipTitle(drop)} off Watch later`}
                  >
                    <ListX className="size-5" aria-hidden />
                  </button>
                </div>
              );
            })}
            {queue.data?.more ? (
              <p className="px-5 pb-1 pt-4 text-center text-[12.5px] leading-[1.4] text-dim">
                {tr("Only the newest clips in Watch later are shown.")}
              </p>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

export default WatchLaterPage;