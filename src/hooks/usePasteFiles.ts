import { useEffect, useEffectEvent } from "react";

function pastedFiles(data: DataTransfer | null) {
  if (!data) return [];
  const files: File[] = [];
  for (const file of Array.from(data.files ?? [])) files.push(file);
  if (!files.length) {
    for (const item of Array.from(data.items ?? [])) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  return files;
}

export function usePasteFiles({
  enabled,
  onFiles,
}: {
  enabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const landed = useEffectEvent(onFiles);

  useEffect(() => {
    if (!enabled) return;
    const onPaste = (event: ClipboardEvent) => {
      const files = pastedFiles(event.clipboardData);
      if (!files.length) return;
      const target = event.target as HTMLElement | null;
      const writing =
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "INPUT" ||
        target?.isContentEditable;
      if (writing && files.every((file) => !file.type.startsWith("image/"))) {
        return;
      }
      event.preventDefault();
      landed(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}