# EXQ-127: Explanation-Screen Contrast and Feedback-State Clarity

## Goal

Make the explanation and feedback screens readable and understandable for
everyone, including people with low vision or color-vision deficiency. Two
things get checked here:

1. Text/background contrast meets WCAG 2.1 AA.
2. State is never communicated by color alone.

## Standards referenced

- WCAG 2.1 SC 1.4.3 Contrast (Minimum): 4.5:1 for normal text, 3:1 for large
  text (>=18.66px bold, or >=24px).
- WCAG 2.1 SC 1.4.1 Use of Color: color is not the only visual means of
  conveying information.

## Contrast audit (measured)

Every text/background pair on the explanation and feedback screens was measured
against its actual rendered background using the WCAG relative-luminance
formula. All pairs already pass AA:

| Element | Ratio | Threshold | Pass |
|---|---|---|---|
| Body text | 13.98:1 | 4.5:1 | yes |
| Muted text | 5.71:1 | 4.5:1 | yes |
| Coverage number (large) | 5.38:1 | 3:1 | yes |
| Strength heading | 8.40:1 | 4.5:1 | yes |
| Gap heading | 8.76:1 | 4.5:1 | yes |
| Context warning | 11.70:1 | 4.5:1 | yes |
| Alert | 11.16:1 | 4.5:1 | yes |
| Inline error | 5.29:1 | 4.5:1 | yes |

No palette change was needed. The contrast portion of this card is verification,
not a fix.

## Use-of-color changes (SC 1.4.1)

These states were distinguished by color only. Each now carries a text or icon
cue as well:

- Strength list headings: prefixed with a check (`✓`) via CSS.
- Gap list headings: prefixed with `!` via CSS.
- Context warning: prefixed with a warning glyph (`⚠`) via CSS.
- Alert banner: prefixed with a warning glyph (`⚠`) via CSS.
- Character counter over-limit state: now appends the text "(over limit)" in
  addition to turning red.

The icon cues are added with `::before` pseudo-elements in `globals.css`, so
they are decorative and do not change the DOM or break any existing tests.

## Coordination note

`EvaluationResult` is a shared component. The strength/gap heading icons will
also appear anywhere that component renders, including the attempt history
screen. This is intended and consistent, not a regression.

## Scope note

This card covers measured accessibility improvements only (contrast and
use-of-color). It does not make any claim about color improving memory or
learning outcomes; that would need its own evidence and is out of scope here.

## Sources

- W3C, Web Content Accessibility Guidelines (WCAG) 2.1, SC 1.4.3 and SC 1.4.1.
- Diachenko et al. (2022), "Color education: A study on methods of influence on
  memory," Heliyon. (Reviewed; not relied on for any claim in this card.)