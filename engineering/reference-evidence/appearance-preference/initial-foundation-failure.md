# Initial Foundation compatibility correction

Run46558608295 at superseded `4f045b18010d6be810d953cb9ff2945264b14998` failed `scripts/convergence2a-preview-check.mjs:13`: `.preview-tools-panel small` resolved to two elements, because the new appearance status used the same element as the existing fictional-data disclosure. No functional behavior, protected rendering or assertion threshold failed at that point.

Preserve the original unique disclosure markup and its dated build marker. Change only the new `#appearance-status` to a `span[role=status]` with its own type styling. The unchanged convergence2a publication/disclosure/legacy-return regression passes locally after correction. Normal exact-head workflows are required on the corrected candidate. Initial run logs are retained with the review package; a superseded running full-QA attempt is cancelled to avoid duplicate unchanged-source work, never represented as passed. All historical evidence and promotion gates remain.
