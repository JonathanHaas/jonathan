import { rm } from "node:fs/promises";
import markdownIt from "markdown-it";

// Folder layout:
//   content/     the pages you edit (Markdown) plus the homepage and 404 templates
//   _includes/   layouts and shared partials (header, footer, JSON-LD, hamster)
//   _data/       site settings and the CV view built from resume.json
//   public/      files copied to the site as-is (CSS, JS, fonts, images, PDF, _headers)
//   resume.json  the CV, the one place to edit experience, skills and education
export default function (eleventyConfig) {
  eleventyConfig.on("eleventy.before", () => rm("dist", { recursive: true, force: true }));

  eleventyConfig.addPassthroughCopy({ public: "/" });
  eleventyConfig.addPassthroughCopy("resume.json");

  const md = markdownIt({ html: true });
  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addFilter("mdInline", (s) => md.renderInline(s || ""));

  // Every Markdown page in content/ (About, Contact, Now, ...). Drives the
  // Markdown copies, sitemap.xml and llms.txt, so a new page shows up in all of them.
  eleventyConfig.addCollection("pages", (api) =>
    api.getFilteredByGlob("content/*.md").sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99) || a.url.localeCompare(b.url))
  );

  return {
    dir: { input: "content", includes: "../_includes", data: "../_data", output: "dist" },
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: false,
  };
}
