import { describe, expect, it } from "vitest";

import { findActionItems } from "./actionItems";

const b = (id: string, type: string, t: string, props: object = {}, children: never[] = []) => ({ id, type, props, content: [{ type: "text", text: t }], children });

describe("findActionItems", () => {
	it("takes unchecked checklist items and Action:/TODO: paragraphs", () => {
		const found = findActionItems([
			b("1", "checkListItem", "Send the draft", { checked: false }),
			b("2", "checkListItem", "Done already", { checked: true }),
			b("3", "paragraph", "action:  Book room "),
			b("4", "paragraph", "TODO: Call Sam"),
			b("5", "paragraph", "Nothing here"),
			b("6", "paragraph", "TODO:   "),
		]);
		expect(found).toEqual([
			{ blockId: "1", title: "Send the draft" },
			{ blockId: "3", title: "Book room" },
			{ blockId: "4", title: "Call Sam" },
		]);
	});

	it("skips items that already link a task and looks in children", () => {
		const found = findActionItems([
			b("1", "paragraph", "TODO: Ship [[task:abc]]"),
			b("2", "paragraph", "outer", {}, [b("3", "checkListItem", "Nested", { checked: false })] as never[]),
		]);
		expect(found).toEqual([{ blockId: "3", title: "Nested" }]);
	});
});
