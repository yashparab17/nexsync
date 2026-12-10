// Pages for a document that is edited as one flow: where each top-level block would sit, and how far to push it down so that no block
// straddles the gap between two pages. Pure arithmetic, so it can be tested without a browser; `usePagination` applies it to the page.

export interface Measured {
	// Where the block starts and how tall it is, with no pushing applied (pixels from the top of the text)
	top: number;
	height: number;
	// A heading: it stays on the page of the block after it
	keepNext?: boolean;
	// How far down the block its first line (or a table's first row) ends: what a heading before it needs on its page
	first?: number;
	// The space after the block, part of its height: like Word, it may hang below the end of the page
	after?: number;
	// The block starts a page (a page or section break before it); "even" and "odd" start it on such a page number
	breakBefore?: boolean | "even" | "odd";
	// The page the block is laid out on, when sections differ (given for every block or for none)
	page?: PageGeometry;
	// A table: where each row starts and ends, from the top of the table. Like Word, a table that runs over the end of a page goes on
	// on the next from the first row that does not fit.
	rows?: [number, number][];
	// The first block of a section whose text sits in the middle ("c") or at the bottom ("b") of its page when the section fits on one
	valign?: string;
}

// One page's text height, and what lies before it and after it: the margins, with the space between sheets counted after (pixels)
export interface PageGeometry {
	room: number;
	before: number;
	after: number;
}

export interface Paginated {
	// How far to push each block down (pixels of extra space above it)
	push: number[];
	// For a table broken over two pages: the first row on the next page, and how far it and the rows after it move down
	split: ({ at: number; px: number } | null)[];
	pages: number;
	// Each page's geometry, only when the blocks carry one
	sheets?: PageGeometry[];
}

// `room` is the height of the text on one page; `gap` is everything between the end of the text on one page and the start of the text on
// the next (bottom margin, the space between the sheets, top margin). A block taller than a page is left to run across the gap.
// `Measured.page` overrides both for sections whose pages differ.
// ponytail: even and odd count sheets, not restarted page numbers.
export function paginate(blocks: Measured[], room: number, gap: number): Paginated {
	const plain: PageGeometry = { room, before: 0, after: gap };
	// Where each page's text starts, and its geometry
	const starts = [0];
	const sheets = [blocks[0]?.page ?? plain];
	const nextStart = (g: PageGeometry) => {
		const last = sheets.length - 1;
		return starts[last] + sheets[last].room + sheets[last].after + g.before;
	};
	const newPage = (g: PageGeometry) => {
		starts.push(nextStart(g));
		sheets.push(g);
	};
	const push: number[] = [];
	const split: Paginated["split"] = [];
	let shift = 0;
	let end = 0;
	for (const [i, b] of blocks.entries()) {
		// A heading is moved together with the start of the block that follows it (its first line, or first row), as Word keeps it;
		// headings in a row are kept together with the first line after the last of them
		let j = i;
		while (blocks[j].keepNext && j + 1 < blocks.length && j - i < 8) j++;
		const geo = b.page ?? plain;
		// Only a table (or a block taller than a page) can begin on one page and go on to the next; anything else moves whole, so
		// all of it has to fit with the heading
		const whole = blocks[j].height - (blocks[j].after ?? 0);
		const need = !blocks[j].rows && whole <= geo.room ? whole : (blocks[j].first ?? blocks[j].height);
		const height = j > i ? Math.min(geo.room, blocks[j].top + need - b.top) : b.height;
		let y = b.top + shift;
		while (y >= nextStart(geo)) newPage(geo);
		const p = sheets.length - 1;
		const start = starts[p];
		// A section that starts at the very top of a page already made takes it
		if (b.breakBefore && y - start <= 0.5) sheets[p] = geo;
		const full = sheets[p].room;
		// The distance down to the start of the next page, which is made here
		const turn = () => {
			newPage(geo);
			return starts[starts.length - 1] - y;
		};
		let extra = 0;
		let cut: { at: number; px: number } | null = null;
		if (b.breakBefore && y - start > 0.5) {
			// A page or section break
			// (an even or odd start leaves a page blank when the next one has the wrong number)
			if (typeof b.breakBefore === "string" && (p + 2) % 2 !== (b.breakBefore === "even" ? 0 : 1)) newPage(sheets[p]);
			extra = turn();
		} else if (y - start >= full) {
			// Starts in the gap
			extra = turn();
		} else if ((height <= geo.room || b.rows) && y - start + height - (j === i ? (b.after ?? 0) : 0) > full) {
			// Would run over the end of the page: a table breaks before its first row that does not fit, anything else moves on whole
			// ponytail: a table is broken once; one longer than two pages runs across the second gap
			const fits = j === i && b.rows ? b.rows.filter(([, bottom]) => y - start + bottom <= full).length : 0;
			if (fits > 0 && fits < b.rows!.length) cut = { at: fits, px: nextStart(geo) - (y + b.rows![fits][0]) };
			else if (height <= geo.room) extra = turn();
		}
		y += extra;
		if (b.valign === "c" || b.valign === "b") {
			// The section runs to the next break; when it fits on the page, its text is moved down to the middle or the bottom
			let j = i + 1;
			while (j < blocks.length && !blocks[j].breakBefore) j++;
			const used = blocks[j - 1].top + blocks[j - 1].height - b.top;
			if (used <= geo.room && (extra > 0 || y - starts[p] < 0.5)) {
				const free = geo.room - used;
				const more = b.valign === "c" ? free / 2 : free;
				extra += more;
				y += more;
			}
		}
		push.push(extra);
		split.push(cut);
		shift += extra + (cut?.px ?? 0);
		const bottom = y + b.height + (cut?.px ?? 0);
		// The pages a tall block or a broken table runs onto are its own section's
		while (bottom - 1 >= nextStart(geo)) newPage(geo);
		end = Math.max(end, bottom);
	}
	const pages = Math.max(1, starts.filter((s) => s <= Math.max(end, 1) - 1).length);
	return { push, split, pages, ...(blocks.some((b) => b.page) ? { sheets: sheets.slice(0, pages) } : {}) };
}

// The page in view (from 1) when the desk is scrolled `y` down: the next one counts from half way past the one before
export function pageInView(heights: number[], y: number, gap: number): number {
	let top = 0;
	let i = 0;
	while (i < heights.length - 1 && y >= top + (heights[i] + gap) / 2) {
		top += heights[i] + gap;
		i++;
	}
	return i + 1;
}
