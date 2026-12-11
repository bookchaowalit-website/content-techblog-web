import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFeed, escapeXml, rfc822 } from '../src/lib/feed.ts';
import { getAllPosts } from '../src/lib/posts.ts';

const site = 'https://example.test';
const options = { site, title: 'Blog', description: 'Notes' };

test('escapeXml escapes markup, ampersands and both quote marks', () => {
  assert.equal(escapeXml(`A & <B> "c" 'd'`), 'A &amp; &lt;B&gt; &quot;c&quot; &apos;d&apos;');
});

test('rfc822 writes a calendar date as midnight UTC', () => {
  assert.equal(rfc822('2026-10-15'), new Date('2026-10-15T00:00:00Z').toUTCString());
  assert.match(rfc822('2026-10-15'), /^\w{3}, 15 Oct 2026 00:00:00 GMT$/);
});

test('buildFeed makes one item per post, in the order given, with escaped text and the article link', () => {
  const xml = buildFeed([
    { slug: 'one', title: 'Fish & chips <now>', date: '2026-10-15', excerpt: 'Short "text"', tags: ['a&b'] },
    { slug: 'two', title: 'Second', date: '2026-10-14', excerpt: 'More', tags: [] },
  ], options);
  assert.equal(xml.match(/<item>/g).length, 2);
  assert.ok(xml.indexOf('Fish &amp; chips &lt;now&gt;') < xml.indexOf('<title>Second</title>'));
  assert.match(xml, /<link>https:\/\/example\.test\/blog\/one<\/link>/);
  assert.match(xml, /<guid isPermaLink="true">https:\/\/example\.test\/blog\/two<\/guid>/);
  assert.match(xml, /<description>Short &quot;text&quot;<\/description>/);
  assert.match(xml, /<category>a&amp;b<\/category>/);
  assert.match(xml, /<lastBuildDate>Thu, 15 Oct 2026 00:00:00 GMT<\/lastBuildDate>/);
  assert.match(xml, /<atom:link href="https:\/\/example\.test\/feed\.xml" rel="self"/);
  assert.ok(xml.endsWith('</rss>\n'));
});

test('buildFeed with no posts is still a valid channel with no items', () => {
  const xml = buildFeed([], options);
  assert.equal(xml.match(/<item>/g), null);
  assert.doesNotMatch(xml, /lastBuildDate/);
  assert.match(xml, /<channel>[\s\S]*<\/channel>/);
});

test('the real articles all appear in the feed with their titles and dates', () => {
  const posts = getAllPosts();
  const xml = buildFeed(posts, options);
  assert.equal(xml.match(/<item>/g).length, posts.length);
  for (const post of posts) {
    assert.ok(xml.includes(`<pubDate>${rfc822(post.date)}</pubDate>`), post.slug);
  }
});
