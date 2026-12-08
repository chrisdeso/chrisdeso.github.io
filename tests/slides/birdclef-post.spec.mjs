// /blog/2026/12/listening-to-the-pantanal/: Jekyll post with `slides: true`, presented by the
// site's own assets/js/slides.js (section.slide markup, .current is the shown slide).
import { writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { watchConsole, stubPrint, expectSlideFits, pdfPageCount, stepThrough } from "./helpers.mjs";

const URL = "/blog/2026/12/listening-to-the-pantanal/";
const SLIDES = ".prose > section.slide";
const CURRENT = ".prose > section.slide.current";

const currentIndex = (page) =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)].findIndex((s) => s.classList.contains("current")), SLIDES);
const presenting = (page) => page.evaluate(() => document.body.classList.contains("presenting"));

test.describe("BirdCLEF post (slides.js)", () => {
  test("loads cleanly", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto(URL);
    await expect(page.locator(".present-btn")).toBeVisible();
    expect(await page.locator(SLIDES).count()).toBeGreaterThan(1);
    await page.waitForLoadState("load");
    expect(errors, "no console errors").toEqual([]);
  });

  test("present mode: every slide, nothing overflows, Esc exits", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto(URL);
    const count = await page.locator(SLIDES).count();
    test.info().annotations.push({ type: "slides", description: String(count) });

    await page.locator(".present-btn").click();
    await expect.poll(() => presenting(page)).toBe(true);
    await expect(page.locator(".present-btn")).toHaveAttribute("aria-pressed", "true");
    expect(await currentIndex(page), "starts at slide 1 from the top of the page").toBe(0);

    await stepThrough(page, {
      count,
      readIndex: () => currentIndex(page),
      onSlide: async (i) => {
        await expect(page.locator(CURRENT)).toHaveCount(1);
        await expect(page.locator(".slide-count")).toHaveText(`${i + 1} / ${count}`);
        await expectSlideFits(page, CURRENT, `slide ${i + 1}/${count}`);
      },
    });

    await page.keyboard.press("Escape");
    await expect.poll(() => presenting(page)).toBe(false);
    await expect(page.locator(".present-btn")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".site-header")).toBeVisible();
    expect(errors, "no console errors").toEqual([]);
  });

  test("Shift+F toggles present mode", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator(".present-btn")).toBeVisible();
    await page.keyboard.press("Shift+F");
    await expect.poll(() => presenting(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => presenting(page)).toBe(false);
  });

  test("print: one PDF page per slide", async ({ page }) => {
    const errors = watchConsole(page);
    await stubPrint(page);
    await page.goto(`${URL}?print`);
    await expect(page.locator("body")).toHaveClass(/\bprint-slides\b/);
    await expect.poll(() => page.evaluate(() => window.__printCalls)).toBeGreaterThan(0);
    const count = await page.locator(SLIDES).count();

    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pdfPath = test.info().outputPath("birdclef-post.pdf");
    await writeFile(pdfPath, pdf);
    await test.info().attach("birdclef-post.pdf", { path: pdfPath, contentType: "application/pdf" });
    const pages = await pdfPageCount(pdf);
    test.info().annotations.push({ type: "pdf pages", description: `${pages} for ${count} slides` });
    expect(pages, "PDF pages == slides").toBe(count);
    expect(errors, "no console errors").toEqual([]);
  });

  test("without JavaScript the post is readable", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(URL);
    await expect(page.locator(".prose .page-title")).toBeVisible();
    const slides = page.locator(SLIDES);
    expect(await slides.count()).toBeGreaterThan(1);
    for (const s of await slides.all()) {
      await expect(s).toBeVisible();
      // the title slide's h2 repeats the page's h1 and is hidden in the post
      if (await s.evaluate((el) => el.classList.contains("title-slide"))) continue;
      await expect(s.locator("h2").first()).toBeVisible();
    }
    expect(await page.locator(".present-btn").count(), "no Present button without JS").toBe(0);
    await ctx.close();
  });
});
