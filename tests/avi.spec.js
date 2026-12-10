import { test, expect } from '@playwright/test';
import { normalizeCameraAvi } from '../src/avi.js';

function chunk(type, payload) {
  const header = Buffer.alloc(8);
  header.write(type);
  header.writeUInt32LE(payload.length, 4);
  return Buffer.concat([header, payload, Buffer.alloc(payload.length % 2)]);
}

function stream(type, codec) {
  const header = Buffer.alloc(56);
  header.write(type);
  header.write(codec, 4);
  const format = Buffer.alloc(40);
  format.writeUInt32LE(40);
  format.write(codec, 16);
  return chunk('LIST', Buffer.concat([Buffer.from('strl'), chunk('strh', header), chunk('strf', format)]));
}

function fixture() {
  const headers = chunk('LIST', Buffer.concat([
    Buffer.from('hdrl'), stream('vids', 'H264'), stream('auds', 'PCM '),
    stream('vsds', 'H264'), stream('vsds', 'MJPG'), stream('vsds', 'XXXX'),
  ]));
  const media = chunk('LIST', Buffer.concat([Buffer.from('movi'), chunk('00dc', Buffer.from('vsdsH264'))]));
  return chunk('RIFF', Buffer.concat([Buffer.from('AVI '), headers, media]));
}

test('normalizes only supported private stream headers, not codecs or media bytes', () => {
  const data = fixture();
  const before = Buffer.from(data);
  const result = normalizeCameraAvi(data);
  expect(result.normalizedStreams).toBe(2);
  const changes = [...data.keys()].filter((index) => data[index] !== before[index]);
  expect(changes).toHaveLength(2);
  for (const offset of changes) {
    expect(before[offset]).toBe('s'.charCodeAt(0));
    expect(data[offset]).toBe('i'.charCodeAt(0));
    expect(data.toString('ascii', offset - 1, offset + 3)).toBe('vids');
  }
  expect(data.subarray(-8).toString()).toBe('vsdsH264');
  expect(normalizeCameraAvi(data).normalizedStreams).toBe(0);
});

test('does not modify malformed, truncated, non-AVI, or mismatched bitmap headers', () => {
  const mismatched = fixture();
  for (let offset = 0; offset < mismatched.length - 4; offset++) {
    if (mismatched.toString('ascii', offset, offset + 4) === 'strf') mismatched.write('XXXX', offset + 24);
  }
  const badSize = fixture();
  badSize.writeUInt32LE(0xffffffff, 16);
  for (const bytes of [Buffer.from('not an avi'), fixture().subarray(0, 100), badSize, mismatched]) {
    const before = Buffer.from(bytes);
    expect(normalizeCameraAvi(bytes).normalizedStreams).toBe(0);
    expect(bytes).toEqual(before);
  }
});
