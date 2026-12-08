import { ocrAvailable } from '../../src/import/ocr';

test('ocrAvailable only over http(s)', () => {
  expect(ocrAvailable({ protocol: 'file:' })).toBe(false);
  expect(ocrAvailable({ protocol: 'https:' })).toBe(true);
  expect(ocrAvailable({ protocol: 'http:' })).toBe(true);
});
