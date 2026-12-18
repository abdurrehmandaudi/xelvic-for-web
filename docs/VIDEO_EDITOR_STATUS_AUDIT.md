# Xelvic Studio — Implementation Status Audit

Audit date: **18 December 2026 (Asia/Calcutta)**. Yeh current working-tree ka source/status audit hai. Backend scope freeze ke baad editor-side changes, tests aur verification evidence ko reflect karta hai; backend code/configuration intentionally untouched hai.

Current authoritative regression refresh: **128 test files / 1167 tests passed**, including `drafts.test.ts`; older counts in historical audit notes remain for traceability.

Latest regression addendum (18 December 2026): **127 files / 1159 tests passed, including `drafts.test.ts`**; Vitest now uses deterministic thread teardown and the pending-write fixture removes settled entries. Thumbnail queue cleanup now guarantees advancement after throwing consumers, duplicate imports are filtered by stable file identity, upload terminal progress is edge-triggered, and stale multipart landed parts fail closed. TypeScript, lint and production build pass; browser/R2/publishing/real-media gates remain open.

Latest upload/audio/effects/import addendum (18 December 2026): focused upload, migration, audio lifecycle and export suites remain green; transient 408/425/429 upload responses retain retry affordances, queued export leases are released at most once on success or explicit dismissal, repeated picker/drop media is deduplicated by stable file identity, and persisted project/media boundaries fail closed on malformed data. Backend remains frozen and clean.

Browser media addendum (17 December 2026): Chrome QA decoded the local AVC fixture and completed integrated short MP4 export; the result reported **2,590,861 bytes, 5.066667 s, 1080×608** and entered playback. Long-media, measured audio sync, R2 and publishing acceptance remain open.

Long-media addendum (17 December 2026): Chrome QA completed the 125-second synthetic moving/audio run with expected pulse/frame probes and **92 MiB** JS heap. This is a bounded synthetic acceptance result, not the full 1800-second representative-media gate.

1080p addendum (17 December 2026): Chrome QA completed the 125-second 1080p moving/audio export at **2,534,970 bytes / 125.013 s**, with expected pulse/frame probes and **52 MiB** JS heap. The 1857-second browser attempt reloaded under high memory pressure before completion; no long browser pass is claimed.

Representative long-media addendum (17 December 2026): after reducing fixture allocation pressure, Chrome completed the **1857-second** file-backed moving/audio export at **32,392,515 bytes / 1857.003 s**, with pulse onsets 1/929/1853 s, red/green/blue frame probes and **397 MiB** JS heap. Synthetic long-media acceptance is closed; real user-media, R2 and publishing remain open.

**Nateeja: editor abhi production-ready nahi है.** Basic sequential editing, layered rendering, keyframed/anchor-aware overlay interaction and deterministic export paths implemented हैं, और isolated localhost browser QA में 30-second तथा full 120-second deterministic export/audio validation pass हुआ है; approved professional multi-track scope का browser/publishing acceptance अभी complete नहीं है. Current frontend regression **127 files / 1159 tests including `drafts.test.ts`** (2026-12-18), strict TypeScript, lint and production build pass हैं; browser/codec/publishing/R2 acceptance gates अभी open हैं.

## 1. Scope, sources aur evidence rules

Reviewed scope: original 36-section master brief, subsequent autonomous execution/critical continuation directives, current audit request, aur chat ke later overlay audio, deterministic encoding, duration/resolution cap removal, file-backed export aur orphan cleanup requests.

Requirement sources:

- Original: `C:/Users/HP/.codex/attachments/331e64cb-526d-4717-8da5-a0d64db24090/Pasted text.txt`.
- Autonomous directive: `C:/Users/HP/.codex/attachments/fe9f949a-4ca2-4bc5-ba47-57ade698752e/Pasted text.txt`.
- Critical continuation: `C:/Users/HP/.codex/attachments/23381285-319f-4da0-b0bd-d58ea85eca98/Pasted text.txt`.
- Current audit: `C:/Users/HP/.codex/attachments/632728d6-81b3-4796-9b47-e2aea1bd7ccc/Pasted text.txt`.

Project: `xelvic-web`. Inspected `package.json`, Git status, editor source/tests, `DropComposer.tsx`, upload jobs, feature matrix and execution tracker. Ancestor checks and project AGENTS.md search mein applicable file nahi mila. Dedicated architecture and test-report artifacts are now present at `docs/VIDEO_EDITOR_ARCHITECTURE.md` and `docs/VIDEO_EDITOR_TEST_REPORT.md`; existing general repository/verification docs current editor export evidence ka substitute nahi hain.

Two specialized read-only agents ne independently composition integration aur export lifecycle inspect kiya. Unke findings neeche source evidence ke saath integrated hain. Git tree already dirty tha: editor folder/docs untracked, publishing/upload edits aur unrelated calls/live/pages edits present. Isliye complete historical attribution ya clean-baseline regression claim possible nahi hai.

Evidence labels:

- **C**: current code path inspect hua; actual browser success imply nahi karta.
- **U**: current automated tests pass; codec/DOM mocks actual encoded-media proof nahi hain.
- **H**: previous browser observation, tracker/chat mein recorded; is audit mein rerun nahi hua.
- **V**: current exact production path par complete acceptance verification. Is pass mein new browser/export V evidence nahi mila.
- **Missing**: requested live workflow absent. Standalone utility ko functional feature nahi gina.
- **Conditional**: codec, device, browser API, model, license ya service capability assess karni hai; automatically out of scope nahi.

Browser boundary: authenticated Chrome is available for live control-surface checks; the editor shell was reopened with a 41:22 source and all nine workspaces exposed. Fresh production export playback/audio, long-video stress, R2/API round-trip and publishing remain unverified; historical screenshots/output observations are not being promoted to production acceptance evidence. The dev proxy now keeps the complete assets upload subtree same-origin and no-redirect, MP4 preflight failures are fail-closed, and long audio probing is cancellation-aware, but live API/R2 confirmation is still pending.

## 2. Overall completion aur calculation

| Requested measure | Audited result |
|---|---|
| Audit modules examined | 37 requested modules, plus architecture, templates/library and conditional AI scope |
| Total distinct atomic original requirements | **Unknown** — original and subsequent lists repeat capabilities, mix operations, variants, constraints and acceptance gates; complete deduplicated acceptance ledger does not exist |
| Fully implemented atomic requirements | **Unknown**, not zero; basic implemented operations are identified below |
| Fully verified atomic requirements | **Unknown**; selected historical checks exist, no complete current acceptance sweep |
| Partially implemented atomic requirements | **Unknown total**; module table and backlog identify the gaps |
| Implemented but unverified atomic requirements | **Unknown total**; production overlays/audio/OPFS among them |
| Pending atomic requirements | **Unknown total**; individual actionable backlog follows |
| Broken atomic requirements | **Unknown total**; no current FIX_REQUIRED item remains, while export/browser/backend acceptance risks are still open |
| Blocked requirements | Browser-based verification blocked; backend publishing verification not executed; exact atomic count unknown |
| Unsupported requirements | Current path limits known; permanently unsupported count unknown pending capability assessment |
| Overall implementation completion | **Unknown; no defensible percentage** |
| Overall functional verification | **Unknown; no defensible percentage** |
| Remaining implementation | **Unknown; not safely calculable as a percentage** |
| Production readiness | **NO — required features missing, export risks open, and final browser/backend verification incomplete** |

Reliable formula would be `100 × fully implemented distinct acceptance requirements / all distinct in-scope acceptance requirements`; verification would use separately verified requirements over the same denominator. Partial work must not receive an invented 0.5 weight. Conditional requirements stay visible until disposition is recorded. Module percentages require the same operation-level ledger per module. Since that denominator has not been exhaustively established, tables use **Unknown**, as permitted by the audit request. 118 passing tests, 37 reviewed modules, number of files, or backlog item counts must not be converted into project completion percentages.

**No complete module is certified as fully verified against every original requirement.** This does not mean all existing functionality is broken. It means implementation and comprehensive verification are different claims. This report is a detailed source/evidence audit, not a completed atomic acceptance certification.

## 3. Module-wise status

Each percentage below is Unknown for the calculation reason above. Missing feature names are acceptance requirements, not merely proposed enhancements.

