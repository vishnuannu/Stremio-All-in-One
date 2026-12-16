# Asian Drama Catalogue — Stremio Add-on

A catalogue-only Stremio add-on that reads publicly visible title listings and title metadata from OneTouchTV.

## Catalogues

- Recent Asian Drama
- K-Drama
- C-Drama
- Ongoing Drama
- Asian & International Movies
- Search within the OneTouchTV catalogue
- Poster, title and basic detail metadata
- Episode labels in series metadata where exposed by the source

## Install / run

Node.js 18 or newer:

\`\`\`bash
npm install
npm start
\`\`\`

Open \`http://127.0.0.1:7000/manifest.json\` in Stremio.

For use on another device, deploy the service to a public HTTPS host and install its \`/manifest.json\` URL.

## Deploy on Render

This repository includes \`render.yaml\`. Connect the repository to Render as a Blueprint and deploy the web service. Use the deployed HTTPS \`/manifest.json\` URL in Stremio.

## Scope and source notice

This version is catalogue and metadata only. It intentionally does not expose stream URLs, scrape third-party embeds, proxy media, or bypass DRM/access controls. OneTouchTV states that video hosting is provided by third parties; confirm the relevant rights before any future playback integration. Catalogue availability and HTML selectors may change, so test against the live site before production use.

## References

- OneTouchTV: https://onetouchtv.vip/
- Stremio Add-on SDK: https://github.com/Stremio/stremio-addon-sdk
- Stremio Add-on Guide: https://stremio.github.io/stremio-addon-guide/
