# Frame

A private, local AVI-to-MP4 browser converter. Select a folder (including
subfolders) or individual AVI files, choose quality, resolution, speed, and audio
settings, then download MP4 files individually or as a ZIP. Folders can also be
dropped onto the page; a batch progress bar tracks the conversion queue. Eight-
second local previews generate automatically as their cards scroll into view;
play them in the grid or open them in a larger player. Videos are sorted by name
by default; the queue can also be sorted by file modification date.

The interface is available in English at `/`, Spanish at `/es/`, and Portuguese
at `/pt/`. Each language has its own indexable page and sitemap entry.

## Run locally

Requires Node.js 22.12+ or 24+.

```sh
npm ci
npm run dev -- --port 8877
```

Open http://127.0.0.1:8877. Keep the local server running. No conversion service,
API key, or upload is used. FFmpeg WebAssembly and all application assets are
served locally; internet access is only needed to install dependencies.

```sh
npm run build
npm run preview -- --port 8877
```

The static production site is in `dist`. Serve it over HTTP, not `file://`.

## Limits

- Current Chrome, Edge, Firefox, or Safari recommended. Folder picker support
  varies; use Add files if unavailable.
- Conversion is sequential and uses browser memory. A 500 MB per-file guard
  reduces memory pressure but is not a guarantee: some smaller files can exceed
  device/browser limits. ZIP export requires additional memory.
- The conversion engine loads only when you start converting; ZIP support loads
  only when you export an archive.
- Download results before closing/reloading the tab. Originals are never changed.
- Output is H.264 video with AAC audio (if present and kept), using an even
  resolution for compatibility. Resolution caps never upscale a source.
- CRF 18–30 controls quality: lower values preserve more detail but generally
  produce larger files. Compression cannot restore lost detail or guarantee a
  particular output size. The speed preset independently affects compression.
- AVI codecs vary; corrupted media or unsupported codecs fail visibly.
- Camera AVI files with auxiliary `vsds` H.264/MJPEG streams are normalized to
  standard video stream headers in browser memory. Only the stream type changes;
  video/audio payloads and the original file remain untouched. MP4 output uses
  the first main video and first audio stream, not auxiliary previews.
- Stop terminates the worker, discards the in-progress output, and preserves
  completed files. Restarting loads a fresh engine.
- FFmpeg dependencies have their own licensing obligations. Review the installed
  packages and FFmpeg core's GPL build/license before redistributing this app.

## Tests

```sh
npx playwright install chromium
npm test
```

The end-to-end tests require a local `ffmpeg` binary to generate synthetic AVI
fixtures. They exercise real browser-side conversion and inspect downloaded MP4s.
