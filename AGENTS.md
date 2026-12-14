<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## ExplainQuest working agreement

- Start with `git status -sb`, the current branch, and [project context](docs/PROJECT-CONTEXT.md). Compare with the latest available `origin/development` before editing. Preserve local changes and teammates' work. The integration branch is `development`.
- Check [Week 3](docs/WEEK-3-MILESTONE.md) for acceptance evidence, migrations and demo instructions. Verify current code and Jira scope before carrying assumptions into another milestone.
- Extend the existing Next.js routes, Zod schemas, submission store, evaluator, shared feedback and Supabase clients. Preserve the distinction between mock screens and authenticated UUID flows.
- Use `authenticate(request)` for student identity. Keep service credentials server-side. Scope privileged operations by the verified owner. Keep immutable request payloads, idempotency, revision links, evaluation tokens and RLS intact.
- Add ordered migrations in `supabase/migrations`. Check the full chain against disposable local data. The EXQ-94 and EXQ-29 quest drafts are incorporated into the Week 3 migrations. Never replay them over those migrations.
- Keep `.env.local` private and ignored. Use mocked evaluations by default. Live AI and hosted writes require explicit authorization. Preserve benchmark fixtures, raw results, reviews and timestamped scores.
- Use `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run audit:client` and `npm.cmd run test:e2e` on Windows. See the project context for local-only suites, generated evidence and lint. Record actual results and skipped tests when updating handoffs.
