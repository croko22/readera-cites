# Reader accessibility and expanded-list performance
Branch: feat/reader-workflow from 0b6460d. Local work units; ask-on-risk for publication; forecast ~650 authored lines, 688 in implementation commits before closing documentation. Native review off globally.
Checks: npm run test -- <focused files>, npm run test, isolated npm run build, Edge accessibility and scale probes.

## Specs
S1. "FINISH THE REMAINING TASKS" — address remaining long-list growth with virtualization for Library titles and grouped citation results, retaining incremental access, keyboard navigation and return context. Check first and last of 1,000 books × 100 citations, variable heights, filters, keyboard and Back. Keep the existing client-only dark interface, no persistence changes.
S2. "FINISH THE REMAINING TASKS" — assess accessibility and contrast and address verified issues. Test accessible names, heading hierarchy, keyboard/focus, text contrast and mobile overflow, including Settings and footer. Audit scope is sampled; not a certification.
S3. "RUN THE AUDIT AGAIN SHOW ME THE BEFORE AND AFTER RESULTS" — repeat comparable desktop and mobile-viewport production checks, including 4× CPU slowdown, and document limitations. Physical phone testing requires explicit device/session authorization; do not probe devices or claim emulation is hardware. Keep previous worker model routing.

## Tasks
- T1 S1,S2 — Sol via Orca, delegated parallel list work unit, 49a16f1, corrected 3210e8d, verified. Risk: items 3/4 shared history and scroll timing.
- T2 S2 — OpenCode Go via Orca, disjoint Settings/footer accessibility unit, 176a424, verified.
- T3 S3 — coordinator audit, OpenCode Go suite/build and Sol independent verification, local checks complete; pending explicit device/session authorization for a physical phone.

## Log
L1. FINISH THE REMAINING TASKS AND RUN THE AUDIT AGAIN SHOW ME THE BEFORE AND AFTER RESULTS
L2. 2026-12-13: Existing production build of 0b6460d (source 15b9202), Edge 390×800, 1,000 books × 100 citations. 670 initial title / 906 world search elements, 13,149 / 20,105 after expansion, 217 ms longest task on Back from book 1,000. 4× CPU: titles 221 ms, world 227 ms. At 375×800 ten sampled states: two repeated footer styles at 4.04:1, Settings clear action 3.93:1, unnamed combobox, skipped heading levels. No phone or remote channel authorized.
L3. T2 missing names/headings RED; npm run test -- src/pages/Settings.test.jsx src/components/Footer.test.jsx 4/4 passed including parent repeat. Risk: none, no deletion logic changed. Additional confirm overlay baseline 3.99:1; Cancel returned focus. RDD disabled.
L4. T1 RED missing virtual list and incorrect heading levels, parent confirmed 46/46 focused tests on Library, BookCard, VirtualList, virtualList and Upload. 441 authored lines including regressions/docs kept together to preserve a working navigation unit. Native review off.
L5. 49a16f1: 303 tests passed, build passed. Sol source check unverified after in-memory ESM probe could not load esbuild. Parent Edge found normal-motion Back focus offscreen: selected book 1,000 match y384 → y4528; reduced motion restored y384. Keyboard End and Shift+Tab passed; Settings and footer contrast now 15.68/5.47/6.97, no unnamed controls in sample.
L6. Library-only opacity transition, no transform. Regression RED, parent 49 focused tests passed including measured anchor 500→750. Removed one extra trailing blank in new App test before commit; git diff --check 0b6460d HEAD passed. Risk item 4 scroll restoration. RDD disabled.
L7. Sol rechecked the corrected animation/measurement with 6 tests passing. OpenCode Go final npm run test: 306 passed in 28 files; production build passed, 23 PWA precache entries, 830.87 KiB (previously 824.90 KiB); expected external output directory warning. Fixed a non-UTF-8 ellipsis in README. Checks below use the production build at 3210e8d; no phone was probed.
L8. Repeat audit: 0b6460d (previous four-phase build) → 3210e8d. Edge desktop, 390×800 viewport, local 1,000-book JSON × 100 citations, query "world" matches every citation, 24 expansions of 40 after initial 40. Counts include the full page DOM, not only result rows.

| Metric | Before | After |
| --- | ---: | ---: |
| Initial titles / citations (elements) | 670 / 906 | 314 / 239 |
| Fully expanded titles / citations at top | 13,149 / 20,105 | 313 / 238 |
| Longest observed task on returning to match 999-2 (one unthrottled run) | 217 ms | None ≥50 ms |
| 4× CPU median of longest tasks during library load (3 runs) | 338 ms | 304 ms |
| 4× CPU median of longest tasks during citation search (3 runs) | 141 ms | 108 ms |
| Footer version and attribution contrast | 4.04:1 | 6.97:1 |
| Clear all data / confirmation contrast | 3.93:1 / 3.99:1 | 15.68:1 / 5.47:1 |
| Sampled unnamed Settings controls | 1 | 0 |

L9. Both Back paths restored last citation at y=384 exactly with normal and reduced motion. Keyboard End, Shift+Tab, focus retention, resize, title return, empty results and filter reset passed. Browser Find and heading lists see mounted rows only; in-app search covers the full dataset. Throttled timings are synthetic long tasks, not interaction latency, real-phone results or field metrics. 4× CPU peak samples (ms): load 221/342/338 → 278/304/378; search 227/120/141 → 168/97/108. Delays still occur on slower devices.
L10. 11 states each at 375 and 1280 px: Edge accessibility tree names and heading levels, keyboard and overflow checks, computed text/solid background contrast with alpha compositing; the body gradient was approximated by its base, images and complex backgrounds excluded. No unnamed sampled controls, measured low-contrast text or horizontal overflow in final sample. No screen-reader certification or physical-phone result. Technical rubric remains 16/20 (accessibility 3, performance 4, responsive 3, theming 3, visual 3). Keep the prior UX score as context, not a fresh usability study.
