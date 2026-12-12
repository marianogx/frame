import { test, expect } from '@playwright/test';
import { readDroppedFiles } from '../src/drop.js';
import { totalProgress } from '../src/progress.js';
import { outputName, previewArgs } from '../src/conversion.js';

function fileEntry(name) {
  const file = { name };
  return {
    name,
    isFile: true,
    isDirectory: false,
    file: (resolve) => resolve(file),
  };
}

function directoryEntry(name, batches) {
  return {
    name,
    isFile: false,
    isDirectory: true,
    createReader: () => {
      let index = 0;
      return { readEntries: (resolve) => resolve(batches[index++] || []) };
    },
  };
}

test('reads dropped folders recursively and keeps relative paths for MP4 and ZIP names', async () => {
  const root = directoryEntry('camera', [
    [fileEntry('first.AVI'), directoryEntry('trip', [[fileEntry('second.avi')], []])],
    [],
  ]);
  const files = await readDroppedFiles([root], []);

  expect(files.map(({ path }) => path)).toEqual(['camera/first.AVI', 'camera/trip/second.avi']);
  expect(files.map(({ file, path }) => outputName(file, path))).toEqual([
    'camera/first.mp4',
    'camera/trip/second.mp4',
  ]);
});

test('uses file-list paths when directory entries are unavailable', async () => {
  const selectedFolder = { name: 'selected.avi', webkitRelativePath: 'memories/selected.avi' };
  const plainFile = { name: 'single.avi' };

  expect(await readDroppedFiles([], [selectedFolder, plainFile])).toEqual([
    { file: selectedFolder, path: 'memories/selected.avi' },
    { file: plainFile, path: 'single.avi' },
  ]);
});

test('reports total progress across queued, working, successful, and failed videos', () => {
  expect(totalProgress([])).toBe(0);
  expect(totalProgress([
    { status: 'ready' },
    { status: 'working', progress: 50 },
    { status: 'done' },
    { status: 'error' },
  ])).toBe(63);
});

test('creates short, browser-playable H.264 previews without changing conversion settings', () => {
  const args = previewArgs('source.avi', 'preview.mp4');

  expect(args).toContain('-t');
  expect(args[args.indexOf('-t') + 1]).toBe('8');
  expect(args).toContain('libx264');
  expect(args[args.indexOf('-crf') + 1]).toBe('38');
  expect(args).toContain("scale=w='min(480,iw)':h='min(270,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2");
  expect(args).toContain('ultrafast');
  expect(args.slice(-1)).toEqual(['preview.mp4']);
});
