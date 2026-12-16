import { MAX_FILE_BYTES, MAX_PREVIEW_BYTES, annotatedOutputName, conversionArgs, dateFromTimestamp, formatBytes, formatCaptureDate, previewArgs } from './conversion.js';
import { normalizeCameraAvi, aviCaptureDate } from './avi.js';
import { readDroppedFiles } from './drop.js';
import { locale, t } from './i18n.js';
import { adjacentPreview } from './lightbox.js';
import { totalProgress } from './progress.js';
import { sortVideos } from './sorting.js';
import './style.css';

const basePath = import.meta.env.BASE_URL;
const icons = {
  mark: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m10 8 6 4-6 4Z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z"/><path d="M3 10h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  film: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18M16 3v18M4 8h4m-4 8h4m8-8h4m-4 8h4"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9S4 17 4 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  copyPrevious: '<path d="M14 4H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/><path d="M20 4h-6m0 0 3-3m-3 3 3 3"/><path d="M10 12h6M10 16h4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const deleteKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌫' : t('keyDelete');
const keyName = { Esc: 'Escape', '←': 'ArrowLeft', '→': 'ArrowRight', '⌫': 'Backspace' };

// An icon button with a tooltip that names the action and shows its keyboard shortcut.
function shortcutButton(id, iconName, label, keys, placement = 'above') {
  const caps = keys.map((key) => `<kbd>${key}</kbd>`).join('');
  const shortcuts = keys.map((key) => keyName[key] || (key === t('keyDelete') ? 'Delete' : key)).join(' ');
  return `<button id="${id}" class="icon-button has-tooltip" aria-label="${label}" aria-keyshortcuts="${shortcuts}">${icon(iconName)}<span class="tooltip tooltip-${placement}" aria-hidden="true">${label}${caps}</span></button>`;
}

document.querySelector('#app').innerHTML = `
  <header class="topbar"><a class="brand" href="${basePath}" aria-label="Frame home">${icon('mark')}frame<span class="brand-dot">.</span></a><div class="topbar-tools"><nav class="language-switch" aria-label="${t('language')}"><a href="${basePath}" lang="en" ${locale === 'en' ? 'aria-current="page"' : ''}>EN</a><a href="${basePath}es/" lang="es" ${locale === 'es' ? 'aria-current="page"' : ''}>ES</a><a href="${basePath}pt/" lang="pt" ${locale === 'pt' ? 'aria-current="page"' : ''}>PT</a></nav><span class="local-badge"><span></span> ${t('runningDevice')}</span></div></header>
  <main>
    <div class="intro"><span class="eyebrow">${t('eyebrow')}</span><h1>${t('headline')}</h1><p>${t('intro')}</p></div>
    <div class="workspace">
      <section class="queue-panel" aria-labelledby="queue-title">
        <div class="panel-heading"><div><h2 id="queue-title">${t('queueTitle')} <span id="file-count" class="count">0</span></h2></div></div>
        <input id="folder-input" type="file" webkitdirectory multiple hidden />
        <input id="file-input" type="file" accept=".avi" multiple hidden />
        <div id="drop-zone" class="drop-zone">
          <div class="folder-art">${icon('folder')}</div>
          <h3>${t('dropTitle')}</h3>
          <p>${t('dropDescription')}</p>
          <button id="choose-folder" class="button dark">${icon('folder')} ${t('chooseFolder')}</button>
          <span class="drop-note">${t('dropNote')}</span>
        </div>
        <div class="queue-bar">
          <div id="queue-footer" class="queue-footer" hidden><span id="queue-summary"></span><button id="clear" class="text-button">${t('clearList')}</button></div>
          <div class="queue-toolbar">
            <label for="sort-order">${t('sortBy')}</label>
            <select id="sort-order">
              <option value="name">${t('sortName')}</option>
              <option value="date-newest">${t('sortNewest')}</option>
              <option value="date-oldest">${t('sortOldest')}</option>
            </select>
          </div>
          <button id="add-files" class="button subtle small">${icon('plus')} ${t('addFiles')}</button>
        </div>
        <div id="overall-progress" class="overall-progress" hidden>
          <div class="overall-progress-heading"><span id="overall-progress-label">${t('overallProgress')}</span><strong id="overall-progress-value">0%</strong></div>
          <progress id="overall-progress-bar" max="100" value="0" aria-label="${t('overallProgress')}"></progress>
        </div>
        <div id="queue" class="queue" aria-label="${t('queueLabel')}"></div>
        <div id="notice" class="notice" role="status" aria-live="polite" hidden></div>
        <div class="bottom-note">${icon('shield')}<p><strong>${t('privateTitle')}</strong><br>${t('privateDescription')}</p></div>
      </section>
      <aside class="settings-panel" aria-labelledby="settings-title">
        <div class="settings-heading"><h2 id="settings-title">${t('settingsTitle')}</h2></div>
        <label class="field-label" for="quality">${t('videoQuality')} <output id="quality-value" for="quality">${t('qualityBalanced')}</output></label>
        <input id="quality" type="range" min="18" max="30" value="23" step="1" />
        <div class="range-labels"><span>${t('higherQuality')}</span><span>${t('smallerFile')}</span></div>
        <p id="quality-hint" class="field-hint">${t('qualityHintBalanced', { value: 23 })}</p>
        <label class="field-label" for="resolution">${t('resolution')}</label>
        <select id="resolution"><option value="original">${t('resolutionOriginal')}</option><option value="1080">${t('resolution1080')}</option><option value="720">${t('resolution720')}</option><option value="480">${t('resolution480')}</option></select>
        <label class="field-label" for="speed">${t('speed')}</label>
        <select id="speed"><option value="ultrafast">${t('speedFast')}</option><option value="veryfast" selected>${t('speedBalanced')}</option><option value="medium">${t('speedSlow')}</option></select>
        <label class="field-label" for="audio">${t('audio')}</label>
        <select id="audio"><option value="192k">${t('audioHigh')}</option><option value="128k" selected>${t('audioStandard')}</option><option value="remove">${t('audioRemove')}</option></select>
        <div class="output-format"><span>${t('outputFormat')}</span><strong>MP4 <small>H.264 + AAC*</small></strong><p>${t('outputNote')}</p></div>
        <button id="convert" class="button primary" disabled>${t('convert')} ${icon('arrow')}</button>
        <button id="cancel" class="button subtle" hidden>${t('stop')}</button>
        <button id="download-all" class="button subtle" hidden>${icon('download')} ${t('downloadZip')}</button>
        <p class="settings-note">${t('settingsNote')}</p>
      </aside>
    </div>
    <details class="help"><summary>${t('helpTitle')}</summary><ul>${[1, 2, 3, 4, 5].map((n) => `<li>${t(`help${n}`)}</li>`).join('')}</ul></details>
    <footer><span>${t('footerSlogan')}</span><span>${t('footerPrivacy')}</span></footer>
    <div id="mobile-bar" class="mobile-bar" hidden>
      <span id="mobile-bar-status" class="mobile-bar-status" aria-live="polite"></span>
      <button id="mobile-bar-action" class="button primary small"></button>
    </div>
    <dialog id="preview-dialog" class="preview-dialog" tabindex="-1" aria-labelledby="preview-dialog-title">
      <div class="preview-dialog-heading"><h2 id="preview-dialog-title"></h2>
        ${shortcutButton('preview-dialog-close', 'close', t('previewDialogClose'), ['Esc'], 'below')}
      </div>
      <video id="preview-dialog-video" controls playsinline></video>
      <p id="preview-dialog-status" class="preview-dialog-status" role="status" hidden></p>
      <div class="preview-dialog-footer">
        <div class="preview-annotation">
          <label class="field-label" for="preview-annotation">${t('annotationLabel')}</label>
          <div class="preview-annotation-row">
            <input id="preview-annotation" type="text" autocomplete="off" placeholder="${t('annotationPlaceholder')}" />
            <div class="preview-dialog-actions">
              ${shortcutButton('preview-copy-previous', 'copyPrevious', t('copyPreviousAnnotation'), ['V'])}
              ${shortcutButton('preview-copy-annotation', 'copy', t('copyAnnotation'), ['M'])}
              ${shortcutButton('preview-remove', 'trash', t('previewRemove'), [deleteKey])}
              ${shortcutButton('preview-previous', 'left', t('previewPrevious'), ['←'])}
              ${shortcutButton('preview-next', 'right', t('previewNext'), ['→'])}
            </div>
          </div>
          <p id="preview-output-name" class="field-hint"></p>
        </div>
      </div>
    </dialog>
    <dialog id="copy-dialog" class="confirm-dialog" aria-labelledby="copy-dialog-title">
      <h2 id="copy-dialog-title">${t('copyAnnotationTitle')}</h2>
      <p id="copy-dialog-message"></p>
      <div class="confirm-dialog-actions">
        <button id="copy-dialog-cancel" class="button subtle small">${t('cancel')}</button>
        <button id="copy-dialog-confirm" class="button dark small">${t('copyAnnotationConfirm')}</button>
      </div>
    </dialog>
  </main>`;

const $ = (selector) => document.querySelector(selector);
let items = [];
let nextId = 0;
let engine = null;
let active = null;
let previewActive = null;
let previewQueue = [];
let dialogItemId = null;
let dialogAutoplay = false;
let busy = false;
let previewBusy = false;
let previewIdle = Promise.resolve();
let folderBusy = false;
let cancelled = false;
let archiveBusy = false;
const previewObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    previewObserver.unobserve(entry.target);
    const item = items.find((candidate) => candidate.id === Number(entry.target.dataset.previewId));
    if (item) requestPreview(item, true);
  }
}, { rootMargin: '160px 0px' });
const thumbnailObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting && !$('#preview-dialog').open && !busy && !previewBusy) {
      entry.target.play().catch((error) => console.warn('Could not autoplay video preview', error));
    }
    else entry.target.pause();
  }
}, { threshold: 0.25 });

