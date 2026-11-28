# Connect QA reconciliation — runtime85e8fd0

**Verdict: exact recurrence of a documented pre-Adaptive visual discrepancy. Adaptive Today did not introduce this failing comparison. No runtime correction is warranted from this evidence. Promotion remains HOLD.**

Owner-authorized scope: identify the remaining PR163 failed step, compare existing evidence, confirm the three corrected integration gates; preserve Today, references, thresholds, engines and issue153 boundaries. This assessment uses archived CI images/logs and source bytes only. No browser rendering, suite rerun, reference generation, pixel masking or threshold adjustment.

## Exact failure

- Runtime `85e8fd0e2b99d950d240c43dce3c35c60b4a2b77`, [full QA46193122849](https://github.com/woodrow5087-hue/Citizen-groups/actions/runs/46193122849), attempt1.
- Step: **Validate Connect behavior and compare owner-approved immutable reference**; WebKit27.2.
- Screenshot: `standalone/375-667-inbox.png`; dimensions375×667 are unchanged.
- Assertion: `assert.equal(result.rawDifferentPixels,0)` in `test/helpers/ux03-visual.cjs:32`, called by `scripts/ux03-visual-regression.mjs:34`.
- Observed1321raw differing pixels:390 non-AA +931AA. Nine earlier pairs have zero differences. All10 protected-source checks pass.
- Candidate standalone behavior/focus/axe checks pass for all six viewport/text configurations before the pixel assertion fails. Candidate embedded comparisons in this particular step are not reached after that failure; separate existing embedded/messaging/Foundation gates retain their own results. This is a screenshot equality failure, not a failed messaging action.

## Historical comparison

| Source / run | Failed screenshot | Raw / non-AA / AA | Relationship |
|---|---|---|---|
| Current85e8,46193122849 | standalone375×667 inbox |1321 /390 /931 | Current failure |
| Pre-Adaptive44530cc,45921674326 | standalone375×667 inbox |1321 /390 /931 | Both PNGs byte-for-byte identical to current pair |
| Frozen S4 0784afd,46165631184 | standalone390×500 inbox |1321 /390 /931 | Different viewport; retain as a separate recorded pose |
| Canonical45915612056 /2D45923112144 | embedded320 inbox |395 /114 /281 | Distinct retained failure; no common root cause asserted |

The earlier same-pose artifact **15165396705** is now recovered through the GitHub connector. Its provider digest and downloaded ZIP SHA256 both equal `e4d7ef2d9dc6dea50f90180a845ddf9bdebd407881058137f2c7d5c9826591eb`; ZIP integrity passes. This adds recovered evidence to the older handoff, whose CLI artifact download had been denied.

Exact375×667 PNG hashes, for **both** current and historical runs:

- Approved-reference render: `fe740cc07f39f7d056f610c62cca81935f4965b32ba5e9931ebb539f1a611002`.
- Candidate render: `60b62202fe96451bad610917e87020c9ee716bc0ae7d5846c63ff6495cac9600`.

Every RGBA pixel in each corresponding image matches, as do all1321 mismatch coordinates and color deltas. These are the original archived files, not newly rendered/repaired baselines: [reference evidence](archived-reference-375-667-inbox.png), [candidate evidence](archived-candidate-375-667-inbox.png), [exact comparison](archived-image-comparison.json).

All10 protected Connect files match the approved `bb8f2446a71221148587f09bdf8192d5bde57d83`, earlier44530cc, frozen S4 and runtime85e8 hashes. Seven relevant capture/comparison/lock files are also unchanged since S4. The standalone entry does not load Adaptive Today or the Foundation-only focus adapter; that adapter is injected only when Foundation mounts Connect. See [source proof](source-proof.json).

This establishes recurrence and excludes Adaptive Today as the cause of this failing check. It does **not** diagnose the underlying historical rendering cause, clear other protected failures or authorize a separate rendering investigation.

## Previously failing integration gates

At exact runtime85e8:

- **Six unit assertions: PASS**, cases230/231/234/962/963/965 in fullQA46193122849; overall1004/1004 units, zero failures. They retain canonical commands/dates, completion/unread behavior and escaping on the intentionally superseded presentation.
- **Foundation inbox expectation: PASS**, [Foundation46193122780](https://github.com/woodrow5087-hue/Citizen-groups/actions/runs/46193122780), attempt1. The approved contextual action opens the actual group thread, checks four messages and named Back focus. Separate header-inbox/history/draft coverage remains. All72 Foundation scenes pass with zero page errors/axe violations.
- **Legacy-return smoke: PASS** in the same Foundation run. It waits for the unchanged deferred legacy script's `body.rally-one` readiness signal, then preserves explicit `rallyOne=1` URL/layout/no-error assertions.

Full result identities, coverage limits and retained blockers: [verification.json](verification.json).

## Recommendation and stop

Keep Today/runtime85e8 frozen, retain the existing zero-raw-pixel gate and mark this exact historical recurrence as an unresolved **promotion blocker**. No product change, reference regeneration, threshold relaxation, issue153 action, merge, default cutover or production deployment. Any future root-cause/remediation work needs its own bounded authorization. Documentation descendants must remain distinguished from tested runtime85e8; normal CI is not suppressed and prior results are never relabeled as new-head passes.
