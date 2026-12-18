# Xelvic Studio master goal

Master goal ID: `XELVIC-VIDEO-EDITOR-MASTER`  
Status: **ACTIVE / IN_PROGRESS**  
Created: 11 December 2026 (Asia/Calcutta)

Current authoritative regression refresh (2026-12-18): **128 test files / 1167 tests passed**, including `drafts.test.ts`; older counts remain historical snapshots.

Latest QA note (2026-12-16): browser verification reached the Videos → Create → New video flow and opened the native picker successfully. No file was submitted; production API/R2 upload and publishing remain deployment-gated. Backend is explicitly frozen and its working tree is clean.

Latest regression note (2026-12-18): **127 test files / 1159 tests passed, including `drafts.test.ts`**; its pending-write fixture now removes settled entries so worker teardown completes. Transient upload 408/425/429 responses remain retryable, queued export leases dispose at most once on success or explicit dismissal, music/voiceover normalization, persisted ducking, per-layer EQ/noise reduction, gain-automation preservation, legacy draft migration guards, image/video-overlay chroma-key and validated 3D LUT application are integrated. Typecheck, lint and production build pass; browser media/R2/publishing acceptance remains open.

Latest browser note (2026-12-17): the local QA harness completed a 125-second 1080p moving/audio export (**2,534,970 bytes / 125.013 s**, expected pulse and RGB probes, **52 MiB** heap). The 1857-second browser attempt reloaded under memory pressure before completion; no long-run pass is claimed.

Representative-media note (2026-12-17): optimized deterministic fixture generation now completes the 1857-second file-backed moving/audio browser run (**32,392,515 bytes / 1857.003 s**, expected pulse/RGB probes, **397 MiB** heap). Real user-media, R2 and publishing gates remain active.

## Objective

Complete, integrate, test, optimize and verify the approved Xelvic Studio professional video editor specification, including the original master brief, subsequent continuation directives and all 389 audit backlog items.

The goal remains active while any actionable implementation, integration, defect or release-verification gate remains open. A passing build or growing test count does not complete this goal.

## Source of truth

- Original specification: `C:/Users/HP/.codex/attachments/331e64cb-526d-4717-8da5-a0d64db24090/Pasted text.txt`
- Continuation directives: attached `fe9f949a`, `23381285`, `a8f4ae6e`, `abe41d0d` and `df87be25` files
- Current audit: [VIDEO_EDITOR_STATUS_AUDIT.md](VIDEO_EDITOR_STATUS_AUDIT.md)
- Atomic ledger: [VIDEO_EDITOR_ACCEPTANCE_LEDGER.md](VIDEO_EDITOR_ACCEPTANCE_LEDGER.md)
- Execution checkpoint: [VIDEO_EDITOR_EXECUTION_CHECKPOINT.md](VIDEO_EDITOR_EXECUTION_CHECKPOINT.md)
- Detailed backlog/tracker: [VIDEO_EDITOR_TASK_TRACKER.md](VIDEO_EDITOR_TASK_TRACKER.md)

No applicable `AGENTS.md` was found in the repository or its checked ancestors during the audit. The goal's execution rules are therefore persisted here and in the checkpoint.

## Measured state

The original requirements have repeated variants and acceptance gates without a pre-existing deduplicated denominator. Total atomic requirements and percentage completion remain **Unknown** until the ledger is exhaustively normalized. The current ledger has 24 acceptance slices and maps the 389 detailed backlog entries; it must grow as implementation adds explicit acceptance slices.

Current evidence:

