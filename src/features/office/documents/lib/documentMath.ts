// Draws an equation's source (LaTeX or the linear form) as native MathML. Nodes are built with the DOM, never from markup, since the
// source comes from files; `null` means it cannot be drawn and the text shows instead.
// ponytail: only fractions, roots, scripts, brackets, function names and `SYMBOLS`; matrices, accents, n-ary limits above and below,
// `\mathrm`/`\text` and other commands fall back to text. Move to the Rust parser's tree if files need more.

import { SYMBOLS } from "@/features/office/documents/lib/documentReferences";

const NS = "http://www.w3.org/1998/Math/MathML";
const MAX_LENGTH = 500;
const MAX_DEPTH = 20;
const FUNCTIONS = /^(?:arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|ln|exp|lim|max|min|det|gcd)$/;
// Characters that mean a structure this does not draw.
const UNDRAWN = "&#%$~\"@}^_■█▒┬┴▭〖〗¦";

interface Item {
	node: Element;
	// Part of an operand: letters, numbers and groups written together.
	word: boolean;
	spaced: boolean;
	// The contents of round brackets, which a fraction or a script drops in the linear form.
	inner?: Element[];
}

function el(tag: string, ...children: (Element | string)[]): Element {
	const node = document.createElementNS(NS, tag);
	node.append(...children);
	return node;
}

const group = (nodes: Element[]) => (nodes.length === 1 ? nodes[0] : el("mrow", ...nodes));
const bare = (i: Item) => (i.inner ? group(i.inner) : i.node);

export function equationMath(source: string): Element | null {
	if (!source.trim() || source.length > MAX_LENGTH) return null;
	// The same test as `controls.rs`, so the page reads the source as the file does.
	const linear = !source.includes("\\");
	const chars = [...source];
	let at = 0;
	let depth = 0;
	const fail = (): never => {
		throw new Error("undrawable");
	};
	const skip = () => {
		const start = at;
		while (/\s/.test(chars[at] ?? "")) at++;
		return at > start;
	};
	const match = (re: RegExp) => {
		const m = re.exec(chars.slice(at).join(""))?.[0] ?? "";
		at += [...m].length;
		return m;
	};

	function row(end: string): Element[] {
		const items: Item[] = [];
		for (;;) {
			const spaced = skip();
			const c = chars[at];
			if (c === undefined) {
				if (end) fail();
				break;
			}
			if (c === end) {
				at++;
				break;
			}
			if (linear && c === "/") {
				at++;
				items.push(fraction(items));
				continue;
			}
			const item = scripted(false);
			if (item) items.push({ ...item, spaced });
		}
		return items.map((i) => i.node);
	}

	// Takes the operand before the slash off the row and reads the one after it.
	function fraction(items: Item[]): Item {
		const operand = (list: Item[]) => (list.length === 1 ? bare(list[0]) : group(list.map((i) => i.node)));
		let from = items.length;
		while (from > 0 && items[from - 1].word) {
			from--;
			if (items[from].spaced) break;
		}
		const top = items.splice(from);
		const under: Item[] = [];
		skip();
		do {
			const item = scripted(false);
			if (!item?.word) fail();
			under.push(item!);
		} while (/[\p{L}\p{N}(]/u.test(chars[at] ?? ""));
		if (!top.length) fail();
		return { node: el("mfrac", operand(top), operand(under)), word: true, spaced: top[0].spaced };
	}

	// One thing with the scripts that follow it; `null` for what draws nothing.
	function scripted(single: boolean): Item | null {
		const base = atom(single);
		if (!base || single) return base;
		let sub: Element | undefined;
		let sup: Element | undefined;
		for (;;) {
			const save = at;
			skip();
			const c = chars[at];
			if (c === "_" && !sub) {
				at++;
				sub = argument();
			} else if (c === "^" && !sup) {
				at++;
				sup = argument();
			} else {
				at = save;
				break;
			}
		}
		if (!sub && !sup) return base;
		const node = sub && sup ? el("msubsup", base.node, sub, sup) : sub ? el("msub", base.node, sub) : el("msup", base.node, sup!);
		return { node, word: base.word, spaced: false };
	}

	// What a script, a fraction or a root applies to: a group, or one token.
	function argument(brackets = linear): Element {
		skip();
		const item = scripted(true) ?? fail();
		return brackets ? bare(item) : item.node;
	}

	function atom(single: boolean): Item | null {
		if (++depth > MAX_DEPTH) fail();
		const item = read(single);
		depth--;
		return item;
	}

	function read(single: boolean): Item | null {
		const word = (node: Element): Item => ({ node, word: true, spaced: false });
		const op = (t: string): Item => ({ node: el("mo", t), word: false, spaced: false });
		const c = chars[at] ?? fail();
		if (/\d/.test(c)) return word(el("mn", match(single && !linear ? /^\d/ : /^\d+(\.\d+)?/)));
		if (/\p{L}/u.test(c)) {
			const run = linear && !single ? /^[A-Za-z]+/.exec(chars.slice(at).join(""))?.[0] : undefined;
			if (run && FUNCTIONS.test(run)) {
				at += run.length;
				return word(el("mi", run));
			}
			at++;
			return word(el("mi", c));
		}
		at++;
		if (c === "{") return word(el("mrow", ...row("}")));
		if (c === "(") {
			const inner = row(")");
			return { ...word(el("mrow", el("mo", "("), ...inner, el("mo", ")"))), inner };
		}
		if (c === "√") return word(el("msqrt", argument(true)));
		if (c === "\\") return command(match(/^[A-Za-z]+/));
		if (c === "∞" || c === "∂") return word(el("mi", c));
		if (UNDRAWN.includes(c)) fail();
		return op(c === "-" ? "−" : c);

		function command(name: string): Item | null {
			if (name === "frac") return word(el("mfrac", argument(false), argument(false)));
			if (name === "sqrt") {
				skip();
				if (chars[at] !== "[") return word(el("msqrt", argument(true)));
				at++;
				const index = group(row("]"));
				return word(el("mroot", argument(false), index));
			}
			// The bracket after them is drawn as any other; a dot stands for none.
			if (name === "left" || name === "right") {
				skip();
				if (chars[at] === ".") at++;
				return null;
			}
			if (FUNCTIONS.test(name)) return word(el("mi", name));
			if (!Object.prototype.hasOwnProperty.call(SYMBOLS, name)) fail();
			const symbol = SYMBOLS[name];
			return /[\p{L}∞∂]/u.test(symbol) ? word(el("mi", symbol)) : op(symbol);
		}
	}

	try {
		const math = el("math", ...row(""));
		math.setAttribute("contenteditable", "false");
		return math;
	} catch {
		return null;
	}
}
