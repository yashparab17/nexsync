import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { equationSpec } from "./documentControls";
import { equationPlugin } from "./equationPlugin";

const schema = new Schema({
	nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*" }, text: {} },
	marks: { italic: {}, contentControl: { attrs: { stringValue: {} } } },
});

describe("equationPlugin", () => {
	it("keeps words typed after an equation out of it, and out of its italic", () => {
		const marks = [schema.marks.italic.create(), schema.marks.contentControl.create({ stringValue: equationSpec("x^2") })];
		const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("x²", marks)])]);
		let state = EditorState.create({ doc, plugins: [equationPlugin] });
		state = state.apply(state.tr.setSelection(TextSelection.create(doc, 3)));
		state = state.apply(state.tr.insertText(" hi"));
		expect(state.doc.firstChild!.lastChild!.text).toBe(" hi");
		expect(state.doc.firstChild!.lastChild!.marks).toEqual([]);
	});

	it("makes the equation again from edited words", () => {
		const marks = [schema.marks.contentControl.create({ stringValue: equationSpec("a+b") })];
		const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("a+b", marks)])]);
		let state = EditorState.create({ doc, plugins: [equationPlugin] });
		state = state.apply(state.tr.setSelection(TextSelection.create(doc, 3)));
		state = state.apply(state.tr.insertText("x", 3, 4));
		expect(state.doc.textContent).toBe("a+x");
		expect(state.doc.firstChild!.firstChild!.marks[0].attrs.stringValue).toBe(equationSpec("a+x"));
	});
});
