// The rtpscope talk as an entry in the Writing section, and /job-search/.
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

test.describe("job search ghosting and stage names", () => {
  // Quiet days are counted up to Mar 31, 2027.
  const row = (company, stages, outcome, updated) =>
    ({ company, role: "Engineer", lane: "Support", stages, outcome, via: null, applied: updated, updated });
  const FIXTURE = {
    generated: "2027-03-20",
    ghost_days: 30,
    applications: [
      row("Day 30", ["Applied"], "Pending", "2027-03-01"),
      row("Day 31", ["Applied"], "Pending", "2027-02-28"),
      row("Day 31 after a screen", ["Applied", "Recruiter screen"], "Pending", "2027-02-28"),
      row("Old offer", ["Applied", "Recruiter screen", "Hiring manager screen", "Assessment", "Panel / final round", "Offer"], "Pending", "2027-01-10"),
      row("Old withdrawal", ["Applied"], "Withdrawn", "2027-01-10"),
      row("Early silence", ["Applied"], "Ghosted", "2027-03-25"),
    ],
  };

  async function open(page, time) {
    await page.clock.setFixedTime(new Date(`2027-03-31T${time}`));
    await page.route("**/job-search/", async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const body = html.replace(/(<script id="js-data"[^>]*>)[^]*?(<\/script>)/,
        (_, start, end) => start + JSON.stringify(FIXTURE) + end);
      expect(body, "fixture data is in the page").toContain("Day 31 after a screen");
      await route.fulfill({ response, body });
    });
    await page.goto("/job-search/");
  }

  // Both ends of the day: the count follows the calendar, not the hour.
  for (const time of ["00:30:00", "23:30:00"]) {
    test(`pending turns into no response after day 30, at ${time}`, async ({ page }) => {
      const errors = watchConsole(page);
      await open(page, time);
      await page.locator("details.js-all > summary").click();
      await page.click('button[aria-controls="js-rows"]');
      await expect(page.locator("#js-open .js-co")).toHaveText(["Old offer", "Day 30"]);
      const status = (company) => page.locator("#js-rows tr", { has: page.getByText(company, { exact: true }) }).locator(".js-chip");
      await expect(status("Day 30")).toHaveText("Awaiting reply");
      await expect(status("Day 31")).toHaveText("No response");
      await expect(status("Day 31 after a screen")).toHaveText("No response");
      await expect(status("Old offer")).toHaveText("In process");
      await expect(status("Old withdrawal")).toHaveText("Withdrew");
      await expect(status("Early silence")).toHaveText("No response");
      // Dated on the first day it counts as no response.
      const event = page.locator("#js-recent li", { has: page.getByText("Day 31", { exact: true }) });
      await expect(event.locator("time")).toHaveText("Mar 31");
      // The charts use the same date, not the date of the last data edit.
      await page.click('#js-views [data-view="timeline"]');
      await expect(page.locator("#js-chart .jv-tl-today")).toHaveText("Mar 31");
      await expect(page.locator("#js-chart .jv-tl-q")).toHaveText(["80d", "30d"]);
      await page.click('#js-views [data-view="weekly"]');
      await expect(page.locator("#js-chart .jv-wk-sum")).toContainText("sent over 13 weeks");
      expect(errors, "no console errors").toEqual([]);
    });
  }

  test("the offer stage reads Offer / negotiation and is the last node of an open offer", async ({ page }) => {
    await open(page, "12:00:00");
    await expect(page.locator("#js-open .js-chip").first()).toHaveText("Offer / negotiation");
    await expect(page.locator("#js-funnel")).toContainText("Offer / negotiation");
    const nodes = page.locator("#js-chart .js-nodes text");
    await expect(nodes.filter({ hasText: "Offer / negotiation" })).toHaveCount(1);
    await expect(nodes.filter({ hasText: "In process" })).toHaveCount(0);
  });

  test("the Flow chart fits its box at 1280px", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, "12:00:00");
    await page.evaluate(() => document.fonts.ready);
    const extra = await page.locator("#js-chart").evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(extra, "px wider than the box").toBeLessThanOrEqual(0);
    const overlaps = await page.locator("#js-chart .js-nodes text").evaluateAll((els) => {
      const boxes = els.map((e) => [e.textContent, e.getBoundingClientRect()]);
      return boxes.flatMap(([a, p], i) => boxes.slice(i + 1)
        .filter(([, q]) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1)
        .map(([b]) => `${a} / ${b}`));
    });
    expect(overlaps, "overlapping labels").toEqual([]);
  });

  test("lists are complete when D3 does not load", async ({ page }) => {
    await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
    await open(page, "12:00:00");
    await expect(page.locator("#js-rows tr")).toHaveCount(FIXTURE.applications.length);
    await expect(page.locator("#js-chart")).toContainText("could not load");
  });

  test("a stored Ghosted outcome reads No response in every view", async ({ page }) => {
    await open(page, "12:00:00");
    await page.locator("details.js-all > summary").click();
    await expect(page.locator("#js-stats")).toContainText("No response / withdrew");
    await expect(page.locator("#js-chart .js-nodes")).toContainText("No response");
    await expect(page.locator(".aside")).toContainText('"No response" means more than');
    for (const view of ["flow", "timeline", "weekly"]) {
      await page.click(`#js-views [data-view="${view}"]`);
      expect(await page.locator("main").innerText(), view).not.toMatch(/ghost/i);
    }
  });
});

test.describe("job search charts", () => {
  for (const [name, script] of [["d3", /npm\/d3@/], ["d3-sankey", /d3-sankey/]]) {
    test(`says so when only ${name} fails to load`, async ({ page }) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route(script, (route) => route.abort());
      await page.goto("/job-search/");
      await expect(page.locator("#js-chart")).toContainText("This chart could not load");
      await expect(page.locator("#js-rows tr").first()).toBeAttached();
      expect(errors).toEqual([]);
    });
  }

  test("the theme button redraws the chart in the new colours", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/job-search/");
    const strand = page.locator("#js-chart .js-link").first();
    const before = await strand.getAttribute("stroke");
    await page.click(".theme-toggle");
    await expect(strand).not.toHaveAttribute("stroke", before);
    await page.click(".theme-toggle");
    await expect(strand).toHaveAttribute("stroke", before);
  });

  test("changing the chart view does not rebuild the totals", async ({ page }) => {
    await page.goto("/job-search/");
    await page.evaluate(() => { document.querySelector("#js-stats .js-figs").dataset.kept = "yes"; });
    for (const view of ["timeline", "weekly", "flow"]) {
      await page.click(`#js-views [data-view="${view}"]`);
      await expect(page.locator("#js-chart > *").first()).toBeVisible();
      await expect(page.locator("#js-stats .js-figs"), view).toHaveAttribute("data-kept", "yes");
    }
    await page.click('#js-filters [data-lane="SWE"]');
    await expect(page.locator("#js-stats .js-figs"), "a track filter does rebuild them").not.toHaveAttribute("data-kept", "yes");
  });

  test("the scroll hint shows only when the chart scrolls", async ({ page }) => {
    const chart = page.locator("#js-chart"), caption = page.locator("#js-caption");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/job-search/");
    await expect(caption).not.toContainText("sideways");
    await expect(chart).not.toHaveAttribute("tabindex");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(caption).toContainText("Scroll the chart sideways");
    await expect(chart).toHaveAttribute("tabindex", "0");
    await page.click('#js-views [data-view="weekly"]');
    const left = await chart.evaluate((e) => e.scrollWidth - e.clientWidth - e.scrollLeft);
    expect(left, "Weekly starts at the latest weeks").toBeLessThanOrEqual(1);
  });
});
