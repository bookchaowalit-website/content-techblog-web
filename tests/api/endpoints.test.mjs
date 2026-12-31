// The site's own endpoints: /api/mcp, /api/health, /feed.xml and /sitemap.xml.
import assert from "node:assert/strict";
import { test } from "node:test";
import { articles, post, rpc, send, tool } from "../server/client.mjs";

test("health: 200 JSON that is never cached, and only GET", async () => {
  const response = await send("/api/health");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).status, "ok");
  assert.equal((await send("/api/health", { method: "POST" })).status, 405);
});

test("feed and sitemap: 200 with their content types", async () => {
  const feed = await send("/feed.xml");
  assert.equal(feed.status, 200);
  assert.equal(feed.headers.get("content-type"), "application/rss+xml; charset=utf-8");
  const sitemap = await send("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get("content-type"), /xml/);
});

test("MCP: GET describes the server, initialize answers with the caller's id", async () => {
  const about = await (await send("/api/mcp")).json();
  assert.equal(about.name, "techblog");
  assert.deepEqual(about.availableMethods, ["initialize", "tools/list", "tools/call"]);
  const answer = await rpc("initialize", {}, "call-7");
  assert.equal(answer.id, "call-7");
  assert.equal(answer.result.protocolVersion, "2024-11-05");
  assert.equal(answer.result.serverInfo.name, "techblog");
});

test("MCP: tools/list names the three tools and what each requires", async () => {
  const { result } = await rpc("tools/list");
  assert.deepEqual(result.tools.map((item) => [item.name, item.inputSchema.required ?? []]), [
    ["get_tech_posts", []],
    ["search_tech_content", ["query"]],
    ["get_tech_post", ["slug"]],
  ]);
});

test("MCP: the limit is kept between 1 and 50 and defaults to 10", async () => {
  const size = async (limit) => (await tool("get_tech_posts", { limit })).posts.length;
  const all = Math.min(10, articles.length);
  assert.equal(await size(1), 1);
  assert.equal(await size(2.9), 2);
  assert.equal(await size(-5), 1);
  assert.equal(await size("many"), all);
  assert.equal(await size(undefined), all);
});

test("MCP: a search without words finds nothing, and a long query is cut at 100 characters", async () => {
  for (const args of [{}, { query: "" }, { query: "   " }]) assert.deepEqual((await tool("search_tech_content", args)).results, []);
  assert.equal((await tool("search_tech_content", { query: "a".repeat(5000) })).query.length, 100);
});

test("MCP: unknown methods, tools and articles are errors with their codes", async () => {
  assert.equal((await rpc("resources/list")).error.code, -32601);
  assert.equal((await rpc(undefined)).error.code, -32601);
  assert.equal((await rpc("tools/call", { name: "delete_post" })).error.code, -32601);
  assert.equal((await rpc("tools/call")).error.code, -32601);
  const missing = await rpc("tools/call", { name: "get_tech_post", arguments: { slug: "no-such-article" } });
  assert.equal(missing.error.code, -32602);
  assert.equal(missing.result, undefined);
});

test("MCP: a body that is not a JSON request is a 400 parse error", async () => {
  for (const body of ["", "{not json", "null", "method=tools/list"]) {
    const response = await post(body);
    assert.equal(response.status, 400, body);
    assert.equal((await response.json()).error.code, -32700, body);
  }
});

test("MCP: other methods are refused, and the preflight allows a browser to call", async () => {
  for (const method of ["PUT", "PATCH", "DELETE"]) assert.equal((await send("/api/mcp", { method })).status, 405, method);
  const preflight = await send("/api/mcp", { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
  assert.equal(preflight.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
  assert.equal(preflight.headers.get("access-control-allow-headers"), "Content-Type, Authorization");
});
