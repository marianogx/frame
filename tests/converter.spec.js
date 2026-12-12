import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { conversionArgs } from '../src/conversion.js';

let fixtureRoot;
let avi;

test.beforeAll(() => {
  fixtureRoot = mkdtempSync(join(tmpdir(), 'frame-test-'));
  mkdirSync(join(fixtureRoot, 'memories', 'trip'), { recursive: true });
  avi = join(fixtureRoot, 'memories', 'trip', 'sample.AVI');
  execFileSync('ffmpeg', [
    '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=12',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
    '-t', '1', '-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'pcm_s16le', avi,
  ]);
  // ffmpeg writes no camera date, so downloads are named after the file's date.
  utimesSync(avi, new Date(2026, 2, 7, 5, 4, 9), new Date(2026, 2, 7, 5, 4, 9));
  writeFileSync(join(fixtureRoot, 'memories', 'notes.txt'), 'Not a video');
});
test.afterAll(() => rmSync(fixtureRoot, { recursive: true, force: true }));

test('quality controls generate real encoder settings and even bounded dimensions', () => {
  const args = conversionArgs('in.avi', 'out.mp4', { crf: 18, resolution: '720', speed: 'medium', audio: 'remove' });
  expect(args).toContain('-an');
  expect(args[args.indexOf('-crf') + 1]).toBe('18');
  expect(args[args.indexOf('-preset') + 1]).toBe('medium');
  const destination = join(fixtureRoot, 'scale-check.mp4');
  execFileSync('ffmpeg', ['-v', 'error', ...conversionArgs(avi, destination, { crf: 30, resolution: '720', speed: 'ultrafast', audio: 'remove' })]);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', destination]));
  expect(probe.streams).toHaveLength(1);
  expect(probe.streams[0].width).toBe(320);
  expect(probe.streams[0].height).toBe(240);
});

test('folder selection converts locally, downloads MP4 and ZIP, and preserves subfolders', async ({ page }, testInfo) => {
  const externalRequests = [];
  const scriptRequests = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:8878/')) externalRequests.push(request.url());
    if (request.resourceType() === 'script') scriptRequests.push(request.url());
  });
  await page.goto('/');
  const initialScripts = new Set(scriptRequests);
  await expect(page.getByRole('button', { name: 'Convert videos' })).toBeDisabled();
  await page.locator('#folder-input').setInputFiles(join(fixtureRoot, 'memories'));
  await expect(page.locator('#file-count')).toHaveText('1');
  await expect(page.locator('#notice')).toContainText('Skipped 1 non-AVI');
  await page.locator('#quality').fill('18');
  await expect(page.locator('#quality-value')).toHaveText('High quality');
  await page.locator('#speed').selectOption('ultrafast');
  await page.getByRole('textbox', { name: 'Annotation for sample.AVI' }).fill('zorro');
  await page.getByRole('button', { name: 'Convert videos' }).click();
  const downloadLink = page.getByRole('link', { name: 'Download 2026-03-07 05.04.09 zorro.mp4' });
  await expect(downloadLink).toBeVisible({ timeout: 90_000 });
  expect(scriptRequests.some((url) => !initialScripts.has(url))).toBe(true);
  const downloadPromise = page.waitForEvent('download');
  await downloadLink.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('2026-03-07 05.04.09 zorro.mp4');
  const saved = testInfo.outputPath('sample.mp4');
  await download.saveAs(saved);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', saved]));
  expect(probe.streams.find((stream) => stream.codec_type === 'video').codec_name).toBe('h264');
  expect(probe.streams.find((stream) => stream.codec_type === 'audio').codec_name).toBe('aac');
  execFileSync('ffmpeg', ['-v', 'error', '-i', saved, '-f', 'null', '-']);
  const scriptsBeforeZip = new Set(scriptRequests);
  const zipPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all as ZIP' }).click();
  const archive = await zipPromise;
  expect(scriptRequests.some((url) => !scriptsBeforeZip.has(url))).toBe(true);
  const zipPath = testInfo.outputPath('videos.zip');
  await archive.saveAs(zipPath);
  const entries = unzipSync(readFileSync(zipPath));
  expect(Object.keys(entries)).toEqual(['memories/trip/2026-03-07 05.04.09 zorro.mp4']);
  expect(Buffer.from(entries['memories/trip/2026-03-07 05.04.09 zorro.mp4'])).toEqual(readFileSync(saved));
  const probeFormat = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_format', '-of', 'json', saved]));
  expect(probeFormat.format.tags.creation_time).toBe(new Date(2026, 2, 7, 5, 4, 9).toISOString().replace('Z', '000Z'));
  // ZIP entries store the original file's local date and time.
  const zipBytes = readFileSync(zipPath);
  const header = zipBytes.indexOf(Buffer.from('PK\x03\x04', 'latin1'));
  const dosTime = zipBytes.readUInt16LE(header + 10);
  const dosDate = zipBytes.readUInt16LE(header + 12);
  expect([(dosDate >> 9) + 1980, (dosDate >> 5) & 15, dosDate & 31, dosTime >> 11, (dosTime >> 5) & 63]).toEqual([2026, 3, 7, 5, 4]);
  expect(externalRequests).toEqual([]);
  await page.getByRole('button', { name: 'Clear list' }).click();
  await expect(page.locator('#file-count')).toHaveText('0');
});

test('corrupt files fail visibly and can be removed; layout fits narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#file-input').setInputFiles({ name: '<bad>.avi', mimeType: 'video/x-msvideo', buffer: Buffer.from('not a video') });
  await page.getByRole('button', { name: 'Convert videos' }).click();
  await expect(page.locator('.file-error')).toContainText('Conversion failed', { timeout: 90_000 });
  await expect(page.getByRole('button', { name: 'Convert videos' })).toBeEnabled();
  await expect(page.locator('#queue script')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove <bad>.avi' }).click();
  await expect(page.locator('#file-count')).toHaveText('0');
});

