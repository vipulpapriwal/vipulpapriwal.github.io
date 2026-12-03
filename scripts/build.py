#!/usr/bin/env python3
"""Regenerate index.html from manifest.json.

Add a piece: drop a WebP and a 600px thumbnail into img/<section>/,
append an entry to manifest.json, then run this script from the repo root.
"""

import json
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "manifest.json"

SECTIONS = [
    {
        "id": "ebg",
        "key": "ebhagavadgeeta",
        "num": "01",
        "name": "eBhagavadGeeta",
        "cls": "w-ebg",
        "idea": "The Bhagavad Gita, one shloka a day for 700 days, built as warm miniature dioramas.",
        "href": "https://x.com/eBhagavadGeeta",
        "follow": "Follow @eBhagavadGeeta on X",
        "per": 2,
    },
    {
        "id": "bh",
        "key": "bharatamverse",
        "num": "02",
        "name": "bhāratamverse",
        "cls": "w-bh",
        "idea": "A world page. Everything that shapes us, politics included, looked at toward one idea: the Earth as one.",
        "href": "https://x.com/bharatamverse",
        "follow": "Follow @bharatamverse on X",
        "per": 2,
    },
    {
        "id": "ps",
        "key": "psychsync",
        "num": "03",
        "name": "Psych Sync",
        "cls": "w-ps",
        "idea": "POVz: the world through other eyes. A mantis shrimp, a chameleon, a spider. Plus visuals on how the mind sees.",
        "href": "https://x.com/psychsync_",
        "follow": "Follow @psychsync_ on X",
        "per": 2,
    },
    {
        "id": "photo",
        "key": "photography",
        "num": "04",
        "name": "Photography",
        "cls": "w-ph",
        "idea": "My own photographs. Camera, not AI.",
        "href": "https://mallow.art/u/vipul",
        "follow": "Mallow",
        "per": 3,
    },
]

HERO = [("ebg", 1), ("bh", 2), ("ps", 1)]


def esc(value):
    return escape(str(value), quote=True)


def rows_of(items, per):
    return [items[i : i + per] for i in range(0, len(items), per)]


def figure(it, sid, sizes):
    w, h = it["web_size"]
    tw, th = it["thumb_size"]
    ratio = f"{w / h:.4f}"
    wide = " wide" if w / h >= 1.15 else ""
    num = f"{it['order']:02d}"
    pid = f"p-{sid}-{num}"
    title = esc(it["title"])
    alt = esc(it["alt"])
    srcset = f"{esc(it['thumb'])} {tw}w, {esc(it['web'])} {w}w"
    # Phones and touch screens only get the 600px file. Desktops keep the srcset,
    # so a large screen can still choose the full file when the slot needs it.
    phone = "(max-width: 760px), (hover: none) and (pointer: coarse)"
    return f"""<figure class="piece{wide}" style="--r:{ratio}">
  <button class="open" type="button" id="{pid}" data-id="{pid}" data-section="{sid}" data-order="{it['order']}" data-num="{num}" data-title="{title}" data-alt="{alt}" data-full="{esc(it['web'])}" data-thumb="{esc(it['thumb'])}" data-w="{w}" data-h="{h}" aria-label="Open “{title}” larger">
    <picture>
      <source media="{phone}" srcset="{esc(it['thumb'])}">
      <img src="{esc(it['thumb'])}" srcset="{srcset}" sizes="{sizes}" width="{w}" height="{h}" alt="{alt}" loading="lazy" decoding="async">
    </picture>
  </button>
  <figcaption><span class="n">{num}</span> {title}</figcaption>
</figure>"""


def section_html(meta, items):
    per = meta["per"]
    sizes = (
        "(max-width: 760px) 46vw, (min-width: 1400px) 420px, 30vw"
        if per == 3
        else "(max-width: 760px) 46vw, (min-width: 1400px) 620px, 42vw"
    )
    rows = []
    for row in rows_of(items, per):
        single = " single" if len(row) == 1 else ""
        body = "\n".join(figure(it, meta["id"], sizes) for it in row)
        rows.append(f'<div class="row{single}">\n{body}\n</div>')
    grid = "\n".join(rows)
    return f"""<section class="world {meta['cls']}" id="{meta['id']}" aria-labelledby="{meta['id']}-h">
  <header class="world-head">
    <p class="num" aria-hidden="true">{meta['num']}</p>
    <div>
      <h2 id="{meta['id']}-h">{esc(meta['name'])}</h2>
      <p class="idea">{esc(meta['idea'])}</p>
      <a class="xlink" href="{meta['href']}" rel="noopener" target="_blank">{esc(meta['follow'])} <span aria-hidden="true">→</span></a>
    </div>
  </header>
  <div class="grid">
{grid}
  </div>
</section>"""