| # / Module | Completion % | Status | Implemented features | Pending features | Verification evidence |
|---|---|---|---|---|---|
| 1 Professional workspace/UI | Unknown | Partial | Theme tokens, tool rail, preview, inspector, timeline, save/export actions | Resizable panels, project naming/settings, full tool navigation, refined desktop/mobile workspace | C: ClipEditor; H: prior isolated workspace use |
| 2 Media library/import | Unknown | Partial | Local video/audio/image imports, metadata/errors, clip thumbnails, grid/list filtering, and library-to-independent-track drag placement with target-track validation | Asset bins, recent-asset organization, comprehensive progress and real-media acceptance | C/U: probePiece/import controls/thumbnails and Timeline/ClipEditor library placement; browser/media acceptance remains open |
| 3 Preview/playback | Unknown | Partial / implemented subset | Canvas video/text/filter/overlay rendering, seek/play/pause, direct manipulation, fullscreen, loop, 50–150% zoom, Draft/Balanced/Full preview quality, preview volume/mute, alignment and title/action safe-area guides | Proven layered audio parity | C: ClipEditor draw/pump/fullscreen/loop/zoom/quality/volume/guides; browser playback/audio still unverified |
| 4 Timeline/ruler | Unknown | Partial | Dynamic ruler, zoom, playhead, seek, primary thumbnails, trim handles, markers, in/out ranges and normalized independent lanes | Fit/autoscroll completeness and browser interaction acceptance | C/U: Timeline/timelineMath; browser sweep remains open |
| 5 True multi-track composition | Unknown | Partial / implemented subset | Normalized live track/clip model, add/delete/name/order/lock/hide/mute/solo, track movement, overlapping visual/audio composition | Full non-linear editing parity and current-media acceptance | C/U: ClipEditor + composition/projectState; browser/export acceptance still open |
| 6 Trim/split/cut/merge | Unknown | Partial | Sequential trim/split/delete/duplicate/reorder/concatenation, duration mapping | General non-linear cut/merge, ripple policy across linked layers, grouping/gaps, replace | U: doc/clipOperations; H: trim/duplicate/undo/reorder subset |
| 7 Drag/drop/snapping | Unknown | Partial | Primary reorder path and pointer trim | Actual magnetic snapping, multi-select, cross-track drag, drag autoscroll, library drop | C/U helpers; H: pointer trim succeeded, pointer reorder not established |
| 8 Transform/crop | Unknown | Partial | Overlay numeric X/Y/width/height | Primary transforms, crop, aspect lock, rotate/flip/opacity/anchor/reset/align, canvas handles | C: overlay inspector; no output verification |
| 9 Speed/reverse/freeze | Unknown | Implemented subset / unverified | Preset and custom 0.25–4× speed, speed-ramp presets, reverse preview/export mapping, freeze-frame insertion and duration recalculation | Curve-editor authoring, pitch-preserving reverse/speed audio and real-media acceptance | U: time/PCM/frame-plan mapping; browser/media output remains open |
| 10 Audio/mixing | Unknown | Implemented subset / unverified | Original mute, music/voice placement, independent source/project trim, gain/pan/fades/keyframes, optional overlay audio, deterministic mixer, track solo/mute/master meter | Audio split/detach and full production media acceptance; pitch-preserving mode remains unsupported by policy | C/U: ClipEditor, moveAnimatedLayer, envelopes/PCM/mixer; final mixed media unverified |
| 11 Waveforms | Unknown | Partial | On-demand bounded PCM peak generation in audio panel | Timeline waveform clips, persistent cache, source audio waveforms, zoom correctness | U: waveform; browser long decode unverified |
| 12 Voiceover | Unknown | Implemented subset, unverified | Existing SoundRecorder integration and voice layer | Verified permissions, positioning workflow, re-record/mix/export tests | C: recorder hook-in; no current microphone/export check |
| 13 Text/typography | Unknown | Partial | Text, position, size/color and timed Words render | Direct editing/manipulation, typography styles/presets, layer order, animations | C/U: renderWords; actual final output inspection pending |
| 14 Captions | Unknown | Partial | Manual timed text, SRT/VTT import/export, shared burn-in renderer | Dedicated cue timeline, split/merge, overlap layout, rich styling/highlight/animation; conditional transcription | U: subtitles/renderWords; no production burn-in inspection |
| 15 Stickers/graphics/overlays | Unknown | Implemented subset / unverified | Imported images, moving-video overlays and built-in vector/sticker primitives (rectangle, circle, line, arrow, rounded, diamond, star, burst) with timing, color, transforms, masks/effects and track interaction | Emoji/sticker/template library, broader graphics authoring and real-media/browser acceptance | C/U: shared overlay/composition renderers and controls; browser timing/output unverified |
| 16 Transitions | Unknown | Implemented / unverified | Timeline transition library, overlap validation, duration editing, preview/export shared transition evaluator, history/persistence | Real-media/browser acceptance and broader UX polish | C/U: ClipEditor, Timeline, composition, offlineExport; no browser run |
| 17 Filters/effects | Unknown | Implemented subset / unverified | Global look, per-layer effects/intensity/keyframes, stack duration/order/toggle and creative effect presets flow through preview/export | Effect library thumbnails, full grading stack and output appearance acceptance | C/U: ClipEditor/renderOverlays/offline export contracts; browser pixel/export inspection remains open |
| 18 Color correction | Unknown | Implemented subset / unverified | Per-clip brightness, contrast, saturation, hue, exposure, temperature, tint, highlights, shadows, sharpness, fade, vignette, grain and gamma controls plus validated external 3D `.cube` LUT import flow through the shared preview/export compositor | True HSL/curves/wheels and pixel-level real-media acceptance; several CSS filters are documented approximations | C/U: ColorAdjustments/LUT schema, inspector, adapter and renderer tests; browser/pixel acceptance pending |
| 19 Keyframes | Unknown | Implemented / unverified | Primary/overlay/effect/audio keyframe authoring, interpolation controls, timeline markers, preview/export/history/draft integration | Real-media/browser acceptance and full keyboard/accessibility sweep | C/U: ClipEditor, Timeline, composition/keyframes; no browser run |
| 20 Masks/blend modes | Unknown | Implemented subset / unverified | Linear/polygon masks, feather/invert controls, normalized renderer and per-layer Canvas blend modes | Chroma-key capability assessment and real-media/browser acceptance | C/U: renderOverlays + composition; no browser run |
| 21 Aspect/canvas | Unknown | Partial | First source aspect used; canvas scaling | All requested ratio presets/custom sizes/backgrounds/fill-fit and safe guides | C: frameShape and canvas rendering |
| 22 Cover/thumbnail | Unknown | Implemented subset / unverified | Current composed frame capture, validated custom image upload, source/square/16:9/9:16 center-crop, processed preview, reset, optional text/filter, stale-cover policy and cover handoff | Browser/publishing inspection and broader thumbnail authoring | C/U: ClipEditor + coverProcessing; browser/publishing inspection pending |
| 23 Undo/redo | Unknown | Partial | 30 snapshot history, debounce/grouping, redo invalidation, selection/playhead clamp | Cover history and future track/effect/keyframe operations; broad regression | U: history; H: duplicate/trim undo-redo |
| 24 Keyboard | Unknown | Partial / implemented subset | Playback/seek/edit/history shortcuts, timeline keys, Alt reorder, Ctrl/Cmd copy/paste for normalized selections, accessible shortcut reference dialog | Complete input-focus/platform validation | C: ClipEditor key handlers/dialog; browser keyboard sweep unavailable |
| 25 Draft saving | Unknown | Partial | Account-scoped IndexedDB recipe/media/cover, manual save/list/restore/delete | Normalized project/settings, schema migrations/relink workflow, large-media/quota validation | U: drafts; H: earlier manual save/restore |
| 26 Autosave/recovery | Unknown | Partial / implemented subset | Debounced separate recovery draft, pre-clip recovery entry, owner/account isolation and status/revision guards | Hard reload/crash/account switch/quota/cross-tab acceptance tests | C/U: ClipEditor + drafts/projectStorage contracts; complete browser recovery unverified |
| 27 Rendering/export | Unknown | Implemented subset / unverified | Deterministic H.264/AAC path, OPFS, validation, progress/cancel, recorder fallback, format/resolution/FPS/bitrate and Draft–Master quality presets | Real production media validation, browser playback, measured A/V sync and representative long export | C/U: offlineExport, ClipEditor export panel, lifecycle tests; browser/media gate open |
| 28 A/V sync | Unknown | Fix required / unverified | Common deterministic sample/frame clocks, envelope timing | Overlay track-start offset, speed pitch parity, seek/start/long drift verification | U timing/PCM; H known-tone prototype, no production proof |
| 29 Long duration | Unknown | Partial / unverified | 120-second/720p validation caps removed, lazy plan, disk output | Full representative 30:57+ moving video/audio export and reopen/upload | H: synthetic 30-minute seek/trim/cancel only |
| 30 Performance/memory | Unknown | Partial | Thumbnail bounding, PCM block processing, frame closure, OPFS chunking | Worker encoding/rendering, sequential decoder efficiency, proxies/cache/virtualization, measured memory ceiling | C only for architecture; no measured RAM/latency benchmark |
| 31 Browser compatibility | Unknown | Unverified | Runtime codec/MP4/API checks | Chromium/Edge/Firefox/Safari matrix, no-OPFS/no-WebLocks behavior, capability UI | Current browser blocked; historic one-browser subset insufficient |
| 32 Responsive layout | Unknown | Partial / unverified | Responsive CSS structure | 1920/1440/1366/1024/small viewport screenshot/interaction matrix, drawers/resizing | No current viewport sweep |
| 33 Accessibility | Unknown | Partial / unverified | Labels, timeline slider ARIA, keyboard controls/status | Focus trap/return, contrast, screen reader, reduced motion, touch and keyboard-only sweep | C: markup; no accessibility audit pass |
| 34 Error handling | Unknown | Partial | Import/playback/export messages, edits retained, beforeunload warning | Actionable quota/codec/corrupt media/relink recovery, all cleanup failure cases | U selected failure paths; export defects below |
| 35 Upload/publishing | Unknown | Integrated subset / unverified end-to-end | onDone file/cover contract, jobs use existing upload services, direct-upload CORS capability gating, API fallback, storage-unavailable mapping and successful-post release | Actual authenticated assets/post/reel/cover/retry flow and live bucket/API regression | U: upload fallback suite + mocked jobs; no live publish this audit |
| 36 Automated/regression QA | Unknown | Partial | **127 test files / 1159 tests** pass including `drafts.test.ts`, covering editor, upload, lifecycle and project-state contracts | Browser integration suite, actual media artifacts, long stress, all-app regressions/coverage instrumentation | Fresh test/typecheck/lint/build commands below |
| 37 Production readiness | Unknown | Not ready | Functional foundation and tests | Complete core scope and acceptance gates | Build/typecheck/lint pass; no browser/backend release sign-off |