test('multiple previews keep playing players, styles, and page errors stable while rerendering', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/');
  const buffer = readFileSync(avi);
  await page.locator('#file-input').setInputFiles([
    { name: 'a-preview.avi', mimeType: 'video/x-msvideo', buffer },
    { name: 'b-preview.avi', mimeType: 'video/x-msvideo', buffer },
    { name: 'c-preview.avi', mimeType: 'video/x-msvideo', buffer },
  ]);
  const cards = page.locator('.video-card');
  const previews = page.locator('.video-card-preview video');
  const originalPlayers = [];
  for (let index = 0; index < 3; index++) {
    await cards.nth(index).scrollIntoViewIfNeeded();
    await expect.poll(() => previews.count(), { timeout: 90_000 }).toBeGreaterThan(index);
    const player = previews.nth(index);
    await expect.poll(() => player.evaluate((video) => !video.paused && video.currentTime > 0), { timeout: 15_000 }).toBe(true);
    originalPlayers.push(await player.elementHandle());
    for (let previous = 0; previous <= index; previous++) {
      expect(await previews.nth(previous).evaluate((video, original) => video === original, originalPlayers[previous])).toBe(true);
    }
  }
  const state = await page.evaluate(() => ({
    background: getComputedStyle(document.documentElement).backgroundColor,
    font: getComputedStyle(document.documentElement).fontFamily,
    previewDisplay: getComputedStyle(document.querySelector('.video-card-preview')).display,
    previewAspectRatio: getComputedStyle(document.querySelector('.video-card-preview')).aspectRatio,
    players: [...document.querySelectorAll('.video-card-preview video')].map((video) => ({
      muted: video.muted,
      loop: video.loop,
      display: getComputedStyle(video).display,
    })),
  }));
  expect(state.background).toBe('rgb(246, 245, 241)');
  expect(state.font).toContain('Avenir Next');
  expect(state.previewDisplay).toBe('grid');
  expect(state.previewAspectRatio).toBe('16 / 9');
  expect(state.players).toHaveLength(3);
  expect(state.players.every((player) => player.muted && player.loop && player.display === 'block')).toBe(true);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('batch converts two files with capped resolution and removed audio', async ({ page }, testInfo) => {
  await page.goto('/');
  const buffer = readFileSync(avi);
  await page.locator('#file-input').setInputFiles([
    { name: 'first.avi', mimeType: 'video/x-msvideo', buffer },
    { name: 'second.avi', mimeType: 'video/x-msvideo', buffer },
  ]);
  await page.locator('#resolution').selectOption('480');
  await page.locator('#audio').selectOption('remove');
  await page.locator('#speed').selectOption('ultrafast');
  await page.getByRole('button', { name: 'Convert videos' }).click();
  await expect(page.locator('.download-link')).toHaveCount(2, { timeout: 90_000 });
  const pending = page.waitForEvent('download');
  await page.locator('.download-link').nth(1).click();
  const downloaded = await pending;
  const saved = testInfo.outputPath('silent.mp4');
  await downloaded.saveAs(saved);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', saved]));
  expect(probe.streams).toHaveLength(1);
  expect(probe.streams[0].height).toBe(240);
});

test('stop preserves the queue and allows restarting the engine', async ({ page }) => {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles(avi);
  await page.getByRole('button', { name: 'Convert videos' }).click();
  await page.getByRole('button', { name: 'Stop conversion' }).click();
  await expect(page.locator('#notice')).toContainText('Conversion stopped');
  await expect(page.getByRole('button', { name: 'Convert videos' })).toBeEnabled();
  await page.locator('#speed').selectOption('ultrafast');
  await page.getByRole('button', { name: 'Convert videos' }).click();
  await expect(page.locator('.download-link')).toBeVisible({ timeout: 90_000 });
});

test('camera AVI converts at default settings with main video and audio intact', async ({ page }, testInfo) => {
  test.skip(!process.env.CAMERA_AVI, 'Set CAMERA_AVI to a local camera sample for this regression.');
  test.setTimeout(300_000);
  const path = process.env.CAMERA_AVI;
  const sourceHash = () => createHash('sha256').update(readFileSync(path)).digest('hex');
  const before = sourceHash();
  await page.goto('/');
  await page.locator('#file-input').setInputFiles(path);
  await page.getByRole('button', { name: 'Convert videos' }).click();
  await expect(page.locator('.download-link')).toBeVisible({ timeout: 260_000 });
  await expect(page.locator('.video-card-info')).toContainText('Camera header normalized');
  const pending = page.waitForEvent('download');
  await page.locator('.download-link').click();
  const download = await pending;
  const saved = testInfo.outputPath('camera.mp4');
  await download.saveAs(saved);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', saved]));
  const video = probe.streams.find((stream) => stream.codec_type === 'video');
  const audio = probe.streams.find((stream) => stream.codec_type === 'audio');
  expect(video.codec_name).toBe('h264');
  expect([video.width, video.height]).toEqual([2560, 1440]);
  expect(Number(video.duration)).toBeCloseTo(10.3, 1);
  expect(audio.codec_name).toBe('aac');
  expect(audio.sample_rate).toBe('16000');
  expect(Number(audio.duration)).toBeGreaterThan(9);
  execFileSync('ffmpeg', ['-v', 'error', '-i', saved, '-f', 'null', '-']);
  expect(sourceHash()).toBe(before);
});
