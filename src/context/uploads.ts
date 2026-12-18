import { createContext } from "react";
import type { Drop } from "@/types/api";

export type UploadKind = "video" | "vibe" | "drop";

export interface UploadJob {
  id: string;
  kind: UploadKind;
  title: string;
  words: string;
  note: string | null;
  thumbUrl: string | null;
  line: string | null;
  progress: number | null;
  failed: boolean;
  trouble: string | null;
  retryable: boolean;
}

export interface UploadReport {
  (patch: {
    line?: string | null;
    progress?: number | null;
    thumbUrl?: string | null;
  }): void;
}

export interface UploadDraft {
  kind: UploadKind;
  title: string;
  words: string;
  note?: string | null;
  thumb: File | null;
  /** Release any temporary export lease when the user discards this job. */
  dispose?: () => Promise<void> | void;
  run: (
    report: UploadReport,
    signal: AbortSignal,
  ) => Promise<Drop | null | undefined>;
}

export function applyReport(
  job: UploadJob,
  next: { line?: string | null; progress?: number | null; thumbUrl?: string | null },
): UploadJob {
  const answer: Partial<UploadJob> = {};
  if ("progress" in next) {
    answer.progress =
      typeof next.progress === "number" && Number.isFinite(next.progress)
        ? next.progress
        : null;
  }
  if ("line" in next) answer.line = next.line ?? null;
  else if ("progress" in next) answer.line = null;
  if ("thumbUrl" in next) answer.thumbUrl = next.thumbUrl ?? null;
  return { ...job, ...answer };
}

export interface UploadsValue {
  jobs: UploadJob[];
  start: (draft: UploadDraft) => string;
  retry: (id: string) => void;
  dismiss: (id: string) => void;
}

export const UploadsContext = createContext<UploadsValue | null>(null);
