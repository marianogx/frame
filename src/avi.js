// Some cameras label auxiliary H.264/MJPEG video streams "vsds", which
// FFmpeg's AVI demuxer otherwise interprets as malformed audio.
export function normalizeCameraAvi(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const fourCC = (offset) => String.fromCharCode(...data.subarray(offset, offset + 4));
  const unchanged = { data, normalizedStreams: 0 };
  if (data.length < 12 || fourCC(0) !== 'RIFF' || fourCC(8) !== 'AVI ') return unchanged;

  const riffEnd = view.getUint32(4, true) + 8;
  if (riffEnd > data.length || riffEnd < 12) return unchanged;
  function chunks(start, end) {
    const result = [];
    for (let offset = start; offset < end;) {
      if (offset + 8 > end) return null;
      const size = view.getUint32(offset + 4, true);
      const next = offset + 8 + size + (size % 2);
      if (next > end) return null;
      result.push({ type: fourCC(offset), start: offset + 8, size });
      offset = next;
    }
    return result;
  }

  const top = chunks(12, riffEnd);
  if (!top) return unchanged;
  const header = top.find((chunk) => chunk.type === 'LIST' && chunk.size >= 4 && fourCC(chunk.start) === 'hdrl');
  if (!header) return unchanged;
  const lists = chunks(header.start + 4, header.start + header.size);
  if (!lists) return unchanged;
  const repairs = [];
  for (const list of lists) {
    if (list.type !== 'LIST' || list.size < 4 || fourCC(list.start) !== 'strl') continue;
    const fields = chunks(list.start + 4, list.start + list.size);
    if (!fields) return unchanged;
    const stream = fields.find((chunk) => chunk.type === 'strh' && chunk.size >= 56);
    const format = fields.find((chunk) => chunk.type === 'strf' && chunk.size >= 40);
    if (!stream || !format || fourCC(stream.start) !== 'vsds') continue;
    const codec = fourCC(stream.start + 4);
    // Restrict repair to bitmap video formats verified for this camera layout.
    if (!['H264', 'MJPG'].includes(codec) || fourCC(format.start + 16) !== codec) continue;
    if (view.getUint32(format.start, true) < 40) continue;
    repairs.push(stream.start);
  }
  for (const offset of repairs) data.set([0x76, 0x69, 0x64, 0x73], offset);
  return { data, normalizedStreams: repairs.length };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Reads the capture date a camera stored in the AVI header: the IDIT chunk
// ("Mon Dec 12 14:30:05 2026") or an INFO ICRD tag. Works on just the first
// bytes of the file. Returns { year, month, day, hour, minute, second } in the
// camera's own clock, or null.
export function aviCaptureDate(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const fourCC = (offset) => String.fromCharCode(...data.subarray(offset, offset + 4));
  if (data.length < 12 || fourCC(0) !== 'RIFF' || fourCC(8) !== 'AVI ') return null;
  const found = [];
  function scan(start, end, depth) {
    for (let offset = start; offset + 8 <= Math.min(end, data.length);) {
      const type = fourCC(offset);
      const size = view.getUint32(offset + 4, true);
      const body = offset + 8;
      if (type === 'LIST' && body + 4 <= data.length) {
        const list = fourCC(body);
        if (list === 'movi') return;
        if (depth < 3 && ['hdrl', 'INFO'].includes(list)) scan(body + 4, body + size, depth + 1);
      } else if (['IDIT', 'ICRD', 'IDTT'].includes(type) && body + size <= data.length) {
        found.push(new TextDecoder('latin1').decode(data.subarray(body, body + size)));
      }
      offset = body + size + (size % 2);
    }
  }
  scan(12, view.getUint32(4, true) + 8, 0);
  for (const text of found) {
    const date = parseCaptureDate(text);
    if (date) return date;
  }
  return null;
}

export function parseCaptureDate(text) {
  const value = text.replace(/\0/g, '').trim();
  let match = value.match(/^(?:[a-z]{3}\s+)?([a-z]{3})\s+(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})\s+(\d{4})/i);
  let date = match && {
    year: Number(match[6]), month: MONTHS.indexOf(match[1].toLowerCase()) + 1, day: Number(match[2]),
    hour: Number(match[3]), minute: Number(match[4]), second: Number(match[5]),
  };
  if (!date) {
    match = value.match(/^(\d{4})[-:/.](\d{1,2})[-:/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!match || match[4] === undefined) return null;
    date = {
      year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
      hour: Number(match[4]), minute: Number(match[5]), second: Number(match[6] || 0),
    };
  }
  const valid = date.year >= 1990 && date.year <= 2100 && date.month >= 1 && date.month <= 12
    && date.day >= 1 && date.day <= 31 && date.hour <= 23 && date.minute <= 59 && date.second <= 59;
  return valid ? date : null;
}
