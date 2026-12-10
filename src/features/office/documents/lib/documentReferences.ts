// Document operations that are plain data transformations, part two (see documentTools.ts): table formulas, equations, sources and
// citations, an index, and mail merge.

import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { reviewKey } from "@/features/office/documents/lib/documentReview";

type Cell = unknown;
interface Row {
	cells: Cell[];
}
export interface TableContent {
	type: "tableContent";
	rows: Row[];
	headerRows?: number;
}

const textOf = (cell: Cell): string => {
	const c = (cell as { content?: unknown } | null)?.content ?? cell;
	if (typeof c === "string") return c;
	return Array.isArray(c) ? c.map((x) => (typeof x === "string" ? x : ((x as { text?: string }).text ?? ""))).join("") : "";
};

// ── table formulas ──

export type Formula = "sumAbove" | "sumLeft" | "avgAbove" | "avgLeft";

const numberIn = (cell: Cell): number | null => {
	const n = Number(textOf(cell).replace(/[,$%\s]/g, ""));
	return textOf(cell).trim() !== "" && Number.isFinite(n) ? n : null;
};

// The table with the cell at (row, col) holding the sum or average of the numbers above it (reading upwards to the first cell that
// is not one) or to its left, as Word's =SUM(ABOVE) does; null when there are no numbers
export function withFormula(table: TableContent, row: number, col: number, kind: Formula): TableContent | null {
	const cells: Cell[] = kind.endsWith("Above")
		? table.rows
				.slice(0, row)
				.map((r) => r.cells[col])
				.reverse()
		: table.rows[row].cells.slice(0, col).reverse();
	const nums: number[] = [];
	for (const c of cells) {
		const n = numberIn(c);
		if (n === null) break;
		nums.push(n);
	}
	if (nums.length === 0) return null;
	const total = nums.reduce((a, b) => a + b, 0);
	const text = String(Math.round((kind.startsWith("sum") ? total : total / nums.length) * 100) / 100);
	const run = [{ type: "text", text, styles: {} }];
	const put = (c: Cell) => (c && typeof c === "object" && !Array.isArray(c) && "content" in (c as object) ? { ...(c as object), content: run } : run);
	return { ...table, rows: table.rows.map((r, i) => (i !== row ? r : { ...r, cells: r.cells.map((c, j) => (j !== col ? c : put(c))) })) };
}

// ── equations ──

export const SYMBOLS: Record<string, string> = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω", Delta: "Δ", Sigma: "Σ", Omega: "Ω", Pi: "Π", infty: "∞", pm: "±", times: "×", div: "÷", leq: "≤", geq: "≥", neq: "≠", approx: "≈", sum: "∑", int: "∫", partial: "∂", cdot: "·", to: "→", sqrt: "√" };
const SUP_FROM = "0123456789+-=()ni";
const SUP_TO = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ";
const SUB_FROM = "0123456789+-=()";
const SUB_TO = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎";
const shift = (s: string, from: string, to: string) => [...s].map((c) => (from.includes(c) ? [...to][from.indexOf(c)] : c)).join("");

// A linear or LaTeX-style formula as plain text with Unicode symbols: \alpha, x^2, a_1, \frac{a}{b}, \sqrt{x}
export function equationText(src: string): string {
	return src
		.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)⁄($2)")
		.replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
		.replace(/\\([A-Za-z]+)/g, (m, w: string) => SYMBOLS[w] ?? m)
		.replace(/\^\{([^{}]*)\}|\^(\w)/g, (_m, a?: string, b?: string) => shift(a ?? b ?? "", SUP_FROM, SUP_TO))
		.replace(/_\{([^{}]*)\}|_(\w)/g, (_m, a?: string, b?: string) => shift(a ?? b ?? "", SUB_FROM, SUB_TO))
		.replace(/[{}]/g, "");
}

// ── sources and citations ──

export interface Source {
	id: string;
	author: string;
	year: string;
	title: string;
	publisher: string;
}
export type CitationStyle = "APA" | "MLA" | "Chicago" | "IEEE";

const surname = (a: string) => (a.includes(",") ? a.split(",")[0] : (a.trim().split(/\s+/).pop() ?? a)).trim();

// The mark in the text: (Smith, 2020), (Smith), (Smith 2020) or [2]
export function citation(s: Source, style: CitationStyle, n: number): string {
	const a = surname(s.author);
	return style === "APA" ? `(${a}, ${s.year})` : style === "MLA" ? `(${a})` : style === "Chicago" ? `(${a} ${s.year})` : `[${n}]`;
}

