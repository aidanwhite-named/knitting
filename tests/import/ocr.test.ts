import { ocrAvailable, tidyOcrText } from '../../src/import/ocr';
import { convertPattern } from '../../src/text/convert';

test('ocrAvailable only over http(s)', () => {
  expect(ocrAvailable({ protocol: 'file:' })).toBe(false);
  expect(ocrAvailable({ protocol: 'https:' })).toBe(true);
  expect(ocrAvailable({ protocol: 'http:' })).toBe(true);
});

test('tidyOcrText joins spaced-out Korean and padded brackets', () => {
  const raw = '1 단 : 매 직 링 에 짧 은 뜨기 6 코 (6)\n2 단 : 늘 려 뜨 기 6 번 (12)\n\n\n3 단 : ( 짧 1, 늘 1) x 6 (18)\nRnd 4: sc around (18)';
  expect(tidyOcrText(raw)).toBe('1단 : 매직링에짧은뜨기 6코 (6)\n2단 : 늘려뜨기 6번 (12)\n\n3단 : (짧 1, 늘 1) x 6 (18)\nRnd 4: sc around (18)');
  expect(convertPattern(tidyOcrText(raw)).warnCount).toBe(0);
});
