# Agent rules

- **Env files are off-limits**: never read or print `.env*` files or their values. Learn variable names from the code that uses them, and ask the user if a value matters.
- **The user makes all git commits**: leave your changes uncommitted in the working tree.
- **Strict type safety**: give everything a precise type, and validate external data (JSON, user input) with zod. No `any`, `as` casts, non-null `!`, or `@ts-ignore`.
- **Done means `npx tsc --noEmit` passes**: `npm test` is a stub that always fails.
- **Ask before adding a dependency.**
- **Explain every change**: finish by telling the user what you changed in each file and why.
- **PR docs go in `src/pr_docs/`**: every generated summary, screenshot, recording, or other PR media.
- **PR summaries follow the template**: whenever you write one, read `src/agent_docs/templates/pr-summary.md` first and match its shape exactly. Save it to `src/pr_docs/reports/<branch>/summary.md`.
