// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ArticleView, HomeView, IndexView } from "@/components/blog-views";
import { Pre, textOf } from "@/components/mdx-pre";
import { getAllPosts, type PostMeta } from "@/lib/posts";
import Home from "@/app/page";
import BlogPage from "@/app/blog/page";
import BlogPostPage, { generateMetadata, generateStaticParams } from "@/app/blog/[slug]/page";
import ContactPage from "@/app/contact/page";
import sitemap from "@/app/sitemap";
import { GET as feedGet } from "@/app/feed.xml/route";
import nextConfig from "../next.config";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const post = (slug: string, title: string, tags: string[], date = "2026-10-15"): PostMeta => ({
  slug, title, date, tags, summary: `${title} summary`, excerpt: `${title} excerpt`, author: "Technical Notes", sizeBytes: 100, readingMinutes: 3,
});
const posts = [post("fetch", "Fetch contracts", ["fetch", "http", "testing"]), post("timers", "Pure timers", ["timers", "testing"]), post("dates", "Dates", ["dates"]), post("store", "Storage", ["testing"])];
const page = (node: React.ReactNode) => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<>{node}</>);
  return host;
};
const texts = (host: Element, selector: string) => [...host.querySelectorAll(selector)].map((el) => el.textContent);

describe("home", () => {
  it("shows the three newest notes, every topic with a count, and the shell frame", () => {
    const host = page(<HomeView posts={posts} />);
    expect(host.querySelector("h1")?.textContent).toBe("Notes from the implementation layer.");
    expect(host.querySelector(".rs-head .rs-button")?.textContent).toBe("Browse 4 articles");
    expect(texts(host, "#latest ~ * .rs-entry h3, .rs-entry h3")).toEqual(["Fetch contracts", "Pure timers", "Dates"]);
    expect(texts(host, ".rs-chip")).toEqual(["testing3", "dates1", "fetch1", "http1", "timers1"]);
    expect(host.querySelector('.rs-chip[href="/blog?tag=testing"]')).not.toBeNull();
    expect(host.querySelector('.rs-nav a[aria-current="page"]')).toBeNull();
    expect(host.querySelector('.rs-foot a[href="https://bookchaowalit.com/"]')?.textContent).toBe("More projects");
    expect(host.textContent).not.toMatch(/15:42:08|640K/);
  });

  it("puts the newest article's first code block beside the head, with a link to the article", () => {
    const host = page(<HomeView posts={posts} latest={{ post: posts[0], sample: { lang: "js", code: "const a = 1;" } }} />);
    expect(host.querySelector(".tb-hero .rs-head h1")?.textContent).toBe("Notes from the implementation layer.");
    expect(host.querySelector(".tb-preview-title a")?.getAttribute("href")).toBe("/blog/fetch");
    expect(host.querySelector(".tb-preview-code")?.textContent).toBe("const a = 1;");
    expect(host.querySelector('.tb-preview a[href="/blog/fetch"].rs-plain')?.textContent).toBe("Read the article");
  });

  it("cuts a long code block to 12 lines and falls back to the excerpt when there is no code", () => {
    const long = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
    const cut = page(<HomeView posts={posts} latest={{ post: posts[0], sample: { lang: "", code: long } }} />);
    expect(cut.querySelector(".tb-preview-code")?.textContent).toBe(`${Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n")}\n…`);
    const plain = page(<HomeView posts={posts} latest={{ post: posts[0], sample: null }} />);
    expect(plain.querySelector(".tb-preview-code")).toBeNull();
    expect(plain.querySelector(".tb-preview-excerpt")?.textContent).toBe("Fetch contracts excerpt");
  });

  it("links the feed from the footer", () => {
    const host = page(<HomeView posts={posts} />);
    expect(host.querySelector('.rs-foot a[href="/feed.xml"]')?.textContent).toBe("RSS");
  });

  it("does not crash and says so when there are no articles", () => {
    const host = page(<HomeView posts={[]} />);
    expect(host.querySelector(".rs-empty h2")?.textContent).toBe("No articles yet");
    expect(host.querySelector(".rs-head .rs-button")).toBeNull();
  });

  it("renders the real home page with its Blog schema", () => {
    const host = page(<Home />);
    expect(host.querySelector('script[type="application/ld+json"]')?.textContent).toContain('"@type":"Blog"');
    expect(host.querySelectorAll(".rs-entry").length).toBe(3);
  });
});

