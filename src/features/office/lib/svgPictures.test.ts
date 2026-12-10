import { describe, expect, it } from "vitest";

import { rasterizeSvgPictures } from "@/features/office/lib/svgPictures";

const svg = "data:image/svg+xml;base64,PHN2Zy8+";
const raster = async () => ({ url: "data:image/png;base64,AAAA", width: 100 });

describe("SVG pictures for the file writer", () => {
	it("sends a PNG, keeping the width given or adding the picture's own", async () => {
		expect(await rasterizeSvgPictures(`<p><img src="${svg}" alt="a > b"></p>`, raster)).toBe('<p><img width="100" src="data:image/png;base64,AAAA" alt="a > b"></p>');
		expect(await rasterizeSvgPictures(`<img src="${svg}" width="40"><img src="${svg}" width="40">`, raster)).toBe('<img src="data:image/png;base64,AAAA" width="40"><img src="data:image/png;base64,AAAA" width="40">');
	});
	it("leaves shapes, other pictures and ones that cannot be drawn", async () => {
		const html = `<img src="${svg}" alt="rect|#ffffffShape"><img src="data:image/png;base64,BBBB">`;
		expect(await rasterizeSvgPictures(html, raster)).toBe(html);
		expect(await rasterizeSvgPictures(`<img src="${svg}">`, () => Promise.reject(new Error("bad")))).toBe(`<img src="${svg}">`);
	});
});