if (typeof IntersectionObserver !== 'undefined') {
  new IntersectionObserver((entries) => {
    settingsActionsVisible = entries.some((entry) => entry.isIntersecting);
    $('#mobile-bar').hidden = items.length === 0 || settingsActionsVisible;
  }).observe($('#convert'));
}
$('#mobile-bar-action').onclick = () => mobileBarAction && $(mobileBarAction).click();

function notify(message, error = false) {
  $('#notice').hidden = !message;
  $('#notice').textContent = message;
  $('#notice').classList.toggle('error', error);
}

// On phones the settings panel sits below the whole list, so a bar pinned to the
// bottom keeps the next step in reach. It hides while the panel's own buttons are
// on screen, so there is never a second button for the same action in view.
let settingsActionsVisible = false;
let mobileBarAction = null;
function updateMobileBar(progress, totalSize) {
  const pending = items.some((item) => item.status === 'ready' || item.status === 'error');
  const done = items.some((item) => item.status === 'done');
  const button = $('#mobile-bar-action');
  if (busy) {
    mobileBarAction = '#cancel';
    $('#mobile-bar-status').textContent = `${$('#overall-progress-label').textContent} · ${progress}%`;
    button.textContent = t('stop');
    button.disabled = false;
  } else if (pending || !done) {
    mobileBarAction = '#convert';
    $('#mobile-bar-status').textContent = t(items.length === 1 ? 'queueSummarySingle' : 'queueSummary', { count: items.length, size: totalSize });
    button.textContent = t('convert');
    button.disabled = $('#convert').disabled;
  } else {
    mobileBarAction = '#download-all';
    $('#mobile-bar-status').textContent = t('allReady');
    button.textContent = t('downloadZip');
    button.disabled = $('#download-all').disabled;
  }
  $('#mobile-bar').hidden = items.length === 0 || settingsActionsVisible;
}

