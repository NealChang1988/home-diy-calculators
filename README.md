# Home DIY Material Calculators

Static calculators for how much material to buy: pavers, mulch, gravel, lumber, paint, and the other tools in the page list. The math runs in the browser. Numbers you type are not uploaded.

## Build

`SITE_URL` is the origin baked into the canonical URL, Open Graph image URL, and sitemap. It has no path. `NOINDEX=1` marks the build as non-indexable: a `noindex` robots meta tag, `Disallow: /` in `robots.txt`, and `X-Robots-Tag: noindex` in `_headers`.

```sh
npm install
npm test
npm audit --omit=dev

SITE_URL=https://example.com npm run build
```

If `SITE_URL` is omitted, the build uses `https://diyhomecalcs.com` and prints a warning.

Preview build:

```sh
SITE_URL=https://home-diy-calculators-preview.YOUR-SUBDOMAIN.workers.dev NOINDEX=1 npm run build
```

`NOINDEX` is on when the value is `1`, `true`, or `TRUE`.

## Deploy

The Worker name is `home-diy-calculators`. Static files are in `dist`. Wrangler runs `node scripts/build.js` before deploy, so `SITE_URL` and `NOINDEX` have to be set on that command. There is no `/ads.txt`.

Production is indexable (`NOINDEX` unset at build time, and the Worker var `NOINDEX` is `false`):

```sh
SITE_URL=https://example.com npx wrangler deploy
```

Preview worker `home-diy-calculators-preview`:

```sh
SITE_URL=https://home-diy-calculators-preview.YOUR-SUBDOMAIN.workers.dev NOINDEX=1 npx wrangler deploy --env preview
```

The preview environment also sets the Worker var `NOINDEX=true`, so responses get `X-Robots-Tag: noindex` and `/robots.txt` is `Disallow: /` even if the assets were built without `NOINDEX`.

Local worker:

```sh
SITE_URL=http://127.0.0.1:8787 npx wrangler dev
```
