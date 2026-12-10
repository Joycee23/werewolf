import { readFile, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import png2icons from 'png2icons';

const icon = (extension) => new URL('../build/icon.' + extension, import.meta.url);
const svg = await readFile(icon('svg'));
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1024 } }).render().asPng();
const icns = png2icons.createICNS(png, png2icons.BICUBIC, 0);
const ico = png2icons.createICO(png, png2icons.BICUBIC, 0, false, true);
if (!icns || !ico) throw new Error('Không thể tạo biểu tượng ứng dụng.');
await Promise.all([writeFile(icon('png'), png), writeFile(icon('icns'), icns), writeFile(icon('ico'), ico)]);
