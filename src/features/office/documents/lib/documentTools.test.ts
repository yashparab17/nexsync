import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { describe, expect, it } from "vitest";

import { autoCorrect, autoCorrectOn, setAutoCorrect, forFile, nextCaption, smartQuote, smartQuotesPlugin, sortTable, tocBlocks, undoCorrection } from "@/features/office/documents/lib/documentTools";

const t = (vals: string[], headerRows = 1) => ({ type: "tableContent" as const, headerRows, rows: vals.map((v) => ({ cells: [v, "x"] })) });

describe("document tools", () => {
	it("sorts below the header, numbers as numbers", () => {
		const r = sortTable(t(["N", "10", "9", "100"]), 0, true).rows.map((x) => x.cells[0]);
		expect(r).toEqual(["N", "9", "10", "100"]);
		expect(sortTable(t(["N", "b", "a"]), 0, false).rows.map((x) => x.cells[0])).toEqual(["N", "b", "a"]);
	});
	it("builds contents and captions", () => {
		expect(tocBlocks([{ level: 2, text: "A" }])).toHaveLength(2);
		expect(nextCaption(["Figure 1: a", "Figure 2: b", "Table 1"], "Figure")).toBe("Figure 3: ");
	});
	it("curls quotes", () => {
		expect(smartQuote('"', "")).toBe("\u201c");
		expect(smartQuote("'", "don")).toBe("\u2019");
		expect(smartQuote('"', "said ")).toBe("\u201c");
		expect(smartQuote('"', "word")).toBe("\u201d");
	});
	it("corrects as you type", () => {
		expect(autoCorrect("a (c", ")")).toEqual({ remove: 2, insert: "©" });
		expect(autoCorrect("wait -", "-")).toEqual({ remove: 1, insert: "—" });
		expect(autoCorrect("wait..", ".")).toEqual({ remove: 2, insert: "…" });
		expect(autoCorrect("a-", ">")).toEqual({ remove: 1, insert: "→" });
	});

	it("marks a styled paragraph with its style id for the file writer: in the text of a paragraph, a heading and a list item", () => {
		const out = forFile('<p data-style-id="Callout">Look</p><h2 data-level="2" data-style-id="Heading2">Part</h2><ul><li data-style-id="ListParagraph"><p class="bn-inline-content">item</p></li></ul><p>plain</p><p data-style-id="">none</p>');
		const d = new DOMParser().parseFromString(out, "text/html");
		const texts = [...d.body.querySelectorAll("p, h2")].map((e) => e.textContent);
		expect(texts).toEqual(["CalloutLook", "Heading2Part", "ListParagraphitem", "plain", "none"]);
		expect(d.body.querySelector("li")?.textContent).toBe("ListParagraphitem");
	});

	it("leaves a picture, and an id that holds a marker character, alone", () => {
		const out = forFile('<img data-style-id="Pic" src="x.png"><p data-style-id="ab">x</p>');
		expect(out).not.toMatch(/Pic|Pic/);
		expect(new DOMParser().parseFromString(out, "text/html").body.querySelector("p")?.textContent).toBe("x");
	});

	it("puts a slip right after the word, keeping the capitals and the space that was typed", () => {
		expect(autoCorrect("so teh", " ")).toEqual({ remove: 3, insert: "the " });
		expect(autoCorrect("so Teh", " ")).toEqual({ remove: 3, insert: "The " });
		expect(autoCorrect("so TEH", " ")).toEqual({ remove: 3, insert: "THE " });
		expect(autoCorrect("we recieve", ".")).toEqual({ remove: 7, insert: "receive." });
		expect(autoCorrect("I dont", " ")).toEqual({ remove: 4, insert: "don't " });
		expect(autoCorrect("it is alot", " ")).toEqual({ remove: 4, insert: "a lot " });
	});

	it("makes two capitals one and a lone i a capital, but leaves plurals, names and acronyms", () => {
		expect(autoCorrect("see THe", " ")).toEqual({ remove: 3, insert: "The " });
		expect(autoCorrect("two PCs", " ")).toBeNull();
		expect(autoCorrect("the NASA", " ")).toBeNull();
		expect(autoCorrect("so i", " ")).toEqual({ remove: 1, insert: "I " });
		expect(autoCorrect("so i", "'")).toEqual({ remove: 1, insert: "I'" });
		expect(autoCorrect("see i.e", ".")).toBeNull();
		expect(autoCorrect("my iPhone", " ")).toBeNull();
	});

	it("starts a sentence with a capital, but not after an abbreviation, a number, a comma or inside an address", () => {
		expect(autoCorrect("Hello. world", " ")).toEqual({ remove: 5, insert: "World " });
		expect(autoCorrect("Really? yes", " ")).toEqual({ remove: 3, insert: "Yes " });
		expect(autoCorrect("hello", " ")).toEqual({ remove: 5, insert: "Hello " });
		expect(autoCorrect("see e.g. next", " ")).toBeNull();
		expect(autoCorrect("Version 3. next", " ")).toBeNull();
		expect(autoCorrect("hello, world", " ")).toBeNull();
		expect(autoCorrect("https://example.com/page", " ")).toBeNull();
		expect(autoCorrect("write to me@site", " ")).toBeNull();
		expect(autoCorrect("a slip. teh", " ")).toEqual({ remove: 3, insert: "The " });
		expect(autoCorrect("Fine.", " ")).toBeNull();
		expect(autoCorrect("plain", "x")).toBeNull();
	});
	it("prepares html for the file writers", () => {
		const out = forFile('<img src="x.png" data-text-alignment="center"><p data-page-break-before="true">a</p>');
		expect(out).toContain("<p style=\"text-align: center;\"><img");
		expect(out).toContain("page-break-before: always");
		expect(forFile("<p>plain</p>")).toBe("<p>plain</p>");
	});
});

