import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, open, test } from "./fixtures";

// What the site should show is read from the article files themselves, not from the app.
const dir = join(__dirname, "..", "content", "blog");
const posts = readdirSync(dir)
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const text = readFileSync(join(dir, file), "utf8");
    const field = (name: string) =>
      text
        .split("\n")
        .find((line) => line.startsWith(`${name}: `))!
        .slice(name.length + 2);
    return {
      slug: file.replace(/\.mdx$/, ""),
      title: JSON.parse(field("title")) as string,
      date: JSON.parse(field("date")) as string,
      excerpt: JSON.parse(field("excerpt")) as string,
      tags: JSON.parse(field("tags")) as string[],
    };
  })
  // Newest first; the same day by title (what the Articles page promises).
  .sort((a, b) =>
    a.date !== b.date
      ? a.date < b.date
        ? 1
        : -1
      : a.title.localeCompare(b.title, "en", { sensitivity: "base" }),
  );
const tagged = (tag: string) => posts.filter((post) => post.tags.includes(tag));
const rpc = (method: string, params?: unknown) => ({ jsonrpc: "2.0", id: 3, method, params });
const count = (page: import("@playwright/test").Page) =>
  page.getByRole("status").filter({ hasText: /article/ });

test("home: the newest article is previewed, the latest three are listed and a topic opens the filtered list", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("link", { name: `Browse ${posts.length} articles` })).toBeVisible();
  await expect(page.getByLabel("Newest article preview").getByRole("link").first()).toHaveText(
    posts[0].title,
  );
  await expect(page.getByLabel("Newest article preview").getByRole("region")).toContainText(
    "function",
  );
  await expect(page.locator("#latest").locator("xpath=../..").getByRole("article")).toHaveCount(3);

  await page
    .getByRole("navigation", { name: "Browse by topic" })
    .getByRole("link", { name: /^testing/ })
    .click();
  await expect(page).toHaveURL(/\/blog\?tag=testing/);
  await expect(count(page)).toContainText(
    `Showing ${tagged("testing").length} of ${posts.length} articles in “testing”`,
  );
});

test("articles: search words, a topic and both together narrow the list, and the choice survives reload", async ({
  page,
}) => {
  await open(page, "/blog");
  await expect(count(page)).toHaveText(`${posts.length} articles`);

  await page.getByRole("searchbox", { name: "Search articles" }).fill("fetch");
  await page.getByRole("searchbox", { name: "Search articles" }).press("Enter");
  await expect(page).toHaveURL(/q=fetch/);
  const hits = posts.filter((post) =>
    `${post.title} ${post.excerpt} ${post.tags.join(" ")}`.toLowerCase().includes("fetch"),
  );
  await expect(count(page)).toContainText(`Showing ${hits.length} of ${posts.length}`);
  await expect(page.getByRole("article")).toHaveCount(hits.length);
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search articles" })).toHaveValue("fetch");
  await expect(page.getByRole("article")).toHaveCount(hits.length);

  // a topic on top of the search: the topic chip counts only what the search found
  await page
    .getByRole("navigation", { name: "Filter by topic" })
    .getByRole("link", { name: /^http/ })
    .click();
  await expect(page).toHaveURL(/tag=http/);
  await expect(page).toHaveURL(/q=fetch/);
  await expect(count(page)).toContainText("in “http”");

  await page.getByRole("searchbox", { name: "Search articles" }).fill("zzz-no-such-word");
  await page.getByRole("searchbox", { name: "Search articles" }).press("Enter");
  await expect(page.getByRole("heading", { name: "No articles match" })).toBeVisible();
  await page.getByRole("link", { name: "Show all articles" }).click();
  await expect(count(page)).toHaveText(`${posts.length} articles`);
});

