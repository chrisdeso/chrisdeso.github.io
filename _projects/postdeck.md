---
title: postdeck
href: https://github.com/chrisdeso/postdeck
summary: A small JavaScript library that turns a blog post into a slideshow on the same page, with speaker notes and print-to-PDF.
pitch: Write the talk once as a blog post, then press Present and give it as slides from the same page.
detail: Vanilla JavaScript (ES module + IIFE build) · esbuild · TypeScript types · Playwright + axe-core tests · zero runtime dependencies
result: 16.7 KB minified (7.3 KB gzip), no dependencies, published on npm as @chrisdeso/postdeck
status: shipped
year: 2026
featured: true
order: 1
stack: [JavaScript, TypeScript types, esbuild, Playwright]
links:
  code: https://github.com/chrisdeso/postdeck
  npm: https://www.npmjs.com/package/@chrisdeso/postdeck
---
Add one stylesheet and one script, put `data-postdeck` on the `<article>`, and the post
gets a Present button (or Shift+F). Each `<section>` or `<h2>` becomes a slide. It has
step-by-step reveals, speaker notes and a separate speaker window, swipe on phones, and
prints one slide per page. If the script fails to load, the page still reads as a post.

I pulled it out of the present mode I wrote for the BirdCLEF writeup and the rtpscope
talk. `npm install @chrisdeso/postdeck`, MIT licensed.
