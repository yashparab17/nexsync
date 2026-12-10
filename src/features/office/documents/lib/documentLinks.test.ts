import { describe, expect, it, vi } from "vitest";

const docs: Record<string, string[]> = {
	"office/documents/Plan.docx": ["Intro", "See [[Budget]] and [[plan|ourselves]]"],
	"office/documents/Budget.docx": ["Numbers"],
	"office/documents/Memo.docx": ["Code: `[[Budget]]`", "```", "[[Budget]]", "```"],
};
const notes: Record<string, string> = { "notes/Todo.md": "do [[budget]]", "notes/Other.md": "nothing" };
vi.mock("@/features/office/lib/api", () => ({ officeFileLines: vi.fn(async (_w: string, rel: string) => docs[rel] ?? Promise.reject(new Error("x"))) }));
vi.mock("@/lib/tauri", () => ({
	searchWorkspaceFiles: vi.fn(async () => [...Object.keys(docs), "notes/Todo.md"].map((p) => ({ name: p.split("/").pop(), path: `/${p}`, size: 0, body: "" }))),
	listWorkspaceFiles: vi.fn(async () => Object.keys(notes).map((p) => ({ name: p.split("/").pop(), path: `/${p}`, is_dir: false }))),
	readWorkspaceFile: vi.fn(async (_w: string, rel: string) => notes[rel] ?? ""),
}));

import { documentBacklinks, openLink } from "@/features/office/documents/lib/documentLinks";

const budget = { path: "office/documents/Budget.docx", name: "Budget.docx" };

describe("documentLinks", () => {
	it("finds the Documents and notes that link to a Document, not itself and not code", async () => {
		const r = await documentBacklinks("/w", budget);
		expect(r.documents.map((d) => d.name)).toEqual(["Plan.docx"]);
		expect(r.notes.map((n) => n.name)).toEqual(["Todo.md"]);
		const self = await documentBacklinks("/w", { path: "office/documents/Plan.docx", name: "Plan.docx" });
		expect(self.documents).toEqual([]);
	});

	it("opens a note first, then a Document, and says when there is neither", async () => {
		const go = vi.fn();
		const say = vi.fn();
		await openLink("/w", "todo", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/notes?open=%2Fnotes%2FTodo.md");
		await openLink("/w", "Budget", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/office/documents?open=office%2Fdocuments%2FBudget.docx");
		await openLink("/w", "Nowhere", go, say);
		expect(say).toHaveBeenCalledWith("No note called Nowhere");
	});

	it("opens tasks, cards and files by their prefix, with the slash the file routes use", async () => {
		const go = vi.fn();
		const say = vi.fn();
		await openLink("/w", "task:a b", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/tasks?open=a%20b");
		await openLink("/w", "card:c1", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/kanban?open=c1");
		await openLink("/w", "file:office/documents/Budget.docx", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/office/documents?open=%2Foffice%2Fdocuments%2FBudget.docx");
		await openLink("/w", "file:/notes/Todo.txt", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/notes?open=%2Fnotes%2FTodo.txt");
		await openLink("/w", "file:projects/p/src/a.ts", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/editor?open=%2Fprojects%2Fp%2Fsrc%2Fa.ts");
		await openLink("/w", "file:notes/deep/x.txt", go, say);
		expect(go).toHaveBeenLastCalledWith("/workspace/editor?open=%2Fnotes%2Fdeep%2Fx.txt");
		expect(say).not.toHaveBeenCalled();
	});
});