function render() {
  previewObserver?.disconnect();
  thumbnailObserver?.disconnect();
  const existingAnnotations = new Map(Array.from($('#queue').querySelectorAll('input[data-annotation-id]'), (input) => [
    Number(input.dataset.annotationId),
    input,
  ]));
  const existingPreviews = new Map(Array.from($('#queue').querySelectorAll('video[data-item-id]'), (video) => [
    Number(video.dataset.itemId),
    video,
  ]));
  $('#file-count').textContent = items.length;
  $('#drop-zone').classList.toggle('compact', items.length > 0);
  $('#overall-progress').hidden = !busy;
  const progress = totalProgress(items);
  const displayItems = sortVideos(items, $('#sort-order').value, locale);
  const activePosition = active ? displayItems.indexOf(active) + 1 : 0;
  $('#overall-progress-label').textContent = activePosition
    ? t('videoPosition', { current: activePosition, total: items.length })
    : t('overallProgress');
  $('#overall-progress-value').textContent = `${progress}%`;
  $('#overall-progress-bar').value = progress;
  $('#overall-progress-bar').setAttribute('aria-valuetext', `${progress}%`);
  $('#queue-footer').hidden = items.length === 0;
  const totalSize = formatBytes(items.reduce((sum, item) => sum + item.file.size, 0));
  $('#queue-summary').textContent = t(items.length === 1 ? 'queueSummarySingle' : 'queueSummary', { count: items.length, size: totalSize });
  $('#convert').disabled = busy || folderBusy || archiveBusy || !items.some((item) => item.status === 'ready' || item.status === 'error');
  $('#convert').innerHTML = `${busy ? t('converting') : t('convert')} ${busy ? '' : icon('arrow')}`;
  $('#cancel').hidden = !busy;
  $('#download-all').hidden = !items.some((item) => item.status === 'done');
  $('#download-all').disabled = busy || folderBusy || archiveBusy;
  updateMobileBar(progress, totalSize);
  for (const selector of ['#clear', '#add-files', '#choose-folder', '#sort-order', '#quality', '#resolution', '#speed', '#audio']) {
    $(selector).disabled = busy || folderBusy || archiveBusy;
  }
  $('#queue').replaceChildren(...displayItems.map((item) => {
    const row = document.createElement('article');
    row.className = 'video-card';
    const title = document.createElement('strong');
    title.className = 'video-card-title';
    title.textContent = item.file.name;
    title.title = item.path || item.file.webkitRelativePath || item.file.name;
    const subtitle = document.createElement('span');
    subtitle.className = `video-card-subtitle ${item.status === 'error' ? 'file-error' : ''}`;
    subtitle.textContent = item.status === 'done'
      ? t('doneSubtitle', { input: formatBytes(item.file.size), output: formatBytes(item.size), normalized: item.normalizedStreams ? t('normalizedCamera') : '' })
      : item.status === 'error' ? item.error
      : item.status === 'working' ? `${item.progress}% · ${item.phase || t('convertingPhase')}`
      : `${formatBytes(item.file.size)} · ${t('readyToConvert')}`;
    const preview = document.createElement('div');
    preview.className = 'video-card-preview';
    if (item.previewUrl) {
      let video = existingPreviews.get(item.id);
      if (!video) {
        video = document.createElement('video');
        video.src = item.previewUrl;
        video.controls = true;
        video.preload = 'none';
        video.playsInline = true;
        video.autoplay = true;
        video.muted = true;
        video.loop = true;
        video.dataset.itemId = item.id;
        video.setAttribute('aria-label', t('previewDialogTitle', { name: item.file.name }));
      }
      const expand = document.createElement('button');
      expand.className = 'preview-expand';
      expand.type = 'button';
      expand.innerHTML = icon('expand');
      expand.setAttribute('aria-label', t('previewExpand', { name: item.file.name }));
      expand.onclick = () => openPreview(item);
      preview.append(video, expand);
    } else {
      preview.dataset.previewId = item.id;
      const previewButton = document.createElement('button');
      previewButton.className = 'preview-create';
      previewButton.type = 'button';
      previewButton.disabled = busy || folderBusy || archiveBusy || item.previewStatus === 'unavailable';
      previewButton.textContent = item.previewStatus === 'loading'
        ? t('previewLoading')
        : item.previewStatus === 'queued' ? t('previewQueued')
        : item.previewStatus === 'unavailable' ? t('previewUnavailable') : t('previewCreate');
      previewButton.onclick = () => requestPreview(item);
      preview.append(previewButton);
    }
    const content = document.createElement('div');
    content.className = 'video-card-info';
    let annotation = existingAnnotations.get(item.id);
    if (!annotation) {
      annotation = document.createElement('input');
      annotation.type = 'text';
      annotation.className = 'video-card-annotation';
      annotation.autocomplete = 'off';
      annotation.dataset.annotationId = item.id;
      annotation.oninput = () => setAnnotation(item, annotation.value);
      annotation.onkeydown = (event) => {
        if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
        // Tab jumps straight to the next video's annotation, skipping the card buttons.
        const inputs = [...$('#queue').querySelectorAll('input[data-annotation-id]')];
        const next = inputs[inputs.indexOf(annotation) + (event.shiftKey ? -1 : 1)];
        if (!next) return;
        event.preventDefault();
        next.focus();
        next.select();
      };
    }
    annotation.placeholder = t('annotationPlaceholder');
    annotation.setAttribute('aria-label', t('annotationFor', { name: item.file.name }));
    if (document.activeElement !== annotation) annotation.value = item.annotation;
    content.append(title, subtitle, annotation);
    if (item.status === 'working') {
      const progress = document.createElement('progress');
      progress.max = 100;
      progress.value = item.progress;
      progress.setAttribute('aria-label', t('progressFor', { name: item.file.name }));
      content.append(progress);
    }
    if (item.previewError && !(item.status === 'error' && item.previewStatus === 'error')) {
      const previewError = document.createElement('span');
      previewError.className = 'preview-error';
      previewError.textContent = item.previewStatus === 'unavailable' ? item.previewError : t('previewFailed', { error: item.previewError });
      content.append(previewError);
    }
    row.append(preview, content);
    if (item.status === 'done') {
      const link = document.createElement('a');
      link.className = 'icon-button download-link';
      link.href = item.url;
      link.dataset.downloadId = item.id;
      link.download = itemOutputName(item).split('/').pop();
      link.setAttribute('aria-label', t('downloadFile', { name: link.download }));
      link.innerHTML = icon('download');
      row.append(link);
    }
    const remove = document.createElement('button');
    remove.className = 'icon-button video-card-remove';
    remove.disabled = !canRemoveItem(item);
    remove.setAttribute('aria-label', t('removeFile', { name: item.file.name }));
    remove.innerHTML = icon('close');
    remove.onclick = () => removeItem(item);
    row.append(remove);
    if (!item.previewUrl && item.previewStatus !== 'error' && item.previewStatus !== 'unavailable') previewObserver?.observe(preview);
    return row;
  }));
  if ($('#preview-dialog').open) syncPreviewDialog();
  else updatePreviewNavigation();
  observeThumbnails();
}

