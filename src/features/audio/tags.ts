export interface AudioTags {
  title?: string;
  artist?: string;
  album?: string;
  artwork?: File;
}

function syncsafe(bytes: Uint8Array, at: number) {
  return (
    ((bytes[at] & 0x7f) << 21) |
    ((bytes[at + 1] & 0x7f) << 14) |
    ((bytes[at + 2] & 0x7f) << 7) |
    (bytes[at + 3] & 0x7f)
  );
}

function uint32(bytes: Uint8Array, at: number) {
  return (
    (bytes[at] << 24) |
    (bytes[at + 1] << 16) |
    (bytes[at + 2] << 8) |
    bytes[at + 3]
  );
}

function text(bytes: Uint8Array): string | undefined {
  if (!bytes.length) return undefined;
  const encoding = bytes[0];
  const body = bytes.subarray(1);
  let decoded: string;
  if (encoding === 0) decoded = new TextDecoder("iso-8859-1").decode(body);
  else if (encoding === 1) decoded = new TextDecoder("utf-16").decode(body);
  else if (encoding === 2) decoded = new TextDecoder("utf-16be").decode(body);
  else decoded = new TextDecoder("utf-8").decode(body);
  const clean = decoded.replace(/\0+$/, "").trim();
  return clean || undefined;
}

function picture(frame: Uint8Array, v22: boolean): { mime: string; data: Uint8Array } | undefined {
  if (frame.length < 5) return undefined;
  const encoding = frame[0];
  let at = 1;
  let mime: string;
  if (v22) {
    const format = new TextDecoder("iso-8859-1")
      .decode(frame.subarray(at, at + 3))
      .toUpperCase();
    at += 3;
    mime = format === "PNG" ? "image/png" : "image/jpeg";
  } else {
    const end = frame.indexOf(0, at);
    if (end < 0) return undefined;
    mime = new TextDecoder("iso-8859-1").decode(frame.subarray(at, end)) || "image/jpeg";
    at = end + 1;
  }
  at += 1;
  if (encoding === 1 || encoding === 2) {
    while (at + 1 < frame.length && !(frame[at] === 0 && frame[at + 1] === 0)) at += 2;
    at += 2;
  } else {
    const end = frame.indexOf(0, at);
    at = end < 0 ? frame.length : end + 1;
  }
  if (at >= frame.length) return undefined;
  return { mime, data: frame.subarray(at) };
}

function artFile(mime: string, data: Uint8Array): File {
  const png = mime.includes("png");
  const bytes = new Uint8Array(data.length);
  bytes.set(data);
  return new File([bytes.buffer], png ? "cover.png" : "cover.jpg", {
    type: png ? "image/png" : "image/jpeg",
  });
}

async function id3(file: File, head: Uint8Array): Promise<AudioTags> {
  const version = head[3];
  const flags = head[5];
  const size = syncsafe(head, 6);
  const body = new Uint8Array(
    await file.slice(10, 10 + Math.min(size, 12 * 1024 * 1024)).arrayBuffer(),
  );
  let at = 0;
  if (flags & 0x40) {
    at = version === 4 ? syncsafe(body, 0) : uint32(body, 0) + 4;
  }
  const tags: AudioTags = {};
  const v22 = version === 2;
  const idLength = v22 ? 3 : 4;
  while (at + idLength + (v22 ? 3 : 6) <= body.length) {
    const id = String.fromCharCode(...body.subarray(at, at + idLength));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    let frameSize: number;
    let headerSize: number;
    if (v22) {
      frameSize = (body[at + 3] << 16) | (body[at + 4] << 8) | body[at + 5];
      headerSize = 6;
    } else if (version === 4) {
      frameSize = syncsafe(body, at + 4);
      headerSize = 10;
    } else {
      frameSize = uint32(body, at + 4);
      headerSize = 10;
    }
    if (frameSize <= 0 || at + headerSize + frameSize > body.length) break;
    const frame = body.subarray(at + headerSize, at + headerSize + frameSize);
    if (id === "TIT2" || id === "TT2") tags.title ??= text(frame);
    else if (id === "TPE1" || id === "TP1") tags.artist ??= text(frame);
    else if (id === "TALB" || id === "TAL") tags.album ??= text(frame);
    else if (id === "APIC" || id === "PIC") {
      const found = picture(frame, v22);
      if (found && !tags.artwork) tags.artwork = artFile(found.mime, found.data);
    }
    at += headerSize + frameSize;
  }
  return tags;
}

interface Box {
  type: string;
  body: number;
  end: number;
}

function boxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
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
      if (size > 16 * 1024 * 1024) return null;
      return new Uint8Array(await file.slice(at, at + size).arrayBuffer());
    }
    at += size;
  }
  return null;
}

function mp4(moov: Uint8Array): AudioTags {
  const top = boxes(moov, 0, moov.length);
  const root = top.find((one) => one.type === "moov");
  if (!root) return {};
  const udta = boxes(moov, root.body, root.end).find((one) => one.type === "udta");
  if (!udta) return {};
  const meta = boxes(moov, udta.body, udta.end).find((one) => one.type === "meta");
  if (!meta) return {};
  const ilst = boxes(moov, meta.body + 4, meta.end).find((one) => one.type === "ilst");
  if (!ilst) return {};
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  const tags: AudioTags = {};
  const read = (item: Box) => {
    const data = boxes(moov, item.body, item.end).find((one) => one.type === "data");
    if (!data) return null;
    return {
      kind: view.getUint32(data.body) & 0xffffff,
      bytes: moov.subarray(data.body + 8, data.end),
    };
  };
  for (const item of boxes(moov, ilst.body, ilst.end)) {
    const found = read(item);
    if (!found) continue;
    const value = new TextDecoder().decode(found.bytes).replace(/\0+$/, "").trim();
    if (item.type === "©nam" && found.kind === 1 && value) tags.title ??= value;
    else if (item.type === "©ART" && found.kind === 1 && value) tags.artist ??= value;
    else if (item.type === "©alb" && found.kind === 1 && value) tags.album ??= value;
    else if (item.type === "covr" && !tags.artwork) {
      const mime = found.kind === 14 ? "image/png" : "image/jpeg";
      tags.artwork = artFile(mime, found.bytes);
    }
  }
  return tags;
}

export async function readAudioTags(file: File): Promise<AudioTags> {
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head.length >= 10 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
      return await id3(file, head);
    }
    const moov = await findMoov(file);
    return moov ? mp4(moov) : {};
  } catch {
    return {};
  }
}