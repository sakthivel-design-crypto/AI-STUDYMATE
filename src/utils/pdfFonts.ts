import type { jsPDF } from 'jspdf';

/**
 * Noto Sans Tamil for PDF export.
 *
 * Why two mechanisms?
 * - Visual rendering: jsPDF has no complex-text shaping (no HarfBuzz), so
 *   Tamil vowel signs / pulli land in the wrong place when drawn as PDF
 *   text. Pages are therefore rasterised on <canvas>, where the browser
 *   shapes Tamil correctly with the "Noto Sans Tamil" webfont already
 *   loaded by index.html.
 * - Text layer: the same strings are replayed as invisible PDF text using
 *   the embedded TTF below, so the PDF stays searchable / copyable and
 *   screen-reader friendly (ToUnicode maps back to the original Tamil).
 *
 * The TTFs (~78 KB each) are fetched at runtime from Google Fonts instead
 * of being bundled, keeping source files small. Any failure is non-fatal:
 * callers still produce a visually correct PDF without the text layer.
 */

export const NOTO_TAMIL_FONT_FAMILY = 'NotoSansTamil';

/** Direct TTF URLs from the Google Fonts CSS API (family=Noto+Sans+Tamil). */
export const NOTO_TAMIL_FONT_URLS = {
  regular:
    'https://fonts.gstatic.com/s/notosanstamil/v31/ieVc2YdFI3GCY6SyQy1KfStzYKZgzN1z4LKDbeZce-0429tBManUktuex7vGo70R.ttf',
  bold: 'https://fonts.gstatic.com/s/notosanstamil/v31/ieVc2YdFI3GCY6SyQy1KfStzYKZgzN1z4LKDbeZce-0429tBManUktuex7shpL0R.ttf',
} as const;

export interface TamilFontData {
  /** Base64-encoded TTF, as jsPDF's addFileToVFS expects. */
  regular: string;
  bold: string;
}

type FetchImpl = (input: string) => Promise<{ ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }>;

let cachedFonts: Promise<TamilFontData | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string, fetchImpl: FetchImpl): Promise<string> {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${url}`);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength < 1024) throw new Error(`Font file too small: ${url}`);
  return arrayBufferToBase64(buffer);
}

/**
 * Fetches (and caches) the Noto Sans Tamil regular + bold TTFs.
 * Resolves to null on any failure instead of rejecting; the cache is
 * cleared on failure so a later export can retry (e.g. back online).
 */
export function loadNotoSansTamilFonts(
  fetchImpl: FetchImpl = (input) => fetch(input)
): Promise<TamilFontData | null> {
  if (!cachedFonts) {
    cachedFonts = (async () => {
      try {
        const [regular, bold] = await Promise.all([
          fetchFontBase64(NOTO_TAMIL_FONT_URLS.regular, fetchImpl),
          fetchFontBase64(NOTO_TAMIL_FONT_URLS.bold, fetchImpl),
        ]);
        return { regular, bold };
      } catch (err) {
        console.warn('[AI StudyMate] Noto Sans Tamil fetch failed; PDF will have no embedded text layer.', err);
        cachedFonts = null;
        return null;
      }
    })();
  }
  return cachedFonts;
}

/** Test hook: forget the cached font promise. */
export function resetPdfFontCacheForTests(): void {
  cachedFonts = null;
}

/**
 * Registers the fetched TTFs with a jsPDF document under
 * NOTO_TAMIL_FONT_FAMILY ('normal' + 'bold'). Returns false (and leaves
 * the document untouched) when the fonts could not be fetched.
 */
export async function registerNotoSansTamil(doc: jsPDF): Promise<boolean> {
  const fonts = await loadNotoSansTamilFonts();
  if (!fonts) return false;
  try {
    doc.addFileToVFS('NotoSansTamil-Regular.ttf', fonts.regular);
    doc.addFont('NotoSansTamil-Regular.ttf', NOTO_TAMIL_FONT_FAMILY, 'normal');
    doc.addFileToVFS('NotoSansTamil-Bold.ttf', fonts.bold);
    doc.addFont('NotoSansTamil-Bold.ttf', NOTO_TAMIL_FONT_FAMILY, 'bold');
    return true;
  } catch (err) {
    console.warn('[AI StudyMate] Could not embed Noto Sans Tamil in PDF.', err);
    return false;
  }
}

/**
 * Makes sure the browser has actually loaded the Noto Sans Tamil webfont
 * (declared in index.html) before canvas rasterisation, so Tamil never
 * falls back to tofu boxes. Times out quietly after ~3s.
 */
export async function ensureBrowserTamilFont(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('400 20px "Noto Sans Tamil"', 'தமிழ் வினா விடை'),
        document.fonts.load('700 20px "Noto Sans Tamil"', 'தமிழ் வினா விடை'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  } catch {
    // Fall through: system fonts on most devices include a Tamil face.
  }
}

/**
 * @font-face CSS with the TTFs inlined as data URIs, for embedding inside
 * a serialised SVG. SVG-as-image cannot use page webfonts, so diagrams
 * need the font carried inside the markup to shape Tamil correctly.
 * Returns '' when the fonts cannot be fetched.
 */
export async function tamilFontFaceCss(): Promise<string> {
  const fonts = await loadNotoSansTamilFonts();
  if (!fonts) return '';
  return [
    `@font-face{font-family:'Noto Sans Tamil';font-weight:400;src:url(data:font/ttf;base64,${fonts.regular}) format('truetype');}`,
    `@font-face{font-family:'Noto Sans Tamil';font-weight:700;src:url(data:font/ttf;base64,${fonts.bold}) format('truetype');}`,
  ].join('\n');
}
