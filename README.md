# jonathan.jawnhaas.xyz

Personal resume site for L. Jonathan Haas. Live at [jonathan.jawnhaas.xyz](https://jonathan.jawnhaas.xyz/).

## How to update the site

| To change… | Edit | Also updates automatically |
|---|---|---|
| About, Contact, Now, Privacy or Credits | `content/<page>.md` | The page, its Markdown copy (`/about.md` etc.), `sitemap.xml`, `llms.txt` |
| Experience, skills, education | `resume.json` | Homepage CV sections, `/cv.md`, `/index.md`, `/resume.json` |
| Homepage intro, About blurb, "Say hi" | `_data/home.json` | Homepage and `/index.md` |
| Name, email, social links, CV filename | `_data/site.json` | Every page that uses them |
| Header or footer | `_includes/header.njk`, `_includes/footer.njk` | Every page |
| Styles | `public/site.css` | |

Pushing to `main` deploys (Cloudflare Workers Builds). GitHub runs `npm test` on every push and pull request, so a broken page shows up as a failed check. Editing in the GitHub web editor works fine: Markdown files preview there, and the same checks run.

**Adding a page:** create `content/<name>.md` with a `title`, a `description` and (optionally) a `lede`. It's published at `/<name>/` and `/<name>.md` and listed in `sitemap.xml` and `llms.txt`. Add a footer or header link if it should be in the navigation.

### Writing a Markdown page

```markdown
---
title: About
description: "One sentence for search results and link previews."
lede: "The larger intro paragraph under the heading."
note: "Optional small print at the bottom. [Links](/now/) work here."
---

## A section heading

Ordinary paragraphs, **bold**, [links](/contact/), lists.

> A blockquote is drawn as a card (the boxes on Credits and Contact).
```

The page heading comes from `title`, and the browser tab reads "About · L. Jonathan Haas". Everything else (layout, canonical URL, Open Graph tags, the Markdown copy link) is filled in by `content/content.11tydata.js`. Links starting with `/` are made absolute in the Markdown copy.

## Stack

| Layer | Tool |
|---|---|
| Static site generator | [Eleventy](https://www.11ty.dev/) (v3) |
| Pages | Markdown, rendered with Nunjucks layouts |
| Resume data | [JSON Resume](https://jsonresume.org/) schema (`resume.json`) |
| Hosting | Cloudflare Worker with static asset binding |
| Deployment | Cloudflare Workers Builds (auto-deploys on push to `main`) |
| CI | GitHub Actions (`npm test` on push and pull request) |
| Analytics | [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/) (cookieless, free) |

## Project structure

```
content/                The pages (this is where you edit)
  about.md contact.md now.md privacy.md credits.md
  index.njk             Homepage (layout; wording in _data/home.json, CV from resume.json)
  404.njk               Not-found page with the rotating hamsters
  content.11tydata.js   Defaults for every page (layout, canonical URL, Markdown copy)
  for-agents/           Generated text files: /index.md, /cv.md, /<page>.md,
                        sitemap.xml, llms.txt
_includes/              Layouts and partials
  base.njk              HTML shell: <head>, header, footer, scripts
  page.njk              Layout for Markdown pages (heading, lede, note)
  header.njk footer.njk jsonld.njk hamster.njk
_data/
  site.json             Name, URL, email, profiles
  home.json             Homepage wording
  cv.js                 CV view model built from resume.json
  build.js              Build year for the footer
public/                 Copied to the site as-is: site.css, theme.js, hamsters.js,
                        fonts/, images, CV PDF, agent.json, robots.txt, _headers
resume.json             The CV (JSON Resume schema)
src/
  worker.js             Cloudflare Worker entry point
  resume-view.js        resume.json → view model and Markdown CV
  page-markdown.js      Markdown page → /<page>.md
functions/_middleware.js  Content negotiation and redirects (shared by Worker and Pages)
tests/                  node --test suites (run with npm test)
.github/workflows/      CI
dist/                   Build output (gitignored)
wrangler.jsonc          Cloudflare Workers config
```

## Dev

```sh
npm install
npm run dev      # local dev server with live reload
npm run build    # production build → dist/
npm test         # build + run tests
```

## Architectural decisions

### One source for every page and its Markdown copy

Each page is a Markdown file. Eleventy renders it to HTML, and `content/for-agents/page-markdown.11ty.js` publishes the same file (minus front matter, plus a heading and links) at `/<page>.md`. The HTML page and its Markdown copy can't drift apart, which they did when both were edited by hand. The same idea applies to the homepage: `/index.md` is built from `_data/home.json` and `resume.json`, the same sources the homepage uses.

Cards are plain Markdown blockquotes, styled in CSS, so the Markdown copy stays clean Markdown with no HTML in it.

### Eleventy over Jekyll or Hugo

Jekyll was the default for personal sites for years, mainly because GitHub Pages built it automatically. That advantage is gone now that every hosting platform has first-class Git integration. Jekyll also requires a Ruby environment, which is an extra dependency to maintain. Hugo is fast but uses Go templates, which are harder to work with.

Eleventy runs on Node.js, keeps configuration in JavaScript, and is deliberately unopinionated — you opt into the parts you need. That flexibility suits a site with a custom data pipeline and no framework lock-in.

### JSON Resume schema for data

`resume.json` follows the [JSON Resume](https://jsonresume.org/) open schema. It's the canonical record of work history, education and skills; the templates render it, they don't store it. The same data drives the homepage, `/cv.md`, `/index.md` and the machine-readable `/resume.json`.

`src/resume-view.js` transforms the raw schema into the view model the templates use. It's a pure function with no I/O, so it's testable in isolation.

### Cloudflare Worker with static assets

The Worker (`src/worker.js`, which reuses `functions/_middleware.js`) handles content negotiation:

- Any page requested with `Accept: text/markdown` gets its Markdown copy (`/about/` → `/about.md`); the homepage gets `/index.md`
- `/` with `Accept: application/json` gets `/resume.json`; `/?mode=agent` gets `/agent.json`
- A 404 requested as Markdown gets a short Markdown error
- Old `/es/…` and `/zh/…` addresses from the retired translations redirect (301) to the English page

Everything else falls through to the static assets.

### Security headers and CSP

`public/_headers` sets security headers at the edge. The CSP allows only `'self'` for styles, fonts, images and scripts, plus Cloudflare Web Analytics. The one inline script (the dark-mode check in `base.njk`, which has to run before first paint) is allowed by its SHA-256 hash. If you change that script, update the hash; `npm test` fails and prints the new hash if it's missing. JSON-LD blocks are data, not scripts, so they don't need a hash. Inline `style="…"` attributes are blocked by the CSP, so use classes instead (also checked by the tests).

### Shared base layout

Every page uses `_includes/base.njk`, which renders `<head>`, header and footer from front matter. Head tags, Open Graph and Twitter meta, JSON-LD and fonts are maintained in one place.

| Front matter | Purpose |
|---|---|
| `title`, `description` | Page heading, `<title>` ("About · L. Jonathan Haas") and meta description |
| `lede`, `note` | Intro paragraph and small print on Markdown pages |
| `fullTitle` | Overrides the whole `<title>` (homepage) |
| `ogTitle`, `ogDescription`, `ogImageAlt` | Open Graph overrides |
| `bodyClass` | `home` or `interior` (the default) |
| `noindex` | Adds `noindex` and drops the canonical link (404) |
| `extraLinks` | Additional `<link>` tags (homepage: llms.txt, agent.json, resume.json) |

### Active nav indicator

The current page is marked with `aria-current="page"`, which screen readers already use; the CSS hooks onto the same attribute (`nav a[aria-current="page"]`). A transparent `border-bottom` on all nav links keeps the layout from shifting.

### Fonts

Jost and Karla are self-hosted in `public/fonts/` with `font-display: optional`, so there are no third-party font requests and no layout shift when fonts load.

### Fixed header

The header uses `position: fixed` rather than `sticky`, because sticky headers jump on iOS Safari when the address bar shows or hides. Content is padded down by `--header-h`, with a larger value at the mobile breakpoint.

### AI agent discovery

- `/llms.txt` — plain-text summary of the site ([llms.txt](https://llmstxt.org/) convention), generated so new pages appear automatically
- `/agent.json` — structured manifest of the site's machine-readable endpoints
- `/cv.md`, `/index.md` and `/<page>.md` — the content as clean Markdown

### Analytics

[Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/) is cookieless: no cookies, no fingerprinting, no personal data stored, so no consent banner is needed. The beacon script loads from `static.cloudflareinsights.com`, which the CSP allows. The dashboard is in the Cloudflare account under Observability → Web Analytics.
