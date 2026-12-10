import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { documentBacklinks } from "@/features/office/documents/lib/documentLinks";
import { noteTitle, type NoteRef } from "@/features/notes/lib/links";

// The other Documents and the notes that write [[this document's title]], read from the saved files when the document is opened
export default function DocumentBacklinks({ workspacePath, rel }: { workspacePath: string; rel: string }) {
	const navigate = useNavigate();
	const [found, setFound] = useState<{ documents: NoteRef[]; notes: NoteRef[] } | null>(null);
	useEffect(() => {
		let live = true;
		const bare = rel.replace(/^\/+/, "");
		void documentBacklinks(workspacePath, { path: bare, name: bare.split("/").pop() ?? bare }).then((r) => live && setFound(r));
		return () => {
			live = false;
		};
	}, [workspacePath, rel]);
	const rows: [NoteRef, string][] = [...(found?.documents ?? []).map((d): [NoteRef, string] => [d, `/workspace/office/documents?open=${encodeURIComponent(d.path)}`]), ...(found?.notes ?? []).map((n): [NoteRef, string] => [n, `/workspace/notes?open=${encodeURIComponent(n.path)}`])];
	return (
		<section aria-label="Linked from">
			<h3 className="mb-1 text-[13px] font-semibold text-muted-foreground">Linked from</h3>
			{rows.length === 0 ? (
				<p className="text-[13px] text-muted-foreground">No document or note links here yet. Write [[{noteTitle(rel.split("/").pop() ?? rel)}]] in one.</p>
			) : (
				rows.map(([ref, to]) => (
					<button key={to} type="button" onClick={() => navigate(to)} className="block w-full truncate px-2 py-1 text-left text-[13px] hover:bg-muted">
						{noteTitle(ref.name)}
					</button>
				))
			)}
		</section>
	);
}
