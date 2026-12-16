"use strict";

const BASE = "https://onetouchtv.vip";
const PREFIX = "adc:onetouch:";
const ROUTES = {
  "recent-drama": "/",
  kdrama: "/kdrama",
  cdrama: "/cdrama",
  ongoing: "/ongoing",
  movies: "/movies"
};

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function stripTags(value) {
  return decodeHtml(String(value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function getAttr(tag, name) {
  const re = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i");
  const match = String(tag || "").match(re);
  return match ? decodeHtml(match[2].trim()) : "";
}

function absoluteUrl(value) {
  try { return new URL(value, BASE).toString(); } catch (_) { return ""; }
}

function isSourceUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.hostname === "onetouchtv.vip";
  } catch (_) { return false; }
}

async function getHtml(path) {
  const url = absoluteUrl(path);
  if (!isSourceUrl(url)) throw new Error("Blocked non-OneTouchTV URL");
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error("OneTouchTV returned HTTP " + response.status);
  return response.text();
}

function imageFromMarkup(markup) {
  const tags = String(markup || "").match(/<img\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const value = getAttr(tag, "data-src") ||
      getAttr(tag, "data-lazy-src") ||
      getAttr(tag, "data-original") ||
      getAttr(tag, "src") ||
      getAttr(tag, "srcset").split(",")[0].trim().split(/\s+/)[0];
    if (value && !/^data:image/i.test(value)) return absoluteUrl(value);
  }
  return "";
}

function parseCards(html, type) {
  const source = String(html || "");
  const metas = [];
  const seen = new Set();
  const anchorRe = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
  let match;

  while ((match = anchorRe.exec(source))) {
    const anchor = match[0];
    const openTag = anchor.match(/^<a\b[^>]*>/i)?.[0] || "";
    const href = getAttr(openTag, "href");
    const url = absoluteUrl(href);
    if (!isSourceUrl(url)) continue;

    const parsed = new URL(url);
    const slug = parsed.pathname.replace(/^\/+|\/+$/g, "");
    if (!slug || /^(kdrama|cdrama|movies|ongoing|page)$/i.test(slug) || seen.has(slug)) continue;

    const inner = anchor.replace(/^<a\b[^>]*>/i, "").replace(/<\/a>$/i, "");
    const title = getAttr(openTag, "title") ||
      getAttr(anchor, "aria-label") ||
      getAttr(inner.match(/<img\b[^>]*>/i)?.[0] || "", "alt") ||
      stripTags(inner);
    if (!title || title.length < 2 || title.length > 180) continue;

    // OneTouchTV places poster images and title links in separate sibling anchors.
    // Fall back to the nearest preceding image in the same compact card region.
    const start = Math.max(0, match.index - 1800);
    const nearby = source.slice(start, match.index);
    const boundary = Math.max(nearby.lastIndexOf("</article>"), nearby.lastIndexOf("</li>"), nearby.lastIndexOf("</div>"));
    const localMarkup = boundary >= 0 ? nearby.slice(boundary + (nearby.slice(boundary).match(/^<\/[^>]+>/)?.[0].length || 0)) : nearby;
    const poster = imageFromMarkup(inner) || imageFromMarkup(localMarkup);
    seen.add(slug);

    metas.push({
      id: PREFIX + encodeURIComponent(slug),
      type,
      name: title.replace(/\s+(?:EP\.?|END\.?)\s*\d+.*$/i, "").trim(),
      poster: poster || undefined,
      posterShape: "poster",
      description: "Catalogue listing from OneTouchTV. Open the title details for available information.",
      genres: ["Asian Drama", "OneTouchTV"]
    });
  }
  return metas;
}

async function getCatalog({ type, catalogId, search }) {
  const route = ROUTES[catalogId];
  if (!route || !["series", "movie"].includes(type)) return [];
  const path = search ? "/?s=" + encodeURIComponent(search) : route;
  const html = await getHtml(path);
  const metas = parseCards(html, type);
  console.log("OneTouchTV catalog", catalogId, "search:", Boolean(search), "items:", metas.length);
  return metas.slice(0, 100);
}

function readMeta(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const property = getAttr(tag, "property") || getAttr(tag, "name");
    if (property.toLowerCase() === key.toLowerCase()) return getAttr(tag, "content");
  }
  return "";
}

function readHeading(html) {
  const match = String(html || "").match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  return match ? stripTags(match[1]) : "";
}

function readEpisodes(html, slug) {
  const videos = [];
  const seen = new Set();
  const re = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
  let match;
  while ((match = re.exec(String(html || "")))) {
    const label = stripTags(match[0]);
    const episodeMatch = label.match(/\b(?:EP|Episode|CC)\s*\.?#?\s*(\d{1,3})\b/i);
    if (!episodeMatch) continue;
    const number = Number(episodeMatch[1]);
    if (!number || seen.has(number)) continue;
    seen.add(number);
    videos.push({
      id: PREFIX + encodeURIComponent(slug) + ":episode:" + number,
      title: "Episode " + number,
      season: 1,
      episode: number
    });
  }
  return videos.sort((a, b) => a.episode - b.episode);
}

async function getMeta({ type, id }) {
  if (!String(id || "").startsWith(PREFIX)) return null;
  const slug = decodeURIComponent(String(id).slice(PREFIX.length));
  if (!slug || slug.includes("/") || slug.includes("..")) return null;
  const html = await getHtml("/" + encodeURIComponent(slug));
  const title = readMeta(html, "og:title") || readHeading(html);
  const poster = readMeta(html, "og:image");
  const description = readMeta(html, "og:description") || readMeta(html, "description") || "Description unavailable.";
  const name = title.replace(/\s*[|–-]\s*Onetouch TV.*$/i, "").trim();
  return {
    id, type, name: name || slug.replace(/-/g, " "),
    poster: poster || undefined, background: poster || undefined,
    description, genres: ["Asian Drama", "OneTouchTV"],
    videos: type === "series" ? readEpisodes(html, slug) : undefined,
    posterShape: "poster", website: absoluteUrl("/" + slug)
  };
}

module.exports = { getCatalog, getMeta };
