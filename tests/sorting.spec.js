import { test, expect } from '@playwright/test';
import { sortVideos } from '../src/sorting.js';
import { adjacentPreview } from '../src/lightbox.js';

const videos = [
  { file: { name: 'clip10.avi', lastModified: 300 } },
  { file: { name: 'clip2.avi', lastModified: 100 } },
  { file: { name: 'Alpha.avi', lastModified: 300 } },
];

test('sorts by natural filename by default without mutating the queue', () => {
  const sorted = sortVideos(videos, 'name', 'en');

  expect(sorted.map(({ file }) => file.name)).toEqual(['Alpha.avi', 'clip2.avi', 'clip10.avi']);
  expect(videos[0].file.name).toBe('clip10.avi');
});

test('sorts by newest or oldest modification date and uses filename for ties', () => {
  expect(sortVideos(videos, 'date-newest', 'en').map(({ file }) => file.name))
    .toEqual(['Alpha.avi', 'clip10.avi', 'clip2.avi']);
  expect(sortVideos(videos, 'date-oldest', 'en').map(({ file }) => file.name))
    .toEqual(['clip2.avi', 'Alpha.avi', 'clip10.avi']);
});

test('navigates through loaded lightbox previews in either direction and wraps around', () => {
  const previews = [{ id: 1 }, { id: 2 }, { id: 3 }];

  expect(adjacentPreview(previews, 2, 1)).toEqual({ id: 3 });
  expect(adjacentPreview(previews, 2, -1)).toEqual({ id: 1 });
  expect(adjacentPreview(previews, 3, 1)).toEqual({ id: 1 });
  expect(adjacentPreview(previews, 1, -1)).toEqual({ id: 3 });
  expect(adjacentPreview([{ id: 1 }], 1, 1)).toBeNull();
});
