// /blog/2026/12/rtpscope/: standalone page presented with postdeck (self-hosted under /assets/vendor/postdeck/).
import { writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { watchConsole, stubPrint, expectSlideFits, pdfPageCount, stepThrough } from "./helpers.mjs";

const URL = "/blog/2026/12/rtpscope/";
const ROOT = "article[data-postdeck]";

test.describe("rtpscope talk (postdeck)", () => {
  test("loads cleanly and validates", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto(URL);
    await page.waitForFunction(() => window.postdeck && document.querySelector(".pd-present"));
    const problems = await page.evaluate(() =>
      window.postdeck.validate().map((p) => `${p.code} ${p.level}: ${p.message}`));
    expect(problems, "postdeck.validate() reports no problems").toEqual([]);
    expect(await page.evaluate(() => window.postdeck.version)).toMatch(/^\d+\.\d+\.\d+$/);
    await page.waitForLoadState("load");
    expect(errors, "no console errors").toEqual([]);
  });

  test("present mode: every slide, nothing overflows, Esc exits", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto(URL);
    const present = page.locator("[data-postdeck-button] .pd-present button, .pd-present button").first();
    await expect(present).toBeVisible();
    await present.click();
    await expect.poll(() => page.evaluate(() => window.postdeck.presenting)).toBe(true);
    await expect(page.locator("html")).toHaveAttribute("data-pd-mode", "present");

    const count = await page.evaluate(() => window.postdeck.slides.length);
    expect(count, "deck has slides").toBeGreaterThan(1);
    // every slide is a <section> child of the root
    expect(count).toBe(await page.locator(`${ROOT} > section.pd-slide`).count());
    // the button starts at the slide nearest the top; from the top of the page that is slide 1
    expect(await page.evaluate(() => window.postdeck.index)).toBe(0);
    test.info().annotations.push({ type: "slides", description: String(count) });

    await stepThrough(page, {
      count,
      readIndex: () => page.evaluate(() => window.postdeck.index),
      onSlide: async (i) => {
        await expect(page.locator(".pd-cur")).toHaveCount(1);
        const curIs = await page.evaluate(() => window.postdeck.slides[window.postdeck.index] === document.querySelector(".pd-cur"));
        expect(curIs, `slide ${i + 1} is the shown slide`).toBe(true);
        await expectSlideFits(page, ".pd-cur", `slide ${i + 1}/${count}`);
      },
    });

    // Esc closes notes or grid first, then exits; with neither open one press exits
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => window.postdeck.presenting)).toBe(false);
    await expect(page.locator("html")).not.toHaveAttribute("data-pd-mode", "present");
    await expect(page.locator(".pd-present button")).toBeVisible();
    expect(errors, "no console errors").toEqual([]);
  });

  test("Shift+F toggles present mode", async ({ page }) => {
    await page.goto(URL);
    await page.waitForFunction(() => window.postdeck);
    await page.keyboard.press("Shift+F");
    await expect.poll(() => page.evaluate(() => window.postdeck.presenting)).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => window.postdeck.presenting)).toBe(false);
  });

  test("print: one PDF page per slide", async ({ page }) => {
    const errors = watchConsole(page);
    await stubPrint(page);
    await page.goto(`${URL}?print`);
    await expect(page.locator("html")).toHaveAttribute("data-pd-mode", "print");
    await expect.poll(() => page.evaluate(() => window.__printCalls)).toBeGreaterThan(0);
    const count = await page.locator(`${ROOT} > section.pd-slide`).count();
    expect(count).toBeGreaterThan(1);

    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pdfPath = test.info().outputPath("rtpscope-talk.pdf");
    await writeFile(pdfPath, pdf);
    await test.info().attach("rtpscope-talk.pdf", { path: pdfPath, contentType: "application/pdf" });
    const pages = await pdfPageCount(pdf);
    test.info().annotations.push({ type: "pdf pages", description: `${pages} for ${count} slides` });
    expect(pages, "PDF pages == slides").toBe(count);
    expect(errors, "no console errors").toEqual([]);
  });

  test("the call opens with camera and mic off, and #sources opens the table", async ({ page }) => {
    await page.goto(URL);
    const href = await page.locator("[data-demo-open]").getAttribute("href");
    expect(href).toContain("room=talk");
    expect(href).not.toMatch(/(cam|mic)=on/);
    const table = page.locator("#sources table");
    await expect(table).toBeHidden();
    await page.goto(`${URL}#sources`);
    await expect(table).toBeVisible();
  });

  test("T and the header button share the site's theme setting", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(URL);
    const theme = () => page.evaluate(() => [document.documentElement.getAttribute("data-theme"), localStorage.getItem("chrisdeso-theme")]);
    await page.keyboard.press("t");
    expect(await theme()).toEqual(["dark", "dark"]);
    await page.locator(".theme-toggle").click();
    expect(await theme()).toEqual([null, null]);
    await page.goto(`${URL}?theme=dark`);
    expect(await theme(), "?theme= is not saved").toEqual(["dark", null]);
  });

  test("without JavaScript the talk is still readable", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(URL);
    const root = page.locator(ROOT);
    await expect(root).toBeVisible();
    await expect(root.locator("h1").first()).toBeVisible();
    const headings = root.locator(":scope > section h2");
    expect(await headings.count()).toBeGreaterThan(1);
    // the title slide's wordmark is for the slides only; the post has its own title
    for (const h of await headings.all()) {
      if (await h.evaluate((el) => !el.closest("[data-only='slides']"))) await expect(h).toBeVisible();
    }
    // step reveals are not hidden when nothing will reveal them
    for (const s of await root.locator("[data-step]").all()) {
      if (await s.evaluate((el) => !el.closest("[hidden], .notes, [data-only='slides']"))) {
        await expect(s).toBeVisible();
      }
    }
    expect(await page.locator(".pd-present").count(), "no Present button without JS").toBe(0);
    await ctx.close();
  });
});