- Latest broad automated suite: **127 test files / 1159 tests passed, including `drafts.test.ts`** (2026-12-18); waveform sample-metadata validation, normalized adapter duplicate-ID validation, canvas-ratio, draft migration/tombstone, codec probing, ranged export seeking, multipart upload safety, malformed draft/project-row recovery, Unicode-safe subtitle splitting, template geometry validation, browser lease guards, strict multipart ticket/response validation, clip-local pointer trim scaling, muxer startup ownership, cover-generation handoff invalidation, non-finite decoder-origin rejection across audio/video export, cancellation-safe multipart starts, explicit horizontal slider semantics, strict persisted-asset recovery validation, transition-safe ripple deletion, thumbnail queue cleanup, audio normalization, persisted ducking, deterministic EQ/noise reduction, gain-automation preservation, legacy draft migration guards, image/video-overlay chroma-key and 3D LUT included.
- TypeScript: **pass**.
- Production build: **pass**; Vite emits only large-chunk warnings.
- Targeted editor/VibeSlide lint: **pass**.
- Browser production export, encoded-media inspection, A/V sync and representative 30-minute moving-video export: **unverified/blocked** because browser access is unavailable in this chat; backend runtime integration also awaits local PostgreSQL.
- Production readiness: **NO** until active architecture, multi-track, transitions/keyframes and media acceptance gates pass.

## Dependency-aware sub-goals

| ID | Sub-goal | Status | Dependency / completion evidence |
|---|---|---|---|
| GOAL-01 | Critical foundation and regression stability | IN_PROGRESS | Build/tests pass; export lifecycle and browser gates remain |
| GOAL-02 | Authoritative StudioProject architecture | IN_PROGRESS | Adapter and preflight validation active; full UI/timeline/state migration open |
| GOAL-03 | Shared composition evaluator | IN_PROGRESS | Normalized evaluator now drives the active primary preview transform/geometry/opacity path and deterministic export transition state; full visual-layer compositor parity and browser pixel verification remain open |
| GOAL-04 | True multi-track timeline | IN_PROGRESS | Active Timeline mutates normalized lock/mute/hide/solo flags, ordering and per-track height, supports compatible cross-track clip/time drag with toggleable edge snapping, selected-group time movement and opt-in same-lane Ripple, Shift-click multi-select, safe deletion, duplicate-selected, keyboard shortcuts and in-editor copy/paste; full composition renderer parity and shared composition remain open |
| GOAL-05 | Professional video editing | PARTIAL | Sequential edits and basic overlays exist; transforms/canvas/reverse/freeze/ramping open |
| GOAL-06 | Professional audio editing | PARTIAL | Mixer/fades/waveform/voice foundations exist; independent editing/meters/sync open |
| GOAL-07 | Text, captions and graphics | PARTIAL | Timed text/SRT/VTT, rich normalized text-style rendering and built-in vector/sticker primitives now exist; imported sticker/template library and actual output acceptance remain open |
| GOAL-08 | Live transitions | IN_PROGRESS | Timeline authoring, normalized transition records, preview motion/overlay state and deterministic export are integrated; browser pixel/media acceptance remains open |
| GOAL-09 | Integrated keyframes | IN_PROGRESS | Primary/overlay transform/effect and audio-gain authoring, interpolation, timeline indicators/navigation, drafts/history and shared preview/export evaluation are integrated; browser/media acceptance remains open |
| GOAL-10 | Effects/color/masks | IN_PROGRESS | Active clip/overlay effect presets, intensity keyframes, masks, blend modes, extended per-clip color controls (brightness through gamma) and validated 3D `.cube` LUT application share normalized preview/export rendering; HSL/curves/wheels and browser pixel acceptance remain open |
| GOAL-11 | Persistence/recovery | PARTIAL | Manual drafts and recovery autosave exist; reload/crash/quota/relink matrix open |
| GOAL-12 | Professional export | PARTIAL | MP4 settings/capability/OPFS path, format/resolution/FPS/bitrate and Draft–Master quality presets exist; browser output and media acceptance remain open |
| GOAL-13 | Professional UI/UX | PARTIAL | Workspace exists; complete library/panels/responsive/accessibility acceptance open |
| GOAL-14 | Performance/long-video reliability | BLOCKED_VERIFICATION | Synthetic long seek/cancel only; representative export/memory measurement open |
| GOAL-15 | Existing Xelvic integration | UNVERIFIED | Existing handoff and mocked jobs; authenticated upload/publishing rerun open |
| GOAL-16 | Advanced/remaining requirements | CONDITIONAL | Capability assessment required for AI, licensed assets and external services |
| GOAL-17 | Independent audit/gap closure | IN_PROGRESS | Audit artifacts exist; actionable gaps remain and must be fixed |
| GOAL-18 | Final production verification | BLOCKED | Browser/media access required for final gates |

