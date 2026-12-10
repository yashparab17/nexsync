// The editor side of [[links]] in a Document: they get the "doc-wikilink" class, and Ctrl/Cmd+click opens one (a plain click
// would stop the caret being placed in the link). `store.open` is set by the owner, as the plugin is made once with the editor.

import type { Node } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { LINK, linkAt } from "@/features/notes/lib/links";

const spans = (doc: Node) => {
	const out: Decoration[] = [];
	doc.descendants((node, pos) => {
		if (!node.isTextblock) return;
		const text = node.textBetween(0, node.content.size, undefined, "￼");
		for (const m of text.matchAll(LINK)) out.push(Decoration.inline(pos + 1 + (m.index ?? 0), pos + 1 + (m.index ?? 0) + m[0].length, { class: "doc-wikilink" }));
		return false;
	});
	return DecorationSet.create(doc, out);
};

export const wikiLinkPlugin = (store: { open: (target: string) => void }) =>
	new Plugin({
		state: { init: (_, s) => spans(s.doc), apply: (tr, old) => (tr.docChanged ? spans(tr.doc) : old) },
		props: {
			decorations(state) {
				return this.getState(state);
			},
			handleClick(view, pos, event) {
				if (!(event.ctrlKey || event.metaKey)) return false;
				const $pos = view.state.doc.resolve(pos);
				const target = linkAt($pos.parent.textBetween(0, $pos.parent.content.size, undefined, "￼"), $pos.parentOffset);
				if (!target) return false;
				store.open(target);
				return true;
			},
		},
	});
