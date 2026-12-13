# Player detections during short occlusions

Reproduce the paired ablation with `python benchmarks/partial_test.py`.
Run `node --test benchmarks/partial.test.mjs` after building the app.
See [tracking.md](tracking.md) for the private clip procedure, sparse manual
references, pixel gates and matching rules. The same 50-sample Chromium scan
supplies both rows. The stored predictions retain only labeled times.
The first row excludes all detections added after initial association.

| Film detections | Clear matches | Partial matches | Total | Slot switches |
| --- | ---: | ---: | ---: | ---: |
| Primary only | 72/75 | 7/21 | 79/96 | 1/75 |
| With recovery | 72/75 | 11/21 | 83/96 | 1/79 |

This is a development comparison. The clip informed the gates. Seven added
boxes at labeled times yield four more matched targets. Other players lack
exhaustive annotations, so the remaining boxes cannot determine precision.
Ten partial marks remain unmatched. A recovered slot assignment is an
estimate and the foot location is a detector box edge, not a measured joint.

Browser inference retains secondary proposals down to 0.04 separately
from primary association. It clusters nearby pre-suppression outputs and
requires at least three votes with a peak of at least 0.07. A short gap
between primary samples can guide the search for up to 0.81 s. A one-sided
search lasts at most 0.41 s and requires two recent samples and a neighboring
player. Existing positions are reserved before processing track slots in
order. A nearby box can still belong to the wrong person.

Only the winning detector coordinates are written. Project film rows for
these observations carry an optional fifth value, `"partial"`, after the
raw score rounded to three decimals. This denotes the recovery method,
not a visibility label. No missing frame is populated from interpolation.
These additions supply no court coordinates or joints and do not influence
camera refinement, ball selection, or imported engine detections.
