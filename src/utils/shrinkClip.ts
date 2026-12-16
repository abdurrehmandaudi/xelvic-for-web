export const CLIP_COMPRESS_BYTES = 48 * 1024 * 1024;

const BUDGET_BYTES = 28 * 1024 * 1024;
const AUDIO_BPS = 128_000;
const FLOOR_BPS = 500_000;
const CEILING_BPS = 12_000_000;

export interface ClipProfile {
  bitrate: number;
  width: number;
  height: number;
}

export function clipProfile(
  seconds: number,
  width: number,
  height: number,
): ClipProfile {
  const length = seconds > 0 ? seconds : 1;
  const wanted = Math.round((BUDGET_BYTES * 8) / length);
  const bitrate = Math.min(CEILING_BPS, Math.max(FLOOR_BPS, wanted));
  const long = Math.max(width || 1920, height || 1080);
  const cap =
    bitrate >= 6_000_000 ? 1920 : bitrate >= 2_500_000 ? 1280 : 854;
  const scale = long > cap ? cap / long : 1;
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  return {
    bitrate,
    width: even((width || 1920) * scale),
    height: even((height || 1080) * scale),
  };
}

export function recorderMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const one of [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ]) {
    try {
      if (MediaRecorder.isTypeSupported(one)) return one;
    } catch {
      return null;
    }
  }
  return null;
}

function rewriteName(name: string, type: string) {
  const bare = name.replace(/\.[^.]+$/, "") || "clip";
  return `${bare}-small.${type.includes("mp4") ? "mp4" : "webm"}`;
}

export interface ClipHeader {
  mime: string;
  codec: string;
}

export async function readClipHeader(file: File): Promise<ClipHeader | null> {
  let timer = 0;
  try {
    const answer = await Promise.race([
      (async () => {
        const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
        const input = new Input({
          source: new BlobSource(file),
          formats: ALL_FORMATS,
        });
        const [mime, track] = await Promise.all([
          input.getMimeType(),
          input.getPrimaryVideoTrack(),
        ]);
        const codec = track ? String((await track.getCodec()) ?? "") : "";
        return { mime: mime ?? "", codec };
      })(),
      new Promise<null>((resolve) => {
        timer = window.setTimeout(() => resolve(null), 4000);
      }),
    ]);
    return answer;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

const BROWSER_CODECS = /^(avc|h26|vp0?[89]|av01)/i;

export function browserCanDecode(header: ClipHeader | null) {
  if (!header || !header.codec) return null;
  return BROWSER_CODECS.test(header.codec);
}

export async function convertClip(
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<File | null> {
  try {
    const {
      ALL_FORMATS,
      BlobSource,
      BufferTarget,
      Conversion,
      Input,
      Mp4OutputFormat,
      Output,
    } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const seconds = await input.computeDuration();
    if (!Number.isFinite(seconds) || seconds <= 0) return null;
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const profile = clipProfile(
      seconds,
      track.displayWidth || 1920,
      track.displayHeight || 1080,
    );
    const output = new Output({
      format: new Mp4OutputFormat(),
      target: new BufferTarget(),
    });
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        width: profile.width,
        height: profile.height,
        fit: "contain",
        bitrate: profile.bitrate,
        hardwareAcceleration: "prefer-hardware",
      },
      audio: { bitrate: AUDIO_BPS },
    });
    if (!conversion.isValid) return null;
    conversion.onProgress = (progress) => {
      options.onProgress?.(Math.min(99, Math.round(progress * 100)));
    };
    if (options.signal?.aborted) return null;
    await conversion.execute();
    const bytes = output.target.buffer;
    if (!bytes || !bytes.byteLength) return null;
    options.onProgress?.(100);
    return new File([bytes], rewriteName(file.name, "video/mp4"), {
      type: "video/mp4",
    });
  } catch {
    return null;
  }
}

const FFMPEG_FILE_CEILING = 400 * 1024 * 1024;

function probeClip(file: File) {
  return new Promise<{ seconds: number; width: number; height: number }>((resolve) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement("video");
    let settled = false;
    const done = (facts: { seconds: number; width: number; height: number }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(facts);
    };
    const timer = window.setTimeout(() => done({ seconds: 0, width: 0, height: 0 }), 12_000);
    element.preload = "metadata";
    element.muted = true;
    element.onloadedmetadata = () =>
      done({
        seconds: Number.isFinite(element.duration) ? element.duration : 0,
        width: element.videoWidth,
        height: element.videoHeight,
      });
    element.onerror = () => done({ seconds: 0, width: 0, height: 0 });
    element.src = url;
  });
}

