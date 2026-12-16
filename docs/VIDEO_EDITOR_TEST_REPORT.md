# Xelvic Studio editor test report

## Latest automated evidence

- Frontend regression (2026-12-16): **119 test files / 1035 tests passed** (`npm test -- --run --reporter=dot`).
- Offline export preflight focus: **12/12** passed, including normalized asset-reference, duplicate-ID and media-kind guards.
- Transition records are now pruned when clip movement invalidates their overlap window; the regression is covered in the full suite.
- Sparse-index draft relinking is now covered: a referenced asset missing from the packed table can be repaired without rewriting clip metadata.
- Normalized project owner isolation, missing referenced-asset recovery descriptors, and stale timeline-state normalization are covered in the latest full regression.
- Cross-account draft isolation, persisted-order track reordering and synchronous export cleanup retry are covered in the latest full regression.
- Track-order compaction and concurrent export cleanup ownership are covered in the latest full regression; timeline UI marker/range mutations now call the shared validated contracts.
- Composition effect-keyframe preflight and legacy draft-cover recovery are covered in the latest full regression; malformed normalized effect animation now fails during preparation and missing legacy cover metadata restores as `null`.
- API-body 5xx recovery (2026-12-16): a generic video upload 5xx now exercises one multipart same-origin proxy retry before rewrite; the retry is cleaned on failure and covered by the full 998-test baseline.
- Normalized project integrity (2026-12-16): project/timeline focused suites pass **23/23** after enforcing unique non-negative track ordering, stable model-level track insertion, transition cleanup on clip removal, relink validation and unused-asset pruning.
- Offline audio safety (2026-12-16): offline audio mixer focused suite passes **8/8** after rejecting non-finite automation gains before PCM encoding.
- Draft settings persistence (2026-12-16): draft round-trip focused suite passes **14/14** with timeline snapping preserved across IndexedDB serialization and restore paths.
- Timeline marker/range contracts (2026-12-16): focused timeline suite passes **13/13** with clamped, sorted, tolerance-deduplicated markers and ordered in/out ranges.
- Export preflight immutability (2026-12-16): focused export validation coverage remains **25 tests across 3 suites**; caller-owned export options are unchanged after validation.
- Original audio pan safety (2026-12-16): focused piece-audio coverage passes **3/3** and rejects non-finite pan before stereo PCM encoding.
- Multipart storage acknowledgement (2026-12-16): signed-part PUT handling now accepts any successful 2xx response (including gateways that return 204 No Content) while still requiring a confirmed ETag; the new regression is included in the 988-test baseline.
- Original-clip audio parity: gain/fade envelopes are covered in `pieceAudio.test.ts` and are applied by both live preview and deterministic PCM export.
- Timeline drag/drop parity: track targets accept media-library clip drags and preserve the normalized snapping/ripple movement path.
- Original clip pan: sound panel exposes per-clip pan, live Web Audio uses a per-clip StereoPannerNode, and deterministic PCM routing covers centered and hard-right stereo attenuation; live browser inspection remains open.
- Coverage instrumentation (2026-12-16): `npm run test:coverage -- --silent` passed with V8 coverage: **63.81% statements, 59.42% branches, 62.40% functions, 66.88% lines** across the frontend. The generated `coverage/` directory is ignored; low-coverage areas are primarily browser-only UI, media services and live integrations that require runtime/browser fixtures.
- TypeScript project build: passed with strict `tsc -b` through `npm run build` (and the no-emit/skip-lib-check check).
- Production Vite build: passed; only the existing large-chunk advisory was
  emitted.
