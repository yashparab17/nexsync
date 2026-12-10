import type { BlockLike } from "@/features/office/documents/lib/documentFind";

export interface Found {
	blockId: string;
	start: number;
	end: number;
}

const plain = (c: unknown[]): string => c.map((r) => { const x = r as { type: string; text?: string; content?: unknown[] }; return x.type === "link" ? plain(x.content ?? []) : (x.text ?? ""); }).join("");

// The first paragraph (or heading, list item) whose text holds the words, case-insensitively, with where they sit in that block's text
export function findInDocument(blocks: BlockLike[], needle: string): Found | null {
	const n = needle.trim().toLowerCase();
	if (!n) return null;
	for (const b of blocks) {
		if (Array.isArray(b.content)) {
			const start = plain(b.content).toLowerCase().indexOf(n);
			if (start >= 0) return { blockId: b.id, start, end: start + n.length };
		}
		const inner = b.children?.length ? findInDocument(b.children, n) : null;
		if (inner) return inner;
	}
	return null;
}
