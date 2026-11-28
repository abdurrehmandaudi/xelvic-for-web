const FIRST = /(?:https?:\/\/|xelvic:\/\/)[^\s<>()[\]{}"]+/i;

const TRAILING = ".,;:!?'\"";

const SHORTEST = 10;

function clean(raw: string): string | null {
  let url = raw;
  while (url.length > 0 && TRAILING.includes(url[url.length - 1])) {
    url = url.slice(0, -1);
  }
  return url.length >= SHORTEST ? url : null;
}

export function linkIn(text: string): string | null {
  const match = FIRST.exec(text);
  return match ? clean(match[0]) : null;
}

export function externalLinkIn(text: string): string | null {
  const url = linkIn(text);
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    return parsed.hostname ? url : null;
  } catch {
    return null;
  }
}

export interface LinkRun {
  text: string;
  url: string | null;
}

export function linkRuns(text: string): LinkRun[] {
  const runs: LinkRun[] = [];
  let at = 0;
  for (const match of text.matchAll(
    /(?:https?:\/\/|xelvic:\/\/)[^\s<>()[\]{}"]+/gi,
  )) {
    const url = clean(match[0]);
    if (!url) continue;
    const start = match.index ?? 0;
    if (start > at) runs.push({ text: text.slice(at, start), url: null });
    runs.push({ text: url, url });
    at = start + url.length;
  }
  if (at < text.length) runs.push({ text: text.slice(at), url: null });
  return runs;
}
