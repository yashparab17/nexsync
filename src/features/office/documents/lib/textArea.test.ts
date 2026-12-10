import { describe, expect, it } from "vitest";

import { NO_HEADER, textArea } from "./documentFormat";

const narrow = { width: 612, height: 792, top: 36, right: 36, bottom: 36, left: 36 };

describe("textArea", () => {
	it("keeps the text clear of a header or footer in a narrow margin, and leaves other pages alone", () => {
		expect(textArea(narrow, NO_HEADER)).toEqual({ top: 36, height: 720 });
		expect(textArea(narrow, { ...NO_HEADER, pageNumbers: true })).toEqual({ top: 36, height: 704 });
		expect(textArea(narrow, { ...NO_HEADER, header: "Title" })).toEqual({ top: 52, height: 704 });
		const normal = { ...narrow, top: 72, bottom: 72 };
		expect(textArea(normal, { ...NO_HEADER, header: "a", footer: "b" })).toEqual({ top: 72, height: 648 });
	});
});
