// What the running site must refuse: script from the address bar, files outside the articles, framing by
// other sites, cross-origin reads beyond /api/mcp and a redirect that a caller can steer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { articles, asHtml, page, post, rpc, send } from "../server/client.mjs";

test("every answer carries the promised headers, also a missing page", async () => {
  for (const path of ["/", "/blog", `/blog/${articles[0].slug}`, "/contact", "/api/health", "/api/mcp", "/no-such-page"]) {
    const { headers } = await send(path);
    assert.equal(headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin", path);
    assert.equal(
      headers.get("content-security-policy"),
      "frame-ancestors 'self' https://bookchaowalit.com https://*.bookchaowalit.com",
      path,
    );
  }
});

test("only /api/mcp may be read from another site", async () => {
  for (const path of ["/", "/blog", "/api/health", "/feed.xml"]) {
    const response = await send(path, { headers: { origin: "https://evil.example" } });
    assert.equal(response.headers.get("access-control-allow-origin"), null, path);
  }
});

test("script in the search words or the topic is shown as text, never as markup", async () => {
  for (const attack of ['"><img src=x onerror=alert(1)>', "</script><script>alert(2)</script>"]) {
    for (const name of ["q", "tag"]) {
      const shown = await page(`/blog?${new URLSearchParams({ [name]: attack })}`);
      assert.equal(shown.status, 200);
      assert.ok(!shown.html.includes("<img src=x"), `${name}: ${attack}`);
      assert.ok(!shown.html.includes("<script>alert(2)"), `${name}: ${attack}`);
      if (name === "q") assert.ok(shown.html.includes(asHtml(attack)), "the words are still shown, escaped");
    }
  }
});

test("a slug cannot reach a file outside the articles", async () => {
  const [{ slug: real }] = articles;
  for (const slug of ["../../package", "../../README", "..\\..\\package", `./${real}`, `../blog/${real}`, ""]) {
    const answer = await rpc("tools/call", { name: "get_tech_post", arguments: { slug } });
    assert.equal(answer.error?.code, -32602, slug);
    assert.equal(answer.result, undefined, slug);
  }
  for (const path of ["/blog/..%2F..%2Fpackage", "/blog/%2e%2e%2f%2e%2e%2fREADME"]) {
    const shown = await page(path);
    assert.ok([400, 404].includes(shown.status), `${path}: ${shown.status}`);
  }
});

test("a parse error tells nothing about the server", async () => {
  const text = await (await post("{not json")).text();
  assert.deepEqual(JSON.parse(text), { jsonrpc: "2.0", error: { code: -32700, message: "Parse error" } });
});

test("health names the service and the commit only", async () => {
  assert.deepEqual(Object.keys(await (await send("/api/health")).json()).sort(), ["commit", "service", "status"]);
});

test("the old project list always redirects to the main site, whatever the caller adds", async () => {
  for (const path of ["/more-projects", "/more-projects?url=https://evil.example&next=//evil.example"]) {
    const response = await send(path);
    assert.equal(response.status, 308, path);
    assert.equal(new URL(response.headers.get("location")).origin, "https://bookchaowalit.com", path);
  }
});