function addFiles(files) {
  if (busy || folderBusy || archiveBusy) return;
  let skipped = 0;
  let oversized = 0;
  for (const dropped of files) {
    const file = dropped.file ?? dropped;
    if (!/\.avi$/i.test(file.name)) { skipped++; continue; }
    if (file.size > MAX_FILE_BYTES) { oversized++; continue; }
    const path = dropped.path || file.webkitRelativePath || file.name;
    const key = `${path}:${file.size}:${file.lastModified}`;
    if (!items.some((item) => item.key === key)) {
      const tooLargeForPreview = file.size > MAX_PREVIEW_BYTES;
      items.push({
        id: ++nextId,
        key,
        file,
        path,
        status: 'ready',
        progress: 0,
        annotation: '',
        captureDate: dateFromTimestamp(file.lastModified || Date.now()),
        captureSource: 'file',
        ...(tooLargeForPreview && {
          previewStatus: 'unavailable',
          previewError: t('previewTooLarge', { limit: formatBytes(MAX_PREVIEW_BYTES) }),
        }),
      });
    }
  }
  const messages = [];
  if (skipped) messages.push(t('skippedNonAvi', { count: skipped }));
  if (oversized) messages.push(t('skippedLarge', { count: oversized }));
  notify(messages.join(' '), oversized > 0);
  render();
  for (const item of items) if (!item.captureChecked) readCaptureDate(item);
}

