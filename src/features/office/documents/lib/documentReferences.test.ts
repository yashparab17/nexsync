import { BlockNoteEditor } from "@blocknote/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { addressBlock, bibliography, citation, equationText, indexEntries, mailMerge, parseCsv, refreshCitations, withFormula } from "@/features/office/documents/lib/documentReferences";
import { documentSchema } from "@/features/office/documents/lib/documentSchema";
import { forFile } from "@/features/office/documents/lib/documentTools";
import { equationPlugin } from "@/features/office/documents/lib/equationPlugin";

describe("document references and merge", () => {
	it("works out table formulas upwards and leftwards", () => {
		const t = { type: "tableContent" as const, rows: [{ cells: ["Item", "Cost"] }, { cells: ["a", "10"] }, { cells: ["b", "$5.5"] }, { cells: ["Total", ""] }] };
		expect(JSON.stringify(withFormula(t, 3, 1, "sumAbove")!.rows[3].cells[1])).toContain("15.5");
		expect(withFormula(t, 0, 1, "sumAbove")).toBeNull();
		expect(JSON.stringify(withFormula(t, 2, 1, "avgAbove")!.rows[2].cells[1])).toContain('"10"');
	});
	it("writes equations", () => {
		expect(equationText("E = m c^2")).toBe("E = m c²");
		expect(equationText("\\alpha_1 + \\frac{a}{b}")).toBe("α₁ + (a)⁄(b)");
		expect(equationText("\\sqrt{x}")).toBe("√(x)");
	});
	it("cites and lists sources", () => {
		const s = { id: "1", author: "Smith, Jo", year: "2020", title: "A Book", publisher: "Press" };
		expect(citation(s, "APA", 1)).toBe("(Smith, 2020)");
		expect(citation(s, "IEEE", 3)).toBe("[3]");
		expect(bibliography([s], "APA")[0]).toBe("Smith, Jo (2020). A Book. Press.");
		expect(bibliography([s], "IEEE")[0]).toContain('[1] Smith, Jo, "A Book,"');
	});
	it("indexes highlighted words", () => {
		const b = [{ content: [{ type: "text", text: "zeta", styles: { backgroundColor: "#ff0" } }, { type: "text", text: "plain", styles: {} }, { type: "text", text: "alpha", styles: { backgroundColor: "#ff0" } }] }];
		expect(indexEntries(b)).toEqual(["alpha", "zeta"]);
	});
	it("merges rows into copies", () => {
		expect(parseCsv('name,city\n"Doe, Jo",Paris\nAl,Rome\n')).toEqual([
			{ name: "Doe, Jo", city: "Paris" },
			{ name: "Al", city: "Rome" },
		]);
		const out = mailMerge([{ id: "x", type: "paragraph", content: [{ type: "text", text: "Dear {{name}}", styles: {} }] }], [{ name: "A" }, { name: "B" }]);
		expect(out).toHaveLength(2);
		expect(JSON.stringify(out[0])).toContain("Dear A");
		expect(out[1].props).toMatchObject({ pageBreakBefore: true });
		expect(out[0].id).toBeUndefined();
	});
	it("reads rows pasted from a sheet or given as JSON", () => {
		expect(parseCsv("name\tcity\nAna\tParis")).toEqual([{ name: "Ana", city: "Paris" }]);
		expect(parseCsv('[{"name":"Ana","n":3}]')).toEqual([{ name: "Ana", n: "3" }]);
		expect(parseCsv("[broken")).toEqual([]);
	});
	it("builds an address block from common column names", () => {
		expect(addressBlock({ Name: "Ana Diaz", Street: "1 Rue", City: "Paris", Region: "IdF", Postcode: "75001", Country: "France" })).toBe("Ana Diaz\n1 Rue\nParis\nIdF\n75001\nFrance");
		expect(addressBlock({ name: "Ana", city: "Paris", street: " " })).toBe("Ana\nParis");
		expect(addressBlock({ First: "Ana", Surname: "Diaz", "Address Line 1": "1 Rue", address2: "Apt 2", ZIP: "9" })).toBe("Ana Diaz\n1 Rue\nApt 2\n9");
		expect(addressBlock({ foo: "x" })).toBe("");
	});
	it("fills {{AddressBlock}} in a merge, keeping it when there is nothing to fill", () => {
		const blk = [{ type: "paragraph", content: [{ type: "text", text: "To:\n{{ addressblock }}", styles: {} }] }];
		expect(mailMerge(blk, [{ name: "Ana", city: "Paris" }])[0].content).toEqual([{ type: "text", text: "To:\nAna\nParis", styles: {} }]);
		expect(JSON.stringify(mailMerge(blk, [{ foo: "x" }])[0].content)).toContain("{{ addressblock }}");
		const table = [{ type: "paragraph", content: { type: "tableContent", rows: [{ cells: ["{{AddressBlock}}"] }] } }];
		expect((mailMerge(table, [{ name: 'A "B"', city: "X" }])[0].content as { rows: { cells: string[] }[] }).rows[0].cells[0]).toBe('A "B"' + String.fromCharCode(10) + 'X');
	});
});

describe("citations in the editor", () => {
	const schema = BlockNoteEditor.create({ schema: documentSchema }).pmSchema;
	const src = (id: string, author: string) => ({ id, author, year: "2020", title: "T", publisher: "" });
	const marked = (text: string, value: string) => schema.text(text, [schema.marks.contentControl.create({ stringValue: value })]);
	const docOf = (...paragraphs: PmNode[][]) =>
		schema.nodes.doc.create(null, schema.nodes.blockGroup.create(null, paragraphs.map((c) => schema.nodes.blockContainer.create(null, schema.nodes.paragraph.create(null, c)))));
	const refreshed = (doc: PmNode, style: string) => {
		const map = new Map<string, unknown>([["a", src("a", "Adams")], ["b", src("b", "Brown")], ["$style", style]]);
		const view = { state: EditorState.create({ doc }), dispatch: (tr: Transaction) => void (view.state = view.state.apply(tr)) };
		refreshCitations(view, map);
		const out: string[] = [];
		view.state.doc.descendants((n) => {
			if (n.isTextblock) out.push(n.textContent);
		});
		return out;
	};
	const doc = docOf(
		[schema.text("x "), marked("[9]", "cite|b|1"), marked("[9]", "cite|a|2"), marked("[7]", "cite|gone|3"), marked("[9]", "cite|b|4")],
		[marked("old a", "bib|a")],
		[marked("old b", "bib|b")],
	);

	it("numbers IEEE citations and the list by first appearance and leaves a removed source's", () => {
		expect(refreshed(doc, "IEEE")).toEqual(["x [1][2][7][1]", '[1] Brown, "T," 2020.', '[2] Adams, "T," 2020.']);
	});

	it("rewrites them in another style", () => {
		expect(refreshed(doc, "APA")).toEqual(["x (Brown, 2020)(Adams, 2020)[7](Brown, 2020)", "Adams (2020). T.", "Brown (2020). T."]);
	});

	it("does not take in words typed after one", () => {
		const one = docOf([marked("[1]", "cite|a|1")]);
		const state = EditorState.create({ doc: one, plugins: [equationPlugin] });
		expect(state.apply(state.tr.setSelection(TextSelection.create(one, 6))).storedMarks).toEqual([]);
	});

	it("is plain text in the file", () => {
		expect(forFile('<p>See <span data-control="cite|a|1">[1]</span><span data-control="bib|a">x</span></p>')).toBe("<p>See [1]x</p>");
	});
});
