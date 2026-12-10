import { Schema } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import { describe, expect, it, vi } from "vitest";

import { wikiLinkPlugin } from "@/features/office/documents/lib/wikiLinkPlugin";

const schema = new Schema({
	nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "inline*" }, text: { group: "inline" } },
});
// "See [[Known Note]] ok": the paragraph opens at 0, so text offset n is position n + 1
const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("See [[Known Note]] ok")])]);
const view = { state: { doc } } as unknown as EditorView;

function click(pos: number, mods: { ctrlKey?: boolean; metaKey?: boolean }) {
	const open = vi.fn();
	const plugin = wikiLinkPlugin({ open });
	const handled = plugin.props.handleClick!.call(plugin, view, pos, mods as MouseEvent);
	return { open, handled };
}

describe("Ctrl/Cmd+click on a [[link]]", () => {
	it("opens the link under the pointer and claims the click", () => {
		const r = click(8, { ctrlKey: true });
		expect(r.open).toHaveBeenCalledWith("Known Note");
		expect(r.handled).toBe(true);
		expect(click(8, { metaKey: true }).open).toHaveBeenCalledWith("Known Note");
	});

	it("leaves a plain click alone, so the caret can be placed", () => {
		const r = click(8, {});
		expect(r.open).not.toHaveBeenCalled();
		expect(r.handled).toBeFalsy();
	});

	it("does nothing outside a link", () => {
		const r = click(2, { ctrlKey: true });
		expect(r.open).not.toHaveBeenCalled();
		expect(r.handled).toBe(false);
	});

	it("marks each link with the doc-wikilink decoration", () => {
		const plugin = wikiLinkPlugin({ open: vi.fn() });
		const set = plugin.spec.state!.init({}, { doc } as never) as { find: () => { from: number; to: number }[] };
		expect(set.find().map((d) => [d.from, d.to])).toEqual([[5, 19]]);
	});
});