Latest verification (2026-12-16): frontend regression **119 files / 1018 tests passed** after deterministic import/export, same-origin multipart upload proxy fallback, upload retry metadata, unavailable-error normalization, caption, autosave, multi-track, keyframed/anchor-aware overlay geometry, keyframed drag editing, rotation-aware canvas selection, shared canvas snapping for overlays/text, keyframe-safe keyboard nudging, original-clip gain/fade/pan parity with draft round-trip, color/effect/audio timeline automation markers, multi-file audio/overlay import, missing-audio duration handling, normalized layer timing projection into export snapshots, metadata-probe lifecycle coverage, offset video-overlay audio-window correction and long-media QA work, stable normalized track ordering, non-finite audio-gain/pan rejection, persisted snapping settings, marker/range contracts, validated timeline ripple wiring, live movement transition pruning, ripple-delete transition revalidation, normalized timeline restoration, transition invalidation after clip movement, transition boundary drop resolution with visible clickable markers, finite draft timestamp save/load guards, normalized project timestamp recovery guards, immutable export preflight, normalized effect keyframe preflight, legacy draft-cover recovery, cross-account project/draft isolation, missing-asset recovery descriptors with sparse-index relinking, stable track-order compaction, and concurrent export cleanup ownership. PostgreSQL/R2 publishing and some browser accessibility/memory gates remain unverified.

Latest implementation increment (2026-12-14): creative effect presets now include deterministic intensity-scaled pixelation, mosaic, noise, film grain, RGB split, glitch, light leak and chromatic aberration in the shared preview/export path, with inspector controls and renderer assertions. Browser pixel and real-media acceptance remain unverified.

## Active work queue

1. Keep `StudioProject` authoritative across timeline, state, preview, persistence and export rather than validation-only; active Timeline now consumes normalized rows, while mutation/state ownership still migrates.
2. Integrate `prepareComposition` into active preview and deterministic export semantics.
3. Add live track rows and independent clip placement/selection/locking/mute/solo to `Timeline`.
4. Integrate transition and keyframe records into project state, history, drafts, preview and export.
5. Extend supported video/audio/text/effects features only when they have a real renderer path.
6. Add export dialog settings and stage-aware progress while preserving MP4 publishing contract.
7. Execute browser/media acceptance as soon as an authorized browser is available; keep blocked claims explicitly unverified.

## Agent assignments

The active coordinator may use the available sub-agent slots for architecture, export/build and independent verification. File ownership must avoid conflicting edits to `ClipEditor.tsx`, `Timeline.tsx` and core project contracts. Completed agent work is reviewed and tested by the coordinator before ledger updates.

## Completion gates

The goal may be marked `COMPLETE` only when no actionable implementation/integration defects remain, all original requirements and AUD-001…AUD-389 have evidence-backed dispositions, the normalized model is active, true multi-track/transition/keyframe workflows work through preview and export, build/tests/lint pass, and applicable browser/media/publishing gates are evaluated. Until then the native goal status remains active.

## Scope constraint (2026-12-15)

Per the user’s explicit instruction, backend code and backend configuration are out of scope for the remaining editor work. Do not modify `xelvic/backend`; continue implementation, testing, and documentation on the frontend/editor side only. Existing backend limitations or environment failures should be recorded as evidence, not “fixed” through new backend changes.
