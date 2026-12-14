function loadPicture(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That picture could not be read."));
    };
    image.src = url;
  });
}

function named(file: File, suffix: string) {
  return `${file.name.replace(/\.[^.]+$/, "") || "cover"}-${suffix}.jpg`;
}

async function jpeg(canvas: HTMLCanvasElement, file: File, suffix: string) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) return file;
  return new File([blob], named(file, suffix), { type: "image/jpeg" });
}

const COVER_EDGE = 1600;

export async function framePicture(file: File, ratio: number): Promise<File> {
  const image = await loadPicture(file).catch(() => null);
  if (!image || !image.width || !image.height || !ratio) return file;
  const own = image.width / image.height;
  if (Math.abs(own - ratio) < 0.01 && Math.max(image.width, image.height) <= COVER_EDGE) {
    return file;
  }
  const wide = own > ratio;
  const cropWidth = wide ? image.height * ratio : image.width;
  const cropHeight = wide ? image.height : image.width / ratio;
  const width = Math.max(1, Math.round(Math.min(COVER_EDGE, cropWidth)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(1, Math.round(width / ratio));
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(
    image,
    Math.round((image.width - cropWidth) / 2),
    Math.round((image.height - cropHeight) / 2),
    Math.round(cropWidth),
    Math.round(cropHeight),
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return jpeg(canvas, file, "frame");
}

export async function shrinkPicture(file: File): Promise<File> {
  const image = await loadPicture(file).catch(() => null);
  if (!image || !image.width || !image.height) return file;
  const longest = Math.max(image.width, image.height);
  if (longest <= COVER_EDGE) return file;
  const scale = COVER_EDGE / longest;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return jpeg(canvas, file, "full");
}

export async function stillFromClip(
  file: File,
  at: number,
  ratio: number,
): Promise<File | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  const ready = await new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => resolve(false), 8000);
    video.onloadeddata = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
  });
  if (!ready) {
    URL.revokeObjectURL(url);
    return null;
  }
  const target = Math.max(0, Math.min(at, Math.max(0, video.duration - 0.05)));
  const landed =
    Math.abs(video.currentTime - target) < 0.02
      ? true
      : await new Promise<boolean>((resolve) => {
          const timer = window.setTimeout(() => resolve(false), 4000);
          video.onseeked = () => {
            window.clearTimeout(timer);
            resolve(true);
          };
          try {
            video.currentTime = target;
          } catch {
            window.clearTimeout(timer);
            resolve(false);
          }
        });
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!landed || !width || !height) {
    URL.revokeObjectURL(url);
    return null;
  }
  const own = width / height;
  const shaped = ratio || own;
  const cropWidth = own > shaped ? height * shaped : width;
  const cropHeight = own > shaped ? height : width / shaped;
  const out = Math.max(1, Math.round(Math.min(COVER_EDGE, cropWidth)));
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = Math.max(1, Math.round(out / shaped));
  const context = canvas.getContext("2d");
  if (!context) {
    URL.revokeObjectURL(url);
    return null;
  }
  context.drawImage(
    video,
    Math.round((width - cropWidth) / 2),
    Math.round((height - cropHeight) / 2),
    Math.round(cropWidth),
    Math.round(cropHeight),
    0,
    0,
    canvas.width,
    canvas.height,
  );
  URL.revokeObjectURL(url);
  return jpeg(canvas, file, "still");
}
