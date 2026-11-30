# Historical Connect SVG discrepancy — artifact review and corrective hypothesis

## Verified source
Diagnostic run 46328529594 / job 141552764833 at exact 426296430bad133bc5a4b736719452af7431f614. Artifact 15336702744, archive SHA-256 b2801510d374ad10dafb010d1ecf50960b914f3be7bcdde95d5577d2ab39f5cd independently matched provider digest; ZIP integrity passed. Archive contains 16 PNGs and results.json identifying the exact candidate. All three normal workflows and Netlify passed on this head. No prior failure is waived.

Reviewed exact recorded screenshots and DOM/style snapshots, decoded RGBA pixels and compared same-source pairs; icon rectangles expanded by one CSS pixel for localization (embedded iframe offset +44px). This classification is diagnostic only, not masking or tolerance in the strict comparison.

| Same-candidate pair | Raw mismatches | Within icon rectangles | Outside | Recorded style differences |
|---|---:|---:|---:|---|
| standalone 390x500 candidate-1 / candidate-2 | 1321 | 1321 | 0 | Entire recorded DOM snapshot identical |
| embedded 320x568 candidate-1 / candidate-2 | 395 | 395 | 0 | Two use elements' computed color changes from cream to black; svg stroke/width, geometry and source symbol styles unchanged |

Standalone localization: search 142, compose 253, Today 204, Groups 170, Connect 159, Team 187, Read 206. Embedded: search 142, compose 253. Both WebKit 27.2; no recorded page errors or failed requests. Failing standalone image has exactly archived S4 thin-icon hash a4fdb4de5f420597d9430ad828ff1ae11c1dd19b501db29420742a4eeba3bea0; other same-source capture exactly matches archived correct-icon hash a95458f21f260ea16da740311630290d8cd83ec21e0a1d300f9a9b2a4059f163. Therefore the historical difference is reproducible within a single unchanged build. Embedded reproduced the exact raw count and bounds. Internal WebKit mechanism is not proven; evidence points to SVG symbol/use inheritance or paint instability.

## Proposed correction experiment (not runtime implementation)
After each original unmodified diagnostic capture, replace only the selected seven (or two) visible icon use nodes with cloned original symbol primitives, transfer symbol viewBox and optional preserveAspectRatio to existing SVG, preserve outer styles/attributes and assert identical outer rectangles. Capture altered DOM separately under inline-icon-experiment. Compare raw RGBA pairs across same-source and cross-source captures and compare against known-good PNG hashes from artifact 15336702744. Do not substitute these captures into strict regression. If altered captures are pixel-identical to good pose and stable even when paired untouched baseline differs, experiment supports a narrowly scoped direct-path correction; if not, inspect. No arbitrary retries, source/reference changes or test relaxation. Diagnostic job can succeed when experimental pairs differ: inspect report rather than equate green with proof.

## Decision gate
If evidence supports direct paths, propose separately reviewed change to protected icon markup with before/after source and visual evidence. Existing protected source manifest and immutable reference cannot simply be changed to make tests pass. Preserve original failure evidence, maintain exact raw comparisons and obtain explicit approval for new protected reference or independently reviewed disposition. Verify normal app, keyboard, accessible names, focus and physical device where affected. Until then canonical promotion HOLD. No runtime changes or issue153 work authorized here.