// Prefer the date the camera wrote inside the AVI; keep the file's date otherwise.
async function readCaptureDate(item) {
  item.captureChecked = true;
  try {
    const header = new Uint8Array(await item.file.slice(0, 512 * 1024).arrayBuffer());
    const date = aviCaptureDate(header);
    if (!date || !items.includes(item)) return;
    item.captureDate = date;
    item.captureSource = 'camera';
    render();
  } catch (error) {
    console.warn(`Could not read capture date of ${item.file.name}`, error);
  }
}

function itemOutputName(item) {
  return annotatedOutputName(item.captureDate, item.annotation, item.path || item.file.webkitRelativePath || item.file.name);
}

function setAnnotation(item, value) {
  item.annotation = value;
  for (const input of document.querySelectorAll(`input[data-annotation-id="${item.id}"]`)) {
    if (input.value !== value) input.value = value;
  }
  for (const link of document.querySelectorAll(`a[data-download-id="${item.id}"]`)) {
    link.download = itemOutputName(item).split('/').pop();
  }
  if (dialogItemId === item.id) {
    const dialogInput = $('#preview-annotation');
    if (dialogInput.value !== value) dialogInput.value = value;
    updateOutputNameHint(item);
  }
}

// Videos that would receive this video's annotation: only the ones still without one.
function annotationTargets(source) {
  if (!source.annotation.trim()) return [];
  return items.filter((item) => item !== source && !item.annotation.trim());
}

// The video right before this one in the queue order, if it has an annotation to reuse.
function previousAnnotationSource(item) {
  const ordered = lightboxItems();
  const previous = ordered[ordered.indexOf(item) - 1];
  return previous?.annotation.trim() ? previous : null;
}

function copyPreviousAnnotation() {
  const item = items.find((candidate) => candidate.id === dialogItemId);
  const previous = item && previousAnnotationSource(item);
  if (!previous) return;
  setAnnotation(item, previous.annotation.trim());
  updatePreviewNavigation();
}

function askToCopyAnnotation() {
  const source = items.find((candidate) => candidate.id === dialogItemId);
  const targets = source ? annotationTargets(source) : [];
  if (!targets.length) return;
  $('#copy-dialog-message').textContent = t(targets.length === 1 ? 'copyAnnotationMessageSingle' : 'copyAnnotationMessage', {
    annotation: source.annotation.trim(),
    count: targets.length,
  });
  $('#copy-dialog').showModal();
  $('#copy-dialog-confirm').focus();
}

function copyAnnotation() {
  const source = items.find((candidate) => candidate.id === dialogItemId);
  if (source) for (const item of annotationTargets(source)) setAnnotation(item, source.annotation.trim());
  $('#copy-dialog').close();
  updatePreviewNavigation();
}

function updateOutputNameHint(item) {
  $('#preview-output-name').textContent = t(item.captureSource === 'camera' ? 'outputNameCamera' : 'outputNameFile', {
    name: itemOutputName(item).split('/').pop(),
  });
}

$('#choose-folder').onclick = () => $('#folder-input').click();
$('#add-files').onclick = () => $('#file-input').click();
$('#sort-order').onchange = render;
for (const selector of ['#folder-input', '#file-input']) {
  $(selector).onchange = (event) => {
    addFiles(event.target.files);
    event.target.value = '';
  };
}
for (const type of ['dragenter', 'dragover']) {
  $('#drop-zone').addEventListener(type, (event) => {
    event.preventDefault();
    if (!busy && !folderBusy && !archiveBusy) $('#drop-zone').classList.add('dragging');
  });
}
$('#drop-zone').addEventListener('dragleave', () => $('#drop-zone').classList.remove('dragging'));
$('#drop-zone').addEventListener('drop', (event) => {
  event.preventDefault();
  $('#drop-zone').classList.remove('dragging');
  if (busy || folderBusy || archiveBusy) return;
  const entries = Array.from(event.dataTransfer.items || [])
    .map((item) => item.webkitGetAsEntry?.() || item.getAsEntry?.())
    .filter(Boolean);
  const fallbackFiles = Array.from(event.dataTransfer.files || []);
  folderBusy = true;
  notify(t('readingFolder'));
  render();
  readDroppedFiles(entries, fallbackFiles)
    .then((files) => {
      folderBusy = false;
      addFiles(files);
    })
    .catch((error) => notify(t('folderReadFailed', { error: error.message || String(error) }), true))
    .finally(() => {
      folderBusy = false;
      render();
      processPreviewQueue();
    });
});
$('#clear').onclick = () => {
  for (const item of items) if (item.url) URL.revokeObjectURL(item.url);
  for (const item of items) if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if ($('#preview-dialog').open) $('#preview-dialog').close();
  items = [];
  previewQueue = [];
  notify('');
  render();
};
$('#quality').oninput = () => {
  const value = Number($('#quality').value);
  const label = value <= 20 ? t('qualityHigh') : value <= 25 ? t('qualityBalanced') : t('qualitySmaller');
  $('#quality-value').textContent = label;
  const hint = value <= 20 ? 'qualityHintHigh' : value <= 25 ? 'qualityHintBalanced' : 'qualityHintSmall';
  $('#quality-hint').textContent = t(hint, { value });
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
    else if (previewActive) previewActive.logs = [...(previewActive.logs || []), message].slice(-8);
  });
  await engine.load({ coreURL, wasmURL });
  return engine;
}

