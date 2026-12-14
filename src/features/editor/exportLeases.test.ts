import { afterEach, expect, it, vi } from 'vitest';
import { cleanupOrphanExports, removeExportEntry } from './exportLeases';
afterEach(() => vi.unstubAllGlobals());
it('reclaims abandoned export files without touching active exports or unrelated files', async () => {
  const active = 'xelvic-export-11111111-1111-1111-1111-111111111111.tmp';
  const orphan = 'xelvic-export-22222222-2222-2222-2222-222222222222.tmp';
  vi.stubGlobal('navigator', { locks: { request: async (name: string, _options: unknown, callback: (lock: object | null) => Promise<void>) => callback(name.endsWith(active) ? null : {}) } });
  const removeEntry = vi.fn(async () => undefined);
  const directory = { removeEntry, async *entries() { for (const name of [active, orphan, 'user-video.mp4']) yield [name, {kind:'file'}]; } };
  await cleanupOrphanExports(directory as unknown as FileSystemDirectoryHandle);
  expect(removeEntry.mock.calls).toEqual([[orphan]]);
});
it('does not attempt unsafe cleanup when cross-tab locks are unavailable', async () => {
  vi.stubGlobal('navigator', {});
  const entries = vi.fn();
  await cleanupOrphanExports({entries} as unknown as FileSystemDirectoryHandle);
  expect(entries).not.toHaveBeenCalled();
});
it('retries transient OPFS removal failures before surfacing a persistent error', async () => {
  const removeEntry = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce(undefined);
  await removeExportEntry({removeEntry} as unknown as FileSystemDirectoryHandle, 'xelvic-export-test.tmp');
  expect(removeEntry).toHaveBeenCalledTimes(2);
  const alwaysBusy = vi.fn().mockRejectedValue(new Error('still busy'));
  await expect(removeExportEntry({removeEntry: alwaysBusy} as unknown as FileSystemDirectoryHandle, 'xelvic-export-test.tmp')).rejects.toThrow('still busy');
  expect(alwaysBusy).toHaveBeenCalledTimes(3);
});
