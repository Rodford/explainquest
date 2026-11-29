# EXQ-82 — environment configuration

Prepared November 20, 2026. **Local implementation verified; real private credentials and Vercel configuration remain pending.** Nothing was pushed to GitHub or deployed.

## What you need to do

Open the project folder `outputs/explainquest` in your editor and open `.env.local`. The Supabase URL and public key are already filled in. Leave those two lines as supplied.

Fill these three remaining values privately:

| Setting | What belongs there |
|---|---|
| SUPABASE_SERVICE_ROLE_KEY | The server-side service role key from this project's Supabase API Keys settings. This is **not the database password**. |
| OPENAI_API_KEY | An API key for the team's OpenAI API project. A ChatGPT subscription does not itself supply an API key. |
| OPENAI_MODEL | The Responses API model identifier your team chooses and has access to. No model or spending commitment was selected for you. |

Do not paste keys into chat, screenshots, Jira or source control. `.env.local` is ignored by Git and excluded from the delivery ZIP. `.env.example` contains blank fields for teammates. The public variable retains Jira's ANON_KEY name, but its configured value is the current Supabase publishable key.

When the values are saved, run these from the project folder:

```text
npm run build
npm run audit:client
```

These commands validate configuration and inspect compiled browser files. They do not send an AI request or confirm that supplied keys are authorized by their providers. Do not deploy the app starter yet: the student interface, review-queue function and submission RPCs are unfinished, and the starter evaluation adapter still needs to be aligned with the database columns.

## Implemented checks

- Zod validates all four Jira-required variables and the model identifier used by the starter evaluator.
- Missing, empty and whitespace-only settings fail validation. Supabase URLs must use HTTP(S).
- `next.config.mjs` validates settings before compilation; failure messages show variable names, never values.
- `env.server.ts` imports `server-only`. The client module contains only the two explicit NEXT_PUBLIC variables.
- The browser audit loads the same local environment files as Next.js and checks built JavaScript/source maps for both private key names and actual supplied private values. It refuses to claim a value audit when private values are unavailable.
- The environment test uses synthetic keys, verifies build failure for each missing required setting, builds successfully with complete settings, scans browser output and deliberately inserts/removes a synthetic leak to verify that detection works.

Run `npm run test:env` to repeat the automated checks. It uses synthetic settings and makes no provider requests; it overwrites `.next` with test-built artifacts. Rebuild with real configuration before using or deploying the app. Its test results are in `docs/EXQ-82-test-results.json`.

Verification: **12 checks passed**, including a successful production build and a clean audit of 24 browser artifacts. This validates the current starter's bundles; run the audit after future changes. It is not proof that future components cannot expose a secret through rendered output or API responses.

## Vercel setup after review

No Vercel project or environment settings were changed in this step. GitHub remains untouched. When the project is reviewed and ready for staging, use the following environment plan in Vercel Project Settings → Environment Variables:

| Variable | Development | Preview / staging | Production |
|---|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | explainquest-dev URL | explainquest-dev URL | Separate production project URL, when provisioned |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Development public key | Development public key | Matching production public key |
| SUPABASE_SERVICE_ROLE_KEY | Private development key | Private development key | Separate production server key |
| OPENAI_API_KEY | Team development API key | Staging API key | Separate production API key |
| OPENAI_MODEL | Team-approved model | Approved staging model | Approved production model |

Use Vercel's **Secret** type for server credentials (older interfaces may label this Sensitive) and **Config** for public settings and the model identifier. Select the appropriate environment targets. Do not give any private variable a NEXT_PUBLIC prefix. Keep production values unset until the production resources are ready. A new build is required after changing settings; public values are embedded during the build.

## Jira status

EXQ-82 should remain **In Progress**. The local configuration schema, blank example, server/client separation, missing-variable build checks and synthetic bundle audit are complete. Private credentials, Vercel environment targets and a deployment-specific audit still need completion. No claims are made about a browser console on a deployed site because no site was deployed.

References: [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables), [Vercel environment targets](https://vercel.com/docs/environment-variables), and [Vercel Config and Secret types](https://vercel.com/changelog/environment-variables-now-use-config-and-secret-types).
