// Action items in a document: unchecked checklist items and lines that start with "Action:" or "TODO:". Ones that already point to a task are left out.

type Block = { id: string; type: string; props?: { checked?: boolean }; content?: unknown; children?: Block[] };

export type ActionItem = { blockId: string; title: string };

const text = (content: unknown) => (Array.isArray(content) ? content.map((c: { text?: unknown }) => (typeof c?.text === "string" ? c.text : "")).join("") : "");

export function findActionItems(blocks: Block[]): ActionItem[] {
	const out: ActionItem[] = [];
	const walk = (list: Block[]) => {
		for (const b of list) {
			const t = text(b.content);
			if (!/\[\[task:/i.test(t)) {
				const title = (b.type === "checkListItem" && !b.props?.checked ? t : b.type === "paragraph" ? /^\s*(?:action|todo):(.*)$/is.exec(t)?.[1] ?? "" : "").trim();
				if (title) out.push({ blockId: b.id, title });
			}
			if (b.children?.length) walk(b.children);
		}
	};
	walk(blocks);
	return out;
}
