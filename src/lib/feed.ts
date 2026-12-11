// The RSS 2.0 feed of the articles. Built from the same posts as the pages (src/lib/posts.ts).

export const FEED_PATH = "/feed.xml";
/** The head <link rel="alternate"> for the feed, as Next metadata `alternates.types`. */
export const FEED_TYPES = { "application/rss+xml": FEED_PATH };

export type FeedPost = { slug: string; title: string; date: string; excerpt: string; tags: string[] };

export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** "2026-10-15" becomes an RFC 822 date at midnight UTC, the form RSS readers expect. */
export function rfc822(date: string): string {
  return new Date(`${date}T00:00:00Z`).toUTCString();
}

/** Items in the order given (the loader sorts newest first). Each item links to its article and carries its excerpt. */
export function buildFeed(posts: FeedPost[], { site, title, description }: { site: string; title: string; description: string }): string {
  const items = posts.map((post) => {
    const link = `${site}/blog/${post.slug}`;
    return [
      "<item>",
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${escapeXml(link)}</link>`,
      `<guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `<pubDate>${rfc822(post.date)}</pubDate>`,
      `<description>${escapeXml(post.excerpt)}</description>`,
      ...post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`),
      "</item>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${escapeXml(title)}</title>`,
    `<link>${escapeXml(`${site}/`)}</link>`,
    `<description>${escapeXml(description)}</description>`,
    "<language>en</language>",
    ...(posts[0] ? [`<lastBuildDate>${rfc822(posts[0].date)}</lastBuildDate>`] : []),
    `<atom:link href="${escapeXml(`${site}${FEED_PATH}`)}" rel="self" type="application/rss+xml" />`,
    ...items,
    "</channel>",
    "</rss>",
    "",
  ].join("\n");
}
