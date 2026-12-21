# Xelvic Studio editor test report

Current authoritative regression refresh (2026-12-18): **128 test files / 1167 tests passed**, including `drafts.test.ts`; older counts are historical snapshots.

## Latest automated evidence

- Continuation (2026-12-18): primary clip EQ/noise-reduction processing now matches preview and deterministic export; mono source planes are isolated before stereo DSP, primary WebAudio processor nodes are released on close, unmount, draft restore and clip deletion, and empty custom timeline tracks can be removed with order/selection cleanup. Export setting controls received explicit accessible labels. Broad regression is **127 test files / 1159 tests passed, including `drafts.test.ts`**; strict TypeScript, lint and production build pass. Backend remains frozen and clean.

- Authoritative current regression (2026-12-18): **127 test files / 1159 tests passed, including `drafts.test.ts`**; TypeScript, lint and production build pass. Music/voiceover normalization, persisted ducking, deterministic EQ/noise reduction, bounded preview-audio admission, strict export-lease ownership, 3D LUT parsing/application, image/video-overlay chroma-key, and custom-track deletion are covered by focused tests. Browser/R2/publishing/real long-media gates remain open.

- Chrome short-media acceptance (2026-12-17): `studio-qa-local.html` loaded the real AVC fixture and integrated export produced a playable MP4 reported as **2,590,861 bytes / 5.066667 s / 1080×608**. This does not close long-media, measured A/V sync, R2 or publishing gates.

- Chrome long synthetic acceptance (2026-12-17): `offline-prototype-qa.html` completed 125-second moving video + audio export: **2,216,724 bytes**, **125.013 s**, pulse onsets 1/61/121 s and expected RGB frame probes; JS heap peaked at **92 MiB**. 1800-second/1080p/R2/publishing gates remain open.

- Chrome 1080p acceptance (2026-12-17): the same QA harness completed the 125-second 1080p moving video + audio export at **2,534,970 bytes**, **125.013 s**, with pulse onsets 1/61/121 s, expected RGB frame probes and **52 MiB** JS heap. The 1857-second attempt reloaded under high memory pressure before completion and remains unclaimed.

- Chrome representative long-media acceptance (2026-12-17): optimized fixture generation completed the 1857-second file-backed moving video + audio export at **32,392,515 bytes**, **1857.003 s**, pulse onsets 1/929/1853 s, red/green/blue frame probes and **397 MiB** JS heap. Real user-media, R2 and publishing gates remain open.

- Upload-tray lifecycle continuation (2026-12-17): transient 408/425/429 failures remain retryable, while successful or explicitly dismissed queued exports release their temporary lease via `dispose`; focused provider coverage passes 2/2.
- Upload resume-integrity continuation (2026-12-17): malformed multipart resume numbers, duplicate/empty ETags and duplicate part URLs fail closed before transfer/completion; metadata-probe and XHR-abort cancellation remain covered. Focused upload suite passes (**32/32**); backend remains frozen.
- Browser compatibility continuation (2026-12-17): missing `navigator` no longer crashes export lease acquisition/orphan cleanup. Focused export-lease suite passes (**4/4**); backend remains frozen.
- Project-state continuation (2026-12-17): malformed persisted tracks/clips/transitions now fail with clear validation errors before composition iteration. Focused project-state suite remains **19/19**; backend remains frozen.
- Template persistence continuation (2026-12-17): off-canvas and oversized persisted template geometry is filtered on read/write. Focused template suite passes (**6/6**); backend remains frozen.
- Caption/audio continuation (2026-12-17): single-word subtitle splits partition Unicode codepoints without duplicating cue text. Focused subtitle suite passes (**12/12**); backend remains frozen.
- Renderer/persistence continuation (2026-12-17): invalid persisted project rows now fail with actionable validation errors; malformed overlay clocks return no render time. Focused project-state/overlay timing suites pass (**19/19**, **5/5**); backend remains frozen.
- Timeline/upload continuation (2026-12-17): selected-clip snap exclusion removes the drag dead-zone; malformed multipart ticket values and XHR abort paths are covered. Focused upload/timeline suites pass (**30/30**, **4/4**); backend remains frozen.
- Ranged-export continuation (2026-12-17): selected multi-piece ranges retain timestamp-seek decoding across piece boundaries; malformed overlay timing and thrown codec probes fail closed before encoder setup. Focused offline-export/pipeline suites pass (**19/19**, **15/15**); backend remains frozen.
- Latest continuation (2026-12-17): export settings reject unsafe fractional bitrates and capability probe exceptions fail closed; malformed legacy track-name entries are ignored during migration. Focused export/adapter suites pass (**5/5**, **16/16**); backend remains frozen.

