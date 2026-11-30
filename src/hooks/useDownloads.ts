import { useEffect, useState } from "react";
import {
  initDownloads,
  listDownloads,
  subscribeDownloads,
  type DownloadRow,
} from "@/features/audio/downloads";

export function useDownloads() {
  const [rows, setRows] = useState<DownloadRow[]>(listDownloads);

  useEffect(() => {
    let alive = true;
    const sync = () => {
      if (alive) setRows(listDownloads());
    };
    sync();
    void initDownloads().then(sync);
    const off = subscribeDownloads(sync);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return rows;
}