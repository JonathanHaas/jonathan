// Turns a Markdown page from content/ into the plain Markdown served at /<name>.md.
// The page's own file is the source, so the HTML page and its Markdown copy can't drift.

// Drop the front matter block at the top of a Markdown file.
export function stripFrontMatter(source) {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

// Make site-relative links absolute, since the Markdown is often read away from the site.
export function absolutizeLinks(markdown, siteUrl) {
  return markdown.replace(/\]\(\/(?!\/)/g, `](${siteUrl}/`);
}

export function pageMarkdown({ source, title, lede, note, url, site }) {
  const body = absolutizeLinks(stripFrontMatter(source).trim(), site.url);
  const out = [`# ${title} · ${site.name}`, ""];
  if (lede) out.push(lede, "");
  out.push(body, "");
  if (note) out.push(absolutizeLinks(note, site.url), "");
  out.push("## More information", "");
  out.push(`- [This page on the web](${site.url}${url})`);
  out.push(`- [Homepage](${site.url}/)`);
  out.push(`- [CV in Markdown](${site.url}/cv.md)`, "");
  return out.join("\n");
}
