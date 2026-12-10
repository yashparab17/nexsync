// The file writer takes no SVG and would keep only the picture's description, so a drawn Windows metafile or an inserted .svg goes to it
// as a PNG. Shapes drawn in the editor are left alone: the writer makes those into the file's own shapes from their marker.
// ponytail: an edited paragraph's metafile is saved as a bitmap at twice its size; putting the original metafile bytes back would keep it vector

const SHAPE_MARK = "";
const IMG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/g;
const SVG_SRC = /(\ssrc=")(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]*)(")/;

export type Raster = { url: string; width: number };

async function toPng(src: string): Promise<Raster> {
	const img = new Image();
	img.src = src;
	await img.decode();
	const width = img.naturalWidth || 300;
	const height = img.naturalHeight || 150;
	const scale = Math.min(2, 4000 / Math.max(width, height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
	return { url: canvas.toDataURL("image/png"), width };
}

export async function rasterizeSvgPictures(html: string, raster: (src: string) => Promise<Raster> = toPng): Promise<string> {
	let out = html;
	for (const [tag] of html.matchAll(IMG)) {
		const src = SVG_SRC.exec(tag)?.[2];
		if (!src || tag.includes(SHAPE_MARK)) continue;
		// A picture that cannot be drawn stays as it is
		const png = await raster(src).catch(() => null);
		if (!png) continue;
		let next = tag.replace(SVG_SRC, (_, a, __, c) => `${a}${png.url}${c}`);
		// Without a width the bigger bitmap would show at twice the size
		if (!/\swidth="/.test(next)) next = next.replace("<img", `<img width="${png.width}"`);
		out = out.replace(tag, () => next);
	}
	return out;
}
