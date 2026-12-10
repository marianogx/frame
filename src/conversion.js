export const MAX_FILE_BYTES = 500 * 1024 * 1024;

export function outputName(file) {
  const path = file.webkitRelativePath || file.name;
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
  return [...args, '-movflags', '+faststart', '-y', output];
}

export function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