- Latest local-browser boundary check (2026-12-17): the integrated browser still cannot reach the local editor (`ERR_CONNECTION_REFUSED` on localhost and the previously advertised LAN tab). No browser-media, OPFS, R2, authenticated publishing, or long-video acceptance claim is made from this attempt.
- Cross-tab/caption boundary audit (2026-12-17): same-tab deletion queue/tombstone and Web Lock behavior were verified; persistent cross-tab tombstones remain a schema-migration decision. Overlay timing/clamping, Unicode caption splitting/overlap lanes and audio trim boundaries are covered by existing focused tests.
- Export/canvas audit (2026-12-17): settings normalization/preflight and canvas/preview stale-cover contracts were rechecked; existing focused tests cover the reviewed invariants and no additional high-confidence patch was identified.
- Upload/recovery audit (2026-12-17): abort/retry/progress/dedup/multipart-resume/proxy-fallback and draft owner-isolation/recovery contracts were rechecked; no additional high-confidence frontend patch identified.
- Metadata/persistence continuation (2026-12-17): media metadata probes now honor AbortSignal and clean their element/timer/object URL before rejecting; normalized project deletion participates in the same-tab write queue. Focused upload coverage is **29/29** and project-storage coverage is **5/5**.
- Persistence deletion-race continuation (2026-12-17): a deletion tombstone now rejects saves arriving after deletion begins, so a queued save cannot resurrect the just-deleted project; project-storage focused coverage remains **5/5** and typecheck/lint pass.
- Focus/recovery audit (2026-12-17): shortcut-dialog focus capture/return, keyboard cycling, Escape handling and cleanup were reviewed; no additional safe patch identified.
- Timeline/export UX continuation (2026-12-17): Timeline library drops no longer depend on the move callback, and the editor retry action is shown only for explicitly export-prefixed failures. Typecheck/lint pass; full regression is **119 files / 1077 tests passed**.
- Resource/drag-drop continuation (2026-12-17): editor unmount cleanup now releases overlay video/image/audio resources and Web Audio maps; nested library drops respect locked visual tracks. Production build passed after these changes.
- Normalized drop-integrity continuation (2026-12-17): shared programmatic drops now fail closed for missing, non-visual or locked target tracks; focused timeline tests and the full **119-file / 1077-test** regression pass.
- Waveform/canvas continuation (2026-12-17): waveform cache reads now retain hot entries under LRU eviction, and malformed legacy canvas ratios are normalized before geometry use. Focused suites pass (**6/6**, **2/2**); full regression is **120 files / 1080 tests passed** and production build passes.
- Caption/audio boundary audit (2026-12-17): caption parsing/export/splitting and timeline split-at-playhead contracts remain covered; no safe schema-free styling patch was found. Overlay/audio mapping was re-audited; real mixed-media sync and browser acceptance remain open.
- Export/workspace audit (2026-12-17): OPFS/export cancellation and decoder cleanup paths, plus import-progress action guards and editor keyboard/focus labeling, were rechecked with no additional safe patch required. Browser/media acceptance remains open.
- Caption/capability audit (2026-12-17): rich caption style/animation controls and subtitle contracts are already wired; invalid MP4 paths fail closed and WebM recorder fallback remains available. No safe schema-free patch identified.
- Draft/multi-track continuation (2026-12-17): draft deletion tombstones close save-after-delete resurrection; composition preflight rejects malformed track orders, transition IDs and direct clip timing. Focused draft/composition suites pass (**27/27**, **36/36**); full regression is **120 files / 1083 tests passed** and production build passes.
- Upload handoff audit (2026-12-17): multipart proxy fallback, ETag validation, abort/retry cleanup and DropComposer ownership release were rechecked; no additional safe frontend patch identified. Live R2/publishing remains open.
- Export/transform audit (2026-12-17): stage-weighted progress, recorder cancellation/stream cleanup and render-state reset are covered; primary/overlay transform parity was rechecked with no additional safe patch. Focused export coverage: **31/31**.
- Media/accessibility audit (2026-12-17): library filtering/sorting/views/import/drop/progress and editor ARIA/focus/reduced-motion contracts were rechecked. Asset bins/recent persistence and runtime assistive/touch acceptance remain open; no safe frontend patch identified.
- Draft/transition continuation (2026-12-17): malformed optional legacy layout metadata now migrates safely; transition drops reject blank endpoints. Focused adapter/transition suites pass (**15/15**, **9/9**); full regression is **120 files / 1084 tests passed** and production build passes.
- Audio/cover audit (2026-12-17): mixer envelope/trim/split/pan and waveform cache/cancellation paths were rechecked; cover transform generation guards and stale invalidation remain wired. No additional safe patch identified.
- Recovery/storage audit (2026-12-17): quota/unavailable-storage, relink/restore cleanup, stale recovery, project/draft queue and Web Lock/tombstone behavior were rechecked; cross-tab persistent tombstones remain a schema-migration decision.
- Open-gap audit (2026-12-17): remaining ledger items were compared with current multi-track/offline-export paths; open items are broad workflows or runtime acceptance, so no speculative source change was made.
- Gap/export audit (2026-12-17): remaining ledger items were checked against multi-track and offline export/audio paths; source contracts cover preflight, range/source timing, mixing, progress, abort/OPFS cleanup and uncapped duration/resolution, while broad workflow and real-media/browser gates remain open. No additional safe patch identified.
- Multi-track contract recheck (2026-12-17): normalized selection movement, snapping, ripple operations, locked-track/kind guards, gap detection and transition cleanup were reviewed against project-state invariants; no additional safe patch was identified.
- Renderer/caption audit (2026-12-17): shared renderWords/subtitles/renderOverlays/composition paths were source-audited; existing Unicode-safe, overlap-lane, crop/mask/effect/keyframe and reverse-playback contracts remain covered by focused tests, with no additional safe patch identified.
- Parallel export/persistence audit (2026-12-17): offline export, audio mixing, project storage, drafts and ClipEditor lifecycle were source-audited; existing preflight, source-range, OPFS cleanup, stale-write and transaction tests cover the reviewed paths, and no additional safe frontend patch was identified.
- Timeline continuation (2026-12-17): normalized `Shift+Arrow` trim now sends a signed left/right delta (with `Alt` fine precision); focused timeline geometry coverage is **4/4**.
- Export/audio preflight continuation (2026-12-17): added pre-codec validation for added, voice and optional overlay-audio layer timing, source bounds, gain/fade/pan and automation; focused offline export/audio coverage is **28/28**.
- Draft snapshot continuation (2026-12-17): `packDraft` now deep-clones nested clip/layer/overlay metadata so later editor mutations cannot alter queued autosave snapshots; focused draft coverage is **24/24**.
- Caption continuation (2026-12-17): typewriter animation now reveals Unicode code points rather than UTF-16 units; focused renderWords coverage is **8/8**.
- Upload continuation (2026-12-17): deduplicated `begin` responses now emit `onProgress(100)` before returning the existing asset; focused upload coverage is **26/26**.
- Transition/accessibility continuation (2026-12-17): malformed or reversed persisted transitions are pruned before preview/export validation, and audio fade controls are native buttons outside the trim slider so keyboard events cannot accidentally trim clips; focused project/transition coverage is **27/27**, with typecheck and lint passing.
- Draft overlay continuation (2026-12-17): packed overlay crop/effect/adjustment metadata is deeply cloned to keep queued snapshots immutable; focused draft coverage is **25/25**.
- Frontend regression (2026-12-18): **127 test files / 1159 tests passed, including `drafts.test.ts`**, including mono-plane DSP isolation, accessible timeline collapse state, duplicate-import filtering, gain-automation preservation, legacy draft migration guards, idempotent OPFS export cleanup and settled pending-write test cleanup.
- Waveform continuation (2026-12-17): cache keys now include per-Blob identity, preventing different files with identical name/size/MIME/mtime metadata from reusing stale peaks; focused waveform coverage is **5/5**.
- Subtitle continuation (2026-12-17): `splitSubtitleCue` now performs boundary selection and slicing in Unicode code points, preventing emoji/surrogate-pair corruption; focused subtitle coverage is **11/11**.
- Renderer memory continuation (2026-12-17): persisted data-image backgrounds now use an eight-entry LRU-bounded cache with explicit clearing for editor teardown/tests; focused background coverage is **6/6**.
- Rendering/media cleanup continuation (2026-12-17): letter-spaced text decoration bounds now match glyph rendering, and DropComposer metadata probes clear handlers/source and release decoder resources before URL revocation. Focused render coverage is **7/7**.
- Upload lifecycle continuation (2026-12-17): direct multipart XHR aborts now settle with an actionable cancellation/abort error instead of leaving worker promises pending; focused upload coverage is **26/26**.
- Persistence continuation (2026-12-17): normalized-project writes now compare `modifiedAt` inside the IndexedDB transaction, preventing stale cross-tab snapshots from overwriting newer state; focused project-storage coverage is **5/5**.
- Authoring/timeline interaction continuation (2026-12-16): caption template saves now resolve the visible caption at the playhead, and audio keyframe markers seek to their exact timestamp without bubbling to clip-start selection. Focused template coverage is **5/5**; full regression is **119 files / 1059 tests passed**.
- Offline export preflight focus: **15/15** passed, including normalized asset-reference, duplicate-ID, media-kind, malformed overlay-audio timing and pre-abort guards.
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
- Coverage instrumentation (2026-12-16): `npm run test:coverage -- --silent` passed with V8 coverage: **64.65% statements, 60.60% branches, 63.48% functions, 67.70% lines** across the frontend (119 files / 1035 tests). The generated `coverage/` directory is ignored; low-coverage areas are primarily browser-only UI, media services and live integrations that require runtime/browser fixtures.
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
