export const MAX_FILE_BYTES = 500 * 1024 * 1024;
export const MAX_PREVIEW_BYTES = 100 * 1024 * 1024;

export function outputName(file, relativePath) {
  const path = relativePath || file.webkitRelativePath || file.name;
  return path.replace(/\.avi$/i, '.mp4');
}

export function conversionArgs(input, output, settings) {
  const args = ['-i', input, '-map', '0:v:0', '-map', '0:a:0?'];
  if (settings.resolution !== 'original') {
    // Fit within the chosen height without upscaling, preserving even dimensions.
    args.push('-vf', `scale=w=-2:h='trunc(min(${settings.resolution},ih)/2)*2'`);
  } else {
    args.push('-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2');
  }
  args.push(
    '-c:v', 'libx264', '-crf', String(settings.crf),
    '-preset', settings.speed, '-pix_fmt', 'yuv420p',
  );
  if (settings.audio === 'remove') args.push('-an');
  else args.push('-c:a', 'aac', '-b:a', settings.audio);
  // Photo apps read this to date the video like the original recording.
  if (settings.creationTime) args.push('-metadata', `creation_time=${new Date(settings.creationTime).toISOString()}`);
  return [...args, '-movflags', '+faststart', '-y', output];
}

export function previewArgs(input, output) {
  return [
    '-i', input,
    '-t', '8',
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-vf', "scale=w='min(480,iw)':h='min(270,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    '-c:v', 'libx264',
    '-crf', '38',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '64k',
    '-movflags', '+faststart',
    '-y', output,
  ];
}

export function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

const pad = (value) => String(value).padStart(2, '0');

export function dateFromTimestamp(timestamp) {
  const date = new Date(timestamp);
  return {
    year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(),
    hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds(),
  };
}

export function formatCaptureDate(date) {
  return `${date.year}-${pad(date.month)}-${pad(date.day)} ${pad(date.hour)}.${pad(date.minute)}.${pad(date.second)}`;
}

// Characters that are not allowed in file names on Windows, macOS or Linux.
export function cleanAnnotation(text) {
  return (text || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/[. ]+$/, '').slice(0, 100).trim();
}

// "2026-12-12 14.30.05 zorro.mp4", inside the same folders as the original video.
export function annotatedOutputName(date, annotation, relativePath) {
  const folders = relativePath.split('/').slice(0, -1);
  const label = cleanAnnotation(annotation);
  return [...folders, `${formatCaptureDate(date)}${label ? ` ${label}` : ''}.mp4`].join('/');
}
