import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { Film, Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

const PILL =
  "mt-1.5 inline-flex h-9 cursor-pointer items-center justify-center rounded-full bg-accent px-4 text-[12.5px] font-semibold text-on-accent transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[.98] focus-within:ring-2 focus-within:ring-accent/40";

export function ClipDropZone({
  onPick,
  busy,
  refusal,
}: {
  onPick: (file: File | null) => void;
  busy?: boolean;
  refusal?: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (file: File | null) => {
    onPick(file && file.type.startsWith("video/") ? file : null);
  };

  const openPicker = () => {
    if (busy) return;
    input.current?.click();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (busy) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setOver(true);
  };

  const onDragLeave = () => {
    setOver(false);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    setOver(false);
    if (busy) return;
    event.preventDefault();
    take(event.dataTransfer.files[0] ?? null);
  };

  return (
    <div
      role="button"
      tabIndex={busy ? -1 : 0}
      aria-disabled={busy || undefined}
      aria-label={tr("Add a clip")}
      onClick={openPicker}
      onKeyDown={onKeyDown}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "mx-auto flex min-h-[260px] w-full max-w-[520px] flex-col items-center justify-center gap-2.5 rounded-[22px] border border-dashed border-line bg-[color-mix(in_srgb,var(--ink)_2%,var(--card))] px-8 py-12 text-center outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/40",
        !busy &&
          "cursor-pointer hover:border-[color-mix(in_srgb,var(--accent)_40%,var(--line))] hover:bg-ink-6",
        over && !busy &&
          "border-solid border-accent bg-[color-mix(in_srgb,var(--accent)_6%,transparent)]",
        busy && "cursor-default opacity-70",
      )}
    >
      <span className="flex size-[52px] items-center justify-center rounded-[15px] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
        {busy ? (
          <Loader2 className="size-[26px] animate-spin" aria-hidden />
        ) : (
          <Film className="size-[26px]" aria-hidden />
        )}
      </span>
      <span className="mt-0.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">{tr("Drop a clip here")}</span>
      <span className="max-w-[300px] text-[12px] leading-[1.5] text-dim">
        {tr("or choose one from this device — MP4, MOV or WebM, up to 600 MB")}
      </span>
      <label
        onClick={(event) => event.stopPropagation()}
        className={cn(PILL, busy && "pointer-events-none opacity-60")}
      >
        {tr("Choose a clip")}
        <input
          ref={input}
          type="file"
          accept="video/*"
          disabled={busy}
          className="sr-only"
          onChange={(event) => {
            take(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
      </label>
      {refusal ? (
        <span className="text-[11.5px] text-[var(--bad)]">{refusal}</span>
      ) : null}
    </div>
  );
}
