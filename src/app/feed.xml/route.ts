// GET /feed.xml: the RSS feed, prerendered at build time from the article loader.
import { SITE } from "@/components/blog-views";
import { buildFeed } from "@/lib/feed";
import { getAllPosts } from "@/lib/posts";

export const dynamic = "force-static";

export function GET() {
  const xml = buildFeed(getAllPosts(), {
    site: SITE,
    title: "Chaowalit Greepoke (Book) Tech Blog",
    description: "Technical articles on modern web development, React, Next.js and TypeScript, by Chaowalit Greepoke (Book).",
  });
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
