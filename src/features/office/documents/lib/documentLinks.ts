// [[Note]] links inside Documents: the text that looks like one, opening it, and the Documents that link to a file.
// Reuses the Markdown note links (`notes/lib/links`); a Document is a NoteRef like a note is.
//
// Link kinds: [[Note]] and [[Target|shown]] resolve to a note, else to a Document, by title or file name. Also
// [[task:ID]], [[card:ID]] and [[file:path/in/workspace]], which open that task, card or file (not checked to exist).
// ponytail: backlinks come from a scan of the saved files (not the live edits of other open documents), at most MAX_FILES
// of each kind, re-read when the file or list changes; no index. Upgrade path: a link index kept by the backend.

import { officeFileLines } from "@/features/office/lib/api";
import { findBacklinks, resolveLink, type NoteRef } from "@/features/notes/lib/links";
import { editorRouteFor, isOfficeDocument } from "@/lib/editor/languages";
import { routeOf } from "@/lib/p2p/presence";
import { listWorkspaceFiles, readWorkspaceFile, searchWorkspaceFiles } from "@/lib/tauri";
import { LAYOUT, isIn } from "@/lib/workspaceLayout";

export const MAX_FILES = 200;
const bare = (p: string) => p.replace(/^\/+/, "");

// The Documents of the workspace, as NoteRefs whose path is workspace-relative
export async function workspaceDocuments(workspacePath: string): Promise<NoteRef[]> {
	const all = await searchWorkspaceFiles(workspacePath).catch(() => []);
	return (all ?? []).filter((f) => isOfficeDocument(f.name) && isIn(f.path, LAYOUT.documents)).map((f) => ({ path: bare(f.path), name: f.name }));
}

// The text of each Document, for findBacklinks (a file that cannot be read has no links)
export function readDocuments(workspacePath: string, docs: NoteRef[]) {
	return Promise.all(docs.slice(0, MAX_FILES).map(async (note) => ({ note, text: (await officeFileLines(workspacePath, bare(note.path)).catch(() => [])).join("\n") })));
}

// The Documents and notes that link to `self` (a Document)
export async function documentBacklinks(workspacePath: string, self: NoteRef): Promise<{ documents: NoteRef[]; notes: NoteRef[] }> {
	const [docs, notes] = await Promise.all([workspaceDocuments(workspacePath), listWorkspaceFiles(workspacePath, "notes").catch(() => [])]);
	const noteRefs = notes.filter((f) => !f.is_dir).slice(0, MAX_FILES);
	const [docTexts, noteTexts] = await Promise.all([
		readDocuments(workspacePath, docs),
		Promise.all(noteRefs.map(async (note) => ({ note, text: await readWorkspaceFile(workspacePath, bare(note.path)).catch(() => "") }))),
	]);
	return { documents: findBacklinks(self, docTexts), notes: findBacklinks(self, noteTexts) };
}

// Opens what [[target]] names: a note, else a task, card or file by its prefix, else a Document; says so when there is none
export async function openLink(workspacePath: string, target: string, go: (route: string) => void, say: (text: string) => void) {
	const notes = (await listWorkspaceFiles(workspacePath, "notes").catch(() => [])).filter((f) => !f.is_dir);
	const note = resolveLink(target, notes);
	if (note) return go(`/workspace/notes?open=${encodeURIComponent(note.path)}`);
	// A note whose title is literally "task:x" wins (checked above); otherwise the prefix decides
	const [, kind, rest] = /^(task|card|file):\s*(.+)$/i.exec(target) ?? [];
	if (kind?.toLowerCase() === "task") return go(`/workspace/tasks?open=${encodeURIComponent(rest)}`);
	if (kind?.toLowerCase() === "card") return go(`/workspace/kanban?open=${encodeURIComponent(rest)}`);
	if (kind) {
		// As the file browser opens it: by the page for its type, the path with a leading slash; deeper notes and files with no page open as text
		const rel = bare(rest.trim());
		let page = editorRouteFor(rel.split("/").pop() ?? rel);
		if ((page === "notes" && !/^(notes|files)\/[^/]+$/.test(rel)) || page === "system") page = "editor";
		return go(`${routeOf(page)}?open=${encodeURIComponent(`/${rel}`)}`);
	}
	const doc = resolveLink(target, await workspaceDocuments(workspacePath));
	if (doc) return go(`/workspace/office/documents?open=${encodeURIComponent(doc.path)}`);
	say(`No note called ${target}`);
}