def hero_html(by_key):
    cards = []
    for i, (sid, order) in enumerate(HERO):
        meta = next(s for s in SECTIONS if s["id"] == sid)
        it = next(it for it in by_key[meta["key"]] if it["order"] == order)
        tw, th = it["thumb_size"]
        pri = ' fetchpriority="high"' if i == 0 else ""
        cards.append(
            f'<a href="#{sid}" class="ht"><img src="{esc(it["thumb"])}" width="{tw}" height="{th}" alt=""{pri} decoding="async"><span>{meta["num"]} {esc(meta["name"])}</span></a>'
        )
    first = next(it for it in by_key["ebhagavadgeeta"] if it["order"] == 1)
    return "\n".join(cards), first["thumb"]


def main():
    data = json.loads(MANIFEST.read_text())
    by_key = {s["key"]: [] for s in SECTIONS}
    for it in data["items"]:
        blob = " ".join(str(it.get(k, "")) for k in ("web", "thumb", "title"))
        if "edge-of-the-ghat" in blob:
            raise SystemExit("manifest still contains the excluded photograph")
        if it["section"] not in by_key:
            raise SystemExit(f"unknown section {it['section']}")
        web = ROOT / it["web"]
        thumb = ROOT / it["thumb"]
        if not web.is_file() or not thumb.is_file():
            raise SystemExit(f"missing image for {it['title']}: {it['web']}")
        by_key[it["section"]].append(it)
    for key in by_key:
        by_key[key].sort(key=lambda it: it["order"])

    heroes, lcp = hero_html(by_key)
    worlds = "\n".join(section_html(meta, by_key[meta["key"]]) for meta in SECTIONS)
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vipul Papriwal — AI artist building three visual worlds</title>
<meta name="description" content="Vipul Papriwal is an AI artist building three visual worlds: eBhagavadGeeta, bhāratamverse and Psych Sync. The photographs are camera, not AI.">
<link rel="canonical" href="https://vipulpapriwal.github.io/">
<meta property="og:type" content="website">
<meta property="og:title" content="Vipul Papriwal — AI artist building three visual worlds">
<meta property="og:description" content="Vipul Papriwal is an AI artist building three visual worlds: eBhagavadGeeta, bhāratamverse and Psych Sync. The photographs are camera, not AI.">
<meta property="og:url" content="https://vipulpapriwal.github.io/">
<meta property="og:image" content="https://vipulpapriwal.github.io/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Vipul Papriwal: three worlds, eBhagavadGeeta, bhāratamverse and Psych Sync">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@VipulPapriwal">
<meta name="twitter:title" content="Vipul Papriwal — AI artist building three visual worlds">
<meta name="twitter:description" content="Three visual worlds — eBhagavadGeeta, bhāratamverse and Psych Sync — and photographs made with a camera.">
<meta name="twitter:image" content="https://vipulpapriwal.github.io/og.jpg">
<meta name="twitter:image:alt" content="Vipul Papriwal: three worlds, eBhagavadGeeta, bhāratamverse and Psych Sync">
<meta name="theme-color" content="#12100e">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" href="favicon-32.png" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon-180.png">
<link rel="preload" href="fonts/unbounded.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{esc(lcp)}" as="image" fetchpriority="high">
<link rel="stylesheet" href="styles.css">
<script type="importmap">
{{
  "imports": {{
    "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
  }}
}}
</script>
</head>
<body>
<a class="skip" href="#main">Skip to the work</a>
<header class="bar">
  <a class="mark" href="#top" aria-label="VP, Vipul Papriwal, back to top">VP</a>
  <button type="button" class="menu-btn" aria-expanded="false" aria-controls="section-nav">Menu</button>
  <nav id="section-nav" aria-label="Sections"><ul><li><a href="#ebg"><span>01</span> eBhagavadGeeta</a></li><li><a href="#bh"><span>02</span> bhāratamverse</a></li><li><a href="#ps"><span>03</span> Psych Sync</a></li><li><a href="#photo"><span>04</span> Photography</a></li><li><a href="#about">About</a></li><li><a href="#contact">Contact</a></li></ul></nav>
  <div class="view-toggle" role="group" aria-label="3D gallery / Grid">
    <button type="button" id="view-grid" aria-pressed="true">Grid</button>
    <button type="button" id="view-3d" aria-pressed="false">3D gallery</button>
  </div>
