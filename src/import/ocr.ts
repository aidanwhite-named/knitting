/**
 * On-device OCR for pattern photos (tesseract.js). The engine is loaded only when the user
 * picks an image; its worker and wasm core are served from ./ocr/ (copied at build time) and
 * language data comes from the tesseract.js CDN once, then from tesseract's IndexedDB cache.
 * Images never leave the device.
 */
export type OcrLang = 'eng' | 'kor' | 'jpn';
export interface OcrProgress { status: string; progress: number }
export type OcrFn = (images: Blob[], langs: OcrLang[], onProgress: (p: OcrProgress) => void) => Promise<string>;

/** Workers cannot start from file:// pages, so photo reading needs http(s). */
export function ocrAvailable(loc: Pick<Location, 'protocol'> = location): boolean {
  return loc.protocol === 'http:' || loc.protocol === 'https:';
}

const MAX_SIDE = 2000;

/**
 * Cleans raw OCR text: tesseract spaces out Korean/Japanese syllables ("매 직 링 에") and
 * pads brackets ("( 짧 1"). Joins those back so the converter sees normal words.
 */
export function tidyOcrText(text: string): string {
  const cjk = '[가-힣ぁ-んァ-ン一-龥々]';
  return text
    .replace(new RegExp(`(?<=${cjk}) +(?=${cjk})`, 'g'), '')
    .replace(/([(\[]) +/g, '$1')
    .replace(/ +([)\]])/g, '$1')
    .replace(/(\d) +(?=단|段|코|目|번|회)/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

/** Shrinks big photos on the device; small ones pass through unchanged. */
export async function downscale(blob: Blob, maxSide = MAX_SIDE): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return blob;
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  if (scale === 1) { bmp.close?.(); return blob; }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? blob), 'image/png'));
}

const STATUS_KO: Record<string, string> = {
  'loading tesseract core': '글자 인식 엔진 불러오는 중',
  'initializing tesseract': '엔진 준비 중',
  'loading language traineddata': '언어 데이터 받는 중',
  'loading language traineddata (from cache)': '언어 데이터 불러오는 중',
  'initializing api': '엔진 준비 중',
  'recognizing text': '글자 읽는 중',
};

export const recognizeImages: OcrFn = async (images, langs, onProgress) => {
  const { createWorker } = await import('tesseract.js');
  const base = new URL('./ocr/', location.href).href;
  let page = 0;
  const worker = await createWorker(langs, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    logger: (m) => {
      const label = STATUS_KO[m.status] ?? m.status;
      const prefix = images.length > 1 && m.status === 'recognizing text' ? `${page + 1}/${images.length}장 ` : '';
      onProgress({ status: prefix + label, progress: m.progress });
    },
  });
  try {
    const texts: string[] = [];
    for (; page < images.length; page++) {
      const { data } = await worker.recognize(await downscale(images[page]));
      texts.push(tidyOcrText(data.text).trim());
    }
    return texts.join('\n\n');
  } finally {
    await worker.terminate();
  }
};
