import type { Words } from './doc';

export function layoutTimedWords(words: readonly Words[], time: number): Words[] {
  const active = words.filter(word => word.text.trim() && (word.start === undefined || time >= word.start) && (word.end === undefined || time < word.end));
  const placed: { start: number; end: number; y: number }[] = [];
  return words.map(word => {
    if (!active.includes(word)) return word;
    // Persistent captions use an unbounded project-time interval. Including
    // them in the same lane allocator prevents a timed cue from drawing over
    // a title/lower-third that is active for the whole project.
    const start = word.start ?? Number.NEGATIVE_INFINITY;
    const end = word.end ?? Number.POSITIVE_INFINITY;
    let y = word.y;
    for (let lane = 0; lane < 12; lane += 1) {
      const candidate = Math.max(0.05, Math.min(0.95, word.y - lane * 0.075));
      const conflict = placed.some(item => item.end > start && end > item.start && Math.abs(item.y - candidate) < 0.06);
      if (!conflict) { y = candidate; break; }
    }
    placed.push({ start, end, y });
    return y === word.y ? word : { ...word, y };
  });
}

/** Shared text drawing for preview, cover capture and offline export. */
export function renderWords(context: CanvasRenderingContext2D, words: readonly Words[], time: number, width: number, height: number) {
  for (const word of layoutTimedWords(words, time)) {
    if (!word.text.trim() || (word.start !== undefined && time < word.start) || (word.end !== undefined && time >= word.end)) continue;
    context.save();
    try {
      const enter = word.start == null ? 0.35 : Math.min(0.35, Math.max(0.05, (word.end ?? word.start + 0.35) - word.start));
      const exit = word.end == null ? 1 : Math.max(0, Math.min(1, (word.end - time) / enter));
      const intro = word.start == null ? 1 : Math.max(0, Math.min(1, (time - word.start) / enter));
      const progress = Math.min(intro, exit);
      if (word.animation === "slide" && typeof context.translate === "function") context.translate((1 - progress) * width * 0.08, 0);
      if (word.animation === "bounce" && typeof context.translate === "function") context.translate(0, (1 - Math.min(1, progress * 1.4)) * height * 0.06);
      if (word.animation === "zoom" && typeof context.translate === "function" && typeof context.scale === "function") { context.translate(word.x * width, word.y * height); context.scale(0.8 + progress * 0.2, 0.8 + progress * 0.2); context.translate(-word.x * width, -word.y * height); }
      context.filter = 'none';
      if (word.rotation && typeof context.translate === 'function' && typeof context.rotate === 'function') {
        context.translate(word.x * width, word.y * height);
        context.rotate((word.rotation * Math.PI) / 180);
        context.translate(-word.x * width, -word.y * height);
      }
      context.font = `${word.italic ? "italic " : ""}${word.fontWeight ?? 700} ${Math.round(word.size * width / 1080)}px ${word.font ?? "Manrope, system-ui, sans-serif"}`;
      context.textAlign = word.align ?? 'center';
      context.textBaseline = 'middle';
      context.fillStyle = word.color;
      context.globalAlpha = Math.max(0, Math.min(1, word.opacity ?? 1)) * (word.animation === "fade" ? progress : 1);
      context.shadowColor = word.shadowColor ?? 'rgb(0 0 0 / 0.5)';
      context.shadowBlur = word.shadowBlur ?? 14;
      context.shadowOffsetY = 3;
      // Slice by Unicode code points so a typewriter reveal cannot emit a
      // lone UTF-16 surrogate when the caption contains emoji or astral text.
      const animatedText = word.animation === "typewriter" && intro < 1
        ? [...word.text].slice(0, Math.max(0, Math.ceil([...word.text].length * intro))).join("")
        : word.text;
      const lines = animatedText.split('\n');
      const lineHeight = word.size * width / 1080 * (word.lineSpacing ?? 1.2);
      lines.forEach((line, index) => {
        const baseline = word.y * height + (index - (lines.length - 1) / 2) * lineHeight;
        const spacing = word.letterSpacing ?? 0;
        const measuredLine = Math.min(width * 0.9, (typeof context.measureText === "function" ? context.measureText(line).width : 0) + Math.max(0, [...line].length - 1) * spacing);
        if (word.background || word.strokeColor) {
          const measured = measuredLine;
          const left = word.align === 'left' ? word.x * width : word.align === 'right' ? word.x * width - measured : word.x * width - measured / 2;
          if (word.background) {
            context.fillStyle = word.background;
            context.fillRect(left - lineHeight * 0.18, baseline - lineHeight * 0.55, measured + lineHeight * 0.36, lineHeight * 0.9);
          }
          if (word.strokeColor && (word.strokeWidth ?? 0) > 0) {
            context.strokeStyle = word.strokeColor;
            context.lineWidth = word.strokeWidth ?? 1;
            context.strokeText(line, word.x * width, baseline, width * 0.9);
          }
          context.fillStyle = word.color;
        }
        if (word.animation === "reveal" && typeof context.beginPath === "function" && typeof context.rect === "function" && typeof context.clip === "function") { context.beginPath(); context.rect(0, 0, width * progress, height); context.clip(); }
        if (!spacing) context.fillText(line, word.x * width, baseline, width * 0.9);
        else {
          const glyphs = [...line];
          const total = glyphs.reduce((sum, glyph) => sum + context.measureText(glyph).width, 0) + Math.max(0, glyphs.length - 1) * spacing;
          let cursor = word.align === 'left' ? word.x * width : word.align === 'right' ? word.x * width - total : word.x * width - total / 2;
          for (const glyph of glyphs) { context.fillText(glyph, cursor, baseline); cursor += context.measureText(glyph).width + spacing; }
        }
        if (word.underline) {
          const left = word.align === 'left' ? word.x * width : word.align === 'right' ? word.x * width - measuredLine : word.x * width - measuredLine / 2;
          context.fillRect(left, baseline + lineHeight * 0.32, measuredLine, Math.max(1, lineHeight * 0.06));
        }
      });
    } finally { context.restore(); }
  }
}
