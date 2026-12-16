const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const oneTouch = require("./providers/onetouch");

const PORT = Number(process.env.PORT || 7000);
const manifest = {
  id: "com.vishnuannu.asian-drama-catalogue",
  version: "0.1.0",
  name: "Asian Drama Catalogue",
  description: "Browse OneTouchTV Asian drama and movie catalogue. Catalogue and metadata only; playback is not included in this version.",
  resources: ["catalog", "meta"],
  types: ["series", "movie"],
  idPrefixes: ["adc:onetouch:"],
  catalogs: [
    { type: "series", id: "recent-drama", name: "Recent Asian Drama", extra: [{ name: "search", isRequired: false }] },
    { type: "series", id: "kdrama", name: "K-Drama", extra: [{ name: "search", isRequired: false }] },
    { type: "series", id: "cdrama", name: "C-Drama", extra: [{ name: "search", isRequired: false }] },
    { type: "series", id: "ongoing", name: "Ongoing Drama", extra: [{ name: "search", isRequired: false }] },
    { type: "movie", id: "movies", name: "Asian & International Movies", extra: [{ name: "search", isRequired: false }] }
  ],
  behaviorHints: { configurable: false, configurationRequired: false }
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(async ({ type, id, extra }) => {
  try {
    const search = extra && extra.search ? String(extra.search).trim() : "";
    const metas = await oneTouch.getCatalog({ type, catalogId: id, search });
    return { metas };
  } catch (error) {
    console.error("OneTouchTV catalogue error:", error.message);
    return { metas: [] };
  }
});

builder.defineMetaHandler(async ({ type, id }) => {
  try {
    const meta = await oneTouch.getMeta({ type, id });
    return { meta: meta || null };
  } catch (error) {
    console.error("OneTouchTV metadata error:", error.message);
    return { meta: null };
  }
});

serveHTTP(builder.getInterface(), { port: PORT });
console.log("Asian Drama Catalogue add-on listening on port " + PORT);
