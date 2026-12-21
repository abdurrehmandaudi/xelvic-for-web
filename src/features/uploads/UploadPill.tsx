import { useState } from "react";
import { ChevronRight, Clapperboard, FileAudio, Music2, X } from "lucide-react";
import { Modal } from "@/components/overlays/Modal";
import { useUploads } from "@/hooks/useUploads";
import type { UploadJob } from "@/context/uploads";
import { tr } from "@/i18n/live";

const KINDS = {
  video: { label: "Flick", icon: Clapperboard },
  vibe: { label: "Vibe", icon: Clapperboard },
  drop: { label: "Drop", icon: Music2 },
  sound: { label: "Sound", icon: FileAudio },
} as const;

function word(job: UploadJob) {
  return job.kind === "vibe" ? "Vibe" : job.kind === "video" ? "Flick" : "drop";
}

export function UploadPill() {
  const { jobs, retry, dismiss } = useUploads();
  const [told, setTold] = useState<string | null>(null);
  if (!jobs.length) return null;
  const open = told ? (jobs.find((job) => job.id === told) ?? null) : null;

  return (
    <>
      <div className="pointer-events-none fixed bottom-3 start-3 z-[70] flex w-[min(92vw,344px)] flex-col gap-2">
        {jobs.map((job) => {
          const Icon = KINDS[job.kind].icon;
          const percent = Number.isFinite(job.progress ?? NaN)
            ? Math.min(100, Math.max(0, job.progress as number))
            : null;
          return (
            <div
              key={job.id}
              role="status"
              className="pointer-events-auto flex items-center gap-2.5 rounded-[14px] border border-line bg-card/95 p-2 shadow-[0_10px_28px_rgb(0_0_0/0.16)] backdrop-blur"
            >
              {job.failed ? (
                <button
                  type="button"
                  onClick={() => setTold(job.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <Frame job={job} Icon={Icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-ink">
                      {tr("Could not post it")}
                    </span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-[var(--bad)]">
                      {job.trouble ?? "The server could not be reached."}
                    </span>
                  </span>
                  <ChevronRight className="size-4 flex-none text-dim" aria-hidden />
                </button>
              ) : (
                <>
                  <Frame job={job} Icon={Icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-ink">
                      {job.title.trim() || `Your ${word(job)}`}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <span className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                        <span
                          className="block h-full rounded-full bg-accent transition-[width] duration-200"
                          style={{
                            width: `${percent ?? 35}%`,
                          }}
                        />
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-dim">
                        {job.line ?? (percent === null ? "Posting..." : `${Math.round(percent)}%`)}
                      </span>
                    </span>
                  </span>
                </>
              )}
              {job.failed ? null : (
                <button
                  type="button"
                  onClick={() => dismiss(job.id)}
                  aria-label={`Stop the ${word(job)}`}
                  title={`Stop the ${word(job)}`}
                  className="inline-flex size-8 flex-none items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={Boolean(open)}
        onClose={() => setTold(null)}
        title={tr("It did not go up")}
        size="sm"
      >
        {open ? (
          <div className="space-y-3 px-3 pb-3">
            <p className="text-[13px] leading-[1.5] text-ink">
              {open.trouble ?? "The server could not be reached."}
            </p>
            {open.note ? (
              <p className="text-[11.5px] leading-[1.45] text-dim">{open.note}</p>
            ) : null}
            {open.words.trim() ? (
              <div className="rounded-[10px] border border-line bg-[color-mix(in_srgb,var(--ink)_3%,transparent)] px-3 py-2">
                <p className="text-[10.5px] font-semibold text-dim">
                  {tr("What you wrote")}
                </p>
                <p className="mt-1 line-clamp-4 text-[12.5px] leading-[1.45] text-ink">
                  {open.words}
                </p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {open.retryable ? (
                <button
                  type="button"
                  onClick={() => {
                    retry(open.id);
                    setTold(null);
                  }}
                  className="inline-flex min-h-9 items-center rounded-full bg-accent px-4 text-[12.5px] font-semibold text-on-accent"
                >
                  {tr("Try again")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  dismiss(open.id);
                  setTold(null);
                }}
                className="inline-flex min-h-9 items-center rounded-full border border-line px-4 text-[12.5px] font-semibold text-dim transition-colors duration-150 hover:text-ink"
              >
                {open.retryable ? "Let it go" : "Close"}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function Frame({
  job,
  Icon,
}: {
  job: UploadJob;
  Icon: (typeof KINDS)[keyof typeof KINDS]["icon"];
}) {
  return (
    <span className="flex size-9 flex-none items-center justify-center overflow-hidden rounded-[8px] bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-dim">
      {job.thumbUrl ? (
        <img src={job.thumbUrl} alt="" className="size-full object-cover" />
      ) : (
        <Icon className="size-4" aria-hidden />
      )}
    </span>
  );
}