describe("article index", () => {
  it("lists every article with search, topic chips and a count", () => {
    const host = page(<IndexView posts={posts} />);
    expect(host.querySelector('.rs-nav a[aria-current="page"]')?.textContent).toBe("Articles");
    expect(host.querySelector(".rs-count")?.textContent).toBe("4 articles");
    expect(host.querySelectorAll(".rs-entry").length).toBe(4);
    expect(host.querySelector('.rs-chip[aria-current="page"]')?.textContent).toBe("All4");
    expect(host.querySelector(".rs-search a.rs-plain")).toBeNull();
  });

  it("narrows by query and tag, keeps the other one in links and the form, and offers Clear", () => {
    const host = page(<IndexView posts={posts} q="fetch" tag="testing" />);
    expect(texts(host, ".rs-entry h2")).toEqual(["Fetch contracts"]);
    expect(host.querySelector(".rs-count")?.textContent).toBe("Showing 1 of 4 articles in “testing” for “fetch”");
    expect(host.querySelector('.rs-chip[aria-current="page"]')?.getAttribute("href")).toBe("/blog?tag=testing&q=fetch");
    expect(host.querySelector('.rs-chip[href="/blog?q=fetch"]')?.textContent).toBe("All1");
    expect(host.querySelector<HTMLInputElement>('input[type="hidden"]')?.value).toBe("testing");
    expect(host.querySelector(".rs-search a.rs-plain")?.getAttribute("href")).toBe("/blog?tag=testing#rs-search-q");
  });

  it("counts each topic chip within the current search, so the number is what a click shows", () => {
    const host = page(<IndexView posts={posts} q="timers" />);
    expect(texts(host, ".rs-chip")).toEqual(["All1", "testing1", "timers1"]);
    const all = page(<IndexView posts={posts} />);
    expect(texts(all, ".rs-chip")).toEqual(["All4", "testing3", "dates1", "fetch1", "http1", "timers1"]);
    const unknown = page(<IndexView posts={posts} tag={"w".repeat(100)} />);
    expect(texts(unknown, ".rs-chip")).toEqual(["All4", "testing3", "dates1", "fetch1", "http1", "timers1"]);
    expect(unknown.querySelector(".rs-empty h2")?.textContent).toBe("No articles match");
    const none = page(<IndexView posts={posts} q="kubernetes" tag="http" />);
    expect(texts(none, ".rs-chip")).toEqual(["All0", "http0"]);
    expect(none.querySelector('.rs-chip[aria-current="page"]')?.textContent).toBe("http0");
  });

  it("shows an empty state with a way back when nothing matches, and another when there are no articles", () => {
    const none = page(<IndexView posts={posts} q="kubernetes" />);
    expect(none.querySelector(".rs-empty h2")?.textContent).toBe("No articles match");
    expect(none.querySelector(".rs-empty a")?.getAttribute("href")).toBe("/blog");
    expect(page(<IndexView posts={[]} />).querySelector(".rs-empty h2")?.textContent).toBe("No articles yet");
  });

  it("reads q and tag from the URL (first value, trimmed)", async () => {
    const host = page(await BlogPage({ searchParams: Promise.resolve({ q: [" dates ", "x"], tag: "dates" }) }));
    expect(texts(host, ".rs-entry h2")).toEqual(["Separate calendar dates from instants"]);
    expect(page(await BlogPage({ searchParams: Promise.resolve({}) })).querySelectorAll(".rs-entry").length).toBeGreaterThanOrEqual(5);
  });
});

