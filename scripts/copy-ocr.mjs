// Copies the OCR engine (tesseract.js worker + LSTM-only cores) into public/ocr/ so the app
// hosts it itself and the service worker can keep it for offline use. Language data is
// still fetched from the tesseract.js CDN on first use and cached by tesseract (IndexedDB).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ocr');
mkdirSync(out, { recursive: true });
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
];
for (const [from, to] of files) copyFileSync(join(root, 'node_modules', from), join(out, to));
console.log(`copied ${files.length} OCR files to public/ocr/`);
