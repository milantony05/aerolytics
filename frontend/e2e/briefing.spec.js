import { test, expect } from "@playwright/test";

test("desktop landing fits one screen and demo updates route", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByLabel("Route airports").fill("KJFK KBOS");
  await page.getByRole("button", { name: "Load demo" }).click();
  await expect(page.getByLabel("Route airports")).toHaveValue("KSFO KSBA KLAX");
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

test("plane plays once, returns to departure, and can replay", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo" }).click();
  const plane = page.getByRole("button", { name: "Replay route animation" });
  await expect(plane).toBeVisible();
  await expect(plane).toHaveClass(/is-playing/);
  await expect(plane).not.toHaveClass(/is-playing/, { timeout: 2500 });
  const departure = await plane.evaluate((element) => element.style.transform);
  await plane.press("Enter");
  await expect(plane).toHaveClass(/is-playing/);
  await expect
    .poll(() => plane.evaluate((element) => element.style.transform))
    .not.toBe(departure);
  await expect(plane).not.toHaveClass(/is-playing/, { timeout: 2500 });
  await expect
    .poll(() => plane.evaluate((element) => element.style.transform))
    .toBe(departure);
});