export async function ffmpegClip(
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<File | null> {
  if (file.size > FFMPEG_FILE_CEILING) return null;
  try {
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const [coreURL, wasmURL] = await Promise.all([
      import("@ffmpeg/core?url").then((one) => one.default),
      import("@ffmpeg/core/wasm?url").then((one) => one.default),
    ]);
    const facts = await probeClip(file);
    const profile = clipProfile(
      facts.seconds,
      facts.width || 1920,
      facts.height || 1080,
    );
    const ffmpeg = new FFmpeg();
    ffmpeg.on("progress", ({ progress }) => {
      if (!Number.isFinite(progress)) return;
      options.onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
    });
    await ffmpeg.load({ coreURL, wasmURL });
    if (options.signal?.aborted) return null;
    const ending = file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? ".mp4";
    const source = `in${ending}`;
    await ffmpeg.writeFile(
      source,
      new Uint8Array(await file.arrayBuffer()),
    );
    await ffmpeg.exec([
      "-i",
      source,
      "-vf",
      `scale=${profile.width}:${profile.height}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-b:v",
      `${Math.round(profile.bitrate / 1000)}k`,
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      "out.mp4",
    ]);
    const answer = await ffmpeg.readFile("out.mp4");
    const raw =
      typeof answer === "string" ? new TextEncoder().encode(answer) : answer;
    if (!raw.byteLength) return null;
    const bytes = new Uint8Array(raw);
    options.onProgress?.(100);
    return new File([bytes.buffer], rewriteName(file.name, "video/mp4"), {
      type: "video/mp4",
    });
  } catch {
    return null;
  }
}

const ROAD_NAMES: [string, (file: File, options: { onProgress?: (percent: number) => void; signal?: AbortSignal }) => Promise<File | null>][] = [
  ["codecs (WebCodecs)", convertClip],
  ["ffmpeg (wasm)", ffmpegClip],
  ["recorder (MediaRecorder)", recordClip],
];

export async function shrinkClip(
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {},
): Promise<File | null> {
  const header = await readClipHeader(file);
  const decodable = browserCanDecode(header);
  const roads =
    decodable === false
      ? [ROAD_NAMES[1], ROAD_NAMES[0], ROAD_NAMES[2]]
      : ROAD_NAMES;
  for (const [, road] of roads) {
    const made = await road(file, options);
    if (made) return made;
  }
  return null;
}

export async function recordClip(
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<File | null> {
  const type = recorderMime();
  if (!type || typeof document === "undefined") return null;
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  try {
    const ready = await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), 12_000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
    });
    const seconds = video.duration;
    if (!ready || !Number.isFinite(seconds) || seconds <= 0) return null;

    const profile = clipProfile(seconds, video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = profile.width;
    canvas.height = profile.height;
    const context = canvas.getContext("2d");
    if (!context) return null;

    const stream = canvas.captureStream(30);
    const audio = new AudioContext();
    const mixed = audio.createMediaStreamDestination();
    let element: MediaElementAudioSourceNode | null = null;
    try {
      element = audio.createMediaElementSource(video);
      element.connect(mixed);
    } catch {
      element = null;
    }
    for (const track of mixed.stream.getAudioTracks()) stream.addTrack(track);

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: profile.bitrate,
      audioBitsPerSecond: AUDIO_BPS,
    });
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const finished = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    let frame = 0;
    const paint = () => {
      if (video.readyState >= 2) {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      options.onProgress?.(
        Math.min(99, Math.round((video.currentTime / seconds) * 100)),
      );
      if (!video.ended && !options.signal?.aborted) {
        frame = requestAnimationFrame(paint);
      }
    };

    await audio.resume().catch(() => undefined);
    recorder.start(500);
    play: {
      try {
        await video.play();
      } catch {
        recorder.stop();
        break play;
      }
      frame = requestAnimationFrame(paint);
      await new Promise<void>((resolve) => {
        const stop = () => resolve();
        video.onended = stop;
        options.signal?.addEventListener("abort", stop, { once: true });
      });
    }
    cancelAnimationFrame(frame);
    if (recorder.state !== "inactive") recorder.stop();
    await finished;
    stream.getTracks().forEach((track) => track.stop());
    audio.close().catch(() => undefined);

    const blob = new Blob(chunks, { type });
    if (!blob.size) return null;
    options.onProgress?.(100);
    return new File([blob], rewriteName(file.name, type), { type });
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
