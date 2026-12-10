import { useEffect, useState } from "react";

// A number that goes up once the text has been left alone for a moment after a change, for what is read from the whole document
// (word count, headings): reading it on every key made typing in a long one slow
export function useEdits(editor: { onChange: (f: () => void) => (() => void) | void }, quiet = 400): number {
	const [edits, setEdits] = useState(0);
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const off = editor.onChange(() => {
			clearTimeout(timer);
			timer = setTimeout(() => setEdits((n) => n + 1), quiet);
		});
		return () => {
			off?.();
			clearTimeout(timer);
		};
	}, [editor, quiet]);
	return edits;
}
