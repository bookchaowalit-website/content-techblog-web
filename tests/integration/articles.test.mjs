// The article files, the MCP route, the pages, the feed and the sitemap of one running build agree.
import assert from "node:assert/strict";
import { test } from "node:test";
import { articles, asHtml, listed, page, send, tool } from "../server/client.mjs";

const SITE = "https://techblog.bookchaowalit.com";
const slugs = (list) => list.map((item) => item.slug).sort();

test("MCP, the Articles page, the feed and the sitemap list exactly the article files", async () => {
  const { posts } = await tool("get_tech_posts", { limit: 50 });
  assert.deepEqual(slugs(posts), slugs(articles));
  const order = posts.map((post) => post.slug);
  assert.deepEqual(listed((await page("/blog")).html), order, "the page shows them in the same order");

  const feed = await (await send("/feed.xml")).text();
  assert.deepEqual([...feed.matchAll(/<link>[^<]*\/blog\/([^<]+)<\/link>/g)].map((match) => match[1]), order);
  const sitemap = await (await send("/sitemap.xml")).text();
  assert.deepEqual(
    [...sitemap.matchAll(/<loc>([^<]*\/blog\/[^<]+)<\/loc>/g)].map((match) => match[1]).sort(),
    slugs(articles).map((slug) => `${SITE}/blog/${slug}`),
  );
});

test("every article that MCP returns has a page with its title, and the body is the file's text", async () => {
  for (const { slug, title, body } of articles) {
    const answer = await tool("get_tech_post", { slug });
    assert.equal(answer.post.title, title, slug);
    assert.equal(answer.post.content.trim(), body, slug);
    const shown = await page(`/blog/${slug}`);
    assert.equal(shown.status, 200, slug);
    assert.ok(shown.html.includes(`>${asHtml(title)}</h1>`), `${slug}: the title is the page heading`);
    assert.ok(shown.html.includes(`rel="canonical" href="${SITE}/blog/${slug}"`), `${slug}: canonical address`);
  }
});

test("a search gives the same articles over MCP and on the Articles page", async () => {
  const [tag] = articles[0].tags;
  const word = articles[0].title.split(" ")[0];
  for (const query of [word, `${word} ${tag}`, tag.toUpperCase(), "no-such-word-anywhere"]) {
    const { results } = await tool("search_tech_content", { query });
    const shown = await page(`/blog?${new URLSearchParams({ q: query })}`);
    assert.equal(shown.status, 200, query);
    assert.deepEqual(listed(shown.html), results.map((post) => post.slug), query);
    assert.equal(results.length > 0, query !== "no-such-word-anywhere", query);
  }
});

test("a topic gives the same articles over MCP and on the Articles page", async () => {
  for (const tag of new Set(articles.flatMap((article) => article.tags))) {
    const { posts } = await tool("get_tech_posts", { tag, limit: 50 });
    assert.deepEqual(slugs(posts), slugs(articles.filter((article) => article.tags.includes(tag))), tag);
    assert.deepEqual(listed((await page(`/blog?${new URLSearchParams({ tag })}`)).html), posts.map((post) => post.slug), tag);
  }
});