async function runEngineOperation(operation) {
  try {
    return await operation();
  } catch (error) {
    engine?.terminate();
    engine = null;
    throw error;
  }
}

function removeItem(item) {
  if (item.url) URL.revokeObjectURL(item.url);
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (dialogItemId === item.id) $('#preview-dialog').close();
  items = items.filter((candidate) => candidate !== item);
  previewQueue = previewQueue.filter((candidate) => candidate !== item);
  render();
}

function canRemoveItem() {
  return !(busy || folderBusy || archiveBusy);
}

function removePreviewItem() {
  const item = items.find((candidate) => candidate.id === dialogItemId);
  if (!item || !canRemoveItem(item)) return;
  const next = adjacentPreview(lightboxItems(), item.id, 1);
  // Switch to the next video first so removing doesn't close the dialog.
  if (next) openPreview(next, true);
  removeItem(item);
}

function openPreview(item, autoplay = false) {
  const dialog = $('#preview-dialog');
  const video = $('#preview-dialog-video');
  for (const player of $('#queue').querySelectorAll('video')) player.pause();
  thumbnailObserver?.disconnect();
  dialogItemId = item.id;
  dialogAutoplay = autoplay;
  $('#preview-dialog-title').textContent = t('previewDialogTitle', { name: item.file.name });
  $('#preview-annotation').value = item.annotation;
  updateOutputNameHint(item);
  video.pause();
  if (item.previewUrl) {
    video.src = item.previewUrl;
  } else {
    video.removeAttribute('src');
    video.load();
    requestPreview(item, true);
  }
  if (!dialog.open) {
    dialog.showModal();
    // Start with the keyboard on the lightbox itself, not on its first button.
    dialog.focus();
  }
  if (autoplay && item.previewUrl) video.play().catch((error) => console.warn('Could not autoplay preview', error));
  syncPreviewDialog();
}

// Every video in the queue, in display order, whether or not its preview exists yet.
function lightboxItems() {
  return sortVideos(items, $('#sort-order').value, locale);
}

// Keeps the open lightbox in step with its video's preview as it loads.
function syncPreviewDialog() {
  const item = items.find((candidate) => candidate.id === dialogItemId);
  const video = $('#preview-dialog-video');
  const status = $('#preview-dialog-status');
  if (item) updateOutputNameHint(item);
  if (item?.previewUrl && video.getAttribute('src') !== item.previewUrl) {
    video.src = item.previewUrl;
    if (dialogAutoplay) video.play().catch((error) => console.warn('Could not autoplay preview', error));
  }
  const message = !item || item.previewUrl ? ''
    : item.previewStatus === 'loading' ? t('previewLoading')
    : item.previewStatus === 'unavailable' ? item.previewError || t('previewUnavailable')
    : item.previewStatus === 'error' ? t('previewFailed', { error: item.previewError })
    : t('previewQueued');
  status.textContent = message;
  status.hidden = !message;
  video.hidden = Boolean(message);
  updatePreviewNavigation();
}

function updatePreviewNavigation() {
  const enabled = lightboxItems().length > 1;
  $('#preview-previous').disabled = !enabled;
  $('#preview-next').disabled = !enabled;
  const current = items.find((candidate) => candidate.id === dialogItemId);
  $('#preview-remove').disabled = !current || !canRemoveItem(current);
  const previous = current && previousAnnotationSource(current);
  $('#preview-copy-previous').disabled = !previous || previous.annotation.trim() === current.annotation.trim();
  $('#preview-copy-annotation').disabled = !current || !annotationTargets(current).length;
}

function navigatePreview(direction) {
  const next = adjacentPreview(lightboxItems(), dialogItemId, direction);
  if (next) openPreview(next, true);
}

