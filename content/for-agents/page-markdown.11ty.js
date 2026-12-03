// Publishes each Markdown page in content/ at /<name>.md (e.g. /about.md), built
// from the same file as the HTML page.
import { readFileSync } from "node:fs";
import { pageMarkdown } from "../../src/page-markdown.js";

export const data = {
  pagination: { data: "collections.pages", size: 1, alias: "p" },
  permalink: (data) => `${data.p.page.fileSlug}.md`,
  layout: false,
  eleventyExcludeFromCollections: true,
};

export function render({ p, site }) {
  return pageMarkdown({
    source: readFileSync(p.page.inputPath, "utf8"),
    title: p.data.title,
    lede: p.data.lede,
    note: p.data.note,
    url: p.url,
    site,
  });
}
