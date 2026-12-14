import { expect, test } from "@playwright/test";

test("revision keeps the selected attempt's own question", async ({ page }) => {
  await page.goto("/history?topic=t1");
  const attempts = page.getByRole("button", { name: /completed/i });
  await attempts.nth(1).click();
  const question = page.getByText("What happens if the condition never becomes false?");
  await expect(question).toBeVisible();
  await page.getByRole("button", { name: "Revise this attempt" }).click();
  await expect(page.getByLabel("Your revised explanation of Loops")).toBeVisible();
  await expect(question).toBeVisible();
  await attempts.first().click();
  await expect(page.getByText("Can you add more detailed reference notes about this topic?")).toBeVisible();
  await expect(question).toHaveCount(0);
});