Additional scope: built-in templates and media-independent custom template persistence are now integrated; normalized project/media architecture still has migration/acceptance gaps; AI/advanced features need capability assessment and cannot be silently dropped or marketed as implemented.

## 4. Actual integration map

`ClipEditor.tsx` remains a large stateful component. Active `Recipe` contains `pieces`, `overlays`, `words`, `look`, `music`, `voice` (`doc.ts:46`). Primary clips are sequential; project length derives from primary pieces. Live track IDs, transition records, overlay/primary transform keyframes and export settings are now bridged into the normalized composition; masks/effect automation and full real-media acceptance remain open.

`composition.ts`, `compositionAdapter.ts`, `projectState.ts`, `projectStorage.ts`, `transitions.ts` and `keyframes.ts` now connect to ClipEditor, Timeline, drafts and offlineExport for the implemented visual/audio keyframe and transition paths. Their tests cover the shared math/state contracts; real-media/browser acceptance is still unverified.

| Feature | UI | Engine/state | Timeline | Preview | Undo/redo | Draft | Final export |
|---|---|---|---|---|---|---|---|
| Primary sequential clip edits | Yes | Recipe | Editable primary row | Connected | Connected | Connected | Connected; production output unverified |
| Image/video overlaps | Numeric controls | Flat overlays | Read-only indicators | Connected | Recipe snapshot | Serialized | Connected; unverified |
| Added music/voice | Basic gain/start/fades | Flat layers | Read-only indicators | Web Audio | Recipe snapshot | Serialized | Mixer connected; unverified |
| Timed text/captions | Basic form/import | Words timing | No full caption editor | Shared renderWords | Recipe snapshot | Serialized | Shared renderer; unverified |
| Global look | Preset controls | Single look | No effect clips | Connected | Connected | Serialized | Connected; unverified |
| True tracks | Partial | Normalized live project state | Timeline management connected | Connected for normalized visual/audio layers | Snapshot-connected | Draft/export bridge connected; media acceptance unverified |
| Transitions | Timeline controls | Composition transition records | Overlap controls and duration editing | Shared transition evaluator | Snapshot-connected | Shared export evaluator; media acceptance unverified |
| Keyframes | Inspector + timeline markers | AnimatedNumber/keyframe state | Keyframe markers/navigation | Shared evaluator | Snapshot-connected | Shared export evaluator; media acceptance unverified |
| Masks/blends | Overlay inspector | Transform mask/blend metadata | Layer indicators | Shared Canvas compositor | Snapshot-connected | Shared renderer/export; media acceptance unverified |
| Cover | Capture controls | Separate cover state | N/A | Capture displayed | Not in Recipe history | Stored separately | Cover handoff, not movie effect |

Preview uses HTMLVideoElement clocks/Canvas/Web Audio; deterministic export uses sampled frames and PCM. Normalized visual/audio state, track policy, transitions, keyframes, effects and fades now flow through the shared composition evaluator; media clocks and encoded output still require browser/real-media acceptance, so complete preview/export parity remains an open verification gate.

## 5. Previously pending requirements: current delta

| Requirement | Since earlier report | Still missing / preview / export / actual-media evidence |
|---|---|---|
| True multi-track | Moving image/video overlaps, normalized rows, track flags/order, compatible movement, grouping, ripple and opt-in overlay audio are integrated | Encoded mixed-track output and arbitrary browser authoring remain uninspected |
| Actual transitions | Timeline authoring, overlap/duration validation, normalized persistence and shared preview/export evaluator are integrated | No real-media/browser pixel acceptance |
| Integrated keyframes | Live transform/effect/audio authoring, interpolation, markers/navigation, history, drafts and shared preview/export evaluation are integrated | No real-media/browser acceptance |
| Autosave | Four-second debounced separate recovery snapshots and status guards | Code integrated; not equivalent to verified reload/crash recovery |
| Reload recovery | Manual draft restore observed historically | Recovery-first entry, quota/account/cross-tab races and current layered-project reload not verified |
| Playable export | Earlier recorder output played; isolated deterministic prototype played | Current OPFS production handoff + audio + layers not verified |
| Duration validation | inspectExport/checkExportMetadata and stricter deterministic tolerance | Runtime guard exists; broad actual output matrix pending. Old recorder drift was real |
| A/V sync | Deterministic timestamps, PCM mapping, fades and mixer | Known synthetic prototype onset correct; overlay origin mismatch found; real current output sync unverified |
| Long videos | Synthetic 1800s seek/trim/cancel; file output; time/resolution caps removed | No full representative long export, audio drift or RAM profile. Removing limits does not prove capacity |
| Orphan cleanup | App-name file scan plus Web Locks lease on next export; constructor ownership and remove-failure retry guards are covered in source/tests | Abandoned composer lifetime, crash and cross-tab browser verification remain open |

## 6. Concrete defects and risks

These are **source-path findings unless a historical/fresh execution is explicitly stated**. Severity is release priority, not a claim that every user hits the defect.

| ID | Priority / evidence | Finding and impact | Required resolution |
|---|---|---|---|
| BUG-01 | P0 / resolved, unverified | Earlier `keepOrder` contract failure stopped the production build | Contract repaired; current typecheck/build pass; browser release sign-off still open |
| BUG-02 | P0 / resolved, unverified | Export workers previously raced cleanup after one branch failed | Shared task abort + `Promise.allSettled` cleanup now coordinates both branches; injected browser failure matrix remains open |
| BUG-03 | P0 / resolved, unit-verified | Delayed overlay audio could be shifted by a different container origin | Mixer now uses the layer input origin and delayed-audio regression passes; encoded-media onset still unverified |
| BUG-04 | P0 / resolved, unverified | Encoder construction could leak an OPFS target before ownership scope | Target/output ownership is enclosed in cleanup scope; real storage failure injection remains open |
| BUG-05 | P0 / resolved, unit-verified | `removeEntry` failure could retain a stale lease | Retry helper and lease-safe cleanup/sweep are covered by export lifecycle tests; cross-tab browser check remains open |
| RISK-06 | P1 / explicit policy | Speed mapping uses nearest-sample rate conversion and therefore changes pitch | Preview/export both use the documented speed/pitch-shift policy; pitch-preserving mode remains a future capability, not silently claimed |
| RISK-07 | P1 / resolved in current source, browser-unverified | Preview `warm()` now applies a 256 MB source admission limit before `arrayBuffer()`/`decodeAudioData()` and rejects invalid sizes with an actionable error | Streaming/proxy preview and browser memory profiling remain future improvements |
| RISK-08 | P1 / resolved in current source, browser-unverified | Export progress now combines weighted video and PCM decode/mix progress, reserving finalization headroom before completion | Browser observation of long mixed exports and cancellation-state feedback |
| RISK-09 | P1 / resolved in current source, browser-unverified | Recovery UI is available before clip selection; owner-scoped draft/recovery state and normalized layout persistence are connected | Hard-reload/crash/quota/account-switch browser acceptance and migration matrix |
| RISK-10 | P1 / resolved in current source, browser-unverified | File-backed export leases now release on stale edits, successful posting, queued dismissal, editor close and unmount; upload retries retain ownership until completion or explicit cleanup | Cross-tab/browser quota/crash matrix and live publishing acceptance |
| UI-11 | P3 / resolved, unit/source-verified | Timeline labels overlays by actual kind; import failures distinguish video and image; optional video audio is labelled explicitly | Browser copy/accessibility pass remains open |
| UI-12 | P3 / resolved, source-verified | Video overlays explicitly hold their last frame and stop audio at source end; duration changes run `clampOverlayToDuration` and the inspector explains the behavior | Browser interaction/persistence pass remains open |

