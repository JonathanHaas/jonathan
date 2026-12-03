// Tests for the Eleventy output and functions/_middleware.js. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { onRequest, prefersJson, prefersMarkdown } from "../functions/_middleware.js";

const projectRoot = new URL("../", import.meta.url);
const outputRoot = new URL("../dist/", import.meta.url);
const read = (f) => readFileSync(new URL(f, outputRoot), "utf8");
const readSource = (f) => readFileSync(new URL(f, projectRoot), "utf8");
// The Markdown pages in content/ (about, contact, ...), by name.
const contentPages = () => readdirSync(new URL("content/", projectRoot)).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
const TYPES = { html: "text/html", md: "text/markdown", json: "application/json", txt: "text/plain", svg: "image/svg+xml", xml: "application/xml" };

// Stand-in for Cloudflare static assets: files in dist/ return 200 (folders serve
// their index.html), anything else returns 404.html with a 404.
function serve(url) {
  let path = decodeURIComponent(new URL(url).pathname).slice(1);
  if (path === "" || path.endsWith("/")) path += "index.html";
  if (path.includes("..") || !existsSync(new URL(path, outputRoot)) || statSync(new URL(path, outputRoot)).isDirectory()) {
    return new Response(read("404.html"), { status: 404, headers: { "Content-Type": "text/html" } });
  }
  const type = TYPES[path.split(".").pop()] || "application/octet-stream";
  return new Response(read(path), { status: 200, headers: { "Content-Type": type } });
}

async function call(path, accept, method = "GET") {
  const request = new Request("https://jonathan.jawnhaas.xyz" + path, { method, headers: accept ? { Accept: accept } : {} });
  return onRequest({ request, env: { ASSETS: { fetch: (u) => serve(String(u)) } }, next: () => serve(request.url) });
}

test("homepage returns Markdown for Accept: text/markdown", async () => {
  const r = await call("/", "text/markdown");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^text\/markdown/);
  assert.match(r.headers.get("Vary"), /Accept/);
  const body = await r.text();
  assert.ok(body.startsWith("# L. Jonathan Haas"));
});

test("agent mode returns a structured machine-readable view", async () => {
  const r = await call("/?mode=agent", "text/html");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^application\/json/);
  const data = await r.json();
  assert.equal(data.mode, "agent");
  assert.equal(data.authentication.required, false);
  assert.equal(data.api.available, false);
  assert.ok(data.capabilities.length >= 3);
  assert.equal(data.endpoints.markdown_home.media_type, "text/markdown");
});

test("homepage still returns HTML for browsers", async () => {
  const r = await call("/", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^text\/html/);
  assert.match(r.headers.get("Vary"), /Accept/);
  const html = await r.text();
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/);
  assert.match(html, /<a class="qr" href="https:\/\/jonathan\.jawnhaas\.xyz\/" aria-label="Open jonathan\.jawnhaas\.xyz on your phone">/);
  assert.match(html, /<img src="\/qr-code\.svg" width="88" height="88" alt="">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta name="twitter:title" content="L\. Jonathan Haas · Director of Web Development at Penn">/);
  assert.match(html, /<meta name="twitter:description" content="[^"]+">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/jonathan\.jawnhaas\.xyz\/og-image\.png">/);
  assert.match(html, /<meta name="twitter:image:alt" content="[^"]+">/);
});

test("homepage returns HTML with no Accept or */*", async () => {
  for (const accept of [undefined, "*/*"]) {
    const r = await call("/", accept);
    assert.match(r.headers.get("Content-Type"), /^text\/html/);
  }
});

test("homepage JSON-LD includes a contactable Organization with an address", async () => {
  const html = read("index.html");
  const source = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(source, "JSON-LD script is present");
  const data = JSON.parse(source);
  const organization = data["@graph"].find((node) => node["@type"] === "Organization");
  assert.ok(organization, "Organization node is present");
  assert.equal(organization.address["@type"], "PostalAddress");
  assert.equal(organization.address.addressLocality, "Philadelphia");
  assert.equal(organization.contactPoint["@type"], "ContactPoint");
  assert.equal(organization.contactPoint.contactType, "professional inquiries");
  assert.match(organization.contactPoint.email, /@/);
});

