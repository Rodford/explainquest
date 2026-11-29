import { test, expect } from "@playwright/test";

test("AI playground loads successfully", async ({ page }) => {
  await page.goto("/ai-test");

  await expect(
    page.getByRole("heading", {
      name: "AI Evaluation Playground",
    })
  ).toBeVisible();
});

test("student can submit an explanation and view feedback", async ({
  page,
}) => {
  // Mock the API response to avoid using OpenAI credits.
  await page.route("**/api/evaluate", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        strengths: ["Correctly identifies OOP concepts."],
        gaps: ["No significant gaps identified."],
        matchScore: 95,
        summary: "Demonstrates strong understanding.",
        followUpQuestion: "Can you explain polymorphism?",
        needsMoreContext: false,
      }),
    });
  });

  await page.goto("/ai-test");

  await page.getByRole("button", {
    name: "Correct",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Evaluate Explanation",
  }).click();

  await expect(
    page.getByRole("heading", {
      name: "Evaluation Results",
    })
  ).toBeVisible();

  await expect(page.getByText("95%", {
    exact: true,
  })).toBeVisible();

await expect(
  page.getByText("Demonstrates strong understanding.", {
    exact: true,
  })
).toBeVisible();
});

test("missing notes request additional context", async ({ page }) => {
  await page.goto("/ai-test");

  await page.getByRole("button", {
    name: "Missing Notes",
  }).click();

  await page.getByRole("button", {
    name: "Evaluate Explanation",
  }).click();

  await expect(
    page.getByText("Not Assessed", { exact: true })
  ).toBeVisible();

  await expect(
    page.getByText(
      "Additional reference notes or clarification are needed."
    )
  ).toBeVisible();
});