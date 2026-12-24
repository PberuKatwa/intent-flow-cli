# PR Summary Template

Write `src/pr_docs/reports/<branch>/summary.md` in exactly this shape. The user pastes it in as the PR description, so it reads as their own writing: plain, present tense, no AI attribution, no filler.

A summary explains what the change does and how that changes behavior. It is not a list of files, functions or process. Base it on the full diff, `git diff dev...HEAD`, not on commit messages. If uncommitted changes exist, leave them out and tell the user.

````markdown
# <What the change does, sentence case>

Branch: `<branch name>` → `dev`

## Summary

<2–4 sentences. The behavior that is now true, why it matters, and how the change gets there. Shaped by the PR type below.>

## Changes

### <Capability or behavior>
- <What now happens, or what rule now holds. Name a command, intent or error class in backticks only where a reviewer needs it to find the thing or a user will type it.>

### <Next capability or behavior>
- ...

## Upgrade notes
- <What breaks or needs action>: <who is affected> · <what to do>

## How to test
```bash
<commands a reviewer can run>
```
<What to type in the CLI, and the result to expect.>

## Recordings

### <Workflow group>
<One or two sentences on what this group shows.>

#### 1. <Workflow title>
**Context**: <what is being done, and what to watch for>
**Recording**: `src/pr_docs/media/<branch>/01-<flow>.webm`
**Screenshot**: `src/pr_docs/media/<branch>/02-<name>.png`
````

## PR types

Pick the type from the diff. It only shapes the Summary; never print a type label.

- **Feature**: what a user can now do, and how the change makes it possible.
- **Fix**: what was wrong, what is now correct, and where the correction is made.
- **Optimisation**: what is faster or cheaper, and the behavior that stays the same.
- **Tooling or docs**: what the workflow looked like before and after, who is affected, and how the change removes the problem.

## Rules

- **Summary:** lead with the behavior, then the problem it solves or the capability it adds. No file lists or line counts.
- **Title and heading:** suggest a PR title in your reply, not in the file, as `<type>(<scope>):<lowercase imperative summary>`. The body keeps its plain sentence-case `# ` heading.
- **Changes** are grouped by what the change does, named after the capability or behavior (for example "Slash commands", "Partial matching"), not by file, folder or layer.
- **Keep it high level:** about 4 headings at most, 2–4 bullets each. State the behavior or rule in plain words. Leave out function names, helper names and internal file layout.
- **Names that stay:** a new or removed command, intent, setting or error class. Name every new error class and the condition that throws it.
- **Cross-cutting behavior** that spans areas gets one heading named after the behavior, opened by one sentence, then its rules as bold-led bullets.
- **Upgrade notes** appear only when the branch breaks or requires something: an intent added, removed or renumbered, a changed output shape or scoring threshold, a new or removed environment variable (name only, never its value), or a dependency added or removed.
- **How to test** appears whenever a reviewer can exercise the change. Run the steps yourself first and state only results you saw.
- **Recordings** appear only when files exist in `src/pr_docs/media/<branch>/`. One entry per file in numbered order, grouped by workflow. `src/pr_docs/` is gitignored, so the paths do not resolve on GitHub: remind the user to attach the files to the PR, and never write or imply that something was uploaded.
- Delete any optional section that does not apply. Leave no placeholders.
- Explain the problem and the fix, not the process. No sections for testing history, review history or agent process.

## Example

An invented change, to show the shape:

```markdown
# Let users load their own intent file

Branch: `custom-intent-file` → `dev`

## Summary

A user can now start the CLI with their own intent file instead of editing the built-in one. The file goes through the same validation as the built-in intents, so a mistake is reported at startup rather than showing up as wrong matches.

## Changes

### Custom intent files
- `--intents <path>` loads that file in place of the built-in intents.
- A file that is missing or invalid stops startup with `IntentFileError`, which names the path.

## How to test
~~~bash
npm start -- --intents ./my-intents.json
~~~
Type `/intents`. The list shows only the intents from your file.
```

How the other types open their Summary:

- **Fix:** "A message that names a product no longer hides a payment request. The matcher now compares every full match before choosing one, instead of stopping at the first."
- **Optimisation:** "Messages are classified without preparing every phrase again each time, so replies are faster with large intent files. The results and scores are the same."
- **Tooling or docs:** "The README describes the matcher that ships, so its examples run as written. Before, it documented functions and files that no longer existed."