function observeThumbnails() {
  if ($('#preview-dialog').open) return;
  for (const video of $('#queue').querySelectorAll('.video-card-preview video')) {
    thumbnailObserver?.observe(video);
  }
}

$('#preview-dialog-close').onclick = () => $('#preview-dialog').close();
$('#preview-previous').onclick = () => navigatePreview(-1);
$('#preview-next').onclick = () => navigatePreview(1);
$('#preview-remove').onclick = () => removePreviewItem();
$('#preview-annotation').addEventListener('input', (event) => {
  const item = items.find((candidate) => candidate.id === dialogItemId);
  if (item) setAnnotation(item, event.target.value);
  updatePreviewNavigation();
});
$('#preview-copy-previous').onclick = () => copyPreviousAnnotation();
$('#preview-copy-annotation').onclick = () => askToCopyAnnotation();
$('#copy-dialog-cancel').onclick = () => $('#copy-dialog').close();
$('#copy-dialog-confirm').onclick = () => copyAnnotation();
$('#copy-dialog').addEventListener('close', () => $('#preview-dialog').focus());
$('#preview-annotation').addEventListener('keydown', (event) => {
  // Enter or Escape finish typing and hand the keyboard back to the lightbox shortcuts.
  if (event.key === 'Enter') {
    event.preventDefault();
    $('#preview-dialog').focus();
  }
});
$('#preview-dialog').addEventListener('click', (event) => {
  if (event.target === $('#preview-dialog')) $('#preview-dialog').close();
});
// Clicking a lightbox button must not leave it focused: the focus ring stays on
// it and Enter or Space would press it again instead of the shortcuts.
for (const button of document.querySelectorAll('#preview-dialog button')) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
}
// Listen on the whole page, before the video player, so the shortcuts keep
// working wherever the focus is (the video, a button or nowhere at all).
document.addEventListener('keydown', (event) => {
  if (!$('#preview-dialog').open || $('#copy-dialog').open || event.target.matches('input, textarea, select')) return;
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    navigatePreview(-1);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    navigatePreview(1);
  } else if (event.key === 'Backspace' || event.key === 'Delete') {
    event.preventDefault();
    removePreviewItem();  } else if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'v') {
    event.preventDefault();
    copyPreviousAnnotation();
  } else if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'm') {
    event.preventDefault();
    askToCopyAnnotation();
  }
}, true);
$('#preview-dialog').addEventListener('close', () => {
  const video = $('#preview-dialog-video');
  video.pause();
  video.removeAttribute('src');
  video.load();
  dialogItemId = null;
  observeThumbnails();
});

// The video shown in the lightbox jumps ahead of thumbnails waiting for a preview.
function prioritizeDialogPreview() {
  const index = previewQueue.findIndex((candidate) => candidate.id === dialogItemId);
  if (index > 0) previewQueue.unshift(...previewQueue.splice(index, 1));
}

function requestPreview(item, automatic = false) {
  if (item.previewStatus === 'queued') prioritizeDialogPreview();
  if (busy || folderBusy || archiveBusy || item.previewUrl || item.previewStatus === 'queued' || item.previewStatus === 'loading') return;
  if (item.file.size > MAX_PREVIEW_BYTES) {
    item.previewStatus = 'unavailable';
    item.previewError = t('previewTooLarge', { limit: formatBytes(MAX_PREVIEW_BYTES) });
    render();
    return;
  }
  item.previewStatus = 'queued';
  item.previewAutomatic = automatic;
  previewQueue.push(item);
  prioritizeDialogPreview();
  render();
  processPreviewQueue();
}

async function processPreviewQueue() {
  if (previewBusy || busy || folderBusy || archiveBusy) return;
  while (previewQueue.length && !busy && !folderBusy && !archiveBusy) {
    const item = previewQueue.shift();
    if (!items.includes(item) || item.previewUrl || item.previewStatus !== 'queued') continue;
    const automatic = item.previewAutomatic;
    previewBusy = true;
    let finishPreview;
    previewIdle = new Promise((resolve) => { finishPreview = resolve; });
    previewActive = item;
    item.previewStatus = 'loading';
    item.previewError = '';
    item.logs = [];
    if (!automatic) notify(t('previewLoading'));
    render();
    let ffmpeg;
    let input;
    let output;
    try {
      ffmpeg = await getEngine();
      input = `preview-input-${item.id}.avi`;
      output = `preview-output-${item.id}.mp4`;
      const prepared = normalizeCameraAvi(new Uint8Array(await item.file.arrayBuffer()));
      await runEngineOperation(() => ffmpeg.writeFile(input, prepared.data));
      const code = await runEngineOperation(() => ffmpeg.exec(previewArgs(input, output)));
      if (code !== 0) {
        console.warn(`Preview of ${item.file.name} failed`, item.logs.join('\n'));
        throw new Error(t('unsupportedVideo'));
      }
      const data = await runEngineOperation(() => ffmpeg.readFile(output));
      if (!data.byteLength) throw new Error(t('emptyVideo'));
      if (!items.includes(item)) throw new Error('removed');
      item.previewUrl = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
      item.previewStatus = 'ready';
      if (!automatic) notify('');
    } catch (error) {
      item.previewStatus = 'error';
      item.previewError = error.message || String(error);
      if (!automatic && items.includes(item)) notify(t('previewFailed', { error: item.previewError }), true);
      if (engine && !engine.loaded) {
        engine.terminate();
        engine = null;
      }
    } finally {
      if (ffmpeg && engine === ffmpeg) {
        for (const path of [input, output].filter(Boolean)) {
          try { await ffmpeg.deleteFile(path); }
          catch (error) { console.warn(`Could not release preview file ${path}`, error); }
        }
      }
      previewActive = null;
      previewBusy = false;
      finishPreview();
      render();
    }
  }
}

