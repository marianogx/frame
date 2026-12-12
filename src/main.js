import { MAX_FILE_BYTES, conversionArgs, formatBytes, outputName } from './conversion.js';
import { normalizeCameraAvi } from './avi.js';
import './style.css';

const icons = {
  mark: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m10 8 6 4-6 4Z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z"/><path d="M3 10h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  film: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18M16 3v18M4 8h4m-4 8h4m8-8h4m-4 8h4"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9S4 17 4 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelector('#app').innerHTML = `
  <header class="topbar"><a class="brand" href="/" aria-label="Frame home">${icon('mark')}frame<span class="brand-dot">.</span></a><span class="local-badge"><span></span> Runs on your device</span></header>
  <main>
    <div class="intro"><span class="eyebrow">LESS FORMAT FRICTION</span><h1>Your videos.<br>A more useful format.</h1><p>Turn AVI files into ready-to-share MP4s.<br>Same memories. More places to play them.</p></div>
    <div class="workspace">
      <section class="queue-panel" aria-labelledby="queue-title">
        <div class="panel-heading"><div><h2 id="queue-title">Your videos <span id="file-count" class="count">0</span></h2><p>Select a folder or add individual AVI files.</p></div><button id="add-files" class="button subtle small">${icon('plus')} Add files</button></div>
        <input id="folder-input" type="file" webkitdirectory multiple hidden />
        <input id="file-input" type="file" accept=".avi" multiple hidden />
        <div id="drop-zone" class="drop-zone">
          <div class="folder-art">${icon('folder')}</div>
          <h3>A new chapter for your old videos</h3>
          <p>Drop AVI files here, or choose a folder.<br>Subfolders are included. Originals stay untouched.</p>
          <button id="choose-folder" class="button dark">${icon('folder')} Choose a folder</button>
          <span class="drop-note">AVI in <span aria-hidden="true">→</span> MP4 out. Nothing uploaded.</span>
        </div>
        <div id="queue" class="queue" aria-label="Video queue"></div>
        <div id="queue-footer" class="queue-footer" hidden><span id="queue-summary"></span><button id="clear" class="text-button">Clear list</button></div>
        <div id="notice" class="notice" role="status" aria-live="polite" hidden></div>
        <div class="bottom-note">${icon('shield')}<p><strong>Private by design</strong><br>Conversion happens in this browser, not on a server.</p></div>
      </section>
      <aside class="settings-panel" aria-labelledby="settings-title">
        <div class="settings-heading"><span class="step-number">01</span><h2 id="settings-title">Make it yours</h2></div>
        <label class="field-label" for="quality">Video quality <output id="quality-value" for="quality">Balanced</output></label>
        <input id="quality" type="range" min="18" max="30" value="23" step="1" />
        <div class="range-labels"><span>Higher quality</span><span>Smaller file</span></div>
        <p id="quality-hint" class="field-hint">A good balance of clarity and file size. CRF 23.</p>
        <label class="field-label" for="resolution">Resolution</label>
        <select id="resolution"><option value="original">Same as source</option><option value="1080">Up to 1080p</option><option value="720">Up to 720p</option><option value="480">Up to 480p</option></select>
        <label class="field-label" for="speed">Conversion speed</label>
        <select id="speed"><option value="ultrafast">Fast · larger files</option><option value="veryfast" selected>Balanced</option><option value="medium">Slower · smaller files</option></select>
        <label class="field-label" for="audio">Audio</label>
        <select id="audio"><option value="192k">High quality · 192 kbps</option><option value="128k" selected>Standard · 128 kbps</option><option value="remove">Remove audio</option></select>
        <div class="output-format"><span>OUTPUT FORMAT</span><strong>MP4 <small>H.264 + AAC*</small></strong><p>*If the source has audio and audio is kept.</p></div>
        <button id="convert" class="button primary" disabled>Convert videos ${icon('arrow')}</button>
        <button id="cancel" class="button subtle" hidden>Stop conversion</button>
        <button id="download-all" class="button subtle" hidden>${icon('download')} Download all as ZIP</button>
        <p class="settings-note">Keep this tab open while converting.<br>Large videos can take a while.</p>
      </aside>
    </div>
    <footer><span>A little less friction. A little more play.</span><span>LOCAL CONVERSION <span class="footer-dot">/</span> NO UPLOADS</span></footer>
    <details class="help"><summary>Good to know</summary><p>Use a current Chrome, Edge, Firefox, or Safari. Folder selection depends on browser support; individual files always work. Files are processed one at a time in browser memory, with a 500 MB per-file limit. Memory-heavy videos may still exceed your device's limits. Download completed files before closing or refreshing this tab. The ZIP keeps source subfolders and uses additional memory. AVI is a container; damaged files or unsupported codecs may not convert. Quality settings cannot recover detail missing in the original.</p></details>
  </main>`;

const $ = (selector) => document.querySelector(selector);
let items = [];
let nextId = 0;
let engine = null;
let active = null;
let busy = false;
let cancelled = false;
let archiveBusy = false;

function notify(message, error = false) {
  $('#notice').hidden = !message;
  $('#notice').textContent = message;
  $('#notice').classList.toggle('error', error);
}

function render() {
  $('#file-count').textContent = items.length;
  $('#drop-zone').classList.toggle('compact', items.length > 0);
  $('#queue-footer').hidden = items.length === 0;
  $('#queue-summary').textContent = `${items.length} video${items.length === 1 ? '' : 's'} · ${formatBytes(items.reduce((sum, item) => sum + item.file.size, 0))} total`;
  $('#convert').disabled = busy || archiveBusy || !items.some((item) => item.status === 'ready' || item.status === 'error');
  $('#convert').innerHTML = busy ? 'Converting in your browser…' : `Convert videos ${icon('arrow')}`;
  $('#cancel').hidden = !busy;
  $('#download-all').hidden = !items.some((item) => item.status === 'done');
  $('#download-all').disabled = busy || archiveBusy;
  for (const selector of ['#clear', '#add-files', '#choose-folder', '#quality', '#resolution', '#speed', '#audio']) {
    $(selector).disabled = busy || archiveBusy;
  }
  $('#queue').replaceChildren(...items.map((item) => {
    const row = document.createElement('article');
    row.className = 'video-row';
    const glyph = document.createElement('span');
    glyph.className = `file-icon ${item.status === 'done' ? 'finished' : ''}`;
    glyph.innerHTML = icon(item.status === 'done' ? 'check' : 'film');
    const content = document.createElement('div');
    content.className = 'file-info';
    const title = document.createElement('strong');
    title.textContent = item.file.name;
    title.title = item.file.webkitRelativePath || item.file.name;
    const subtitle = document.createElement('span');
    subtitle.className = item.status === 'error' ? 'file-error' : '';
    subtitle.textContent = item.status === 'done'
      ? `${formatBytes(item.file.size)} → ${formatBytes(item.size)} · MP4 ready${item.normalizedStreams ? ' · Camera header normalized' : ''}`
      : item.status === 'error' ? item.error
      : item.status === 'working' ? `${item.progress}% · ${item.phase || 'Converting'}`
      : `${formatBytes(item.file.size)} · Ready to convert`;
    content.append(title, subtitle);
    if (item.status === 'working') {
      const progress = document.createElement('progress');
      progress.max = 100;
      progress.value = item.progress;
      progress.setAttribute('aria-label', `Conversion progress for ${item.file.name}`);
      content.append(progress);
    }
    row.append(glyph, content);
    if (item.status === 'done') {
      const link = document.createElement('a');
      link.className = 'icon-button download-link';
      link.href = item.url;
      link.download = outputName(item.file).split('/').pop();
      link.setAttribute('aria-label', `Download ${link.download}`);
      link.innerHTML = icon('download');
      row.append(link);
    }
    const remove = document.createElement('button');
    remove.className = 'icon-button';
    remove.disabled = busy || archiveBusy;
    remove.setAttribute('aria-label', `Remove ${item.file.name}`);
    remove.innerHTML = icon('close');
    remove.onclick = () => {
      if (item.url) URL.revokeObjectURL(item.url);
      items = items.filter((candidate) => candidate !== item);
      render();
    };
    row.append(remove);
    return row;
  }));
}

function addFiles(files) {
  if (busy || archiveBusy) return;
  let skipped = 0;
  let oversized = 0;
  for (const file of files) {
    if (!/\.avi$/i.test(file.name)) { skipped++; continue; }
    if (file.size > MAX_FILE_BYTES) { oversized++; continue; }
    const key = `${file.webkitRelativePath || file.name}:${file.size}:${file.lastModified}`;
    if (!items.some((item) => item.key === key)) {
      items.push({ id: ++nextId, key, file, status: 'ready', progress: 0 });
    }
  }
  const messages = [];
  if (skipped) messages.push(`Skipped ${skipped} non-AVI file(s).`);
  if (oversized) messages.push(`Skipped ${oversized} file(s) over the 500 MB browser limit.`);
  notify(messages.join(' '), oversized > 0);
  render();
}

$('#choose-folder').onclick = () => $('#folder-input').click();
$('#add-files').onclick = () => $('#file-input').click();
for (const selector of ['#folder-input', '#file-input']) {
  $(selector).onchange = (event) => {
    addFiles(event.target.files);
    event.target.value = '';
  };
}
for (const type of ['dragenter', 'dragover']) {
  $('#drop-zone').addEventListener(type, (event) => {
    event.preventDefault();
    if (!busy) $('#drop-zone').classList.add('dragging');
  });
}
$('#drop-zone').addEventListener('dragleave', () => $('#drop-zone').classList.remove('dragging'));
$('#drop-zone').addEventListener('drop', (event) => {
  event.preventDefault();
  $('#drop-zone').classList.remove('dragging');
  addFiles(event.dataTransfer.files);
});
$('#clear').onclick = () => {
  for (const item of items) if (item.url) URL.revokeObjectURL(item.url);
  items = [];
  notify('');
  render();
};
$('#quality').oninput = () => {
  const value = Number($('#quality').value);
  const label = value <= 20 ? 'High quality' : value <= 25 ? 'Balanced' : 'Smaller file';
  $('#quality-value').textContent = label;
  $('#quality-hint').textContent = `${value <= 20 ? 'More detail, with larger output files.' : value <= 25 ? 'A good balance of clarity and file size.' : 'Less detail, with smaller output files.'} CRF ${value}.`;
};

async function getEngine() {
  if (engine?.loaded) return engine;
  const [{ FFmpeg }, { default: coreURL }, { default: wasmURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/core?url'),
    import('@ffmpeg/core/wasm?url'),
  ]);
  engine = new FFmpeg();
  engine.on('progress', ({ progress }) => {
    if (active) {
      active.progress = Math.max(active.progress, Math.min(99, Math.max(0, Math.round(progress * 100))));
      render();
    }
  });
  engine.on('log', ({ message }) => {
    if (active) active.logs = [...(active.logs || []), message].slice(-8);
  });
  await engine.load({ coreURL, wasmURL });
  return engine;
}

$('#convert').onclick = async () => {
  if (busy) return;
  busy = true;
  cancelled = false;
  notify('Loading the local conversion engine. No videos leave your device.');
  const settings = { crf: Number($('#quality').value), resolution: $('#resolution').value, speed: $('#speed').value, audio: $('#audio').value };
  render();
  try {
    const ffmpeg = await getEngine();
    notify('');
    for (const item of items.filter((candidate) => candidate.status === 'ready' || candidate.status === 'error')) {
      if (cancelled) break;
      active = item;
      item.status = 'working';
      item.progress = 0;
      item.phase = 'Reading video';
      item.logs = [];
      render();
      const input = `input-${item.id}.avi`;
      const output = `output-${item.id}.mp4`;
      let failed = false;
      try {
        const prepared = normalizeCameraAvi(new Uint8Array(await item.file.arrayBuffer()));
        item.normalizedStreams = prepared.normalizedStreams;
        await ffmpeg.writeFile(input, prepared.data);
        if (cancelled) break;
        item.phase = 'Converting';
        const code = await ffmpeg.exec(conversionArgs(input, output, settings));
        if (code !== 0) throw new Error(item.logs.slice(-4).join(' ').slice(0, 400) || 'The video codec may be unsupported, or the file may be damaged.');
        const data = await ffmpeg.readFile(output);
        if (cancelled) break;
        if (!data.byteLength) throw new Error('The converter returned an empty video.');
        item.url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
        item.size = data.byteLength;
        item.status = 'done';
        item.progress = 100;
      } catch (error) {
        if (cancelled) { item.status = 'ready'; break; }
        failed = true;
        item.status = 'error';
        item.error = `Conversion failed: ${error.message || String(error)}`;
      } finally {
        if (!cancelled) {
          // A terminated engine releases its entire filesystem instead.
          for (const path of [input, output]) {
            try { await ffmpeg.deleteFile(path); }
            catch (error) {
              if (!failed) console.warn(`Could not release temporary file ${path}`, error);
            }
          }
        }
      }
      active = null;
      render();
    }
    if (!cancelled) {
      const failures = items.filter((item) => item.status === 'error').length;
      notify(failures ? `${failures} video(s) could not be converted. Review the error, then retry or remove them.` : 'All set. Your MP4s are ready to download.', failures > 0);
    }
  } catch (error) {
    if (!cancelled) {
      notify(`Could not start conversion: ${error.message || String(error)}. Try reloading this page.`, true);
      engine?.terminate();
      engine = null;
    }
  } finally {
    if (active?.status === 'working') active.status = 'ready';
    active = null;
    busy = false;
    render();
  }
};

$('#cancel').onclick = () => {
  cancelled = true;
  engine?.terminate();
  engine = null;
  notify('Conversion stopped. Completed downloads are still available; remaining videos can be restarted.');
};

$('#download-all').onclick = async () => {
  archiveBusy = true;
  render();
  notify('Preparing your ZIP locally. This needs extra memory; individual downloads are also available.');
  try {
    const { zip } = await import('fflate');
    const files = Object.create(null);
    for (const item of items.filter((candidate) => candidate.status === 'done')) {
      const safePath = outputName(item.file).split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
      let name = safePath;
      let suffix = 2;
      while (Object.hasOwn(files, name)) name = safePath.replace(/\.mp4$/i, ` (${suffix++}).mp4`);
      files[name] = new Uint8Array(await (await fetch(item.url)).arrayBuffer());
    }
    const data = await new Promise((resolve, reject) => zip(files, { level: 0 }, (error, result) => error ? reject(error) : resolve(result)));
    const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'frame-videos.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    notify('ZIP prepared. Check your browser downloads.');
  } catch (error) {
    notify(`Could not create ZIP: ${error.message || String(error)}. Download videos individually instead.`, true);
  } finally {
    archiveBusy = false;
    render();
  }
};

window.addEventListener('beforeunload', (event) => {
  if (busy || archiveBusy || items.some((item) => item.status === 'done')) {
    event.preventDefault();
    event.returnValue = '';
  }
});
render();
