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
