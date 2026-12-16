import { fileURLToPath, URL } from "node:url";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const META = /<meta\s+[^>]*>/gi;
const ATTR = /([a-zA-Z_:][-\w:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
const TITLE = /<title[^>]*>([\s\S]*?)<\/title>/i;
// Some pages (notably Instagram) have multi-megabyte bodies but put their OG
// tags at the start of `<head>`. Read only that useful prefix instead of
// rejecting the whole response from its Content-Length.
const MAX_UNFURL_HEAD_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 4;

function publicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (family === 6) {
    const value = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
    if (mapped) return publicAddress(mapped[1]);
    return !(
      value === "::" || value === "::1" ||
      value.startsWith("fc") || value.startsWith("fd") ||
      value.startsWith("fe80:")
    );
  }
  return false;
}

/** Validate a destination immediately before every network hop. */
async function publicTarget(raw: string): Promise<URL | null> {
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (
    !/^https?:$/.test(target.protocol) ||
    target.username ||
    target.password ||
    target.hostname.toLowerCase() === "localhost" ||
    target.hostname.toLowerCase().endsWith(".local")
  ) return null;
  try {
    const addresses = await lookup(target.hostname, { all: true, verbatim: true });
    return addresses.length > 0 && addresses.every(({ address }) => publicAddress(address))
      ? target
      : null;
  } catch {
    return null;
  }
}

async function limitedHead(response: Response): Promise<string | null> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > MAX_UNFURL_HEAD_BYTES) {
        await reader.cancel();
        return null;
      }
      html += decoder.decode(next.value, { stream: true });
      const headEnd = html.toLowerCase().indexOf("</head>");
      if (headEnd >= 0) {
        await reader.cancel();
        return html.slice(0, headEnd + "</head>".length);
      }
    }
    return html + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function safelyFetchPage(raw: string): Promise<{ html: string; url: string } | null> {
  let next = raw;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const target = await publicTarget(next);
    if (!target) return null;
    const response = await fetch(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent": "XelvicBot/1.0 (+https://xelvic.com)",
        Accept: "text/html,*/*;q=0.1",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS) return null;
      next = new URL(location, target).href;
      continue;
    }
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType && !/\b(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
      return null;
    }
    const html = await limitedHead(response);
    return html === null ? null : { html, url: target.href };
  }
  return null;
}