describe("turning AutoCorrect off", () => {
	it("is on until a person turns it off, and the choice is kept", () => {
		localStorage.removeItem("docAutoCorrect");
		expect(autoCorrectOn()).toBe(true);
		setAutoCorrect(false);
		expect(autoCorrectOn()).toBe(false);
		setAutoCorrect(true);
		expect(autoCorrectOn()).toBe(true);
	});
});

describe("a paragraph that starts a section", () => {
	it("carries its set-up as a marker, after which the style's marker stands first", () => {
		const out = forFile('<p data-section-break="next|l||2" data-style-id="Callout">Text</p><p>Plain</p>');
		expect(out).toBe('<p data-section-break="next|l||2" data-style-id="Callout">Calloutnext|l||2Text</p><p>Plain</p>');
	});
});

describe("character and table styles for the file", () => {
	it("wraps words in a character style in markers", () => {
		const out = forFile('<p>Some <span data-char-style="Strong2">marked words</span> here</p>');
		expect(out).toBe("<p>Some <span data-char-style=\"Strong2\">Strong2marked words</span> here</p>");
	});

	it("puts a table style at the start of the first cell, after the paragraph markers that go there", () => {
		const out = forFile('<table><tbody><tr><td><p data-style-id="Callout"><span data-table-style="Plan">He</span><span data-table-style="Plan">ad</span></p></td><td><p>B</p></td></tr></tbody></table>');
		expect(out).toContain("\uE009Plan\uE00A");
		// The style marker of the paragraph is put by the same function after it, so it stands first in the text
		expect(out.indexOf("\uE000Callout\uE001")).toBeLessThan(out.indexOf("\uE009Plan\uE00A"));
		// One marker for the table however many pieces of text carry the mark, and the marks themselves do not go
		expect(out.match(/\uE009/g)).toHaveLength(1);
		expect(out).not.toContain("data-table-style");
	});

	it("leaves a style id that holds a marker character out", () => {
		expect(forFile('<p><span data-char-style="Bad">x</span></p>')).toBe("<p>x</p>");
	});

	it("says which side text runs round a picture, in its alt text", () => {
		const out = forFile('<img src="x.png" alt="Sunset" data-wrap="left"><img src="y.png" data-wrap="none">');
		expect(out).toContain("alt=\"leftSunset\"");
		expect(out).not.toContain("none");
	});

	it("wraps the words of a content control and an equation in markers", () => {
		const out = forFile('<p>A <span data-control="check|||">x</span> and <span data-control="eq|6162">a/b</span></p>');
		expect(out).toContain("check|||x".replace("", ""));
		expect(out).toContain("eq|6162a/b");
	});
});

describe("undo a correction", () => {
	const schema = new Schema({ nodes: { doc: { content: "p+" }, p: { content: "text*", toDOM: () => ["p", 0] }, text: {} } });
	const start = (text: string) => {
		const doc = schema.node("doc", null, [schema.node("p", null, text ? [schema.text(text)] : [])]);
		return EditorState.create({ doc, plugins: [smartQuotesPlugin], selection: TextSelection.atEnd(doc) });
	};
	// Types one character the way the editor would
	const type = (state: EditorState, ch: string) => {
		let s = state;
		const view = { get state() { return s; }, dispatch: (tr: Transaction) => (s = s.apply(tr)) } as unknown as EditorView;
		const pos = s.selection.from;
		const handled = smartQuotesPlugin.props.handleTextInput!.call(smartQuotesPlugin, view, pos, pos, ch, () => s.tr);
		return handled ? s : s.apply(s.tr.insertText(ch, pos));
	};
	it("puts back what was typed", () => {
		const fixed = type(start("so teh"), " ");
		expect(fixed.doc.textContent).toBe("so the ");
		const back = fixed.apply(undoCorrection(fixed)!);
		expect(back.doc.textContent).toBe("so teh ");
		expect(back.selection.from).toBe(back.doc.content.size - 1);
		expect(undoCorrection(back)).toBeNull();
	});
	it("restores a symbol and a quote", () => {
		const c = type(start("a (c"), ")");
		expect(c.doc.textContent).toBe("a ©");
		expect(undoCorrection(c)!.doc.textContent).toBe("a (c)");
		const q = type(start("say "), '"');
		expect(undoCorrection(q)!.doc.textContent).toBe('say "');
	});
	it("forgets after the cursor moves or more is typed", () => {
		const c = type(start("a (c"), ")");
		expect(undoCorrection(c.apply(c.tr.setSelection(TextSelection.create(c.doc, 1))))).toBeNull();
		expect(undoCorrection(type(c, "x"))).toBeNull();
		expect(undoCorrection(start("plain"))).toBeNull();
	});
});
