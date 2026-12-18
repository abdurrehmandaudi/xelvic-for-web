import { StreamTarget, type StreamTargetChunk } from "mediabunny";
import { acquireExportLease, cleanupOrphanExports, removeExportEntry } from "./exportLeases";

/**
 * A temporary file-backed muxer destination. After `Output.finalize()` call
 * `file()` to retrieve a snapshot. Keep it until publishing/validation has
 * finished, then `dispose()` to free browser storage. Dispose cancelled and
 * failed exports too. Call `Output.cancel()` before dispose once started.
 */
export interface FileExportTarget {
  target: StreamTarget;
  file: () => Promise<File>;
  dispose: () => Promise<void>;
}

/** OPFS writes are streamed in bounded chunks; this does not bound encoder or decoder memory. */
export async function createFileExportTarget(): Promise<FileExportTarget> {
  if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) {
    throw new Error("This browser does not support temporary file-backed export storage.");
  }
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") {
    throw new Error("This browser cannot create safe temporary export files.");
  }
  const directory = await navigator.storage.getDirectory();
  await cleanupOrphanExports(directory);
  const name = `xelvic-export-${crypto.randomUUID()}.tmp`;
  const releaseLease = await acquireExportLease(name);
  let handle: FileSystemFileHandle;
  try { handle = await directory.getFileHandle(name, { create: true }); }
  catch (error) { releaseLease(); throw error; }
  let fileStream: FileSystemWritableFileStream;
  try {
    fileStream = await handle.createWritable();
  } catch (error) {
    await removeExportEntry(directory, name).catch(() => undefined);
    releaseLease();
    throw error;
  }
  let state: "open" | "closed" | "errored" | "disposed" = "open";
  let closePromise: Promise<void> | undefined;
  const close = () => {
    if (!closePromise) {
      closePromise = fileStream.close().then(() => { state = "closed"; }, error => { state = "errored"; throw error; });
    }
    return closePromise;
  };
  const writable = new WritableStream<StreamTargetChunk>({
    async write(chunk) {
      if (state !== "open") throw new Error("Export destination is closed.");
      try { await fileStream.write({ type: "write", position: chunk.position, data: chunk.data }); }
      catch (error) { state = "errored"; throw error; }
    },
    close,
    async abort(reason) {
      state = "errored";
      await fileStream.abort(reason);
    },
  }, { highWaterMark: 1 });
  let target: StreamTarget;
  try {
    // StreamTarget construction can fail before the caller receives a target
    // (for example when a browser rejects the stream strategy). At this point
    // the OPFS file and cross-tab lease already exist, so unwind both here;
    // the outer export finally block cannot see this partially-created target.
    target = new StreamTarget(writable, { chunked: true, chunkSize: 1024 * 1024 });
  } catch (error) {
    await fileStream.abort(error).catch(() => undefined);
    await removeExportEntry(directory, name).catch(() => undefined);
    releaseLease();
    throw error;
  }
  let disposal: Promise<void> | undefined;
  return {
    target,
    async file() {
      if (state !== "closed") throw new Error("Export has not finished successfully.");
      const file = await handle.getFile();
      if (!file.size) throw new Error("The export was empty.");
      return file;
    },
    dispose() {
      if (disposal) return disposal;
      disposal = (async () => {
        // A locked stream belongs to MediaBunny: closing it concurrently would
        // race outstanding writes. The caller must first finalize/cancel Output.
        if (state === "open" && writable.locked) throw new Error("Cancel or finalize the export before removing its temporary file.");
        let removeError: unknown;
        try {
          if (state === "open") await writable.abort("Export discarded.");
        } catch (error) {
          removeError = error;
        } finally {
          try { await removeExportEntry(directory, name); }
          catch (error) { removeError ??= error; }
          // Never retain a Web Lock after disposal has been attempted. If
          // OPFS removal failed, the next export's orphan sweep can retry it.
          releaseLease();
        }
        if (removeError) throw removeError;
        state = "disposed";
      })();
      void disposal.catch(() => { disposal = undefined; });
      return disposal;
    },
  };
}
