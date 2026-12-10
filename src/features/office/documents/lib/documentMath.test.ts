import { BlockNoteEditor } from "@blocknote/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { equationSpec } from "@/features/office/documents/lib/documentControls";
import { equationMath } from "@/features/office/documents/lib/documentMath";
import { documentSchema } from "@/features/office/documents/lib/documentSchema";
import { forFile } from "@/features/office/documents/lib/documentTools";
import { equationPlugin } from "@/features/office/documents/lib/equationPlugin";

const draw = (source: string) => equationMath(source)?.innerHTML.replace(/ xmlns="[^"]*"/g, "") ?? null;

describe("equationMath", () => {
	it("builds fractions, roots and scripts", () => {
		expect(draw("\\frac{a}{b}")).toBe("<mfrac><mrow><mi>a</mi></mrow><mrow><mi>b</mi></mrow></mfrac>");
		expect(draw("\\sqrt[3]{x}")).toBe("<mroot><mrow><mi>x</mi></mrow><mn>3</mn></mroot>");
		expect(draw("\\sqrt{\\frac{1}{2}}")).toContain("<msqrt><mrow><mfrac>");
		expect(draw("x_i^2")).toBe("<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>");
		expect(draw("\\alpha \\le 1")).toBeNull();
		expect(draw("\\alpha \\leq 1")).toBe("<mi>α</mi><mo>≤</mo><mn>1</mn>");
		expect(draw("\\left( x \\right)")).toBe("<mrow><mo>(</mo><mi>x</mi><mo>)</mo></mrow>");
	});

	it("reads the linear form", () => {
		expect(draw("a/b")).toBe("<mfrac><mi>a</mi><mi>b</mi></mfrac>");
		expect(draw("(a+1)/2x")).toBe("<mfrac><mrow><mi>a</mi><mo>+</mo><mn>1</mn></mrow><mrow><mn>2</mn><mi>x</mi></mrow></mfrac>");
		expect(draw("y = √(x)")).toBe("<mi>y</mi><mo>=</mo><msqrt><mi>x</mi></msqrt>");
		expect(draw("\\sqrt(x)")).toBe("<msqrt><mi>x</mi></msqrt>");
		expect(draw("e^(2x)")).toBe("<msup><mi>e</mi><mrow><mn>2</mn><mi>x</mi></mrow></msup>");
		expect(draw("{x}^{23}")).toBe("<msup><mrow><mi>x</mi></mrow><mrow><mn>23</mn></mrow></msup>");
	});

	it("never takes the source as markup", () => {
		const math = equationMath('<img src=x onerror="a">'.replace(/"/g, "'"))!;
		expect(math.querySelector("img")).toBeNull();
		expect(math.outerHTML).toContain("<mo>&lt;</mo>");
	});

	it("gives null for what it cannot draw", () => {
		for (const source of ["", "\\begin{matrix}a\\end{matrix}", "\\nope", "\\constructor", "a/", "/b", "{x", "x^", "■(a&b)", "{".repeat(30) + "}".repeat(30), "x".repeat(501)]) expect(draw(source), source).toBeNull();
	});
});

describe("an equation in the editor", () => {
	const spec = equationSpec("a/b");
	const render = documentSchema.styleSpecs.contentControl.implementation.render as unknown as (v: string) => { dom: HTMLElement; contentDOM: HTMLElement };

	it("is drawn beside its text, which stays the content", () => {
		const { dom, contentDOM } = render(spec);
		expect(dom.querySelector("math mfrac")).not.toBeNull();
		expect(contentDOM).not.toBe(dom);
		expect(contentDOM.parentElement).toBe(dom);
		const plain = render(equationSpec("\\nope"));
		expect(plain.contentDOM).toBe(plain.dom);
	});

	it("reaches the file unchanged", () => {
		const editor = BlockNoteEditor.create({ schema: documentSchema });
		const html = editor.blocksToHTMLLossy([{ type: "paragraph", content: [{ type: "text", text: "a⁄b", styles: { contentControl: spec } }] }] as never);
		expect(html).not.toContain("<math");
		expect(forFile(html)).toContain(`\uE00B${spec}\uE00Ca⁄b\uE00D`);
	});

	it("shows its text under the caret and does not take in words typed after it", () => {
		const schema = BlockNoteEditor.create({ schema: documentSchema }).pmSchema;
		const mark = schema.marks.contentControl.create({ stringValue: spec });
		const paragraph = schema.nodes.paragraph.create(null, [schema.text("a/b", [mark]), schema.text(" and")]);
		const doc = schema.nodes.doc.create(null, schema.nodes.blockGroup.create(null, schema.nodes.blockContainer.create(null, paragraph)));
		const state = EditorState.create({ doc, plugins: [equationPlugin] });
		const at = (pos: number) => state.apply(state.tr.setSelection(TextSelection.create(doc, pos)));
		const shown = (s: EditorState) => (equationPlugin.props.decorations!.call(equationPlugin, s) as unknown as { find: () => unknown[] }).find().length;
		// The paragraph's text starts at 3.
		expect(shown(at(4))).toBe(1);
		expect(shown(at(6))).toBe(1);
		expect(shown(at(8))).toBe(0);
		expect(at(6).storedMarks).toEqual([]);
		expect(at(4).storedMarks).toBeNull();
	});
});