describe("article", () => {
  it("renders the head, the body, share links and previous/next", () => {
    const host = page(<ArticleView post={posts[1]} previous={posts[0]} next={posts[2]}><p>Body</p></ArticleView>);
    // The article is not the index page: the Articles link is not marked as the current page.
    expect(host.querySelector('.rs-nav a[aria-current="page"]')).toBeNull();
    expect(host.querySelector(".rs-article-head h1")?.textContent).toBe("Pure timers");
    expect(texts(host, ".rs-meta li")).toEqual(["15 Oct 2026", "3 min read", "Technical Notes"]);
    expect(host.querySelector(".rs-prose")?.innerHTML).toBe("<p>Body</p>");
    expect(texts(host, ".rs-pager a")).toEqual(["PreviousFetch contracts", "NextDates"]);
    expect(texts(host, '[aria-label="Share this article"] a')).toEqual(["Share on X", "Share on LinkedIn"]);
  });

  it("renders a real article once, without repeating its title as a second h1", async () => {
    const [{ slug }] = generateStaticParams();
    const host = page(await BlogPostPage({ params: Promise.resolve({ slug }) }));
    expect(host.querySelectorAll("h1").length).toBe(1);
    expect(host.querySelector(".rs-prose pre[tabindex='0']")).not.toBeNull();
    expect(host.querySelector(".rs-copy")?.textContent).toBe("Copy code");
    expect(host.querySelectorAll(".rs-prose h1").length).toBe(0);
    expect(host.querySelector(".rs-pager")).not.toBeNull();
    expect((await generateMetadata({ params: Promise.resolve({ slug }) })).alternates?.canonical).toBe(`/blog/${slug}`);
  });

  it("returns not found metadata for an unknown slug and throws notFound for the page", async () => {
    expect((await generateMetadata({ params: Promise.resolve({ slug: "nope" }) })).title).toBe("Article not found");
    await expect(BlogPostPage({ params: Promise.resolve({ slug: "nope" }) })).rejects.toThrow();
  });

  it("copies a code block's text and says so", async () => {
    expect(textOf(["a", 1, null, false, <b key="b">c</b>])).toBe("a1c");
    expect(textOf(["a", <br key="br" />, "b"])).toBe("a\nb");
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(<Pre><code>{"const a = 1;"}</code></Pre>));
    const button = host.querySelector("button")!;
    await act(async () => button.click());
    expect(writeText).toHaveBeenCalledWith("const a = 1;");
    expect(button.textContent).toBe("Copied");
    expect(host.querySelector("[role=status]")?.textContent).toBe("Code copied");
    await act(async () => button.click());
    expect(host.querySelector("[role=status]")?.textContent).toBe("Could not copy the code");
    expect(button.textContent).toBe("Copy failed: select the code");
    expect(button.getAttribute("data-state")).toBe("failed");
    act(() => root.unmount());
  });
});

