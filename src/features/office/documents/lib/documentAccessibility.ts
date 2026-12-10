// What makes a document hard to use with a screen reader or without sight, found in the blocks of the editor: a picture with no description,
// headings that skip a level or say nothing, a table with no header row, a link whose text says nothing about where it goes, and blank
// paragraphs used as spacing. Each problem names the block it is in, so the editor can go there.

import type { BlockLike, Inline, LinkRun, Run, TableContent } from "@/features/office/documents/lib/documentFind";

export type ProblemKind = "picture" | "heading-order" | "heading-empty" | "table-header" | "link-text" | "blank-lines" | "contrast";

// A one-click repair: `update` gives the patch to hand to editor.updateBlock; with `input`, the person types the value first (`initial` pre-fills it)
export interface Fix {
	label: string;
	input?: { label: string; initial: string };
	update: (value: string) => Record<string, unknown>;
}

export interface Problem {
	kind: ProblemKind;
	blockId: string;
	message: string;
	how: string;
	fix?: Fix;
}

const hostOf = (href: string) => {
	try {
		return new URL(/^[a-z][a-z0-9+.-]*:/i.test(href) ? href : `https://${href}`).hostname.replace(/^www\./i, "");
	} catch {
		return "";
	}
};

type Block = BlockLike & { props?: Record<string, unknown> };

// The names the editor gives a picture when nobody described it: nothing, a file name, or the kind of shape
const GENERIC_PICTURE = /^(image|picture|photo|graphic|screenshot|rect|round|ellipse|triangle|arrow|line)\s*\d*$/i;
const FILE_NAME = /\.(png|jpe?g|gif|webp|bmp|svg|tiff?)$/i;

export const hasDescription = (name: unknown): boolean => {
	const text = typeof name === "string" ? name.trim() : "";
	return text.length > 0 && !GENERIC_PICTURE.test(text) && !FILE_NAME.test(text);
};

// Link text that tells a person nothing when links are read out of the page one after the other
const VAGUE_LINK = /^(click here|here|this|link|this link|read more|more|learn more|see more|go)$/i;
const looksLikeUrl = (text: string) => /^(https?:\/\/|www\.)\S+$/i.test(text.trim());

const textOfRuns = (runs: Run[]) => runs.map((r) => r.text).join("");
const isLink = (i: Inline): i is LinkRun => i.type === "link";

function isBlank(b: Block): boolean {
	if (b.type !== "paragraph") return false;
	const content = Array.isArray(b.content) ? b.content : [];
	return content.every((c) => (isLink(c) ? textOfRuns(c.content) : c.text).trim() === "") && (b.children ?? []).length === 0;
}

function textOfBlock(b: Block): string {
	const content = Array.isArray(b.content) ? b.content : [];
	return content.map((c) => (isLink(c) ? textOfRuns(c.content) : c.text)).join("");
}

// BlockNote's palette names, as the editor draws them (light theme)
const NAMED_TEXT: Record<string, string> = { gray: "#9b9a97", brown: "#64473a", red: "#e03e3e", orange: "#d9730d", yellow: "#dfab01", green: "#4d6461", blue: "#0b6e99", purple: "#6940a5", pink: "#ad1a72" };
const NAMED_BACK: Record<string, string> = { gray: "#ebeced", brown: "#e9e5e3", red: "#fbe4e4", orange: "#f6e9d9", yellow: "#fbf3db", green: "#ddedea", blue: "#ddebf1", purple: "#eae4f2", pink: "#f4dfeb" };

// #rgb, #rrggbb, rgb()/rgba() or a palette name to [r, g, b]; anything else is undefined
function parseColour(value: unknown, names: Record<string, string>): [number, number, number] | undefined {
	if (typeof value !== "string") return undefined;
	const v = (names[value.trim().toLowerCase()] ?? value).trim();
	let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
	if (m) {
		const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
		return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
	}
	m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v);
	return m ? ([m[1], m[2], m[3]].map((n) => Math.min(255, Number(n))) as [number, number, number]) : undefined;
}

const luminance = ([r, g, b]: [number, number, number]) => {
	const [R, G, B] = [r, g, b].map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * R + 0.7152 * G + 0.0722 * B;
};

