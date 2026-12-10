import { describe, expect, it } from "vitest";

import { teamTemplates } from "./teamTemplates";

describe("teamTemplates", () => {
	it("lists only .docx and .odt files directly in the top-level Templates folder", () => {
		const files = [
			{ name: "b.docx", path: "/Templates/b.docx" },
			{ name: "a.odt", path: "Templates/a.odt" },
			{ name: "n.md", path: "Templates/n.md" },
			{ name: "deep.docx", path: "Templates/sub/deep.docx" },
			{ name: "other.docx", path: "office/documents/other.docx" },
			{ name: "x.docx", path: "docs/Templates/x.docx" },
		];
		expect(teamTemplates(files)).toEqual([
			{ id: "team:Templates/a.odt", label: "a", group: "Team templates" },
			{ id: "team:Templates/b.docx", label: "b", group: "Team templates" },
		]);
	});
});
