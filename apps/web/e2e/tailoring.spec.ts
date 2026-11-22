import { expect, test } from "@playwright/test";

test.describe("location and routine tailoring", () => {
  test.use({ geolocation: { latitude: 26.45, longitude: 80.33 }, permissions: ["geolocation"] });

  test("selects the nearest supported city from the device location", async ({ page }) => {
    await page.goto("/onboarding");
    await page.getByRole("button", { name: "Use my location" }).click();
    await expect(page.getByRole("button", { name: "Kanpur" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Nearest city selected: Kanpur")).toBeVisible();
  });

  test("shows the low-emission routine and best switch on the plan", async ({ page }) => {
    await page.goto("/onboarding");
    await page.getByRole("button", { name: /sample/i }).click();
    await page.waitForURL("**/app");
    await page.goto("/app/plan");
    await expect(page.getByRole("heading", { name: "Today's low-emission routine" })).toBeVisible();
    await expect(page.getByText("Best switch for your home")).toBeVisible();
    await expect(page.getByRole("link", { name: "See all switches" })).toHaveAttribute("href", "/app/alternatives");
  });
});