function unescape(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function oneLine(value: string, limit: number): string {
  const text = unescape(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}...`;
}

interface LinkMeta {
  url: string;
  title: string;
  description: string;
  image: string;
  logo: string;
  site: string;
  type: string;
  author?: string;
}

function attrsOf(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let hit: RegExpExecArray | null = ATTR.exec(tag);
  while (hit) {
    attrs[hit[1].toLowerCase()] = hit[3] ?? hit[4] ?? "";
    hit = ATTR.exec(tag);
  }
  return attrs;
}

function iconOf(head: string): string {
  let regular = "";
  for (const tag of head.match(/<link\s+[^>]*>/gi) ?? []) {
    const attrs = attrsOf(tag);
    const href = attrs.href ? unescape(attrs.href.trim()) : "";
    if (!href) continue;
    const rel = (attrs.rel ?? "").toLowerCase().split(/\s+/);
    if (rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed")) {
      return href;
    }
    if (rel.includes("icon") && !regular) regular = href;
  }
  return regular;
}

function fromPage(html: string, url: string): LinkMeta | null {
  const end = html.toLowerCase().indexOf("</head>");
  const head = end >= 0 ? html.slice(0, end) : html.slice(0, 100_000);
  const meta = new Map<string, string>();
  for (const tag of head.match(META) ?? []) {
    const attrs: Record<string, string> = {};
    ATTR.lastIndex = 0;
    let hit: RegExpExecArray | null = ATTR.exec(tag);
    while (hit) {
      attrs[hit[1].toLowerCase()] = hit[3] ?? hit[4] ?? "";
      hit = ATTR.exec(tag);
    }
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (key && !meta.has(key)) meta.set(key, attrs.content ?? "");
    const itemprop = (attrs.itemprop || "").toLowerCase();
    if (itemprop && !meta.has(`itemprop:${itemprop}`)) {
      meta.set(`itemprop:${itemprop}`, attrs.content ?? "");
    }
  }
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = meta.get(key);
      if (value) return value;
    }
    return "";
  };
  const target = new URL(url);
  const title =
    pick("og:title", "twitter:title") || (TITLE.exec(head)?.[1] ?? "");
  const image = pick(
    "og:image:secure_url",
    "og:image",
    "og:image:url",
    "twitter:image",
    "twitter:image:src",
    "image_src",
    "itemprop:image",
  );
  const imageSource = image
    ? unescape(image.trim())
    : (() => {
        // `image_src` is still used by a number of older publishers. Attribute
        // order is intentionally not assumed here.
        const links = head.match(/<link\s+[^>]*>/gi) ?? [];
        for (const tag of links) {
          const attrs: Record<string, string> = {};
          ATTR.lastIndex = 0;
          let hit: RegExpExecArray | null = ATTR.exec(tag);
          while (hit) {
            attrs[hit[1].toLowerCase()] = hit[3] ?? hit[4] ?? "";
            hit = ATTR.exec(tag);
          }
          if ((attrs.rel ?? "").toLowerCase() === "image_src" && attrs.href) {
            return unescape(attrs.href.trim());
          }
        }
        return "";
      })();
  const site = pick("og:site_name") || target.host.replace(/^www\./, "");
  const icon = iconOf(head) || pick("msapplication-tileimage");
  const link: LinkMeta = {
    url: target.href,
    title: oneLine(title, 160),
    description: oneLine(
      pick("og:description", "twitter:description", "description"),
      320,
    ),
    image: imageSource ? new URL(imageSource, target).href : "",
    logo: icon
      ? new URL(icon, target).href
      : new URL("/favicon.ico", target).href,
    site: oneLine(site, 80),
    type: oneLine(pick("og:type"), 40),
  };
  return link.title || link.description || link.image ? link : null;
}

const OEMBEDS: Array<[string, string]> = [
  ["youtube.com", "https://www.youtube.com/oembed?format=json&url="],
  ["youtu.be", "https://www.youtube.com/oembed?format=json&url="],
  ["vimeo.com", "https://vimeo.com/api/oembed.json?url="],
];

interface Oembed {
  title: string;
  image: string;
  site: string;
  author: string;
}

async function oembed(target: URL): Promise<Oembed | null> {
  const host = target.hostname.toLowerCase();
  const base = OEMBEDS.find(
    ([suffix]) => host === suffix || host.endsWith(`.${suffix}`),
  )?.[1];
  if (!base) return null;
  const safe = await publicTarget(`${base}${encodeURIComponent(target.href)}`);
  if (!safe) return null;
  try {
    const response = await fetch(safe, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    return {
      title: oneLine(String(data.title ?? ""), 160),
      image: String(data.thumbnail_url ?? ""),
      site: oneLine(String(data.provider_name ?? ""), 80),
      author: oneLine(String(data.author_name ?? ""), 80),
    };
  } catch {
    return null;
  }
}

function devUnfurl(): Plugin {
  return {
    name: "xelvic-dev-unfurl",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__unfurl", (request, response) => {
        const send = (body: unknown) => {
          response.statusCode = 200;
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(body));
        };
        const raw =
          new URL(request.url ?? "", "http://127.0.0.1").searchParams.get(
            "url",
          ) ?? "";
        void (async () => {
          try {
            const fetched = await safelyFetchPage(raw);
            let link: LinkMeta | null = fetched ? fromPage(fetched.html, fetched.url) : null;
            if (fetched) {
              const extra = await oembed(new URL(fetched.url));
              if (extra) {
                const title = extra.title || link?.title || "";
                const image = extra.image || link?.image || "";
                const description =
                  link && link.title && extra.title && link.title !== extra.title
                    ? ""
                    : link?.description ?? "";
                link =
                  title || description || image
                    ? {
                        url: link?.url ?? fetched.url,
                        title,
                        description,
                        image,
                        logo: link?.logo ?? "",
                        site: link?.site || extra.site,
                        type: link?.type ?? "",
                        author: link?.author || extra.author,
                      }
                    : null;
              }
            }
            send({ link });
          } catch {
            send({ link: null });
          }
        })();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_API_TARGET || "http://127.0.0.1:8000";

  return {
    // Always the site root: the web client is `https://xelvic.com/`, with the
    // marketing site beside it under `/home/`. The desktop and visionOS builds
    // share this source and are root-served too, so there is no mount point to
    // configure and no `VITE_BASE` to get wrong.
    base: "/",
    plugins: [react(), devUnfurl()],
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    optimizeDeps: {
      include: [
        "@tanstack/react-query",
        "axios",
        "clsx",
        "lucide-react",
        "qrcode.react",
        "react",
        "react-dom",
        "react-dom/client",
        "react-icons/bi",
        "react-icons/fa6",
        "react-router-dom",
        "tailwind-merge",
      ],
    },
    server: {
      port: 5173,
      host: "127.0.0.1",
      proxy: {
        // Upload requests must stay on the API origin. The redirect-following
        // proxy can replay a body or expose a signed R2 hop to the browser,
        // which resets large videos and triggers R2 CORS preflight failures.
        // Keep the complete assets subtree on the streaming, no-redirect road:
        // create, multipart begin/part/complete and cleanup all share it.
        "^/api/v1/chat/assets(?:/.*)?(?:\\?.*)?$": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          followRedirects: false,
        },
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          // Follow live storage redirects inside the dev proxy. Otherwise the
          // browser follows the R2 signed URL directly and hits R2 CORS.
          followRedirects: true,
          ws: true,
        },
        "/media": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          followRedirects: true,
        },
        // The CDN currently does not return CORS headers for avatar files.
        // Keep local canvas rendering same-origin until the CDN CORS policy is
        // updated; normal <img> elements continue to use the CDN directly.
        "/__xelvic_cdn": {
          target: "https://cdn.xelvic.com",
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/__xelvic_cdn/, ""),
        },
        "/ws": {
          target: apiTarget.replace(/^http/, "ws"),
          changeOrigin: true,
          secure: true,
          ws: true,
        },
      },
    },
    preview: {
      port: 4173,
    },
  };
});
