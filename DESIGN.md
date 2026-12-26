# TechBlog design direction

Since 2026-11-19 the blog runs on the shared **Reader shell** (see [READER.md](READER.md)); it is the
pilot and the source of truth for the shell files. The earlier PC98 terminal window direction (seed
1df06217) was retired with the 2026-11-11 UX review: its 8–10px labels, hidden phone navigation,
clipped ASCII banner and fixed clock/memory values did not meet the shared floor.

## Identity (2026-12-11): editorial magazine

The tech blog reads like a printed magazine: black on white with one bold red, serif headlines, an issue-style
masthead and large article numbers. The look lives in `src/app/editorial.css`, which re-points the Reader shell
tokens; `src/app/reader-shell.css` stays the shared source file.

- Fonts (`next/font/google`): Fraunces (optical size axis) for the masthead, headlines and section titles; Anuphan
  (Thai and Latin) for reading and controls, so Thai text has a real face; Geist Mono for code only.
- Palette, light / dark (text pairs checked with the WCAG formula):
  - page `#ffffff` / `#0d0d0d`, panels `#f4f4f4` / `#181818`, text `#111111` / `#f2f2f2` (18.9:1 / 17.4:1)
  - muted `#555555` / `#a8a8a8`: 7.5:1 page, 6.8:1 panel / 8.2:1 page, 7.5:1 panel
  - red `#c8102e` / `#ff5a5f` for links, numbers, the eyebrow and the focus ring: 5.9:1 page, 5.4:1 panel /
    6.4:1 page, 5.8:1 panel; the button is red with white text 5.9:1 / `#0d0d0d` text 6.4:1
  - tags `#333333` on `#ececec` 10.7:1 / `#d0d0d0` on `#262626` 9.8:1; field edges `#767676` / `#8a8a8a`
    4.5:1 / 5.6:1 on the page
- Shapes: square buttons, chips, tags and code blocks; heavy black rules above sections, the article head and the
  pager; the newest-article box has a red top rule.
- **Signature: masthead and article numbers.** The top bar is a masthead: an 8px rule, "Tech Blog" centred in
  Fraunces, the author as a small-caps dateline, a double rule, and the sections centred below in tracked capitals
  (the current one underlined in red). The whole masthead stays sticky above 640px, like the shared bar. Article lists carry large red
  serif numbers (01, 02 …) from a CSS counter; they are decorative (`content: … / ""`). Articles open with a red drop
  cap (Latin text only).

## Product world
A local MDX technical notebook: open one carefully written implementation note, not a content
marketing dashboard.

## Pages
- `/`: head (one sentence on what the notes cover), beside it from 900px wide the newest note's first code block (or its excerpt)
  with a link; below 900px the list comes first and the preview is hidden. Then the three newest notes, every topic with its count.
- `/blog`: search (`?q=`), topic chips (`?tag=`), a result count, rows, and empty states for "no articles
  yet" and "nothing matches".
- `/blog/<slug>`: back link, tags, title, excerpt as lede, date, reading time and author, the MDX body in
  prose styles with a copy button on code blocks, share links, previous/next in index order.
- `/contact`: the author's profile, skills and experience as prose, with Email, LinkedIn and GitHub.

## Constraints
- Preserve local MDX routes and metadata without inventing article volume, readers or performance.
- Posts on the same date are ordered by title, so "latest" never depends on file names.
- Light and dark follow the system setting; forced colors keep every control visible.
- Feed: `/feed.xml` (RSS 2.0, prerendered from the same posts). It is linked in the footer and in every page head as
  `<link rel="alternate" type="application/rss+xml">`. There is no email signup: that needs a mailing-list provider the owner has not chosen.
