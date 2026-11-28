import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const HOUSEHOLD = {
  city: "delhi",
  members: [
    { age_band: "adult", conditions: [], pregnant: false },
    { age_band: "child", conditions: ["asthma"], pregnant: false },
  ],
  home_type: "apartment",
  room_m2: 14,
  has_purifier: true,
  purifier_cadr: 250,
  filter_age_months: 7,
  cooking_fuel: "lpg",
  heating: "electric",
  uses_incense: true,
  uses_coil: false,
  commute_mode: "petrol_car",
  commute_km: 9,
  outdoor_routine: true,
  budget: "under5000",
};
const ROUTES = [
  "/",
  "/onboarding",
  "/app",
  "/app/plan",
  "/app/indoor",
  "/app/alternatives",
  "/app/community",
  "/app/assistant",
  "/app/journal",
  "/app/settings",
];

async function seed(page: Page, overrides: Record<string, unknown> = {}) {
  const state = {
    household: HOUSEHOLD,
    language: "en",
    scale: "cpcb",
    theme: "light",
    hideCigarettes: false,
    done: {},
    journal: {},
    ...overrides,
  };
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("vayu.seeded")) {
      localStorage.setItem("vayu.v1", JSON.stringify(value));
      sessionStorage.setItem("vayu.seeded", "1");
    }
  }, state);
}

test("a new family can finish onboarding and reach a plan", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { level: 1, name: "Where do you live?" })).toBeVisible();
  for (const heading of [
    "Who's at home?",
    "Tell us about your home",
    "What does a normal day look like?",
    "What can you spend right now?",
  ]) {
    await page.getByRole("button", { name: "Continue" }).click();
    const title = page.getByRole("heading", { level: 1, name: heading });
    await expect(title).toBeVisible();
    await expect(title).toBeFocused();
  }
  const finish = page.getByRole("button", { name: "See my plan" });
  await expect(finish).toBeDisabled();
  await page.getByRole("checkbox").check();
  await finish.click();
  await expect(page).toHaveURL(/\/app$/);
  // The first plan fetches live air data on a cold server, which can take several seconds.
  await expect(page.getByRole("heading", { level: 1, name: /Today's air in/ })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("navigation").getByRole("link", { name: "Plan" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Your smog plan" })).toBeVisible();
});

test("plan steps track progress and the impact dialog manages focus", async ({ page }) => {
  await seed(page);
  await page.goto("/app/plan");
  const firstStep = page.locator("ol button[aria-pressed]").first();
  await firstStep.click();
  await expect(firstStep).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^1\/\d+ done$/)).toBeVisible();

  const opener = page.getByRole("button", { name: /Why & impact/ }).first();
  await opener.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  for (let index = 0; index < 25; index++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[role=dialog]")))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("the indoor lab recalculates air", async ({ page }) => {
  await seed(page);
  await page.goto("/app/indoor");
  const value = page.locator("main .text-6xl");
  await expect(value).not.toHaveText("0");
  const before = await value.textContent();
  await page.getByRole("switch", { name: "Run purifier all day" }).click();
  await expect(value).not.toHaveText(before ?? "");
});

test("the assistant escalates emergencies and answers without AI", async ({ page }) => {
  await seed(page);
  await page.goto("/app/assistant");
  const input = page.getByRole("textbox");
  await input.fill("My father has chest pain");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText(/Call 112 or 108/)).toBeVisible();
  await expect(page.getByRole("log").getByText("Safety response")).toBeVisible();
  await input.fill("Which mask should I wear?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText("Rules-only answer")).toBeVisible();
  await expect(page.getByRole("log").getByText(/N95/).first()).toBeVisible();
});

test("a community can generate an advisory and collective estimate", async ({ page }) => {
  await seed(page);
  await page.goto("/app/community");
  await page.getByRole("button", { name: "School" }).click();
  await expect(page.getByRole("heading", { name: "School advisory" })).toBeVisible();
  const share = page.getByRole("link", { name: "Share on WhatsApp" });
  await expect(share).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await page.getByRole("button", { name: "Never burn leaves or trash" }).click();
  await page.getByRole("button", { name: "No idling at gates" }).click();
  await expect(page.getByText("Choose at least one pledge to see the estimate.")).toBeVisible();
});

test("Hindi mode translates the interface", async ({ page }) => {
  await seed(page, { language: "hi" });
  await page.goto("/app/community");
  await expect(page.getByRole("heading", { level: 1, name: "सामुदायिक पहल" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page).toHaveTitle("वायु");
});

test("keyboard users can skip to content and use radio groups", async ({ page }) => {
  await seed(page);
  await page.goto("/app/settings");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  const english = page.getByRole("radio", { name: "English" });
  await english.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "हिंदी" })).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
});

for (const theme of ["light", "dark"] as const) {
  for (const route of ROUTES) {
    test(`${route} has no WCAG A or AA violations in ${theme} theme`, async ({ page }) => {
      await seed(page, { theme });
      await page.goto(route);
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map(
        (item) =>
          `${item.id} (${item.impact}): ${item.nodes
            .slice(0, 3)
            .map((node) => node.target.join(" "))
            .join(" | ")}`,
      );
      expect(summary).toEqual([]);
    });
  }
}

test("pages do not scroll sideways on a phone", async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 360, height: 780 });
  for (const route of ROUTES) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, route).toBeLessThanOrEqual(0);
  }
});