The former BUG-01–05 findings now have code-level resolutions and selected unit evidence; browser/codec/storage acceptance remains open. Total undiscovered defects is unknown. No assertion of a comprehensive security audit is made.

## 7. Actual export and performance evidence

Current production route: `ClipEditor.tsx:768–799` snapshots Recipe, requests 30fps deterministic export with `fileBacked: true`, transfers ownership to returned File, checks metadata, then invokes existing onDone contract. The deterministic exporter is connected to the publishing handoff; its historical `Prototype` symbol names remain compatibility aliases for the existing QA harness.

Pipeline: MediaBunny H.264 4Mbps + AAC 128kbps, 48kHz stereo; lazy deterministic frame plan; primary sequential clips + image/video overlays + global filter + timed words; PCM original and added-layer mixing with per-clip/per-layer EQ and noise-reduction processing; OPFS StreamTarget with 1MiB chunks. Added audio layers are validated and mixed without a fixed eight-layer cap (practical browser memory/codec capacity remains an acceptance concern); source PCM accepts mono/stereo; fps validation max 30; actual encoder capability still checked. No configurable professional export dialog. MP4 remains the publishing format; WebM/MOV/audio-only exports are not implemented as deliverable workflows. Resolution/time validation caps removed, but output still follows current canvas settings and is not a user-selectable 4K pipeline.

OPFS bounds output buffering only, not decoders, image bitmaps, preview AudioBuffers or whole application memory. Every-frame getSample calls, multiple active overlay decoders and main-thread canvas work require performance measurement. MediaRecorder branch remains for validation-rejected requests; a later codec/OPFS failure in the deterministic branch produces an error, not automatic compatible fallback.

| Acceptance item | Code / automated evidence | Actual browser/output evidence | Current verdict |
|---|---|---|---|
| Playable MP4 | MP4 encoder path; mocked pipeline tests | Fresh browser: 30-minute video-only source trimmed to 3s produced playable **3.000s**, 1080×608 MP4 | Short/ranged production path verified; full long export and publishing still open |
| Correct duration | Integer frame plan, metadata validator tests; missing-audio probe avoids phantom AAC duration | Fresh browser ranged long fixture: expected 3.000s, actual **3.000s** | Full long moving-media duration matrix pending |
| Correct resolution | Canvas dimensions and even-height output | H: recorder 1080×608; prototype 640×360 | No current presets/4K verification |
| Correct fps | Production requests 30; framePlan tests | No independently inspected current encoded frame count/cadence | Unverified |
| Audio presence | AAC/PCM/mixer code | H: synthetic prototype decoded audible-range tone | Production original/added/voice/overlay audio unverified |
| A/V sync | Common deterministic clocks, PCM mapping, delayed-audio unit fixture | H: synthetic 2× prototype onset 0.250s, expected 0.250s | Code-level timing path and delayed-audio unit pass; current encoded output unverified |
| Multi-track visual output | Normalized overlap compositor and track policy | No current exported overlap fixture inspected | Code path implemented; production output unverified |
| Multi-track audio output | Mixer/envelope unit tests | No current mixed output analyzed/listened | Unverified |
| Text/captions output | Shared renderer/unit tests | No current exported frame inspection | Unverified |
| Transitions output | Shared preview/export transition evaluator and timeline controls | None | Implemented code path; production output unverified |
| Keyframes output | Shared preview/export keyframe evaluator and timeline controls | None | Implemented code path; production output unverified |
| Filters/effects output | Global look code | No current production appearance comparison | Global look unverified; advanced effects missing |
| Export cancellation | AbortController, sibling abort and settled cleanup paths | H: synthetic long recorder cancelled, edits kept | Current OPFS/browser cancellation unverified |
| Progress accuracy | Frame-count ratio, completion after finalize | No accuracy measurement against stages/wall time | Partial |
| Large files | File-backed output and lazy plan | H: ~104.5MB synthetic 1800s still-frame source opened | Not a representative large moving-media stress test |
| 30min+ editing | Metadata/seek/trim paths | H: seek to 15:00, brief playback; drag trim to 1621.2s | Limited editing check only |
| 30min+ complete export | Caps removed | Never completed/inspected in available evidence | NOT VERIFIED |
| Memory consumption | Some bounded queues/blocks | No RAM/heap/GPU/storage profile | Unknown |
| Resource cleanup | Frame closes, URLs, OPFS ownership/leases, retry helper and mocks | No actual crash/cross-tab/quota/storage inspection | Code-level cleanup path covered; browser storage matrix unverified |
| Publishing workflow | onDone and upload jobs | Two mocked cover cases; no live publish | Current end-to-end unverified |

Historical details must remain scoped: 5.70s and 5.80s recorder outputs were rejected during earlier experiments; a sequential composition bridge was reverted. The 30-minute fixture repeats a single keyframe at 1fps, so it cannot validate real long moving video/audio. The known-tone test used a three-second red/green fixture exported at 2×; onset 0.250s and expected color frames were checked in the disconnected memory-backed prototype. Muted media-element diagnostic found zero audio vs non-muted RMS about 0.2598; routing was changed afterward, but current editor export was not consequently verified.

## 8. Fresh testing results

Commands executed in `xelvic-web` during this audit:

| Check | Command | Actual result |
|---|---|---|
| Full frontend regression | `npm test -- --run --reporter=dot` | **119 files, 1077 tests passed**, exit 0 (2026-12-17) |
| Targeted audio/export tests | `npx vitest run src/features/editor/pcmRateMapper.test.ts src/features/editor/audioRange.test.ts src/features/editor/offlineExport.test.ts src/features/editor/offlineAudioMixer.test.ts` | **4 files, 32 tests passed**, exit 0 |
| Composition/adapter tests | `npx vitest run src/features/editor/composition.test.ts src/features/editor/recipeProjectAdapter.test.ts` | **2 files, 32 tests passed**, exit 0 |
| Failed/skipped selected tests | Same run | **0 failed, 0 skipped reported** |
| Targeted lint | `npx eslint src/features/editor src/features/uploads/jobs.ts src/features/uploads/jobs.test.ts` | **PASS**, exit 0, no diagnostics |
| TypeScript/build | `npm run build` → `tsc -b && vite build` | **PASS**, exit 0; 2,577 modules transformed |
| Whole-app lint | `npm run lint` | **PASS**, exit 0 |
| TypeScript only | `npm run typecheck` | **PASS**, exit 0 |
| Browser integration rerun | Isolated browser unavailable | Blocked, no fresh interactions/output tests |
| Long-video full encode | Not run to completion | Unverified |

Line/branch/function coverage percentages: **Unknown; no coverage instrumentation run**. Unit tests cover timing, clips, history, draft serialization, subtitle parsing, composition/keyframe/transition math, PCM/envelopes, validation and lease/file ownership. Integration-named tests mostly join helpers or mock browser/codec services; they do not encode and inspect production MP4s. Automated browser suite coverage and full export acceptance coverage are unknown, not 100%. No evidence that current tests cover all lifecycle races above.

Known historical regressions: recorder duration drift, earlier pointer-trim failure, muted-source silence. Pointer trim later succeeded; deterministic encoder and audio routing have since changed, requiring fresh production regression. Browser control-surface verification is available and has reached the upload dialog; codec/API/R2/backend verification remains the present blocker. Attribution of any remaining issue to editor work is not established because the tree is dirty.

## 9. Premiere Pro / CapCut comparison