</header>
<p id="view-status" class="view-status" role="status"></p>
<div class="stage" id="stage">
  <canvas id="hall" aria-hidden="true"></canvas>
  <div class="progress" id="progress"></div>
  <p class="sr" id="hall-help">The 3D gallery is a hall: three rooms and a window. Tab through the works. Enter opens one. Arrow keys move within a world. Escape closes it.</p>
  <div class="stage-ui">
    <p class="stage-label" id="stage-label" aria-live="polite">Hall</p>
    <div class="stage-actions">
      <button type="button" id="hall-back">Hall</button>
      <div role="group" aria-label="Arrange this room">
        <button type="button" data-layout="wall" aria-pressed="true">Wall</button>
        <button type="button" data-layout="grid" aria-pressed="false">Grid</button>
        <button type="button" data-layout="helix" aria-pressed="false">Helix</button>
      </div>
      <button type="button" id="walk-btn" aria-pressed="false" title="Walk with WASD. Click the hall to look. Escape leaves walk.">Walk</button>
    </div>
  </div>
</div>
<main id="main">
<section class="hero" id="top" aria-labelledby="name">
  <p class="kicker">Portfolio · 2026</p>
  <h1 id="name">Vipul<br>Papriwal</h1>
  <div class="hero-text">
    <p class="line">AI artist building three visual worlds.</p>
    <p class="voice">I make images with AI, and I say so. Three worlds, one idea each, built a little every day.</p>
  </div>
  <div class="hero-thumbs">{heroes}</div>
</section>
{worlds}
<section class="about" id="about" aria-labelledby="about-h">
  <p class="num rule" aria-hidden="true"></p>
  <div>
    <h2 id="about-h">About</h2>
    <p class="big">I make images with AI, and I say so.</p>
    <p>I write the idea, direct the image through many rounds with ChatGPT and Grok, choose what stays and sequence the pieces into series that run for months. The photographs are mine, taken with a camera.</p>
    <ul class="links">
      <li><a href="https://x.com/VipulPapriwal" rel="noopener" target="_blank">X · @VipulPapriwal</a></li>
      <li><a href="https://linktr.ee/Vipulpapriwal" rel="noopener" target="_blank">Linktree</a></li>
      <li><a href="https://mallow.art/u/vipul" rel="noopener" target="_blank">Mallow</a></li>
      <li><a href="https://x.com/eBhagavadGeeta" rel="noopener" target="_blank">@eBhagavadGeeta</a></li>
      <li><a href="https://x.com/bharatamverse" rel="noopener" target="_blank">@bharatamverse</a></li>
      <li><a href="https://x.com/psychsync_" rel="noopener" target="_blank">@psychsync_</a></li>
    </ul>
    <p><a class="pdf" href="Vipul_Papriwal_Portfolio.pdf" download>Download the portfolio as a PDF <span aria-hidden="true">↓</span></a></p>
  </div>
</section>
<section class="contact" id="contact" aria-labelledby="contact-h">
  <h2 id="contact-h">Commissions, collaborations, questions</h2>
  <a class="mail" href="mailto:veeepulll@gmail.com">veeepulll@gmail.com</a>
  <ul class="links">
    <li><a href="https://x.com/VipulPapriwal" rel="noopener" target="_blank">X · @VipulPapriwal</a></li>
    <li><a href="https://linktr.ee/Vipulpapriwal" rel="noopener" target="_blank">Linktree</a></li>
    <li><a href="https://mallow.art/u/vipul" rel="noopener" target="_blank">Mallow</a></li>
    <li><a href="https://x.com/eBhagavadGeeta" rel="noopener" target="_blank">@eBhagavadGeeta</a></li>
    <li><a href="https://x.com/bharatamverse" rel="noopener" target="_blank">@bharatamverse</a></li>
    <li><a href="https://x.com/psychsync_" rel="noopener" target="_blank">@psychsync_</a></li>
  </ul>
</section>
</main>
<footer class="foot">
  <p>© 2026 Vipul Papriwal. Images made with AI unless marked as photography.</p>
  <ul class="links">
    <li><a href="https://x.com/VipulPapriwal" rel="noopener" target="_blank">X · @VipulPapriwal</a></li>
    <li><a href="https://linktr.ee/Vipulpapriwal" rel="noopener" target="_blank">Linktree</a></li>
    <li><a href="https://mallow.art/u/vipul" rel="noopener" target="_blank">Mallow</a></li>
    <li><a href="#top">Back to top ↑</a></li>
  </ul>
</footer>
<dialog class="lb" aria-label="Image viewer">
  <div class="lb-in">
    <div class="lb-bar">
      <p class="lb-t"></p>
      <div class="lb-btns">
        <button type="button" class="lb-prev" aria-label="Previous image">←</button>
        <button type="button" class="lb-next" aria-label="Next image">→</button>
        <a class="lb-full" href="#" target="_blank" rel="noopener">Large image</a>
        <button type="button" class="lb-close" aria-label="Close viewer">Close ✕</button>
      </div>
    </div>
  </div>
</dialog>
<script src="main.js" defer></script>
</body>
</html>
"""
    (ROOT / "index.html").write_text(html)
    print(f"wrote index.html ({len(html)} bytes, {sum(len(v) for v in by_key.values())} works)")


if __name__ == "__main__":
    main()
