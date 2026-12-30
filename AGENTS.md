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
