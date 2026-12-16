import { expect, it, vi } from 'vitest';
import { retainExportFile, transferExportFile, releaseExportFile } from './exportFiles';
it('transfers cleanup ownership to the publication file and releases once', async () => {
  const source = new Blob(['video']); const file = new File([source], 'edit.mp4');
  const cleanup = vi.fn(async () => undefined);
  retainExportFile(source, cleanup); transferExportFile(source, file);
  await releaseExportFile(source); expect(cleanup).not.toHaveBeenCalled();
  await releaseExportFile(file); await releaseExportFile(file);
  expect(cleanup).toHaveBeenCalledOnce();
});
it('retains cleanup for retry if storage deletion fails', async () => {
  const file = new Blob(); const cleanup = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValue(undefined);
  retainExportFile(file, cleanup);
  await expect(releaseExportFile(file)).rejects.toThrow('busy');
  await releaseExportFile(file); expect(cleanup).toHaveBeenCalledTimes(2);
});
it('shares concurrent cleanup and releases ownership exactly once', async () => {
  const file = new Blob();
  let resolve!: () => void;
  const cleanup = vi.fn(() => new Promise<void>(done => { resolve = done; }));
  retainExportFile(file, cleanup);
  const first = releaseExportFile(file);
  const second = releaseExportFile(file);
  await Promise.resolve();
  expect(cleanup).toHaveBeenCalledOnce();
  resolve();
  await Promise.all([first, second]);
  await releaseExportFile(file);
  expect(cleanup).toHaveBeenCalledOnce();
});
it('turns a synchronous disposer throw into a retryable cleanup failure', async () => {
  const file = new Blob();
  const cleanup = vi.fn().mockImplementationOnce(() => { throw new Error('closed'); }).mockResolvedValue(undefined);
  retainExportFile(file, cleanup);
  await expect(releaseExportFile(file)).rejects.toThrow('closed');
  await releaseExportFile(file);
  expect(cleanup).toHaveBeenCalledTimes(2);
});
