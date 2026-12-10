// Shows an equation's text instead of its drawing while the caret or selection touches it, so editing it is not blind (the equation is then
// made from the edited text); also keeps words typed against an equation or a citation out of it.

import { Plugin, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Mark, Node } from "@tiptap/pm/model";

import { equationSpec, isEquation } from "@/features/office/documents/lib/documentControls";
import { isReference } from "@/features/office/documents/lib/documentReferences";

const isClosed = (value: string) => isEquation(value) || isReference(value);
const closedOf = (node: Node | null) => String(node?.marks.find((m) => m.type.name === "contentControl" && isClosed(String(m.attrs.stringValue)))?.attrs.stringValue ?? "");

// The equations of one paragraph: where each is (from the paragraph's start), what it was made from and the words it shows
function equationsIn(block: Node) {
	const out: { from: number; to: number; value: string; text: string; mark: Mark }[] = [];
	block.forEach((node, offset) => {
		const mark = node.marks.find((m) => m.type.name === "contentControl" && isEquation(String(m.attrs.stringValue)));
		if (!node.isText || !mark) return;
		const last = out[out.length - 1];
		if (last && last.to === offset && last.mark.eq(mark)) {
			last.to += node.nodeSize;
			last.text += node.text;
		} else out.push({ from: offset, to: offset + node.nodeSize, value: String(mark.attrs.stringValue), text: node.text ?? "", mark });
	});
	return out;
}

export const equationPlugin = new Plugin({
	props: {
		// Like Word, Backspace after an equation (Delete before it) selects the whole of it first: the next press removes it
		handleKeyDown(view, event) {
			if ((event.key !== "Backspace" && event.key !== "Delete") || event.ctrlKey || event.metaKey || event.altKey) return false;
			const { empty, $from } = view.state.selection;
			if (!empty || !$from.parent.isTextblock) return false;
			const edge = event.key === "Backspace" ? "to" : "from";
			const eq = equationsIn($from.parent).find((e) => e[edge] === $from.parentOffset);
			if (!eq) return false;
			view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.start() + eq.from, $from.start() + eq.to)));
			return true;
		},
		decorations({ doc, selection }) {
			const { from, to } = selection;
			const out: Decoration[] = [];
			doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
				const end = pos + node.nodeSize;
				if (node.isText && pos <= to && end >= from && isEquation(closedOf(node))) out.push(Decoration.inline(pos, end, { class: "doc-eq-editing" }));
			});
			return DecorationSet.create(doc, out);
		},
	},
	// Words typed against an equation would be hidden behind its drawing, and against a citation would be lost when it is renumbered.
	appendTransaction(trs, old, state) {
		// An equation whose words were edited is made again from them; the saved file takes its maths from this, not from the words
		if (trs.some((t) => t.docChanged)) {
			const before = equationsIn(old.selection.$from.parent);
			const { $from } = state.selection;
			const changed = equationsIn($from.parent).filter((e) => before.some((b) => b.value === e.value) && !before.some((b) => b.value === e.value && b.text === e.text));
			if (changed.length) {
				const tr = state.tr;
				for (const e of changed) {
					const mark = e.mark.type.create({ stringValue: equationSpec(e.text) });
					tr.removeMark($from.start() + e.from, $from.start() + e.to, e.mark).addMark($from.start() + e.from, $from.start() + e.to, mark);
				}
				return tr;
			}
		}
		const { empty, $from } = state.selection;
		const mark = state.schema.marks.contentControl;
		if (!empty || !mark || closedOf($from.nodeBefore) === closedOf($from.nodeAfter)) return null;
		const held = (state.storedMarks ?? $from.marks()).find((m) => m.type === mark);
		if (!held || !isClosed(String(held.attrs.stringValue))) return null;
		const tr = state.tr.removeStoredMark(mark);
		// An equation is written in italic; the words after it are not part of it
		const italic = state.schema.marks.italic;
		return isEquation(String(held.attrs.stringValue)) && italic ? tr.removeStoredMark(italic) : tr;
	},
});