External comparison checked against official product/help sources on audit date. It is a capability comparison, not a promise of tier availability or parity. Adobe documents keyframed motion/opacity/audio and effect libraries; CapCut documents multitrack editing, keyframes and captions. [Adobe features](https://www.adobe.com/products/premiere/features.html), [Adobe keyframes](https://helpx.adobe.com/premiere/desktop/add-video-effects/control-effects-and-transitions-using-keyframes/about-keyframes.html), [Adobe effects](https://helpx.adobe.com/premiere/desktop/add-video-effects/types-of-effects/types-of-effects.html), [CapCut desktop guide](https://www.capcut.com/resource/capcut-desktop-tutorial), [CapCut keyframes](https://www.capcut.com/tools/keyframe-animation).

| Feature | Adobe Premiere Pro | CapCut | Xelvic current status | Remaining work |
|---|---|---|---|---|
| Non-linear tracks | Established editing capability | Documented multitrack editing | Normalized track model and live controls implemented subset | Broader non-linear editing parity and media acceptance |
| Keyframes | Motion/opacity/volume documented | Transform/opacity/volume documented | Integrated authoring/evaluator in preview/export | Broader property coverage and media acceptance |
| Effects/color | Built-in image/motion/color/audio effects | Effects/filter tooling documented | Global looks plus per-clip brightness/contrast/saturation/hue correction | Remaining color controls, advanced effect stacks and measured media acceptance |
| Captions | Styling and caption workflows documented | Caption tooling documented | Partial manual SRT/VTT | Dedicated cue editing/styling, service-backed automatic scope |
| Audio | Effects/mixer automation documented | Volume/fades/voice tools documented | Basic gain/fades/mixing, unverified output | Full editing/metering/cleanup and A/V verification |
| Export | Configurable professional workflows | Desktop export options documented | Fixed production MP4 route | Settings, capacity checks, measured output acceptance |

Caption styling source: [Adobe caption styles](https://helpx.adobe.com/uk/premiere/desktop/add-text-images/insert-captions/create-styles-for-captions.html). Advanced product availability can depend on version, plan and platform; no paid service integration has been approved or introduced here.

Requested core editing features are **not outside scope** merely because absent. Automatic speech/translation, AI removal, tracking/stabilization/optical flow require capability/model/performance investigation; current editor does not support them. Native-suite parity, licensed asset catalogs and unapproved paid/backend services are not deliverable claims. Browser-only architecture is not proof that every advanced feature is impossible; unsupported dispositions require explicit capability evidence.

## 10. Remaining backlog and dependencies

The companion table below lists individually actionable items. This is a planning backlog, **not an exhaustive deduplicated atomic-requirement count**. Named preset/format variants remain explicitly in the original brief and in the requirement-family inventory below. Effort is a planning estimate per item, not measured completion or a delivery promise: S = 0.5–2 engineer-days, M = 3–5, L = 6–10, XL = 11–20+, U = investigation required. Acceptance testing is included conceptually; representative media/device access may extend elapsed time. Do not sum overlapping tasks into a precise total.

Core dependencies: **MODEL** = active normalized track/clip/project model; **RENDER** = shared composition evaluator; **BROWSER** = isolated browser access and representative fixtures; **SERVICE** = actual backend/model/permissions where required. Detailed backlog follows in section 13.

### Requirement-family inventory: no silent scope reduction

- Workspace/media: toolbar title/name/duration/settings/save/status/help/export, all requested tool panels, resizable library/inspector/timeline, collapsible drawers, independent scrolling, import video/audio/images/multi-select/drop, thumbnail/duration/type metadata, search/sort/filter/grid/list/recent/preview/add/remove-unused/progress/errors.
- Timeline: primary/additional video/image/overlay/audio/music/voice/text/caption/sticker/effect tracks; add/delete/name/order/lock/hide/mute/solo/collapse/height; sticky headers; frame ruler/markers/in-out/ranges; selection/multi-select/drag/trim/split/duplicate/copy/paste/delete/ripple/group/gaps/snapping/collision rules/scroll/zoom/fit/autoscroll/context menu. Audio waveform/fade handles and actual text contents must be visible.
- Video: trim/cut/split/concatenate/duplicate/reorder/crop/resize/rotate/flip H/V/freeze/reverse/replace/extract/detach/mute; PiP; X/Y/scale/width/height/rotation/opacity/anchor/crop/reset/align/order. Speed presets exist; custom/ramp/curve and pitch-preserving output remain.
- Preview/canvas: frame-step/start/end/time/volume/mute/loop/fullscreen/fit/zoom/quality/guides/background, direct selection/drag/resize/rotate/snap/layering; original/16:9/9:16/1:1/4:5/4:3/3:4/21:9/custom canvas.
- Audio: independent trim/split/reposition/extract/detach; clip/track/master gains, mute/solo, fades/crossfades, voice recording, meters/clipping; capability assessment for noise reduction/normalize/EQ/bass/treble/pitch/ducking/beats/voice enhancement. Existing or licensed music integration only.
- Text: content/headings/subtitles/direct-edit/drag/resize/rotate/duplicate/timing/order; fonts/size/weight/bold/italic/underline/alignment/color/background/border/stroke/shadow/letter/line spacing/opacity; minimal/cinematic/modern/lower-third/social/bold/neon/credits presets; fade/slide/zoom/typewriter/bounce/scale/reveal animation.
- Captions: manual creation/timing/split/merge/style/position/animation/background/highlight, SRT/VTT import/export/burn-in; conditional ASR/multilingual/word timestamps/correction/translation. Overlapping captions need layout rules.
- Transitions: fade/cross-dissolve/dip-black/dip-white/slide four directions/wipe/zoom-in/out/blur/push/spin/flash; actual library previews, drag/replace/delete/duration/properties/valid media handles. None is complete as a live feature.
- Filters: natural/cinematic/vintage/warm/cool/B&W/retro/moody/soft/vibrant/film/sunset/matte targets; exact existing look names are not full preset acceptance. Each needs thumbnail/intensity/apply/remove/reset and parity.
- Color: brightness/contrast/saturation/exposure/temperature/tint/highlights/shadows/sharpness/fade/vignette/grain/gamma/hue; conditional HSL/RGB curves/color wheels/LUT.
- Effects: Gaussian blur/motion-blur approximation/glow/vignette/pixelation/mosaic/noise/grain/RGB split/glitch/light leak/sharpen/zoom/mirror/chromatic aberration; per-clip/track duration/intensity/stack/order/enable/remove and efficient render.
- Keyframes: position/scale/rotation/opacity/volume/effect/color properties; add/remove/edit/previous/next/indicators/navigation; linear/ease-in/out/in-out/hold; identical preview/export evaluation.
- Masks/compositing/background: rectangle/circle/ellipse/linear/invert/feather/position/size/rotation; normal/multiply/screen/overlay blend; solid/gradient/image/blur backgrounds/fill/fit; conditional chroma key color/tolerance/softness/spill and AI removal.
- Elements: shapes/arrows/lines/emoji/stickers/image/simple animation, timing/transform/opacity/order; original/licensed assets; templates must produce actual editable project content.
- Cover: any-frame scrub/strip/custom-image/crop/ratio/text/filter/preview/reset/save and correct publishing handoff.
- Persistence/history: project ID/name/version/dates/canvas/background/assets/tracks/clips/markers/export/cover settings; UI state separate; immutable/grouped history for every edit; save/autosave/restore/crash/reload/reset/delete/relink/quota/account ownership. Current Recipe is only a subset.
- Export: name/format/resolution/fps/quality/bitrate/audio/size/time estimates/progress/cancel/retry/download/publish; 480/720/1080/1440/4K/custom and 24/25/30/50/60/original where actually supported; MP4 plus conditional WebM/MOV/audio-only. Every supported edit must match preview; source media stays unchanged.
- Engineering/security: shared precise timebase, bounded caches/decoders, workers/proxies/virtualization/lazy panels/code split/memoized selectors, cancellation/disposal, labels/focus/contrast/reader/reduced-motion/touch, safe media validation/errors, no injected HTML/secrets/external processing without authorization. Preserve theme/API/auth/publishing and unrelated changes.
- Advanced assessment: motion/object tracking, stabilization, AI background/noise removal, ASR, auto-reframe, scene detection, silence removal, optical flow/interpolation, advanced grading, multicam, AI voice enhancement/TTS/audio restoration. These are conditional assessments, not fake completed features.

## 11. Phase-wise progress

| Phase | Completion % | Completed work/evidence | Remaining work | Status |
|---|---|---|---|---|
| 0 Existing implementation audit | Unknown | Code/tracker/Git/tests inspected, architecture gaps documented | Exhaustive deduplicated atomic acceptance ledger, live behavior coverage | Partial audit coverage |
| 1 Professional workspace | Unknown | Theme-compatible shell, preview/inspector/rail/timeline | Complete library/panels/settings/resizing/responsive QA | Partial |
| 2 Timeline/core editing | Unknown | Sequential edits plus normalized tracks, snapping/grouping/gaps/multi-selection, markers and custom-track lifecycle | Full browser/media acceptance and remaining advanced lane workflows | Partial/unverified |
| 3 Preview/video properties | Unknown | Playback, overlays, transforms/keyframes, crop/flip, canvas ratios and speed/freeze/reverse controls | Broad browser pixel parity and advanced transform QA | Partial/unverified |
| 4 Audio/text/captions | Unknown | Mixer/waveform/voice/timed text/SRT/VTT, fades, pan automation, EQ/noise reduction, normalization and ducking | Full production A/V sync and advanced typography/output QA | Partial/unverified |
| 5 Effects/advanced editing | Unknown | Transitions, keyframes, masks/blends, effect stacks, color controls, LUT and chroma-key parity | Browser pixel/media acceptance and conditional AI capabilities | Partial/unverified |
| 6 Export/drafts/integration | Unknown | Deterministic OPFS route, manual/autosave, recovery/relinking, cleanup and existing publishing handoff | Production storage/publishing verification and compatibility matrix | Partial/unverified |
| 7 Performance/compatibility | Unknown | Some bounded primitives, synthetic seek/cancel | Representative long encode/memory/browser/accessibility matrix | Unverified major gates |
| 8 Independent audit | Unknown | Two specialized current source audits, fresh tests/build/lint | Full browser/control-by-control/media acceptance | Partial |
| 9 Gap closure | Unknown | Prior individual fixes plus current upload/audio/timeline hardening | Remaining browser/backend/media acceptance backlog | Open |
| 10 Final verification | Unknown | Full regression, typecheck, lint and production build pass | Browser/R2/publishing and representative media gates | Partial/unverified |

## 12. Direct answers and final status

1. **Original specification kitni complete hai?** Exact percentage unknown. Basic sequential editor plus limited layered rendering/persistence/export foundation exists; approved complete professional editor is unfinished.
2. **Kitna work remains?** Substantial core integration plus advanced workflows and verification. A defensible remaining percentage or engineer-day total is unknown until atomic requirements and capability decisions are finalized.
3. **Major incomplete features?** Advanced browser/media acceptance, full professional export settings, complete compatibility matrix, conditional AI capabilities and production publishing verification remain open; core normalized tracks, transitions, keyframes, masks/blends, audio mixing, upload fallback and per-clip color correction are source-integrated.
4. **Kya exists but properly works nahi?** Representative browser/media acceptance is unavailable. Source-level preview/export parity and lifecycle paths are covered, but encoded production output, R2 and authenticated publishing are not signed off.
5. **Production-ready?** No, both feature and release-verification gates fail.
6. **Reliable long-video edit/export?** Limited long synthetic editing observed; complete representative long export reliability cannot be claimed.
7. **Approved scope tak pahunchne mein kya rok raha hai?** Missing empirical browser/media/storage/publishing acceptance, measured memory/compatibility matrices and conditional paid/model capabilities. Backend is intentionally frozen per user instruction.
8. **Exact next work?** Browser/codec/storage acceptance of the resolved export lifecycle, full track-editing parity, and remaining audio/text/effect capabilities are next; then complete publishing, recovery and compatibility gates in the backlog. Each delivered edit needs UI→state→timeline→preview→history→draft→export evidence.

Consolidated requested summary: implementation **Unknown %**; fully verified **Unknown %**; remaining **Unknown %**; distinct total/completed/partial/implemented-unverified/pending/blocked/unsupported requirement counts **Unknown** for the denominator reasons in section 2. Passing tests **1159** (127 files including `drafts.test.ts`, 2026-12-18); strict typecheck, lint and production build **PASSED**. Current production and browser acceptance remain **UNVERIFIED** because representative media/R2/publishing gates are incomplete. Production readiness **NO**. Remaining engineering effort **Unknown total**, per-item planning bands below. No deployment or live publishing performed in this audit.

### Recommended parallel work

After MODEL/RENDER contracts stabilize: audio, typography/captions, media/workspace and persistence can proceed independently against shared fixtures. Export lifecycle fixes and build harness repair can be independent immediately. Transitions/keyframes/masks must coordinate renderer ownership; avoid concurrent edits to the monolithic ClipEditor. QA can develop fixtures and assertions alongside implementation, but cannot sign off missing features. Browser unavailability blocks empirical browser checks, not source integration work.

### Final verification gate to use later

Use short real footage, variable-frame-rate media, delayed-audio-source fixture, overlapping moving videos, mixed music/voice, captions/filters, a 30:57+ moving/audio source and a large-file workload. Export via actual Use this clip, inspect codec/frame cadence/resolution/duration, decode early/middle/late audio pulses and matching video frames, play the result, compare preview, test cancellation/failure/retry, inspect OPFS and URLs after discard/crash, reload drafts, then verify existing upload/cover/publishing contract in an authorized test environment. Record browser/device, source metadata, project JSON, output metadata, measured sync error, peak memory/storage and result artifacts. A passing mock or nonempty file does not close this gate.

## 13. Individual actionable backlog

**389 backlog entries** below are explicitly tracked work items, not the total original requirement denominator. Entries include implementation, investigation and verification; some share implementation work and must not be summed as independent engineering effort. Detailed variant acceptance still follows the original brief. Source-evidence family mappings are in sections 3–10. MISSING means missing live integration, even if isolated helper code exists.

| Task ID | Pending requirement | Priority | Current status | Dependencies | Estimated effort |
|---|---|---|---|---|---|
| AUD-001 | Repair keepOrder TypeScript contract and pass full production build | P0 | IMPLEMENTED-UNVERIFIED | BUG-01 | S |
| AUD-002 | Join both export workers before disposing shared resources | P0 | IMPLEMENTED-UNVERIFIED | BUG-02 | M |
| AUD-003 | Inject video-branch failure and verify audio stops safely | P0 | IMPLEMENTED-UNVERIFIED | BUG-02 | M |
| AUD-004 | Inject audio-branch failure and verify video stops safely | P0 | IMPLEMENTED-UNVERIFIED | BUG-02 | M |
| AUD-005 | Preserve common container origin for overlay audio/video | P0 | IMPLEMENTED-UNVERIFIED | BUG-03 | M |
| AUD-006 | Verify delayed-audio onset at start, seek and exported output | P0 | IMPLEMENTED-UNVERIFIED | BUG-03 | M |
| AUD-007 | Own OPFS allocation before encoder constructors can throw | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-008 | Define retry and lease release after removeEntry failure | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-009 | Verify cancelled and failed export leaves no orphan file | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-010 | Verify crash recovery cleans only unlocked app-owned files | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-011 | Verify active cross-tab export and upload-retry file cannot be deleted | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-012 | Cover composer close/reset/re-edit/abandon file ownership | P0 | IMPLEMENTED-UNVERIFIED | BUG-04/05 | M |
| AUD-013 | Verify actual production MP4 opens and plays | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-014 | Verify actual production original/added/voice/overlay audio presence | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-015 | Measure production duration, resolution and frame cadence | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-016 | Measure production A/V offsets at beginning, middle and end | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-017 | Inspect actual visual overlap output against preview | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-018 | Inspect actual mixed-audio output against expected gain/fades | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-019 | Complete 30:57+ representative moving-video/audio export | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-020 | Measure long-export peak memory and storage | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-021 | Verify production cancellation and subsequent retry | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-022 | Verify edited-file/cover existing publishing round trip | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-023 | Retest original assets API 500/reset and R2 CORS upload errors | P0 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-024 | Integrate normalized project/assets/tracks/clips into live editor | P0 | IMPLEMENTED-UNVERIFIED | Existing Recipe migration | XL |
| AUD-025 | Unify preview/export composition and source-time evaluation | P0 | IMPLEMENTED-UNVERIFIED | Existing Recipe migration | XL |
| AUD-026 | Migrate legacy recipes/drafts without dropping media or edits | P0 | IMPLEMENTED-UNVERIFIED | Existing Recipe migration | XL |
| AUD-027 | Preserve all supported edits through history and draft round trip | P0 | IMPLEMENTED-UNVERIFIED | Existing Recipe migration | XL |
| AUD-028 | Represent gaps, independent clip start and project duration consistently | P0 | IMPLEMENTED-UNVERIFIED | Existing Recipe migration | XL |
| AUD-029 | Expose recovery drafts before importing a new clip | P0 | IMPLEMENTED-UNVERIFIED | MODEL/BROWSER | M |
| AUD-030 | Verify autosave hard reload and interrupted editing | P0 | IMPLEMENTED-UNVERIFIED | MODEL/BROWSER | M |
| AUD-031 | Verify storage quota errors preserve recoverable project | P0 | IMPLEMENTED-UNVERIFIED | MODEL/BROWSER | M |
| AUD-032 | Verify account switch and cross-tab autosave ordering | P0 | IMPLEMENTED-UNVERIFIED | MODEL/BROWSER | M |
| AUD-033 | Gate export on real codec and storage capability with actionable recovery | P0 | IMPLEMENTED-UNVERIFIED | MODEL/BROWSER | M |
| AUD-034 | Add track | P1 | VERIFIED | MODEL | M |
| AUD-035 | Delete empty track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-036 | Rename track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-037 | Reorder track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-038 | Lock and unlock track | P1 | VERIFIED | MODEL | M |
| AUD-039 | Hide and show visual track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-040 | Mute and unmute audio track | P1 | VERIFIED | MODEL | M |
| AUD-041 | Solo audio track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-042 | Collapse and expand track | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-043 | Resize track height | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-044 | Keep track headers visible on horizontal scroll | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-045 | Move clip between compatible tracks | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-046 | Edit text/caption/effect/sticker lanes | P1 | IMPLEMENTED-UNVERIFIED | MODEL | M |
| AUD-047 | Select and manipulate overlay clips on timeline | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-048 | Drag audio clips on timeline | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-049 | Trim independent audio and overlay clips | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-050 | Multi-select clips | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-051 | Copy and paste clips | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-052 | Group and ungroup clips | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-053 | Ripple-delete with explicit linked-layer policy | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-054 | Detect gaps | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-055 | Remove gaps | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-056 | Integrate magnetic snapping and toggle | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-057 | Define collision and intentional overlap rules | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-058 | Add marker and M shortcut | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-059 | Set timeline in and out points | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-060 | Render selected time range | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-061 | Add clip context menu | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-062 | Fit project into timeline | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-063 | Auto-scroll during playback | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-064 | Auto-scroll during drag | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-065 | Verify pointer reorder and both-edge trim | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-066 | Crop primary video | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-067 | Resize/scale primary video | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-068 | Rotate visual elements | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-069 | Flip video horizontally | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-070 | Flip video vertically | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-071 | Set element opacity | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-072 | Set anchor point | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-073 | Reset transforms | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-074 | Align elements | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-075 | Change layer order | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-076 | Preserve aspect ratio when resizing overlays | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-077 | Select canvas elements directly | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-078 | Drag canvas elements | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-079 | Resize with canvas handles | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-080 | Rotate with canvas handles | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-081 | Snap canvas elements to guides | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-082 | Replace clip non-destructively | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-083 | Freeze frame | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-084 | Reverse video | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-085 | Custom playback speed | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-086 | Integrate transition authoring into project model | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-087 | Provide transition library visual previews | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-088 | Drag transition onto compatible boundary | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-089 | Edit transition duration and properties | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-090 | Replace transition | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-091 | Delete transition | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-092 | Validate available source handles | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-093 | Render transition identically in preview/export | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-094 | Persist and undo transition edits | P1 | IMPLEMENTED-UNVERIFIED | RENDER | L |
| AUD-095 | Author keyframes for position | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-096 | Author keyframes for scale | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-097 | Author keyframes for rotation | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-098 | Author keyframes for opacity | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-099 | Author keyframes for volume | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-100 | Author effect/color parameter keyframes | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-101 | Add/edit/delete keyframes | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-102 | Navigate previous/next keyframe | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-103 | Display timeline keyframe indicators | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-104 | Integrate linear/ease-in/ease-out/ease-in-out/hold interpolation | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-105 | Use identical keyframe values in preview/export | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-106 | Persist and undo keyframe edits | P1 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-107 | Extract video audio | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-108 | Detach video audio as independent clip | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-109 | Trim audio source range | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-110 | Split audio clip | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-111 | Per-track volume | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-112 | Master volume | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-113 | Audio balance | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-114 | Audio crossfade | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-115 | Audio level meter | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-116 | Audio clipping indicator | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-117 | Complete fade handles on timeline | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-118 | Resolve speed audio pitch mismatch | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-119 | Waveforms inside timeline clips | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-120 | Generate original-video audio waveform | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-121 | Cache waveform results | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-122 | Verify voiceover permissions/denial/re-record/seek/export | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-123 | Direct text editing on canvas | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-124 | Duplicate text | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-125 | Reorder text layers | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-126 | Edit arbitrary text timing | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-127 | Choose font family | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-128 | Choose font weight/bold | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-129 | Italic text | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-130 | Underline text | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-131 | Text alignment | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-132 | Text background | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-133 | Text border/stroke | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-134 | Text shadow | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-135 | Letter spacing | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-136 | Line spacing | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-137 | Text opacity | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-138 | Text rotation/scale | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-139 | Dedicated caption timing editor | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-140 | Split caption | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-141 | Merge captions | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-142 | Style caption background/highlight | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-143 | Handle overlapping captions | P1 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | M |
| AUD-144 | Inspect SRT/VTT burn-in in actual output | P1 | VERIFIED | MODEL/RENDER | M |
| AUD-145 | Export dialog video name | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-146 | Output format capability selector | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-147 | Resolution preset/custom selection | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-148 | Frame-rate selector | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-149 | Quality/bitrate controls | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-150 | Audio quality controls | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-151 | Estimated output size | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-152 | Stage-aware export progress | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-153 | Export retry workflow | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-154 | Download exported video | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-155 | Preview final output before publishing | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-156 | Validate every supported operation appears in final output | P1 | IMPLEMENTED-UNVERIFIED | Export pipeline | M |
| AUD-157 | Persist project ID/name/version/creation/modification metadata | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-158 | Persist canvas and export settings | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-159 | Separate persistent project from temporary UI state | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-160 | Relink unavailable source media | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-161 | Project reset with unsaved protection | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-162 | Include cover changes in undo/redo | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-163 | Handle stale cover after timeline changes | P1 | IMPLEMENTED-UNVERIFIED | Draft schema | M |
| AUD-164 | Speed ramping | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-165 | Speed curve presets | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-166 | Solid canvas background | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-167 | Gradient canvas background | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-168 | Image canvas background | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-169 | Blurred video background | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-170 | Canvas fill and fit modes | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-171 | Rectangle mask | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-172 | Circle mask | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-173 | Ellipse mask | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-174 | Linear mask | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-175 | Mask inversion | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-176 | Mask feathering | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-177 | Mask position/size/rotation | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-178 | Multiply blend mode | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-179 | Screen blend mode | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-180 | Overlay blend mode | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-181 | Brightness control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-182 | Contrast control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-183 | Saturation control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-184 | Exposure control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-185 | Temperature control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-186 | Tint control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-187 | Highlights control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-188 | Shadows control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-189 | Sharpness control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-190 | Fade adjustment | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-191 | Vignette adjustment | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-192 | Grain adjustment | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-193 | Gamma control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-194 | Hue control | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-195 | Filter intensity | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-196 | Filter thumbnail previews | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-197 | Per-clip apply/remove/reset filter | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-198 | Effects stack ordering | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-199 | Per-effect duration/intensity/enable/remove | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-200 | Gaussian blur effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-201 | Motion blur approximation | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-202 | Glow effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-203 | Pixelation effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-204 | Mosaic effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-205 | Noise effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-206 | Film grain effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-207 | RGB split effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-208 | Glitch effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-209 | Light leak effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-210 | Sharpen effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-211 | Zoom effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-212 | Mirror effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-213 | Chromatic aberration effect | P2 | IMPLEMENTED-UNVERIFIED | RENDER | M |
| AUD-214 | Fade transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-215 | Cross dissolve transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-216 | Dip-to-black transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-217 | Dip-to-white transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-218 | Slide-left transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-219 | Slide-right transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-220 | Slide-up transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-221 | Slide-down transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-222 | Wipe transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-223 | Zoom-in transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-224 | Zoom-out transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-225 | Blur transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-226 | Push transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-227 | Spin transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-228 | Flash transition | P2 | IMPLEMENTED-UNVERIFIED | Transition integration | M |
| AUD-229 | Minimal title preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-230 | Cinematic title preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-231 | Modern subtitle preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-232 | Lower-third preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-233 | Social title preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-234 | Bold heading preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-235 | Neon title preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-236 | Credits preset | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-237 | Text fade-in/out animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-238 | Text slide animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-239 | Text zoom animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-240 | Text typewriter animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-241 | Text bounce animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-242 | Text scale animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-243 | Text reveal animation | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-244 | Caption animations | P2 | IMPLEMENTED-UNVERIFIED | Text/RENDER | M |
| AUD-245 | Shapes library | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-246 | Arrows library | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-247 | Lines library | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-248 | Emoji library | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-249 | Stickers library | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-250 | Animated elements | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-251 | Editable project templates | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-252 | Elements transform/timing/opacity/order integration | P2 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER/licensed assets | M |
| AUD-253 | Noise reduction | P2 | CONDITIONAL | Capability investigation | U |
| AUD-254 | Audio normalization | P2 | CONDITIONAL | Capability investigation | U |
| AUD-255 | Equalizer presets | P2 | CONDITIONAL | Capability investigation | U |
| AUD-256 | Bass and treble | P2 | CONDITIONAL | Capability investigation | U |
| AUD-257 | Pitch controls | P2 | CONDITIONAL | Capability investigation | U |
| AUD-258 | Audio ducking | P2 | CONDITIONAL | Capability investigation | U |
| AUD-259 | Beat detection | P2 | CONDITIONAL | Capability investigation | U |
| AUD-260 | Beat markers | P2 | CONDITIONAL | Capability investigation | U |
| AUD-261 | Voice enhancement | P2 | CONDITIONAL | Capability investigation | U |
| AUD-262 | Speech-to-text automatic captions | P2 | CONDITIONAL | Capability investigation | U |
| AUD-263 | Multilingual captions | P2 | CONDITIONAL | Capability investigation | U |
| AUD-264 | Word-level timestamps | P2 | CONDITIONAL | Capability investigation | U |
| AUD-265 | Word-by-word highlighting | P2 | CONDITIONAL | Capability investigation | U |
| AUD-266 | Subtitle translation | P2 | CONDITIONAL | Capability investigation | U |
| AUD-267 | HSL adjustments | P2 | CONDITIONAL | Capability investigation | U |
| AUD-268 | RGB curves | P2 | CONDITIONAL | Capability investigation | U |
| AUD-269 | Color wheels | P2 | CONDITIONAL | Capability investigation | U |
| AUD-270 | LUT import/application | P2 | CONDITIONAL | Capability investigation | U |
| AUD-271 | Chroma key color/tolerance/softness/spill | P2 | CONDITIONAL | Capability investigation | U |
| AUD-272 | Motion tracking | P2 | CONDITIONAL | Capability investigation | U |
| AUD-273 | Object tracking | P2 | CONDITIONAL | Capability investigation | U |
| AUD-274 | Video stabilization | P2 | CONDITIONAL | Capability investigation | U |
| AUD-275 | AI background removal | P2 | CONDITIONAL | Capability investigation | U |
| AUD-276 | AI noise removal | P2 | CONDITIONAL | Capability investigation | U |
| AUD-277 | Automatic reframing | P2 | CONDITIONAL | Capability investigation | U |
| AUD-278 | Scene detection | P2 | CONDITIONAL | Capability investigation | U |
| AUD-279 | Silence removal | P2 | CONDITIONAL | Capability investigation | U |
| AUD-280 | Optical flow | P2 | CONDITIONAL | Capability investigation | U |
| AUD-281 | Motion interpolation | P2 | CONDITIONAL | Capability investigation | U |
| AUD-282 | Multi-camera editing | P2 | CONDITIONAL | Capability investigation | U |
| AUD-283 | Text-to-speech | P2 | CONDITIONAL | Capability investigation | U |
| AUD-284 | Advanced audio restoration | P2 | CONDITIONAL | Capability investigation | U |
| AUD-285 | Verify 480p export | P2 | IMPLEMENTED-UNVERIFIED | Encoder capability/contract; 480px preset | M |
| AUD-286 | Verify 720p export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-287 | Verify 1080p export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-288 | Verify 1440p export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-289 | Verify 4K export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-290 | Verify custom-dimension export | P2 | IMPLEMENTED-UNVERIFIED | Encoder capability/contract; custom even-width UI | M |
| AUD-291 | Verify 24fps export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-292 | Verify 25fps export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-293 | Verify 30fps export | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-294 | Assess/implement 50fps export | P2 | IMPLEMENTED-UNVERIFIED | Encoder capability/contract; runtime codec probe | M |
| AUD-295 | Assess/implement 60fps export | P2 | IMPLEMENTED-UNVERIFIED | Encoder capability/contract; runtime codec probe | M |
| AUD-296 | Original-frame-rate export policy | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-297 | WebM download workflow without incompatible publishing | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-298 | MOV export capability | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-299 | Audio-only export capability | P2 | CONDITIONAL | Encoder capability/contract | U |
| AUD-300 | Editable project name in toolbar | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-301 | Workspace settings | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-302 | Complete tool navigation panels | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-303 | Resizable media library | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-304 | Resizable inspector | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-305 | Resizable timeline height | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-306 | Collapsible small-screen panels | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-307 | Independent panel scrolling and overflow | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-308 | Media search | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-309 | Media sorting | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-310 | Media filtering | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-311 | Media grid/list views | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-312 | Recently imported assets | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-313 | Media library preview | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-314 | Remove unused assets | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-315 | Library-to-timeline drag | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-316 | Import progress | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-317 | Complete multi-file/drop import validation | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-318 | Playback loop | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-319 | Fullscreen preview | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-320 | Preview fit/zoom | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-321 | Preview quality selector | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-322 | Safe-area guides | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-323 | Alignment guides | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-324 | Preview volume controls | P3 | IMPLEMENTED-UNVERIFIED | Workspace | M |
| AUD-325 | 16:9 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-326 | 9:16 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-327 | 1:1 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-328 | 4:5 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-329 | 4:3 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-330 | 3:4 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-331 | 21:9 canvas | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-332 | Custom canvas dimensions | P3 | IMPLEMENTED-UNVERIFIED | Canvas/RENDER | M |
| AUD-333 | Cover frame thumbnail strip | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-334 | Custom cover upload | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-335 | Cover crop | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-336 | Cover aspect-ratio selection | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-337 | Independent cover text | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-338 | Independent cover filter | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-339 | Cover preview/reset/save verification | P3 | IMPLEMENTED-UNVERIFIED | Cover workflow | M |
| AUD-340 | Keyboard shortcuts reference dialog | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-341 | Copy/paste shortcuts | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-342 | Marker shortcut | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-343 | Escape deselect/panel behavior | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-344 | Audit shortcuts in text inputs/sliders | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-345 | Verify Ctrl/Cmd platform behavior | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-346 | Dialog focus trap and return | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-347 | Screen-reader control/state verification | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-348 | Visible focus and contrast audit | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-349 | Tooltips and meaningful disabled reasons | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-350 | Reduced-motion behavior | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-351 | Touch interaction verification | P3 | IMPLEMENTED-UNVERIFIED | Keyboard/accessibility | M |
| AUD-352 | Verify 1920px desktop layout | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-353 | Verify 1440px desktop layout | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-354 | Verify 1366px laptop layout | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-355 | Verify 1024px layout | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-356 | Verify small-screen adapted workspace | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-357 | Verify light/dark theme and accent preservation | P3 | BLOCKED_VERIFICATION | BROWSER | M |
| AUD-358 | Timeline virtualization | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-359 | Visible-range media rendering | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-360 | Memoized selectors and reduced playhead rerenders | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-361 | Adaptive preview resolution | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-362 | Proxy media strategy | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-363 | Worker-based heavy processing | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-364 | Sequential decoder strategy instead of repeated random frame decode | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-365 | Lazy-loaded editing panels/code splitting | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-366 | Waveform/thumbnail cache memory budget | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-367 | Aggregate decoder/image/audio memory budget | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-368 | Repeated editor open/close resource benchmark | P4 | IMPLEMENTED-UNVERIFIED | MODEL/RENDER | L |
| AUD-369 | Current Chromium browser regression | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-370 | Current Edge browser regression | P4 | PENDING | BROWSER/test infrastructure | M |
| AUD-371 | Current Firefox capability/regression | P4 | PENDING | BROWSER/test infrastructure | M |
| AUD-372 | Current Safari capability/regression | P4 | PENDING | BROWSER/test infrastructure | M |
| AUD-373 | No-WebLocks/no-OPFS fallback/error tests | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-374 | Unsupported/corrupt/missing media matrix | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-375 | Storage quota/microphone denial matrix | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-376 | Variable-frame-rate source regression | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-377 | Automated browser interaction suite | P4 | PENDING | BROWSER/test infrastructure | M |
| AUD-378 | Actual encoded-media fixture assertions | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-379 | Whole-app regression suite | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-380 | Whole-app lint | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-381 | Coverage instrumentation and gap analysis | P4 | IMPLEMENTED-UNVERIFIED | BROWSER/test infrastructure | M |
| AUD-382 | Dedicated architecture documentation | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-383 | Dedicated test report with artifact manifest | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-384 | Refresh stale prototype comments in implementation phase | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-385 | Complete deduplicated atomic requirements acceptance ledger | P4 | VERIFIED | BROWSER/test infrastructure | M |
| AUD-386 | Correct video overlay labels and import errors | P3 | VERIFIED | UI-11/12 | S |
| AUD-387 | Remove obsolete silent-video description | P3 | VERIFIED | UI-11/12 | S |
| AUD-388 | Explain last-frame hold and audio end behavior | P3 | VERIFIED | UI-11/12 | S |
| AUD-389 | Define overlay bounds after project shortening | P3 | VERIFIED | UI-11/12 | S |

Historical verification snapshot (2026-12-17): frontend regression **126 files / 1,135 tests passed** after deterministic multi-file import validation, packed-asset inventory, unused-asset pruning, defensive packed-draft relinking validation, packed-draft relinking repair, validated project-asset relinking, processed cover preview, explicit cross-browser pitch-preservation wiring, speed-ramp presets, effect-stack duration windows, anchor-aware keyframed overlay geometry, shared canvas snapping, missing-audio duration handling, video-overlay chroma-key parity, realtime audio metering, primary embedded-audio EQ/noise-reduction parity, mono-plane DSP isolation, safe empty custom-track deletion and accessible track-collapse state. Typecheck, lint, and production build remain green (Vite reports only existing large-chunk warnings). Backend changes are intentionally frozen/reverted per the current directive; browser/media/PostgreSQL/R2/publishing gates remain unverified.

