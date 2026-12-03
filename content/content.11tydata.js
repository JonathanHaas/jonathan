// Defaults for everything in content/, so a Markdown page only needs
// title, description and (optionally) lede in its front matter.
export default {
  layout: "page.njk",
  bodyClass: "interior",
  ogType: "website",
  date: "git Last Modified",
  eleventyComputed: {
    // <title>: "About · L. Jonathan Haas", unless a page sets fullTitle.
    documentTitle: (data) => data.fullTitle || `${data.title} · ${data.site.name}`,
    canonical: (data) => data.site.url + data.page.url,
    // Markdown pages also publish their source at /<name>.md.
    markdownUrl: (data) => data.markdownUrl || (data.page.inputPath.endsWith(".md") ? `/${data.page.fileSlug}.md` : undefined),
  },
};
