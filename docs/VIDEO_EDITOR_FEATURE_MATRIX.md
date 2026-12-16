# Video editor audit

> Historical matrix: current status is in [VIDEO_EDITOR_STATUS_AUDIT.md](VIDEO_EDITOR_STATUS_AUDIT.md), audited 11 December 2026. Some rows below predate timed captions, waveforms, moving-video overlays, production deterministic export and OPFS integration. They must not be used as the current feature inventory. Those additions remain partial or unverified as detailed in the current audit.

This matrix records the inspected implementation, not a claim of browser-level verification.

| Capability | Status | Evidence / limitation |
| --- | --- | --- |
| Sequential video clips, trim, split, reorder, speed and mute | Implemented, not fully verified | `ClipEditor` and `doc.ts`; no independent end-to-end export test yet. |
| Canvas preview, text, global filters, audio and voiceover | Implemented, not fully verified | Preview and recording share a canvas and Web Audio mix. Text has no timeline duration. |
| Undo and redo | Partially implemented | Snapshot history is debounced and limited to 30 entries; it is not a command-based history. |
| Cover selection and publishing handoff | Implemented, not fully verified | Editor returns the edited file and cover through `onDone` to `DropComposer`. |
| Timeline ruler, playhead, zoom and clip thumbnails | Implemented, not fully verified | Sequential timeline uses thumbnail frames generated for visible clips. Browser integration and long-video performance still need testing. |
| Multi-track video compositing, waveform, drag trimming | Partial / integrated, browser-unverified | Normalized tracks, overlapping image/video overlays, independent audio rows, waveform extraction, drag trim/move, track policy and deterministic export paths are active; primary `Piece[]` remains sequential and browser media acceptance is open. |
| Captions, transitions, keyframes, masks, advanced effects | Partial / integrated, browser-unverified | Timed captions/SRT/VTT, transition authoring/rendering, primary/overlay/audio keyframes, geometric masks, blend modes and effect presets share preview/export paths; advanced grading and encoded pixel acceptance remain open. |
| Draft persistence and media relinking | Partially implemented | Manual account-scoped IndexedDB save/restore includes source media and cover; reload, quota, autosave and relinking need browser verification or implementation. |
| Long-video export | Partial / browser-unverified | Deterministic file-backed MP4 path uses lazy frame planning, bounded audio mixing and OPFS ownership; synthetic long-media evidence exists, but representative 30-minute moving-media browser export and memory measurement remain open. |
| Automatic captions, AI processing and advanced codecs | Requires capability assessment or additional infrastructure | Availability and permissions have not been established. |

The encoder now requires browser-supported MP4 for publishing because the existing backend rejects WebM. Do not assume H.264, AAC, precise frame timing, or production-ready 4K support from this capability check alone.

Next work: separate project state and composition from UI; design track/time mapping shared by preview and export; implement bounded media caches and persistence; then add supported controls only when their preview and export behavior can both be verified.