// The order of the reference list: by author for APA, MLA and Chicago; for IEEE the cited ones as first cited, then the rest as added.
export function listOrder(sources: Source[], style: CitationStyle, cited: string[] = []): Source[] {
	const rank = (s: Source) => (cited.includes(s.id) ? cited.indexOf(s.id) : cited.length);
	return [...sources].sort((a, b) => (style === "IEEE" ? rank(a) - rank(b) : a.author.localeCompare(b.author)));
}

// The reference list, one line per source in `listOrder`.
export function bibliography(sources: Source[], style: CitationStyle, cited: string[] = []): string[] {
	return listOrder(sources, style, cited).map((s, i) => {
		if (style === "APA") return `${s.author} (${s.year}). ${s.title}.${s.publisher ? ` ${s.publisher}.` : ""}`;
		if (style === "IEEE") return `[${i + 1}] ${s.author}, "${s.title},"${s.publisher ? ` ${s.publisher},` : ""} ${s.year}.`;
		return `${s.author}. ${s.title}.${s.publisher ? ` ${s.publisher},` : ""} ${s.year}.`;
	});
}

// The mark values that tie a citation (`cite|id|nonce`) and a reference list line (`bib|id`) to a source.
export const citationValue = (id: string): string => `cite|${id}|${Math.random().toString(36).slice(2, 7)}`;
export const referenceValue = (id: string): string => `bib|${id}`;
export const isReference = (value: string): boolean => value.startsWith("cite|") || value.startsWith("bib|");

export function readSources(map: { entries(): IterableIterator<[string, unknown]>; get(key: string): unknown }): { sources: Source[]; style: CitationStyle } {
	return { sources: [...map.entries()].filter(([k]) => k !== "$style").map(([, v]) => v as Source), style: (map.get("$style") as CitationStyle) || "APA" };
}

// The marked stretches of the text, in document order; struck-out (suggested deletion) words are not counted.
function referenceRuns(doc: PmNode) {
	const runs: { from: number; to: number; value: string; node: PmNode }[] = [];
	doc.descendants((node, pos) => {
		const value = String(node.marks.find((m) => m.type.name === "contentControl")?.attrs.stringValue ?? "");
		if (!node.isText || !isReference(value) || node.marks.some((m) => m.type.name === "deletion")) return;
		const last = runs[runs.length - 1];
		if (last && last.to === pos && last.value === value) last.to = pos + node.nodeSize;
		else runs.push({ from: pos, to: pos + node.nodeSize, value, node });
	});
	return runs;
}

const sourceIn = (value: string) => value.split("|")[1];

// The ids of the sources the text cites, in the order each first appears.
export const citedOrder = (doc: PmNode): string[] => [...new Set(referenceRuns(doc).filter((r) => r.value.startsWith("cite|")).map((r) => sourceIn(r.value)))];

// Rewrites every citation and inserted reference list line for the current style and citation order, as one change.
// ponytail: only marked words are rewritten (hand edits inside them are lost), the list's heading and missing lines are not added, and a
// citation read back from a saved file is plain text that no longer renumbers; keeping that needs a field in the file writers.
export function refreshCitations(view: { state: EditorState; dispatch: (tr: Transaction) => void } | undefined, map: Parameters<typeof readSources>[0]): void {
	if (!view) return;
	const { sources, style } = readSources(map);
	const runs = referenceRuns(view.state.doc);
	const cited = citedOrder(view.state.doc);
	const list = listOrder(sources, style, cited);
	const lines = bibliography(sources, style, cited);
	const place = (id: string) => list.findIndex((s) => s.id === id);
	const known = runs.filter((r) => place(sourceIn(r.value)) >= 0);
	const entries = known.filter((r) => r.value.startsWith("bib|"));
	const ids = entries.map((r) => sourceIn(r.value));
	// Lines are re-sorted among themselves, unless the list was inserted twice.
	const sorted = new Set(ids).size === ids.length ? [...ids].sort((a, b) => place(a) - place(b)) : ids;
	const tr = view.state.tr;
	// Back to front, so earlier positions stay right.
	for (const run of known.reverse()) {
		const slot = entries.indexOf(run);
		const id = slot < 0 ? sourceIn(run.value) : sorted[slot];
		const value = slot < 0 ? run.value : referenceValue(id);
		const text = slot < 0 ? citation(list[place(id)], style, place(id) + 1) : lines[place(id)];
		if (value === run.value && view.state.doc.textBetween(run.from, run.to) === text) continue;
		const mark = view.state.schema.marks.contentControl.create({ stringValue: value });
		tr.replaceWith(run.from, run.to, view.state.schema.text(text, mark.addToSet(run.node.marks)));
	}
	// The meta keeps Suggesting from marking a renumber as new words, which Reject would then remove.
	if (tr.docChanged) view.dispatch(tr.setMeta(reviewKey, "cite"));
}

