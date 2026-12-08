import { expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

// Console errors that are expected and not a deck problem.
const ALLOWED_ERRORS = [
  // Cloudflare Web Analytics beacon: injected on the live site only, often blocked by ad/DNS blockers
  /static\.cloudflareinsights\.com/,
  // BirdCLEF field recordings ship only with the local talk build (see .gitignore); the clip falls back to its image
  /\/assets\/birdclef\/field\//,
];

/** Collect page errors and console errors (minus the allowed ones). Call before page.goto. */
export function watchConsole(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const where = msg.location()?.url || "";
    const text = `${msg.text()} (${where})`;
    if (ALLOWED_ERRORS.some((re) => re.test(text))) return;
    errors.push(`console.error: ${text}`);
  });
  return errors;
}

/** Stop window.print() from opening a dialog (headful runs) and record that it was called. */
export async function stubPrint(page) {
  await page.addInitScript(() => {
    window.__printCalls = 0;
    window.print = () => { window.__printCalls++; };
  });
}

/**
 * Largest distance (CSS px) by which any visible element inside the slide sticks out of the
 * slide's box. 0 means everything fits on the stage. Notes are ignored; they are not shown on the slide.
 */
export function overflowOf(page, slideSelector) {
  return page.evaluate((sel) => {
    const s = document.querySelector(sel);
    if (!s) return { px: Infinity, what: `no element matches ${sel}` };
    const r = s.getBoundingClientRect();
    let worst = { px: 0, what: "" };
    for (const el of s.querySelectorAll("*")) {
      if (el.closest(".notes, [hidden]")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed") continue;
      const e = el.getBoundingClientRect();
      if (!e.width || !e.height) continue;
      const px = Math.max(r.top - e.top, e.bottom - r.bottom, r.left - e.left, e.right - r.right);
      if (px > worst.px) {
        worst = { px: Math.round(px), what: `<${el.tagName.toLowerCase()} class="${el.className}"> "${(el.textContent || "").trim().slice(0, 50)}"` };
      }
    }
    return worst;
  }, slideSelector);
}

/** Slide must be a sensible 16:9 stage and nothing may stick out of it (1px rounding allowed). */
export async function expectSlideFits(page, slideSelector, label) {
  const box = await page.locator(slideSelector).boundingBox();
  expect(box, `${label}: current slide has a box`).not.toBeNull();
  expect(Math.abs(box.width / box.height - 16 / 9), `${label}: stage is 16:9`).toBeLessThan(0.02);
  const vp = page.viewportSize();
  expect(box.width, `${label}: stage fits the viewport`).toBeLessThanOrEqual(vp.width + 1);
  expect(box.height, `${label}: stage fits the viewport`).toBeLessThanOrEqual(vp.height + 1);
  const o = await overflowOf(page, slideSelector);
  expect(o.px, `${label}: content overflows the stage by ${o.px}px: ${o.what}`).toBeLessThanOrEqual(1);
}

/** Page count of a PDF buffer. */
export async function pdfPageCount(buf) {
  const doc = await PDFDocument.load(buf);
  return doc.getPageCount();
}

/**
 * Press ArrowRight until the deck stops moving. readIndex() returns the 0-based current slide.
 * Checks the index only ever stays (a step reveal) or goes up by one, and that every slide is visited.
 * onSlide(index) runs on arrival at each slide.
 */
export async function stepThrough(page, { count, readIndex, onSlide, maxPresses = 200 }) {
  const visited = [await readIndex()];
  await onSlide(visited[0]);
  let still = 0;
  for (let i = 0; i < maxPresses && still < 30; i++) {
    const before = await readIndex();
    await page.keyboard.press("ArrowRight");
    const after = await readIndex();
    if (after === before) { still++; if (before === count - 1) break; continue; }
    still = 0;
    expect(after, `ArrowRight from slide ${before + 1} goes to the next slide`).toBe(before + 1);
    visited.push(after);
    await onSlide(after);
  }
  expect(visited, "every slide visited in order").toEqual(Array.from({ length: count }, (_, i) => i));
}