test("about, contact, and privacy pages are substantive HTML pages", async () => {
  for (const route of ["about", "contact", "privacy"]) {
    const r = await call(`/${route}/`, "text/html");
    assert.equal(r.status, 200);
    assert.match(r.headers.get("Content-Type"), /^text\/html/);
    const html = await r.text();
    const visibleText = html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    assert.ok(visibleText.length >= 500, `${route} page has at least 500 visible characters`);
  }
});

test("each content page has a Markdown twin", async () => {
  for (const route of contentPages()) {
    const r = await call(`/${route}.md`, "text/markdown");
    assert.equal(r.status, 200);
    assert.match(r.headers.get("Content-Type"), /^text\/markdown/);
    assert.match(await r.text(), /^# /);
  }
});

test("favicon is available as SVG", async () => {
  const r = await call("/favicon.svg", "image/svg+xml");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^image\/svg\+xml/);
  assert.match(await r.text(), /^<svg/);
});

test("QR code is available as SVG", async () => {
  const r = await call("/qr-code.svg", "image/svg+xml");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^image\/svg\+xml/);
  assert.match(await r.text(), /<svg[^>]+viewBox="0 0 37 37"/);
});

test("missing page returns a Markdown 404 for agents", async () => {
  const r = await call("/some-path-that-does-not-exist", "text/markdown");
  assert.equal(r.status, 404);
  assert.match(r.headers.get("Content-Type"), /^text\/markdown/);
  const body = await r.text();
  assert.ok(body.length >= 20);
  assert.match(body, /\/llms\.txt/);
  assert.match(body, /\/sitemap\.xml/);
});

test("missing page returns the HTML 404 for browsers", async () => {
  const r = await call("/some-path-that-does-not-exist", "text/html");
  assert.equal(r.status, 404);
  assert.match(r.headers.get("Content-Type"), /^text\/html/);
  assert.match(await r.text(), /Page not found/);
});

test("other files pass through untouched", async () => {
  const r = await call("/llms.txt", "text/markdown");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Vary"), null);
});

test("HEAD on homepage with Markdown has headers and no body", async () => {
  const r = await call("/", "text/markdown", "HEAD");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^text\/markdown/);
  assert.equal(await r.text(), "");
});

test("/resume.json is JSON with CORS open for reads", async () => {
  const r = await call("/resume.json", "*/*");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^application\/json/);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(r.headers.get("Link"), /jsonresume\.org\/schema/);
  const data = await r.json();
  assert.equal(data.basics.name, "L. Jonathan Haas");
});

test("homepage returns resume.json for Accept: application/json", async () => {
  const r = await call("/", "application/json");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^application\/json/);
  assert.match(r.headers.get("Vary"), /Accept/);
  assert.equal(r.headers.get("Content-Location"), "/resume.json");
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "*");
  const data = await r.json();
  assert.ok(Array.isArray(data.work));
});

test("HEAD on homepage with JSON has headers and no body", async () => {
  const r = await call("/", "application/json", "HEAD");
  assert.match(r.headers.get("Content-Type"), /^application\/json/);
  assert.equal(await r.text(), "");
});