test("an article shows its text and code, share links and a way to the next one", async ({
  page,
  request,
}) => {
  const post = posts[1];
  await open(page, `/blog/${post.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(post.title);
  for (const tag of post.tags)
    await expect(page.getByText(tag, { exact: true }).first()).toBeVisible();
  await expect(page.locator("article pre").first()).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const shown = (await page.locator("article pre code").first().innerText()).trimEnd();
  await page.getByRole("button", { name: "Copy code" }).first().click();
  await expect(page.getByRole("button", { name: "Copied" }).first()).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).trimEnd()).toBe(shown);
  const share = page.getByRole("group", { name: "Share this article" });
  expect(await share.getByRole("link", { name: "Share on X" }).getAttribute("href")).toContain(
    encodeURIComponent(post.title).slice(0, 20),
  );
  await expect(share.getByRole("link", { name: "Share on LinkedIn" })).toHaveAttribute(
    "href",
    /linkedin\.com.*techblog\.bookchaowalit\.com%2Fblog%2F/,
  );

  const pager = page.getByRole("navigation", { name: "More articles" });
  await expect(pager.getByRole("link", { name: posts[0].title.slice(0, 20) })).toBeVisible();
  await pager.getByRole("link", { name: posts[2].title.slice(0, 20) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(posts[2].title);
  await page.getByRole("link", { name: "← All articles" }).click();
  await expect(count(page)).toHaveText(`${posts.length} articles`);

  const missing = await request.get("/blog/no-such-article");
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain("Page not found");
});

test("the RSS feed lists every article with a working link", async ({ request }) => {
  const answer = await request.get("/feed.xml");
  expect(answer.headers()["content-type"]).toContain("application/rss+xml");
  const xml = await answer.text();
  expect(xml.match(/<item>/g)).toHaveLength(posts.length);
  for (const post of posts)
    expect(xml).toContain(`<link>https://techblog.bookchaowalit.com/blog/${post.slug}</link>`);
  expect(xml.indexOf(posts[0].slug)).toBeLessThan(xml.indexOf(posts[posts.length - 1].slug));
  expect(await (await request.get(`/blog/${posts[0].slug}`)).text()).toContain(
    'type="application/rss+xml"',
  );
});

test("the about page opens from the top bar and shows the profile", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "About", exact: true }).first().click();
  await expect(page).toHaveURL(/\/contact/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Chaowalit");
  await expect(page.getByText("Next.js and React")).toBeVisible();
});

test("MCP: lists its tools and answers with the real articles, with a clear error for the unknown", async ({
  request,
}) => {
  const call = async (body: unknown) => (await request.post("/api/mcp", { data: body })).json();
  const text = (answer: { result: { content: { text: string }[] } }) =>
    JSON.parse(answer.result.content[0].text);

  const listed = await call(rpc("tools/list"));
  expect(listed.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    "get_tech_posts",
    "search_tech_content",
    "get_tech_post",
  ]);

  const all = text(await call(rpc("tools/call", { name: "get_tech_posts", arguments: {} })));
  expect(all.posts.map((post: { slug: string }) => post.slug)).toEqual(
    posts.map((post) => post.slug),
  );
  const some = text(
    await call(
      rpc("tools/call", { name: "get_tech_posts", arguments: { tag: "testing", limit: 2 } }),
    ),
  );
  expect(some.posts.map((post: { slug: string }) => post.slug)).toEqual(
    tagged("testing")
      .slice(0, 2)
      .map((post) => post.slug),
  );

  const found = text(
    await call(rpc("tools/call", { name: "search_tech_content", arguments: { query: "timer" } })),
  );
  expect(found.results.map((post: { slug: string }) => post.slug)).toContain(
    "pure-timer-transitions",
  );
  expect(
    text(
      await call(
        rpc("tools/call", { name: "search_tech_content", arguments: { query: "zzz-not-there" } }),
      ),
    ).results,
  ).toEqual([]);

  const one = text(
    await call(rpc("tools/call", { name: "get_tech_post", arguments: { slug: posts[0].slug } })),
  );
  expect(one.post.title).toBe(posts[0].title);
  expect(one.post.content.length).toBeGreaterThan(100);
  const missing = await call(
    rpc("tools/call", { name: "get_tech_post", arguments: { slug: "no-such-article" } }),
  );
  expect(missing.error.message).toMatch(/not found/i);
  expect((await call(rpc("tools/call", { name: "nope", arguments: {} }))).error.code).toBe(-32601);
  const bad = await request.post("/api/mcp", {
    data: Buffer.from("{broken"),
    headers: { "content-type": "application/json" },
  });
  expect(bad.status()).toBe(400);
});

test("MCP: other sites may call it from a browser (CORS)", async ({ request }) => {
  const answer = await request.post("/api/mcp", { data: rpc("initialize") });
  expect(answer.headers()["access-control-allow-origin"]).toBe("*");
  expect((await answer.json()).result.serverInfo.name).toBe("techblog");
});

test("security headers, 404 page, redirect of the old list, sitemap, robots and health", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
  });
  expect(home.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  const missing = await request.get("/no-such-page");
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain("Page not found");
  const moved = await request.get("/more-projects", { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect(moved.headers().location).toBe("https://bookchaowalit.com/");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const post of posts) expect(sitemap).toContain(`/blog/${post.slug}`);
  expect((await request.get("/robots.txt")).status()).toBe(200);
  expect((await (await request.get("/api/health")).json()).status).toBe("ok");
});