describe("MDX components", () => {
  it("compiles a Markdown table (GFM) into a real table inside the scroll region", async () => {
    const { compileArticle } = await import("@/lib/compile-article");
    const content = await compileArticle("| Tool | Use |\n| --- | --- |\n| fetch | HTTP |\n\n# Inner heading\n");
    const html = renderToStaticMarkup(<>{content}</>);
    expect(html).toContain('<div class="rs-table" role="region" aria-label="Table" tabindex="0"><table><thead><tr><th>Tool</th><th>Use</th></tr></thead>');
    expect(html).toContain("<td>fetch</td>");
    expect(html).toContain("<h2>Inner heading</h2>");
    expect(html).not.toContain("<h1");
  });

  it("applies the same h1 and table rules to raw JSX written in the article", async () => {
    const { compileArticle } = await import("@/lib/compile-article");
    const content = await compileArticle('<h1 id="raw">Raw heading</h1>\n\n<table><tbody><tr><td>raw</td></tr></tbody></table>\n\nInline <span>ok</span>\n');
    const html = renderToStaticMarkup(<>{content}</>);
    expect(html).toContain('<h2 id="raw">Raw heading</h2>');
    expect(html).not.toContain("<h1");
    expect(html).toContain('<div class="rs-table" role="region" aria-label="Table" tabindex="0"><table><tbody><tr><td>raw</td></tr></tbody></table></div>');
    expect(html).toContain("<span>ok</span>");
  });

  it("gives a raw JSX <pre> the code block: keyboard-scrollable with a copy button", async () => {
    const { compileArticle } = await import("@/lib/compile-article");
    const content = await compileArticle("<pre><code>npm run build</code></pre>\n");
    const html = renderToStaticMarkup(<>{content}</>);
    expect(html).toContain('<div class="rs-code"><pre tabindex="0"><code>npm run build</code></pre><button type="button" class="rs-copy"');
  });

  it("keeps a raw <pre>'s attributes, so #anchors, lang and aria-label still work", async () => {
    const { compileArticle } = await import("@/lib/compile-article");
    const content = await compileArticle('<pre id="example" lang="sh" aria-label="Build command"><code>npm run build</code></pre>\n');
    const html = renderToStaticMarkup(<>{content}</>);
    expect(html).toContain('<pre id="example" lang="sh" aria-label="Build command" tabindex="0"><code>npm run build</code></pre>');
  });

  it("copies a <br /> inside a raw <pre> as a line break", async () => {
    const { compileArticle } = await import("@/lib/compile-article");
    const content = await compileArticle("<pre><code>npm ci<br />npm test</code></pre>\n");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(<>{content}</>));
    await act(async () => host.querySelector<HTMLButtonElement>(".rs-copy")!.click());
    expect(writeText).toHaveBeenCalledWith("npm ci\nnpm test");
    act(() => root.unmount());
  });

  it("renders a content h1 as h2 (the page has one h1) and wraps tables in a scroll region", async () => {
    const { useMDXComponents } = await import("../mdx-components");
    const c = useMDXComponents({}) as Record<string, (props: { children?: React.ReactNode }) => React.ReactNode>;
    expect(renderToStaticMarkup(<>{c.h1({ children: "Part" })}</>)).toBe("<h2>Part</h2>");
    expect(renderToStaticMarkup(<>{c.table({ children: <tbody><tr><td>1</td></tr></tbody> })}</>)).toBe(
      '<div class="rs-table" role="region" aria-label="Table" tabindex="0"><table><tbody><tr><td>1</td></tr></tbody></table></div>',
    );
  });
});

describe("site", () => {
  it("renders About on the shell with a working email and no unverifiable claims", () => {
    const host = page(<ContactPage />);
    expect(host.querySelector('.rs-nav a[aria-current="page"]')?.textContent).toBe("About");
    expect(host.querySelector('a[href="mailto:bookchaowalit@gmail.com"]')).not.toBeNull();
    expect(host.innerHTML).not.toMatch(/example\.com|147\+|24 hours/);
    const region = host.querySelector('.rs-table[role="region"]')!;
    expect(region.getAttribute("aria-label")).toBe("Experience");
    expect(region.querySelectorAll("table th[scope=col]").length).toBe(3);
  });

  it("lists every page and article in the sitemap", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.slice(0, 3)).toEqual(["https://techblog.bookchaowalit.com/", "https://techblog.bookchaowalit.com/blog", "https://techblog.bookchaowalit.com/contact"]);
    expect(urls.length).toBe(3 + generateStaticParams().length);
  });

  it("redirects /more-projects permanently (308) to the hub", async () => {
    expect(await nextConfig.redirects!()).toContainEqual({ source: "/more-projects", destination: "https://bookchaowalit.com/", permanent: true });
  });

  it("ships no Vercel Analytics, placeholder verification or dead search URL", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).not.toMatch(/@vercel\/(analytics|speed-insights)|your-google-verification-code|\/search\?q=/);
    expect(layout).toContain("/blog?q={search_term_string}");
    expect(readFileSync("package.json", "utf8")).not.toContain("@vercel/analytics");
  });
});

describe("feed", () => {
  it("serves an RSS 2.0 feed with one item per article, on the site address", async () => {
    const response = await feedGet();
    expect(response.headers.get("Content-Type")).toBe("application/rss+xml; charset=utf-8");
    const xml = await response.text();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml.match(/<item>/g)?.length).toBe(getAllPosts().length);
    expect(xml).toContain('<atom:link href="https://techblog.bookchaowalit.com/feed.xml" rel="self"');
    expect(xml).toContain("<link>https://techblog.bookchaowalit.com/blog/");
  });
});
