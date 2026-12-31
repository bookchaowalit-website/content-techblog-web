// Calls the built site that tests/server/run.mjs started.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BASE = process.env.BASE_URL;
if (!BASE) throw new Error("Run these tests with `npm run test:server`.");

export const send = (path, init) => fetch(new Request(new URL(path, BASE), { redirect: "manual", ...init }));
export const page = async (path) => {
  const response = await send(path);
  return { status: response.status, headers: response.headers, html: await response.text() };
};
export const post = (body) => send("/api/mcp", { method: "POST", headers: { "content-type": "application/json" }, body });
export const rpc = async (method, params, id = 1) => (await post(JSON.stringify({ jsonrpc: "2.0", id, method, params }))).json();
export const tool = async (name, args) => {
  const answer = await rpc("tools/call", { name, arguments: args });
  if (!answer.result) throw new Error(`${name} failed: ${JSON.stringify(answer.error)}`);
  return JSON.parse(answer.result.content[0].text);
};

/** The article files themselves, so that expectations do not come from the app's own reader. */
const dir = fileURLToPath(new URL("../../content/blog", import.meta.url));
export const articles = readdirSync(dir)
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const [, head, ...body] = readFileSync(join(dir, file), "utf8").split(/^---$/m);
    const field = (name) => JSON.parse(head.split("\n").find((line) => line.startsWith(`${name}: `)).slice(name.length + 2));
    return { slug: file.replace(/\.mdx$/, ""), title: field("title"), tags: field("tags"), body: body.join("---").trim() };
  });

/** The article addresses that a list page links to, in the order shown. */
export const listed = (html) => [...html.matchAll(/class="rs-entry-link" href="\/blog\/([a-z0-9-]+)"/g)].map((match) => match[1]);
/** Text as React writes it into HTML. */
export const asHtml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
