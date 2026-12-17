# EXQ-134 · What changed in the student's explanation?

Aric Sydow · ExplainQuest · December 17, 2026 · Week 4 · Team review pending

**A student can fix one mistake and still have work left on the topic.** In the [offline prototype](EXQ-134-PRACTICE-DEMO.html), a student earns 100% for explaining when a loop stops. Their original explanation still says every loop runs at least once. Seeing both answers makes it clear what the student learned and what an instructor should ask about next.

## What the study tools offer

I compared the vendors' documentation on December 17, 2026. Google now calls NotebookLM [Gemini Notebook](https://cloud.google.com/legal-change-log). I chose Quizlet because it documents both student practice and teacher reporting. This comparison covers documented workflows. It does not measure grading accuracy or claim either product lacks other ways to practice.

| Question | NotebookLM / Gemini Notebook | Quizlet | ExplainQuest proposal |
| --- | --- | --- | --- |
| What material can I use? | Import notes, PDFs, Google Docs, slides and other [sources](https://support.google.com/gemininotebook/answer/16215270?hl=en). | Start a [Practice Test](https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests) from flashcard sets or pasted or uploaded notes. | Keep the reference notes used for the original attempt so an edit cannot quietly change the retry. |
| How does a student practice? | Generate [quizzes and flashcards](https://support.google.com/gemininotebook/answer/16958963?hl=en), set difficulty and repeat missed cards. | Choose the number and kind of [practice questions](https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests), including written responses where eligible. | Explain a topic in your own words, choose unresolved concepts, then explain just those concepts again. |
| What feedback can I see? | Review results and request [explanations with citations](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-student-features/) back to the material. | Submit a [Practice Test](https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests) to see the score and review the test. | Pair the original explanation with the retry. Label each score with what it covered and give one next action. |
| How could an instructor use it? | [Classroom](https://support.google.com/edu/classroom/answer/16534159?hl=en) lets teachers distribute notebooks with selected sources. Students with access can use chat and teacher-created study aids. | [Assignments](https://help.quizlet.com/hc/en-us/articles/39836814088845-Using-Assignments) shows class patterns and student results, including missed terms. Individual progress has a limited viewing window. | Ask the student to show what changed, then check one idea the retry left out. The demo models a conversation with the student present. |

Google Classroom access depends on school settings. Quizlet lists eligibility and access limits for Practice Tests. Its separate Assignments feature reports on supported activities. No subscription, classroom roster or production integration was used here.

## Three recommendations for ExplainQuest

1. **Show both explanations and label both scores.** Repeating missed items is already useful in NotebookLM. Our proposal lets the student point to the sentence they corrected. In a review, ask which score covers the whole topic. The student should identify 38% even when the latest score says 100%.
2. **Give one next step tied to the selected concept and the original notes.** A student who fixes the exit rule but only mentions a changing counter should be prompted to connect the counter to the stopping value. Check that the prompt names the counter and leaves the resolved exit rule alone.
3. **Let the student lead a short instructor review.** Use the two explanations and one unresolved idea to guide a check-in. Ask what happens when the condition starts false. The instructor should be able to identify this untested claim without opening another student's history or treating the retry as a course grade. Any future instructor access needs a separate permissions review.

## Demonstrate it in one minute

Open `docs/EXQ-134-PRACTICE-DEMO.html` from a local checkout in a browser. GitHub may show the file's source. No development server or sign-in is needed.

1. **Start with the original.** Expand **Read the original notes**. The notes say a loop can run zero times. The sample student says it always runs once. One correct concept and one partial concept earn 1.5 of 4 points, rounded to 38%.
2. **Fix the exit rule.** Keep **One gap** and the first answer selected. Click **Show focused score**. The new sentence correctly states that the loop exits when the condition is false. It earns 1 of 1, or 100%. The full-topic result stays at 38%.
3. **Change the scope.** Click **Try another example**, **Two gaps**, then **Show focused score**. The exit rule earns one point and the counter explanation earns half. The result is 75% across two concepts. The next step only asks how the counter moves toward the stopping value.
4. **Ask what is still unknown.** Neither retry checked the student's claim that the body always runs once. Ask how many times the body runs if the condition starts false. The answer is zero. A new full-topic attempt could check the student's complete understanding.

The two retries are independent examples from the same original attempt. The selectable answers stand in for student writing so reviewers can reproduce each result. The wording of the original explanation is illustrative. The notes, classifications and retry examples follow [EXQ-133](EXQ-133-TARGETED-PRACTICE-VERIFICATION.md) and the [fixed cases](../tests/fixtures/practice/targeted-cases.ts). The prototype uses preset classifications, stores nothing and makes no AI calls. It does not demonstrate live model accuracy, the deployed application or instructor account access.

### Prototype checks

All five choices were exercised in offline Chromium at widths of 1350, 390 and 320 pixels. The four single-gap answers produced 100%, 50%, 0% and 0%. The two-gap example produced 75%. The original stayed at 38%. Switching scope, opening the notes, returning to the choices and starting over worked without external requests.

## Team decision notes

**Awaiting review with Rodney and Dustin.** No team decision has been recorded. For each row, replace Pending with Accepted or Deferred and record the date, reviewers and reason. An accepted direction does not add implementation work to the sprint.

| Proposal | Review question | Team decision | Date, reviewers and reason |
| --- | --- | --- | --- |
| 1. Show both explanations and scores | Dustin, can a student tell what each score covers on a phone? | Pending | — |
| 2. Tie advice to the original notes | Rodney and Dustin, can we keep the selected concept linked to its source through save and display? | Pending | — |
| 3. Student-led instructor review | Can an instructor identify the remaining misconception from the student's screen alone? | Pending | — |
