import { releaseExportFile } from "@/features/editor/exportFiles";
import { collabsService } from "@/services/collabs.service";
import { dropsService } from "@/services/drops.service";
import type { Drop, ID, UserCard } from "@/types/api";
import { uploadAsset } from "@/utils/upload";
import { dropIsVibe } from "@/features/drops/model";
import type { UploadReport } from "@/context/uploads";

export type UploadIdFor = (file: File) => string;

const SHRINK_SHARE = 45;
const CHECKING_AT = 95;

export function stableIds(): UploadIdFor {
  const seen = new Map<string, string>();
  return (file) => {
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    const held = seen.get(key);
    if (held) return held;
    const made =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    seen.set(key, made);
    return made;
  };
}

export interface PostShape {
  words: string;
  mentions: UserCard[];
  sensitive: boolean;
  forKids: boolean;
  showcase: string | null;
  crew: UserCard[];
}

async function invite(made: Drop, crew: UserCard[], report: UploadReport) {
  if (!crew.length) return;
  try {
    await collabsService.create({
      [dropIsVibe(made) ? "vibe" : "drop"]: made.id,
      users: crew.map((person) => person.id),
    });
  } catch {
    report({ line: "Up, but the invitations did not go through." });
  }
}

function shrinkLine(report: UploadReport) {
  return (percent: number | null) => {
    report({
      line:
        percent === null
          ? null
          : `Making the clip smaller... ${percent}% — keep this tab open`,
      progress:
        percent === null ? SHRINK_SHARE : Math.round(percent * SHRINK_SHARE),
    });
  };
}

function checkingLine(report: UploadReport) {
  return () => {
    report({ line: "The server is checking the clip...", progress: CHECKING_AT });
  };
}

function rewriteLine(report: UploadReport) {
  return (percent: number | null) => {
    report({
      line:
        percent === null
          ? "Posting it again..."
          : `The server refused that file — writing the clip again... ${percent}% — keep this tab open`,
      progress:
        percent === null ? SHRINK_SHARE : Math.round(percent * SHRINK_SHARE),
    });
  };
}

function uploadLine(report: UploadReport) {
  return (percent: number) => {
    report({
      progress: Math.round(
        SHRINK_SHARE + (percent / 100) * (CHECKING_AT - SHRINK_SHARE),
      ),
    });
  };
}

function shared(payload: Record<string, unknown>, shape: PostShape) {
  if (shape.mentions.length) {
    payload.mentions = shape.mentions.map((person) => person.id);
  }
  if (shape.sensitive) payload.sensitive = true;
  if (shape.forKids) payload.for_kids = true;
  if (shape.showcase) payload.showcase = shape.showcase;
  return payload;
}

function plainName(file: File, fallback: string) {
  const ending = file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? "";
  const stem = file.name
    .slice(0, file.name.length - ending.length)
    .replace(/[^a-zA-Z0-9 _-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  const name = `${stem || fallback}${ending || extensionFor(file.type)}`;
  return file.name === name ? file : new File([file], name, { type: file.type });
}

function extensionFor(type: string) {
  return type === "image/png" ? ".png" : type === "image/webp" ? ".webp" : ".jpg";
}

export function clipNote(file: File) {
  return `The clip: ${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB · ${
    file.type || "unknown type"
  }`;
}

export function runVideoPost(
  input: {
    clip: File;
    title: string;
    cover: File | null;
    place: string;
    shape: PostShape;
    idFor?: UploadIdFor;
  },
  report: UploadReport,
  signal: AbortSignal,
) {
  return (async () => {
    report({ line: null, progress: 0 });
    const [asset, coverAsset] = await Promise.all([
      uploadAsset(input.clip, {
        kind: "video",
        signal,
        uploadId: input.idFor?.(input.clip),
        onShrink: shrinkLine(report),
        onRewrite: rewriteLine(report),
        onChecking: checkingLine(report),
        onProgress: uploadLine(report),
      }),
      input.cover
        ? uploadAsset(plainName(input.cover, "clip-cover"), {
            kind: "image",
            signal,
            skipThumb: true,
            uploadId: input.idFor?.(input.cover),
          })
        : Promise.resolve(null),
    ]);
    const payload = shared(
      {
        asset: asset.id,
        title: input.title.trim(),
        door: "videos",
      },
      input.shape,
    );
    if (input.shape.words) payload.body = input.shape.words;
    if (coverAsset) payload.cover = coverAsset.id;
    if (input.place.trim()) payload.place = input.place.trim();
    report({ line: "Posting...", progress: 99 });
    const response = await dropsService.create("drops", payload);
    const made = response.drop!;
    await invite(made, input.shape.crew, report);
    await releaseExportFile(input.clip).catch(() => undefined);
    return made;
  })();
}

export function runVibePost(
  input: {
    clip: File;
    music: string;
    shape: PostShape;
    idFor?: UploadIdFor;
  },
  report: UploadReport,
  signal: AbortSignal,
) {
  return (async () => {
    report({ line: null, progress: 0 });
    const asset = await uploadAsset(input.clip, {
      kind: "video",
      signal,
      uploadId: input.idFor?.(input.clip),
      onShrink: shrinkLine(report),
      onRewrite: rewriteLine(report),
      onChecking: checkingLine(report),
      onProgress: uploadLine(report),
    });
    const payload = shared(
      { asset: asset.id, caption: input.shape.words },
      input.shape,
    );
    if (input.music.trim()) payload.music = input.music.trim();
    report({ line: "Posting...", progress: 99 });
    const response = await dropsService.create("drops/vibes", payload);
    const made = response.vibe!;
    await invite(made, input.shape.crew, report);
    await releaseExportFile(input.clip).catch(() => undefined);
    return made;
  })();
}

export function runDropPost(
  input: {
    pictures: File[];
    track: File | null;
    trackTitle: string;
    aspect: string;
    place: string;
    tag: string;
    shape: PostShape;
    idFor?: UploadIdFor;
  },
  report: UploadReport,
  signal: AbortSignal,
) {
  return (async () => {
    const uploads: ID[] = [];
    for (const [index, picture] of input.pictures.entries()) {
      report({
        line:
          input.pictures.length > 1
            ? `Uploading picture ${index + 1} of ${input.pictures.length}...`
            : "Uploading the picture...",
        progress: (index / Math.max(1, input.pictures.length)) * 100,
      });
      const asset = await uploadAsset(picture, {
        kind: "image",
        signal,
        uploadId: input.idFor?.(picture),
      });
      uploads.push(asset.id);
    }
    const payload = shared({ body: input.shape.words }, input.shape);
    if (uploads.length === 1) {
      payload.asset = uploads[0];
      payload.aspect = input.aspect;
    } else if (uploads.length > 1) {
      payload.assets = uploads;
      payload.aspect = input.aspect;
    }
    if (input.track) {
      report({ line: "Uploading the sound..." });
      payload.soundtrack = (
        await uploadAsset(input.track, {
          kind: "audio",
          signal,
          uploadId: input.idFor?.(input.track),
        })
      ).id;
      if (input.trackTitle.trim()) {
        payload.soundtrack_title = input.trackTitle.trim();
      }
      payload.soundtrack_start_ms = 0;
      payload.soundtrack_end_ms = null;
    }
    if (input.place.trim()) payload.place = input.place.trim();
    if (input.tag.trim()) payload.tag = input.tag.trim().toUpperCase();
    report({ line: "Posting...", progress: 99 });
    const response = await dropsService.create("drops", payload);
    const made = response.drop!;
    await invite(made, input.shape.crew, report);
    return made;
  })();
}
