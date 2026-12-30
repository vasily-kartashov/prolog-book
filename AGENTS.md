## Working on the book

Read [the editorial guide](EDITORIAL.md) before writing or reviewing chapters, exercises, illustrations or reader-facing UI. Apply its final checklist across all affected pages.

## Problem-solving semantics

A reported defect is an observation of a problem, not an exhaustive specification of its instances.

Unless explicitly stated otherwise, treat reported instances as illustrative, not exhaustive. Do not assume that unreported instances do not exist.

Resolving a problem requires:

1. Correcting its current negative impact.
2. Identifying the underlying failure condition.
3. Searching the entire relevant system for other instances of that condition and correcting them.
4. Establishing a systemic mechanism that prevents recurrence, including in parts of the system that were not originally affected.

Prefer structural guarantees over repeated local corrections.

Do not declare a problem resolved merely because the reported instance has been corrected. Completion requires verification at the level of the underlying problem.

If the search cannot be exhaustive or recurrence cannot be prevented, explicitly state the remaining limitations and the assumptions under which the problem is considered resolved.

## Chapter agreement

Use Codex, Antigravity and Claude for independent adversarial review of every chapter and project. Include natural Russian, a literal reading and actual exercise behavior. Claude joins as soon as its quota permits. A missing review leaves the chapter pending.

Follow the disagreement procedure in EDITORIAL.md. Give reviewers the same revision, all open objections and the relevant test results. Return disputed findings to their authors and the other two reviewers until they explicitly agree. Never infer assent from silence, a majority, a quota failure, a passing test or the author's own edit. Run `node review.mjs ch01` (or omit the chapter for the whole book) before describing a chapter as agreed.
