// Pictures written without a library: 8 bits of RGB or RGBA, or 16 of grey.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const chunk = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0), body.copy(out, 4), out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
/** `channels` 1 is grey of 16 bits; 3 and 4 are 8 bits each. The first row is the top one. */
export function png(width: number, height: number, channels: 1 | 3 | 4, data: ArrayLike<number>): Buffer {
  const each = channels === 1 ? 2 : channels, raw = Buffer.alloc((width * each + 1) * height), head = Buffer.alloc(13);
  for (let j = 0; j < height; j++) for (let i = 0; i < width * channels; i++) {
    const at = j * (width * each + 1) + 1, v = data[j * width * channels + i];
    channels === 1 ? raw.writeUInt16BE(v, at + i * 2) : (raw[at + i] = v);
  }
  head.writeUInt32BE(width, 0), head.writeUInt32BE(height, 4), (head[8] = channels === 1 ? 16 : 8), (head[9] = channels === 1 ? 0 : channels === 3 ? 2 : 6);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export const savePng = (file: string, width: number, height: number, channels: 1 | 3 | 4, data: ArrayLike<number>): void => writeFileSync(file, png(width, height, channels, data));
