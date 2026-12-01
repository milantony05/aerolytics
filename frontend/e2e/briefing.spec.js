import { test, expect } from "@playwright/test";

test("desktop landing fits one screen and demo updates route", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByLabel("Route airports").fill("KJFK KBOS");
  await page.getByRole("button", { name: "Load demo" }).click();
  await expect(page.getByLabel("Route airports")).toHaveValue("VOCI VOBL VOHS");
  await expect(page.getByText("DEMO DATA")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 2,
    ),
  ).toBe(true);
});

test("reports, notes and assistant navigate on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const rail = page.getByRole("complementary", { name: "Main navigation" });
  await expect
    .poll(() =>
      rail.evaluate((element) =>
        [...element.querySelectorAll("button svg")].every(
          (icon) =>
            icon.getBoundingClientRect().right <=
            element.getBoundingClientRect().right,
        ),
      ),
    )
    .toBe(true);
  const headerLeft = await page
    .locator(".header")
    .evaluate((element) => element.getBoundingClientRect().left);
  await page.getByRole("button", { name: "Expand menu" }).click();
  await expect(
    page.getByRole("button", { name: "Dismiss navigation" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".header")
        .evaluate((element) => element.getBoundingClientRect().left),
    )
    .toBe(headerLeft);
  await page.getByRole("button", { name: "Plan view" }).click();
  await expect(page.getByRole("button", { name: "Expand menu" })).toBeVisible();
  await page.getByRole("button", { name: "Load demo" }).click();
  await page.getByRole("button", { name: "Reports view" }).click();
  await expect(page.getByText("Prioritized findings")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download briefing as JSON" }),
  ).toHaveAttribute("title", /JSON/);
  await page.getByRole("button", { name: "Notes view" }).click();
  await page.getByLabel("Paste NOTAM text").fill("RUNWAY CLOSED");
  await page.getByRole("button", { name: "Open weather assistant" }).click();
  await expect(
    page.getByText(
      "Demo data is synthetic. Build a live briefing to ask questions.",
    ),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Close weather assistant" })
    .first()
    .click();
  await page.getByRole("button", { name: "Plan view" }).click();
  await page.getByRole("button", { name: "Notes view" }).click();
  await expect(page.getByLabel("Paste NOTAM text")).toHaveValue(
    "RUNWAY CLOSED",
  );
});

test("dashboard shows severity colors and a static departure marker", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo" }).click();
  await expect(page.locator(".plane-marker")).toBeVisible();
  await expect(page.locator(".leaflet-route-airports-pane path")).toHaveCount(
    3,
  );
  await expect(page.locator(".leaflet-tooltip")).toHaveCount(0);
  const offset = () =>
    page.locator(".plane-marker").evaluate((plane) => {
      const marker = plane.getBoundingClientRect();
      const departure = document
        .querySelector(".leaflet-route-airports-pane path")
        .getBoundingClientRect();
      return [
        Math.abs(
          (marker.left + marker.right - departure.left - departure.right) / 2,
        ),
        Math.abs(
          (marker.top + marker.bottom - departure.top - departure.bottom) / 2,
        ),
      ];
    });
  await expect.poll(offset).toEqual([0, 0]);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(offset).toEqual([0, 0]);
  await expect(
    page.getByRole("button", { name: "Replay route animation" }),
  ).toHaveCount(0);
  for (const severity of ["clear", "significant", "severe"]) {
    await expect(
      page.locator(`.arrival-stop .severity-badge.${severity}`),
    ).toBeVisible();
  }
});
