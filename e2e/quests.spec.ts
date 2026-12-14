import { expect, test } from "@playwright/test";

test("saved daily quest to feedback, updated progress and revision", async ({ page }) => {
  const topicId = "11111111-1111-4111-8111-111111111111";
  const questId = "22222222-2222-4222-8222-222222222222";
  const attemptId = "33333333-3333-4333-8333-333333333333";
  // Give the practice fixture enough context to clear the production 30-word guard.
  const notes = "A while loop tests its condition before each iteration. If the condition is false, the loop exits. If the body never changes a condition that remains true, the loop may repeat forever.";
  const question = "How could a loop run forever?";
  const explanation = "A while loop repeats as long as its condition is true.";
  const evaluation = { strengths: ["Repetition"], gaps: ["Termination"], followUpQuestion: question,
    summary: "Explain the stop condition.", needsMoreContext: false, matchScore: 70 };
  const attempt = { id: attemptId, topic_id: topicId, topic_title_snapshot: "Loops", difficulty: "beginner",
    created_at: "2026-12-13T12:00Z", status: "completed" };
  let earned = false;
  await page.route("**/api/quests*", route => route.fulfill({json: {
    date: "2026-12-13", timezone: "UTC", xp: earned ? 50 : 0, level: 1, levelSize: 100,
    quests: [{ id: questId, topicId, title: "Loops", status: earned ? "completed" : "open" }],
    ...(new URL(route.request().url()).searchParams.get("quest") === questId ? { referenceNotes: notes } : {}),
  }}));
  await page.route("**/api/attempts", route => {
    expect(route.request().postDataJSON()).toMatchObject({questId,topicId,explanation});
    earned = true;
    return route.fulfill({json:{attemptId,evaluation,cached:false}});
  });
  await page.route("**/api/attempts/history?*", route => route.fulfill({json:{items:[attempt],nextOffset:null}}));
  await page.route("**/api/attempts/" + attemptId, route => route.fulfill({json:{
    ...attempt, explanation_text:explanation, evaluation:{strengths:evaluation.strengths,gaps:evaluation.gaps,
      feedback_text:evaluation.summary,follow_up_question:question,match_score:70,needs_more_context:false},
  }}));
  await page.goto("/");
  const progress = page.getByRole("progressbar");
  await expect(progress).toHaveAttribute("value","0");
  await page.getByRole("link",{name:"Loops"}).click();
  await expect(page).toHaveURL(new RegExp(questId));
  await expect(page.getByText(notes, { exact: true })).toBeVisible();
  await page.getByLabel("Your explanation of Loops").fill(explanation);
  await page.getByRole("button",{name:"Submit for feedback"}).click();
  await expect(page.getByText(question)).toBeVisible();
  await expect(progress).toHaveAttribute("value","50");
  await page.getByRole("link",{name:"Home"}).click();
  await expect(page.getByText("Level 1 · 50 XP")).toBeVisible();
  await expect(page.getByText(/Loops · Completed/)).toBeVisible();
  await page.getByRole("region",{name:"Daily quests"}).getByRole("link",{name:"History"}).click();
  await page.getByRole("button",{name:/completed/i}).click();
  await page.getByRole("button",{name:"Revise this attempt"}).click();
  await expect(page.getByText(question)).toBeVisible();
  await expect(page.getByLabel("Your revised explanation of Loops")).toHaveValue(explanation);
});