// WCAG contrast ratio of two colours, 1 to 21; undefined when either cannot be read
export function contrastRatio(fg: string, bg: string): number | undefined {
	const f = parseColour(fg, NAMED_TEXT);
	const b = parseColour(bg, NAMED_BACK);
	if (!f || !b) return undefined;
	const [hi, lo] = [luminance(f), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

// Text with its own colour that is too faint against its highlight (or the white page). ponytail: the page is always taken as white
export function contrastProblems(blocks: BlockLike[]): Problem[] {
	const out: Problem[] = [];
	const walk = (list: Block[]) => {
		for (const b of list) {
			if (Array.isArray(b.content)) {
				for (const c of b.content) {
					const runs = isLink(c) ? c.content : [c];
					for (const r of runs) {
						const s = r.styles ?? {};
						if (!r.text?.trim() || typeof s.textColor !== "string" || s.textColor === "default") continue;
						const back = typeof s.backgroundColor === "string" && s.backgroundColor !== "default" ? s.backgroundColor : "#ffffff";
						const ratio = contrastRatio(s.textColor, back);
						if (ratio === undefined) continue;
						const large = parseFloat(String(s.fontSize ?? "")) >= 18 && /pt$/i.test(String(s.fontSize));
						const need = large ? 3 : 4.5;
						if (ratio < need) out.push({ kind: "contrast", blockId: b.id, message: `Low contrast (ratio ${ratio.toFixed(1)}:1, needs ${need}:1): "${r.text.trim().slice(0, 40)}".`, how: "Pick a darker text colour or a lighter highlight, so that the text can be read." });
					}
				}
			}
			if (b.children?.length) walk(b.children as Block[]);
		}
	};
	walk(blocks as Block[]);
	return out;
}

export function accessibilityProblems(blocks: BlockLike[]): Problem[] {
	const out: Problem[] = [];
	let lastLevel = 0;
	let blanks = 0;
	const walk = (list: Block[]) => {
		for (const b of list) {
			if (b.type === "image" && !hasDescription(b.props?.name)) {
				out.push({ kind: "picture", blockId: b.id, message: "A picture has no description.", how: "Select it and give it a description with Alt Text on the Insert tab.", fix: { label: "Add Description", input: { label: "Description", initial: "" }, update: (v) => ({ props: { name: v.trim() } }) } });
			}
			if (b.type === "heading") {
				const level = Number(b.props?.level ?? 1);
				if (textOfBlock(b).trim() === "") out.push({ kind: "heading-empty", blockId: b.id, message: "A heading has no text.", how: "Write the heading, or turn it into a plain paragraph." });
				else if (level > lastLevel + 1) out.push({ kind: "heading-order", blockId: b.id, message: `A heading skips from level ${lastLevel || "none"} to level ${level}: "${textOfBlock(b).trim().slice(0, 40)}".`, how: `Use level ${lastLevel + 1} here, so that someone moving by headings does not miss a part.`, fix: { label: `Set To H${lastLevel + 1}`, update: ((to) => () => ({ props: { level: to } }))(lastLevel + 1) } });
				if (textOfBlock(b).trim() !== "") lastLevel = level;
			}
			if (b.type === "table") {
				const table = b.content as TableContent & { headerRows?: number };
				if (!table?.headerRows) out.push({ kind: "table-header", blockId: b.id, message: "A table has no header row.", how: "Turn on Header Row in the table's design, so that each cell can be read with its column's name.", fix: { label: "Make First Row A Header", update: () => ({ content: { ...table, headerRows: 1 } }) } });
			}
			if (Array.isArray(b.content)) {
				const inlines = b.content;
				inlines.forEach((c, at) => {
					if (!isLink(c)) return;
					const text = textOfRuns(c.content).trim();
					if (!VAGUE_LINK.test(text) && !looksLikeUrl(text)) return;
					const styles = c.content[0]?.styles ?? {};
					const update = (v: string) => ({ content: inlines.map((x, i) => (i === at ? { ...c, content: [{ type: "text", text: v.trim(), styles }] } : x)) });
					out.push({ kind: "link-text", blockId: b.id, message: `A link reads "${text.slice(0, 40)}", which does not say where it goes.`, how: "Make the link text say what is at the other end.", fix: { label: "Change Link Text", input: { label: "Link text", initial: hostOf(c.href) }, update } });
				});
			}
			// Two or more blank paragraphs in a row are spacing made with the Enter key
			if (isBlank(b)) {
				blanks++;
				if (blanks === 2) out.push({ kind: "blank-lines", blockId: b.id, message: "Blank paragraphs are used to make space.", how: "Use paragraph spacing or a page break instead; a screen reader reads each blank line as 'blank'." });
			} else blanks = 0;
			if (b.children?.length) walk(b.children as Block[]);
		}
	};
	walk(blocks as Block[]);
	return [...out, ...contrastProblems(blocks)];
}
