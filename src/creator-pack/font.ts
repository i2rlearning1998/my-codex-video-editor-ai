// Creator Pack `font` items: decoding and the static check of the embedded
// file (the browser still loads it before registering it).
import { FONT_MAX_BYTES, type FontData } from './schemas';

/** The bytes of an embedded font file. */
export function fontBytes(data: FontData): Uint8Array {
  const text = atob(data.file.base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

const MAGIC: Readonly<Record<FontData['file']['mime'], readonly string[]>> = {
  'font/woff2': ['wOF2'],
  'font/woff': ['wOFF'],
  'font/ttf': ['\u0000\u0001\u0000\u0000', 'true'],
  'font/otf': ['OTTO'],
};
const tag = (bytes: Uint8Array) =>
  String.fromCharCode(
    bytes[0] ?? 0,
    bytes[1] ?? 0,
    bytes[2] ?? 0,
    bytes[3] ?? 0,
  );

/** Throws a plain sentence when the embedded file is not the font it claims. */
export function checkFontFile(data: FontData): void {
  let bytes: Uint8Array;
  try {
    bytes = fontBytes(data);
  } catch {
    throw Error('The font file is not valid base64.');
  }
  if (bytes.length > FONT_MAX_BYTES)
    throw Error(`The font file is over ${FONT_MAX_BYTES / 1024 / 1024} MB.`);
  if (bytes.length < 12)
    throw Error('The font file is too small to be a font.');
  if (!MAGIC[data.file.mime].includes(tag(bytes)))
    throw Error(
      `The file is not a ${data.file.mime} font (its first bytes say otherwise).`,
    );
}