$('#convert').onclick = async () => {
  if (busy) return;
  busy = true;
  cancelled = false;
  notify(t('loadingEngine'));
  const settings = { crf: Number($('#quality').value), resolution: $('#resolution').value, speed: $('#speed').value, audio: $('#audio').value };
  render();
  try {
    // Previews and conversions share one engine: let a preview in progress finish first.
    // Setting busy above already stops the preview queue from starting another one.
    await previewIdle;
    await getEngine();
    notify('');
    const pendingItems = items.filter((candidate) => candidate.status === 'ready' || candidate.status === 'error');
    for (const item of sortVideos(pendingItems, $('#sort-order').value, locale)) {
      if (cancelled) break;
      const ffmpeg = await getEngine();
      active = item;
      item.status = 'working';
      item.progress = 0;
      item.phase = t('readingVideo');
      item.logs = [];
      render();
      const input = `input-${item.id}.avi`;
      const output = `output-${item.id}.mp4`;
      let failed = false;
      try {
        const prepared = normalizeCameraAvi(new Uint8Array(await item.file.arrayBuffer()));
        item.normalizedStreams = prepared.normalizedStreams;
        await runEngineOperation(() => ffmpeg.writeFile(input, prepared.data));
        if (cancelled) break;
        item.phase = t('convertingPhase');
        const code = await runEngineOperation(() => ffmpeg.exec(conversionArgs(input, output, { ...settings, creationTime: item.file.lastModified })));
        if (code !== 0) {
          console.warn(`Conversion of ${item.file.name} failed`, item.logs.join('\n'));
          throw new Error(t('unsupportedVideo'));
        }
        const data = await runEngineOperation(() => ffmpeg.readFile(output));
        if (cancelled) break;
        if (!data.byteLength) throw new Error(t('emptyVideo'));
        item.url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
        item.size = data.byteLength;
        item.status = 'done';
        item.progress = 100;
      } catch (error) {
        if (cancelled) { item.status = 'ready'; break; }
        failed = true;
        item.status = 'error';
        item.error = error.message || String(error);
      } finally {
        if (!cancelled && engine === ffmpeg) {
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
      notify(failures ? t(failures === 1 ? 'batchFailedSingle' : 'batchFailed', { count: failures }) : t('allReady'), failures > 0);
    }
  } catch (error) {
    if (!cancelled) {
      notify(t('startFailed', { error: error.message || String(error) }), true);
      engine?.terminate();
      engine = null;
    }
  } finally {
    if (active?.status === 'working') active.status = 'ready';
    active = null;
    busy = false;
    render();
    processPreviewQueue();
  }
};

$('#cancel').onclick = () => {
  cancelled = true;
  engine?.terminate();
  engine = null;
  notify(t('stopped'));
};

$('#download-all').onclick = async () => {
  if (busy || folderBusy || archiveBusy) return;
  archiveBusy = true;
  render();
  notify(t('preparingZip'));
  try {
    const { zip } = await import('fflate');
    const files = Object.create(null);
    for (const item of items.filter((candidate) => candidate.status === 'done')) {
      const safePath = itemOutputName(item).split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
      let name = safePath;
      let suffix = 2;
      while (Object.hasOwn(files, name)) name = safePath.replace(/\.mp4$/i, ` (${suffix++}).mp4`);
      // Extracted files keep the original video's date.
      files[name] = [new Uint8Array(await (await fetch(item.url)).arrayBuffer()), { mtime: new Date(item.file.lastModified || Date.now()) }];
    }
    const data = await new Promise((resolve, reject) => zip(files, { level: 0 }, (error, result) => error ? reject(error) : resolve(result)));
    const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'frame-videos.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    notify(t('zipReady'));
  } catch (error) {
    notify(t('zipFailed', { error: error.message || String(error) }), true);
  } finally {
    archiveBusy = false;
    render();
    processPreviewQueue();
  }
};

window.addEventListener('beforeunload', (event) => {
  if (busy || previewBusy || folderBusy || archiveBusy || items.some((item) => item.status === 'done')) {
    event.preventDefault();
    event.returnValue = '';
  }
});
render();
