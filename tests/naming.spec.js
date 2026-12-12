import { test, expect } from '@playwright/test';
import { aviCaptureDate, parseCaptureDate } from '../src/avi.js';
import { annotatedOutputName, cleanAnnotation } from '../src/conversion.js';

function chunk(type, payload) {
  const header = Buffer.alloc(8);
  header.write(type);
  header.writeUInt32LE(payload.length, 4);
  return Buffer.concat([header, payload, Buffer.alloc(payload.length % 2)]);
}

const date = { year: 2026, month: 3, day: 7, hour: 5, minute: 4, second: 9 };

test('reads the camera capture date from IDIT or INFO tags', () => {
  const avi = (inner) => new Uint8Array(chunk('RIFF', Buffer.concat([Buffer.from('AVI '), inner,
    chunk('LIST', Buffer.concat([Buffer.from('movi'), chunk('IDIT', Buffer.from('Mon Jan 01 00:00:00 2000\n\0'))]))])));
  const idit = avi(chunk('LIST', Buffer.concat([Buffer.from('hdrl'), chunk('IDIT', Buffer.from('SAT MAR 07 05:04:09 2026\n\0'))])));
  expect(aviCaptureDate(idit)).toEqual(date);
  const info = avi(chunk('LIST', Buffer.concat([Buffer.from('INFO'), chunk('ICRD', Buffer.from('2026:03:07 05:04:09\0'))])));
  expect(aviCaptureDate(info)).toEqual(date);
  expect(aviCaptureDate(avi(Buffer.alloc(0)))).toBeNull();
  expect(aviCaptureDate(new Uint8Array(4))).toBeNull();
  expect(parseCaptureDate('2026-03-07')).toBeNull();
  expect(parseCaptureDate('2026-13-07 05:04:09')).toBeNull();
});

test('names downloads with capture date, time and annotation', () => {
  expect(annotatedOutputName(date, '  zorro ', 'IMAG0042.AVI')).toBe('2026-03-07 05.04.09 zorro.mp4');
  expect(annotatedOutputName(date, '', 'trip/IMAG0042.AVI')).toBe('trip/2026-03-07 05.04.09.mp4');
  expect(cleanAnnotation('zorro / gato: "dos"?.')).toBe('zorro gato dos');
});
