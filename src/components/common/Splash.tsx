import { BrandMark } from "@/components/icons/Brand";
import { tr } from "@/i18n/live";

export function Splash({ label = "Opening Xelvic" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-page text-center">
      <BrandMark size={52} />
      <div>
        <p className="text-sm font-extrabold tracking-tight">{tr("Xelvic")}</p>
        <p className="mt-1 text-xs text-dim">{label}</p>
      </div>
      <span className="mt-2 size-5 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--accent)]" aria-label={tr("Loading")}  />
    </div>
  );
}
