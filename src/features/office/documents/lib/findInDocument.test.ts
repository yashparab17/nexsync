import { describe, expect, it } from "vitest";

import { findInDocument } from "@/features/office/documents/lib/findInDocument";

const p = (id: string, text: string, children: never[] = []) => ({ id, type: "paragraph", content: [{ type: "text", text, styles: {} }], children }) as never;

describe("findInDocument", () => {
	it("finds the first block with the words, ignoring case", () => {
		expect(findInDocument([p("a", "nothing"), p("b", "The Big Plan")], "big plan")).toEqual({ blockId: "b", start: 4, end: 12 });
	});
	it("looks in children and links", () => {
		const link = { id: "l", type: "paragraph", content: [{ type: "link", href: "x", content: [{ type: "text", text: "see here", styles: {} }] }] } as never;
		expect(findInDocument([{ id: "a", type: "paragraph", content: [], children: [link] } as never], "here")?.blockId).toBe("l");
	});
	it("gives null when absent or empty", () => {
		expect(findInDocument([p("a", "x")], "zzz")).toBeNull();
		expect(findInDocument([p("a", "x")], " ")).toBeNull();
	});
});
