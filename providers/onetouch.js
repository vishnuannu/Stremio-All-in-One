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

async function getHtml(path) {
  const url = absoluteUrl(path);
  if (!url || new URL(url).hostname !== "onetouchtv.vip") {
    throw new Error("Blocked non-OneTouchTV URL");
  }
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; AsianDramaCatalogue/0.1)",
      "Accept": "text/html,application/xhtml+xml"
    },
    signal: AbortSignal.timeout(18000)
  });
  if (!response.ok) throw new Error("OneTouchTV returned HTTP " + response.status);
  return response.text();
}

function parseCards(html, type) {
  const metas = [];
  const seen = new Set();
  const anchorRe = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = anchorRe.exec(String(html || "")))) {
    const href = decodeHtml(match[2]);
    const inner = match[3];
    const url = absoluteUrl(href);
    if (!url || new URL(url).hostname !== "onetouchtv.vip") continue;

    const imageTag = inner.match(/<img\b[^>]*>/i)?.[0] || "";
    if (!imageTag) continue;

    const image = getAttr(imageTag, "data-src") ||
      getAttr(imageTag, "data-lazy-src") ||
      getAttr(imageTag, "data-original") ||
      getAttr(imageTag, "src");
    const title = getAttr(imageTag, "alt") ||
      getAttr(imageTag, "title") ||
      getAttr(match[0], "title") ||
      stripTags(inner);
    if (!title || title.length < 2 || !image) continue;

    const slug = new URL(url).pathname.replace(/^\/+|\/+$/g, "");
    if (!slug || /^(kdrama|cdrama|movies|ongoing|page)$/i.test(slug) || seen.has(slug)) continue;
    seen.add(slug);

    const imageUrl = absoluteUrl(image);
    metas.push({
      id: PREFIX + encodeURIComponent(slug),
      type,
      name: title.replace(/\s+(?:EP\.?|END\.?)\s*\d+.*$/i, "").trim(),
      poster: imageUrl || undefined,
      posterShape: "poster",
      description: "Catalogue listing from OneTouchTV. Open the title details for available information.",
      genres: ["Asian Drama", "OneTouchTV"],
      releaseInfo: ""
    });
  }
  return metas;
}

async function getCatalog({ type, catalogId, search }) {
  const route = ROUTES[catalogId];
  if (!route || !["series", "movie"].includes(type)) return [];
  const path = search
    ? "/?s=" + encodeURIComponent(search)
    : route;
  const html = await getHtml(path);
  return parseCards(html, type).slice(0, 100);
}

function readMeta(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const property = getAttr(tag, "property") || getAttr(tag, "name");
    if (property.toLowerCase() === key.toLowerCase()) {
      return getAttr(tag, "content");
    }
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
  const re = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = re.exec(String(html || "")))) {
    const label = stripTags(match[3]);
    const episodeMatch = label.match(/\b(?:EP|Episode|CC)\s*\.?#?\s*(\d{1,3})\b/i);
    if (!episodeMatch) continue;
    const number = Number(episodeMatch[1]);
    if (!number || seen.has(number)) continue;
    seen.add(number);
    videos.push({
      id: "adc:episode:" + encodeURIComponent(slug) + ":" + number,
      title: "Episode " + number,
      season: 1,
      episode: number,
      released: ""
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
  const description = readMeta(html, "og:description") ||
    readMeta(html, "description") || "Description unavailable.";
  const name = title.replace(/\s*[|–-]\s*Onetouch TV.*$/i, "").trim();
  const videos = type === "series" ? readEpisodes(html, slug) : undefined;

  return {
    id,
    type,
    name: name || slug.replace(/-/g, " "),
    poster: poster || undefined,
    background: poster || undefined,
    description,
    genres: ["Asian Drama", "OneTouchTV"],
    videos,
    posterShape: "poster",
    website: absoluteUrl("/" + slug)
  };
}

module.exports = { getCatalog, getMeta };
