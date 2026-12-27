// The rtpscope talk as an entry in the Writing section, and the shortened lists on /job-search/.
import { test, expect } from "@playwright/test";
import { watchConsole } from "./helpers.mjs";

const POST = "/blog/2026/12/rtpscope/";

test.describe("rtpscope post in the Writing section", () => {
  for (const path of ["/blog/", "/"]) {
    test(`listed on ${path} and opens`, async ({ page }) => {
      await page.goto(path);
      const row = page.locator(`.post-row a[href="${POST}"]`).first();
      await expect(row).toBeVisible();
      const title = await row.textContent();
      await row.click();
      await expect(page).toHaveURL(new RegExp(`${POST}$`));
      await expect(page.locator("h1").first()).toHaveText(title);
    });
  }

  test("in the feed and the sitemap", async ({ request }) => {
    for (const path of ["/blog/feed.xml", "/sitemap.xml"]) {
      expect(await (await request.get(path)).text(), path).toContain(POST);
    }
  });

  test("the old URL redirects to the post", async ({ request }) => {
    const res = await request.get("/rtpscope/talk/");
    expect(res.status()).toBe(200);
    expect(await res.text()).toMatch(new RegExp(`http-equiv="refresh"[^>]*${POST}`));
  });

  test("no notes controls while the speaker notes are empty", async ({ page }) => {
    await page.goto(POST);
    await page.waitForFunction(() => document.querySelector(".pd-present"));
    const filled = await page.locator("aside.notes").evaluateAll((els) => els.filter((e) => e.textContent.trim()).length);
    test.skip(filled > 0, "speaker notes have been written");
    const notes = page.getByRole("button", { name: "Speaker notes" });
    await expect(notes).toHaveCount(0);
    await page.keyboard.press("Shift+F");
    await expect(page.getByRole("button", { name: "Next slide" })).toBeVisible();
    await expect(notes, "nor in the presenting toolbar").toHaveCount(0);
  });
});

test.describe("job search lists", () => {
  const LISTS = [["#js-open", "li"], ["#js-recent", "li"], ["#js-rows", "tr"]];

  test("show 5 items until expanded, under every track filter", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/job-search/");
    await page.locator("details.js-all > summary").click();
    for (const lane of ["all", "Support", "SWE", "Data"]) {
      await page.click(`#js-filters [data-lane="${lane}"]`);
      for (const [list, item] of LISTS) {
        const total = await page.locator(`${list} > ${item}`).count();
        const visible = page.locator(`${list} > ${item}:visible`);
        const button = page.locator(`button[aria-controls="${list.slice(1)}"]`);
        await expect(visible, `${lane} ${list}`).toHaveCount(Math.min(total, 5));
        if (total <= 5) { await expect(button).toBeHidden(); continue; }
        await expect(button).toHaveText(`Show all ${total}`);
        await button.click();
        await expect(visible).toHaveCount(total);
        await expect(button).toHaveText("Show fewer");
        await button.click();
        await expect(visible).toHaveCount(5);
      }
    }
    expect(errors, "no console errors").toEqual([]);
  });

  test("charts come right after the totals", async ({ page }) => {
    await page.goto("/job-search/");
    const top = (sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().top);
    const order = [await top("#js-stats"), await top("#js-chart"), await top("#js-open"), await top("#js-recent")];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    await expect(page.locator("#js-chart svg")).toBeVisible();
  });
});
