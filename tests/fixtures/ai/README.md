
# EXQ-19 AI Evaluation Benchmark

## Source

ExplainQuest Software Design Document, Section 4.4:
Measuring Accuracy and Consistency.

The SDD specifies 15 labeled explanations covering five
introductory computer science topics. The specific topics,
reference notes, and explanations were selected for EXQ-19.

## Topics

- Object-Oriented Programming
- Programming Loops
- Java Arrays
- Programming Functions
- Conditional Statements

Each topic contains one correct, one partially correct,
and one incorrect explanation.

## Expected Results

Each topic has three predefined expected concepts.

Correct explanations should demonstrate all three concepts
without significant gaps.

Partially correct explanations should demonstrate one
concept and receive feedback on the two missing concepts.

Incorrect explanations should receive corrective feedback
for all three concepts.

Feedback is matched by semantic meaning rather than exact
wording. Expected labels must be reviewed and fixed before
executing the benchmark.

## Acceptance Thresholds

- Exactly 15 labeled fixtures.
- At least 80% expected strength and gap detection.
- Three evaluations per fixture.
- 45 total evaluations.
- Maximum score variation of 10 points per assessed case.
- No invalid response schemas.
- Insufficient context must be reported explicitly.
- Invented or unsupported feedback must be documented.

Detection rate:

Matched expected labels / Total expected labels * 100

Score consistency:

Maximum score - Minimum score

The match score represents concept coverage, not an
academic grade.
