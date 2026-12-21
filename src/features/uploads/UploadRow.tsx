import { Clapperboard } from "lucide-react";
import { useUploads } from "@/hooks/useUploads";
import type { UploadJob } from "@/context/uploads";
import { tr } from "@/i18n/live";

export function UploadCards() {
  const { jobs, retry } = useUploads();
  const videos = jobs.filter((job) => job.kind === "video");
  return (
    <>
      {videos.map((job) => (
        <Card key={job.id} job={job} onRetry={() => retry(job.id)} />
      ))}
    </>
  );
}

function Card({ job, onRetry }: { job: UploadJob; onRetry: () => void }) {
  const done = Number.isFinite(job.progress ?? NaN)
    ? Math.min(100, Math.max(0, job.progress as number))
    : null;
  const line = job.failed
    ? "Could not post it"
    : job.line ?? (done === null ? "Posting..." : `Uploading... ${done}%`);

  return (
    <article aria-busy={!job.failed} aria-label={job.title || "Uploading a video"}>
      <div className="relative aspect-video overflow-hidden rounded-[12px] bg-solid">
        {job.thumbUrl ? (
          <img src={job.thumbUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-white/30">
            <Clapperboard className="size-9" aria-hidden />
          </span>
        )}
        <span className="absolute inset-0 bg-[rgb(8_8_12_/_0.42)]" />
        {job.failed ? (
          <span className="absolute inset-0 flex items-center justify-center">
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full bg-white/92 px-4 py-1.5 text-[12.5px] font-bold text-[var(--solid)] transition-transform duration-150 hover:scale-[1.03]"
            >
              {tr("Retry")}
            </button>
          </span>
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <span
              className="relative flex size-[34px] items-center justify-center"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={done ?? undefined}
            >
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="rgb(255 255 255 / 0.3)"
                  strokeWidth="3"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={`${((done === null ? 0.32 : done / 100) * 94.2).toFixed(1)} 94.2`}
                  className={done === null ? "animate-pulse" : undefined}
                />
              </svg>
            </span>
            <span className="text-[12px] font-bold text-white">
              {done === null ? "Posting..." : `${done}%`}
            </span>
          </span>
        )}
      </div>
      <div className="mt-3 min-w-0">
        <p className="line-clamp-2 text-[15px] font-semibold leading-[18px] text-ink">
          {job.title.trim() || "Your video"}
        </p>
        <p className="truncate text-[13px] text-dim">
          {job.failed ? "Could not post it" : line}
        </p>
        {job.failed ? (
          <p className="truncate text-[11.5px] text-[var(--bad)]">
            {job.trouble ?? "It did not go up"}
          </p>
        ) : null}
      </div>
    </article>
  );
}