- Production dependency audit (2026-12-16): `npm audit --omit=dev` is clean (**0 vulnerabilities**) after upgrading `react-router-dom` to the patched `^7.18.7` range.
- Full dependency audit (2026-12-16): after applying the previewed non-breaking ESLint/typescript-eslint/cross-spawn/minimatch remediation, `npm audit` is clean (**0 vulnerabilities**, production and development trees).
- Lint (2026-12-16): `npm run lint` passes with zero errors and zero warnings; generated coverage output is excluded from authored-source linting.
- Upload fallback hardening (2026-12-16): private-bucket uploads now use the existing same-origin raw-part proxy when browser CORS is unavailable, avoiding the R2 preflight reset and oversized whole-body API fallback; focused upload/service coverage includes proxy success, cleanup ordering and cancellation behavior.
- Authenticated Chrome live pass (2026-12-16): local editor reopened a **41:22** source and exposed the Media, Text, Captions, Stickers, Filters, Adjustments, Transitions, Audio and Cover workspaces. Text templates, timeline controls and transition-library state were present; no live R2 upload or production export was claimed from this pass.
- Upload progress cleanup (2026-12-16): shrink and rewrite failure paths now always clear their progress stage in `finally`; focused upload coverage is **18/18**.
- Upload cancellation responsiveness (2026-12-16): retry backoff now observes `AbortSignal`, so cancellation does not wait through 750ms/2s retry delays; focused upload coverage is **19/19**.
- Upload abort race closure (2026-12-16): retry timers perform a post-listener abort check; full regression remains **118 files / 976 tests passed**, with TypeScript, lint and production build green.
- Multipart cleanup cancellation (2026-12-16): the upload-service `forget` request now receives the caller's `AbortSignal` and upload timeout, so cleanup cannot outlive an explicitly cancelled upload; focused upload coverage remains **19/19**.
- Upload-service contract test (2026-12-16): direct service coverage now asserts multipart cleanup forwards both `AbortSignal` and `UPLOAD_TIMEOUT_MS`; upload/cleanup focused suites pass **21/21**.
- Upload metadata probe cleanup (2026-12-16): video/audio metadata probes now release handlers, source, media element and object URL on success, error and timeout; the focused upload suite remains green (**20 tests**).
- Multipart fallback abort guard (2026-12-16): cancelled multipart cleanup now terminates with `upload_stopped` without attempting an API fallback; focused upload/cleanup coverage is **21/21**.
- Export cancellation guard (2026-12-16): file-backed deterministic export re-checks cancellation inside its ownership/finally scope after OPFS target creation; offline export focused suites pass **20/20**.
- Editor-focused ESLint and `git diff --check`: passed.
- Backend Python bytecode gate: `python -m compileall -q apps config` passed.
- DB-independent R2/CORS policy tests: **6/6 passed** in the configured local
  check profile.
- Fresh Chrome localhost smoke (2026-12-16): 30-minute synthetic source trimmed to 3.0s and exported as MP4; visible result **1,282,463 bytes, 3s, 1080×608**. Mixed-audio, representative long-media and authenticated publishing remain unverified.
- Fresh Chrome keyframe/reset smoke (2026-12-16): primary brightness keyframe interpolation was visible, Reset effect cleared the value and removed its interpolation selector, and the same project exported as MP4 (**1,271,143 bytes, 2.933s, 1080×608**).
- Template persistence coverage (2026-12-16): media-independent custom templates can be saved, applied and deleted per browser/account key; storage validation and timeline-identity stripping are covered by **2 focused tests**.
- Authenticated Chrome template QA (2026-12-16): real `/app/drops?compose=1` opened `Xelvic Studio`; redesigned tool navigation and Text/Templates panel were visible. Saving `QA template` produced the visible “Template … saved on this device” status and exposed Apply/Delete controls. No media was uploaded or published.
- Authenticated Chrome control-surface regression (2026-12-16): reopened the real DropComposer → Xelvic Studio flow and verified the full tool navigation, transport controls, Transitions panel state, Text/Templates panel, and persisted `QA template` Apply/Delete controls. No media upload or publishing was performed in this pass.
- Edge availability probe (2026-12-16): Microsoft Edge launched successfully, but its local profile redirected `/app/drops` to the phone-linked `/signin` QR screen. Edge editor regression remains unverified until that profile is authenticated; no QR or credential action was attempted.
- Isolated localhost browser QA: actual SRT and VTT file chooser imports both
  exported successfully with visible caption burn-in; real 30-second and
  120-second moving-video overlay exports completed with visible compositing,
  measured duration and audio timing.

## Covered contracts

The automated suites cover normalized project validation, multi-track movement
and ripple deletion, transitions, keyframes, masks/effects, caption overlap
layout, audio gain/pan/fades, PCM timing, frame-range/freeze validation,
file-backed export ownership/cleanup, upload retry/fallback behavior,
cross-browser preview pitch-preservation and project/draft persistence.

## Open acceptance gates

No claim is made here for authenticated browser interaction, memory profiling
beyond the measured 120-second real moving-media run, production A/V sync under
representative footage, PostgreSQL integration, Cloudflare R2 preflight or
publishing round-trip. The current environment did not provide production
storage/database credentials, so those gates remain `UNVERIFIED` rather than
being inferred from unit tests or synthetic fixture exports.