// ── index ──

// The words the writer marked (highlighted), in alphabetical order
export function indexEntries(blocks: { content?: unknown; children?: unknown[] }[]): string[] {
	const seen = new Set<string>();
	const walk = (list: { content?: unknown; children?: unknown[] }[]) => {
		for (const b of list) {
			if (Array.isArray(b.content)) for (const r of b.content as { text?: string; styles?: Record<string, unknown> }[]) if (r.styles?.backgroundColor && r.text?.trim()) seen.add(r.text.trim());
			if (Array.isArray(b.children)) walk(b.children as never);
		}
	};
	walk(blocks);
	return [...seen].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

// ── mail merge ──

// Rows from comma-separated text with a header line; "quoted, fields" and "" inside quotes are understood
export function parseCsv(text: string): Record<string, string>[] {
	// A list of objects (JSON) is taken as it is
	if (text.trimStart().startsWith("[")) {
		try {
			const list = JSON.parse(text) as unknown;
			if (Array.isArray(list)) return list.filter((r) => r && typeof r === "object").map((r) => Object.fromEntries(Object.entries(r as object).map(([k, v]) => [k, String(v ?? "")])));
		} catch {
			return [];
		}
	}
	// Cells copied from a Sheet or a spreadsheet are separated by tabs
	const sep = text.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : ",";
	const rows: string[][] = [];
	let row: string[] = [];
	let cur = "";
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') {
				cur += '"';
				i++;
			} else if (c === '"') quoted = false;
			else cur += c;
		} else if (c === '"') quoted = true;
		else if (c === sep) {
			row.push(cur);
			cur = "";
		} else if (c === "\n" || c === "\r") {
			if (c === "\r" && text[i + 1] === "\n") i++;
			row.push(cur);
			rows.push(row);
			row = [];
			cur = "";
		} else cur += c;
	}
	if (cur !== "" || row.length) {
		row.push(cur);
		rows.push(row);
	}
	const [head, ...rest] = rows.filter((r) => r.some((c) => c.trim() !== ""));
	return head ? rest.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()]))) : [];
}

// The row's address parts (name, street, city, region, postcode, country) one per line, found by common header names; "" when the row has none
export function addressBlock(row: Record<string, string>): string {
	const col = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase().replace(/[\s_]+/g, ""), v.trim()]));
	const get = (...names: string[]) => names.map((n) => col.get(n)).find((v) => v) ?? "";
	const name = get("name", "fullname") || [get("first", "firstname"), get("last", "lastname", "surname")].filter(Boolean).join(" ");
	return [name, get("street", "address", "address1", "addressline1"), get("address2", "addressline2"), get("city", "town"), get("region", "state", "province", "county"), get("postcode", "postalcode", "zip", "zipcode"), get("country")].filter(Boolean).join("\n");
}

const fill = (s: string, row: Record<string, string>, esc = (v: string) => v) =>
	s.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k: string) => (row[k] !== undefined ? esc(row[k]) : k.toLowerCase() === "addressblock" && addressBlock(row) ? esc(addressBlock(row)) : m));

type Blk = { id?: string; type?: string; props?: Record<string, unknown>; content?: unknown; children?: Blk[] };
const merged = (b: Blk, row: Record<string, string>): Blk => {
	const { id: _id, ...rest } = b;
	const content =
		typeof b.content === "string"
			? fill(b.content, row)
			: Array.isArray(b.content)
				? b.content.map((r: { type?: string; text?: string } | string) => (typeof r === "string" ? fill(r, row) : r.type === "text" && r.text ? { ...r, text: fill(r.text, row) } : r))
				: b.content && typeof b.content === "object"
					? JSON.parse(fill(JSON.stringify(b.content), row, (v) => JSON.stringify(v).slice(1, -1)))
					: b.content;
	return { ...rest, content, children: b.children?.map((c) => merged(c, row)) };
};

// One copy of the blocks per row with {{field}} filled in; every copy after the first starts on a new page
export function mailMerge(blocks: Blk[], rows: Record<string, string>[]): Blk[] {
	return rows.flatMap((row, i) => {
		const copy = blocks.map((b) => merged(b, row));
		if (i > 0 && copy[0]) copy[0] = { ...copy[0], props: { ...copy[0].props, pageBreakBefore: true } };
		return copy;
	});
}