test("JSON negotiation leaves browsers, Markdown and agent mode alone", async () => {
  const browser = await call("/", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
  assert.match(browser.headers.get("Content-Type"), /^text\/html/);
  const md = await call("/", "text/markdown, application/json");
  assert.match(md.headers.get("Content-Type"), /^text\/markdown/);
  const agent = await (await call("/?mode=agent", "application/json")).json();
  assert.equal(agent.mode, "agent");
  const other = await call("/about/", "application/json");
  assert.match(other.headers.get("Content-Type"), /^text\/html/);
});

test("Accept parsing for JSON respects q-values", () => {
  assert.equal(prefersJson("application/json"), true);
  assert.equal(prefersJson("application/json, text/html;q=0.5"), true);
  assert.equal(prefersJson("text/html, application/json;q=0.9"), false);
  assert.equal(prefersJson("application/json;q=0"), false);
  assert.equal(prefersJson("*/*"), false);
});

test("Accept parsing respects q-values", () => {
  assert.equal(prefersMarkdown("text/markdown"), true);
  assert.equal(prefersMarkdown("text/markdown, text/html;q=0.9"), true);
  assert.equal(prefersMarkdown("text/html, text/markdown;q=0.5"), false);
  assert.equal(prefersMarkdown("text/markdown;q=0"), false);
  assert.equal(prefersMarkdown("*/*"), false);
  assert.equal(prefersMarkdown(""), false);
});

test("Worker entry gives the same answers as the Pages middleware", async () => {
  const { default: worker } = await import("../src/worker.js");
  const env = { ASSETS: { fetch: (r) => serve(typeof r === "string" || r instanceof URL ? String(r) : r.url) } };
  const md = await worker.fetch(new Request("https://jonathan.jawnhaas.xyz/", { headers: { Accept: "text/markdown" } }), env);
  assert.match(md.headers.get("Content-Type"), /^text\/markdown/);
  assert.match(md.headers.get("Vary"), /Accept/);
  const missing = await worker.fetch(new Request("https://jonathan.jawnhaas.xyz/nope", { headers: { Accept: "text/markdown" } }), env);
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /404: page not found/);
});

test("Eleventy renders one shared header and footer on the homepage", async () => {
  const html = await (await call("/", "text/html")).text();
  assert.match(html, /<header class="top">/);
  assert.match(html, /<footer>/);
  assert.match(html, /Made with ❤️ in Philadelphia/);
  assert.match(html, /<a class="back-to-top" href="#top">Back to top/);
  assert.match(html, /<body id="top"/);
  assert.equal(html.match(/<header/g).length, 1);
  assert.equal(html.match(/<footer/g).length, 1);
});

test("every page gets the same generated header and footer", async () => {
  const home = await (await call("/", "text/html")).text();
  // The header marks the current page and points the language switch at this
  // page's translations, so compare it with those per-page parts taken out.
  const headerOf = (html) =>
    html.match(/<header[\s\S]*?<\/header>/)?.[0]
      .replace(/ aria-current="[^"]*"/g, "")
      .replace(/<nav class="lang-switch"[\s\S]*?<\/nav>/, "");
  const footerOf = (html) => html.match(/<footer[\s\S]*?<\/footer>/)?.[0];
  const header = headerOf(home);
  const footer = footerOf(home);
  assert.ok(header && footer);

  for (const path of ["/about/", "/contact/", "/privacy/"]) {
    const html = await (await call(path, "text/html")).text();
    assert.equal(headerOf(html), header, path);
    assert.equal(footerOf(html), footer, path);
  }

  const missing = await call("/nope", "text/html");
  assert.equal(missing.status, 404);
  const html = await missing.text();
  assert.equal(headerOf(html), header);
  assert.equal(footerOf(html), footer);
});

test("the 404 page rotates through hamsters", async () => {
  const html = await (await call("/nope", "text/html")).text();
  const figures = html.match(/<figure class="hamster"[^>]*>/g) || [];
  assert.ok(figures.length >= 4, "several hamsters");
  assert.equal(figures.filter((f) => !f.includes("hidden")).length, 1, "one shows without JavaScript");
  assert.match(html, /<script src="\/hamsters\.js" defer><\/script>/);
  assert.ok(read("hamsters.js").includes("next-hamster"));
});

test("Markdown responses don't get the HTML layout", async () => {
  const md = await (await call("/", "text/markdown")).text();
  assert.doesNotMatch(md, /<header/);
  assert.doesNotMatch(md, /<footer/);
});

test("every page source uses the shared layout instead of its own header and footer", () => {
  for (const f of readdirSync(new URL("content/", projectRoot))) {
    if (!/\.(md|njk)$/.test(f)) continue;
    const src = readSource(`content/${f}`);
    if (f.endsWith(".njk")) assert.match(src, /^---[\s\S]*?\nlayout: base\.njk\n/, f);
    assert.doesNotMatch(src, /<header|<footer|<!DOCTYPE/i, f);
  }
});

