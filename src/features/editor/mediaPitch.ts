type PitchMedia = HTMLMediaElement & {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

/**
 * Keep speech/music pitch stable while a preview clip is retimed. Browsers
 * generally default to this, but explicitly setting the standard and legacy
 * properties makes the editor deterministic across Chromium/WebKit/Firefox.
 */
export function setPreservesPitch(media: HTMLMediaElement, preserve = true): void {
  const target = media as PitchMedia;
  target.preservesPitch = preserve;
  target.mozPreservesPitch = preserve;
  target.webkitPreservesPitch = preserve;
}
