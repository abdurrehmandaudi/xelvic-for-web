# Xelvic Studio editor architecture

This document describes the current editor path. It is intentionally explicit
about the boundary between the legacy publishing recipe and the normalized
StudioProject model.

## Runtime flow

1. `ClipEditor` owns the user-facing editing session and keeps local media
   objects alive for the duration of the session.
2. `recipeProjectAdapter.ts` converts the legacy `Recipe` plus persisted layout
   into a validated `StudioProject`. The normalized composition contains
   ordered visual/audio tracks, clips, transitions, transforms, masks, effects,
   text styles and audio envelopes.
3. `projectState.ts` validates IDs, media-kind/track compatibility, finite
   timing, transition references and clip bounds before normalized export or
   persistence.
4. `composition.ts` prepares a time evaluator. Preview and deterministic export
   consume the same normalized visual/audio state for track visibility, mute /
   solo, transforms, keyframes, transitions, effects and fades.
5. `Timeline.tsx` renders normalized track rows and routes selection, movement,
   trimming, splitting, grouping, ripple deletion, track flags and transition
   edits back into the editor state.
6. `offlineExport.ts` plans frame timestamps, decodes source media lazily,
   mixes PCM on a shared 48 kHz clock, writes an H.264/AAC MP4 through the
   file-backed target when available, validates the output, and releases the
   temporary-file lease on every exit path.
7. `DropComposer` receives the unchanged `onDone` publishing contract. WebM is
   download-only; MP4 is the publishing format.

## Persistence and recovery

Legacy drafts remain the compatibility source for the existing publishing
workflow. Manual saves and recovery autosaves also write a validated
`StudioProject` backup through `projectStorage.ts`, using owner-scoped Web
Locks where supported. Media blobs are structured-cloned into IndexedDB; blob
URLs are recreated only after restore. A normalized backup failure does not
discard a recoverable legacy draft.

## Capability boundaries

The source/test suite proves contracts and lifecycle behavior, not browser
codec output. Authenticated browser export, encoded A/V sync, PostgreSQL,
Cloudflare R2 and long moving-video acceptance therefore remain explicit
release gates until run in an environment with those capabilities.
