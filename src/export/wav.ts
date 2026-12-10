// M14: audio-only export. Pure: the mixed range becomes a 16-bit PCM WAV file.
export function encodeWav(
  channels: readonly Float32Array[],
  sampleRate: number,
): Uint8Array {
  if (!channels.length) throw new RangeError('A WAV file needs a channel');
  const frames = channels[0]!.length;
  if (channels.some((c) => c.length !== frames))
    throw new RangeError('All channels must have the same length');
  if (!Number.isInteger(sampleRate) || sampleRate < 3000 || sampleRate > 384000)
    throw new RangeError('Sample rate is out of range');
  const count = channels.length;
  const bytes = frames * count * 2;
  if (bytes > 0xffffffff - 44)
    throw new RangeError('The audio is too long for one WAV file');
  const out = new Uint8Array(44 + bytes);
  const view = new DataView(out.buffer);
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, bytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < count; c++) {
      const v = channels[c]![i]!;
      const s = Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
      view.setInt16(
        at,
        s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff),
        true,
      );
      at += 2;
    }
  return out;
}