test("every Markdown page's .md copy is built from the page itself", () => {
  for (const slug of contentPages()) {
    const source = readSource(`content/${slug}.md`).replace(/^---[\s\S]*?\n---\n/, "");
    const md = read(`${slug}.md`);
    assert.match(md, /^# .+ · L\. Jonathan Haas\n/, slug);
    // Every paragraph of the page appears in the copy, with site links made absolute.
    for (const para of source.split(/\n\n+/).map((p) => p.trim()).filter(Boolean)) {
      assert.ok(md.includes(para.replace(/\]\(\//g, "](https://jonathan.jawnhaas.xyz/")), `${slug}: ${para.slice(0, 40)}`);
    }
    assert.doesNotMatch(md, /\]\(\/(?!\/)/, `${slug}: no site-relative links`);
    const html = read(`${slug}/index.html`);
    assert.match(html, new RegExp(`<link rel="alternate" type="text/markdown" href="/${slug}\\.md"`), slug);
  }
});

test("every Markdown page is listed in sitemap.xml and llms.txt", () => {
  const sitemap = read("sitemap.xml");
  const llms = read("llms.txt");
  for (const slug of contentPages()) {
    assert.match(sitemap, new RegExp(`<loc>https://jonathan\\.jawnhaas\\.xyz/${slug}/</loc>`), slug);
    assert.ok(llms.includes(`(https://jonathan.jawnhaas.xyz/${slug}.md)`), slug);
  }
  assert.match(sitemap, /<loc>https:\/\/jonathan\.jawnhaas\.xyz\/<\/loc>/);
  assert.doesNotMatch(sitemap, /404/);
  assert.doesNotMatch(llms, /&#39;|&amp;|&quot;/, "llms.txt is not HTML-escaped");
  assert.doesNotMatch(read("index.md"), /&#39;|&amp;|&quot;/, "index.md is not HTML-escaped");
});

test("every inline script on every page is allowed by the CSP", () => {
  const csp = readSource("public/_headers").match(/Content-Security-Policy: (.*)/)[1];
  const htmlFiles = (dir = "") =>
    readdirSync(new URL(dir || ".", outputRoot), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? htmlFiles(`${dir}${e.name}/`) : e.name.endsWith(".html") ? [`${dir}${e.name}`] : []
    );
  for (const f of htmlFiles()) {
    const html = read(f);
    assert.doesNotMatch(html, /\sstyle="/, `${f}: no inline style attributes`);
    for (const [, attrs, body] of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/application\/ld\+json/.test(attrs)) continue; // data, not script
      const hash = createHash("sha256").update(body).digest("base64");
      assert.ok(csp.includes(`'sha256-${hash}'`), `${f}: inline script sha256-${hash} missing from CSP`);
    }
  }
});

test("old Spanish and Chinese addresses redirect to the English pages", async () => {
  for (const [from, to] of [["/es/", "/"], ["/zh/", "/"], ["/es", "/"], ["/es/about/", "/about/"], ["/zh/contact/", "/contact/"]]) {
    const r = await call(from, "text/html");
    assert.equal(r.status, 301, from);
    assert.equal(r.headers.get("Location"), to, from);
  }
  const r = await call("/essays/", "text/html");
  assert.notEqual(r.status, 301, "only /es and /zh themselves redirect");
});

test("any page returns its Markdown for Accept: text/markdown", async () => {
  const r = await call("/about/", "text/markdown");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^text\/markdown/);
  assert.match(r.headers.get("Vary"), /Accept/);
  assert.match(await r.text(), /^# About · L\. Jonathan Haas/);
  const html = await call("/about/", "text/html");
  assert.match(html.headers.get("Content-Type"), /^text\/html/);
  assert.match(html.headers.get("Vary"), /Accept/);
});

test("repo files like the README aren't published", () => {
  assert.equal(existsSync(new URL("README.md", outputRoot)), false);
  assert.equal(existsSync(new URL("es/", outputRoot)), false);
});
