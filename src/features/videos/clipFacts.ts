export interface ClipFacts {
  seconds: number;
  width: number;
  height: number;
  title: string;
  description: string;
}

interface Box {
  type: string;
  body: number;
  end: number;
}

interface MovieTags {
  title?: string;
  description?: string;
}

interface VideoSize {
  seconds: number;
  width: number;
  height: number;
}

const TITLE_LIMIT = 140;
const MEDIA_TIMEOUT_MS = 8000;
const MAX_MOOV_BYTES = 16 * 1024 * 1024;

export function tidyName(name: string): string {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return stem
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITLE_LIMIT)
    .trim();
}

function boxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(
      bytes[at + 4],
      bytes[at + 5],
      bytes[at + 6],
      bytes[at + 7],
    );
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > end) break;
      size = view.getUint32(at + 8) * 2 ** 32 + view.getUint32(at + 12);
      body = at + 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < 8 || at + size > end) break;
    out.push({ type, body, end: at + size });
    at += size;
  }
  return out;
}

async function findMoov(file: File): Promise<Uint8Array | null> {
  let at = 0;
  while (at + 8 <= file.size) {
    const head = new Uint8Array(await file.slice(at, at + 16).arrayBuffer());
    if (head.length < 8) return null;
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let size = view.getUint32(0);
    let body = 8;
    const type = String.fromCharCode(head[4], head[5], head[6], head[7]);
    if (size === 1) {
      if (head.length < 16) return null;
      size = view.getUint32(8) * 2 ** 32 + view.getUint32(12);
      body = 16;
    } else if (size === 0) {
      size = file.size - at;
    }
    if (size < body) return null;
    if (type === "moov") {
      if (size > MAX_MOOV_BYTES) return null;
      return new Uint8Array(await file.slice(at, at + size).arrayBuffer());
    }
    at += size;
  }
  return null;
}

function movieTags(moov: Uint8Array): MovieTags {
  const root = boxes(moov, 0, moov.length).find((one) => one.type === "moov");
  if (!root) return {};
  const udta = boxes(moov, root.body, root.end).find((one) => one.type === "udta");
  if (!udta) return {};
  const meta = boxes(moov, udta.body, udta.end).find((one) => one.type === "meta");
  if (!meta) return {};
  const ilst = boxes(moov, meta.body + 4, meta.end).find((one) => one.type === "ilst");
  if (!ilst) return {};
  const value = (item: Box): string => {
    const data = boxes(moov, item.body, item.end).find((one) => one.type === "data");
    if (!data || data.body + 8 > data.end) return "";
    return new TextDecoder("utf-8")
      .decode(moov.subarray(data.body + 8, data.end))
      .replace(/\0+$/, "")
      .trim();
  };
  const tags: MovieTags = {};
  for (const item of boxes(moov, ilst.body, ilst.end)) {
    if (item.type === "©nam") {
      const found = value(item);
      if (found) tags.title ??= found;
    } else if (item.type === "©des" || item.type === "desc" || item.type === "©cmt") {
      const found = value(item);
      if (found) tags.description ??= found;
    }
  }
  return tags;
}

async function readMovieTags(file: File): Promise<MovieTags> {
  try {
    const moov = await findMoov(file);
    return moov ? movieTags(moov) : {};
  } catch {
    return {};
  }
}

function probeMedia(file: File): Promise<VideoSize> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || !/^video\//i.test(file.type)) {
      resolve({ seconds: 0, width: 0, height: 0 });
      return;
    }
    let url = "";
    let settled = false;
    const video = document.createElement("video");
    const finish = (size: VideoSize) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
      resolve(size);
    };
    const timer = setTimeout(() => finish({ seconds: 0, width: 0, height: 0 }), MEDIA_TIMEOUT_MS);
    try {
      url = URL.createObjectURL(file);
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () =>
        finish({
          seconds: Number.isFinite(video.duration) ? video.duration : 0,
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
        });
      video.onerror = () => finish({ seconds: 0, width: 0, height: 0 });
      video.src = url;
    } catch {
      finish({ seconds: 0, width: 0, height: 0 });
    }
  });
}

export async function readClipFacts(file: File): Promise<ClipFacts> {
  const facts: ClipFacts = {
    seconds: 0,
    width: 0,
    height: 0,
    title: tidyName(file.name),
    description: "",
  };
  const tags = await readMovieTags(file);
  if (tags.title) facts.title = tags.title;
  if (tags.description) facts.description = tags.description;
  const size = await probeMedia(file);
  facts.seconds = size.seconds;
  facts.width = size.width;
  facts.height = size.height;
  return facts;
}
