import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const officeFileLines = vi.fn(async (_p: string, _rel: string) => ["Shared line", "Only in the other"]);
const versions: unknown[] = [];
const versionLines = vi.fn(async (_p: string, _id: number, _ext: string): Promise<string[]> => []);
vi.mock("@/lib/tauri", () => ({ listFileVersions: async () => [...versions].reverse() }));
vi.mock("@/features/office/lib/api", () => ({
	officeVersionLines: (p: string, id: number, ext: string) => versionLines(p, id, ext),
	officeFileLines: (p: string, rel: string) => officeFileLines(p, rel),
}));

import CompareDialog from "@/features/office/documents/components/CompareDialog";

afterEach(cleanup);

describe("comparing with another document", () => {
	it("offers the other documents, reads the one chosen and shows what differs", async () => {
		render(<CompareDialog workspacePath="/ws" rel="office/documents/A.docx" others={[{ name: "B.docx", rel: "/office/documents/B.docx" }]} lines={() => ["Shared line", "Only in this one"]} onClose={() => {}} />);
		fireEvent.click(screen.getByLabelText("Another document"));
		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
		expect(officeFileLines).toHaveBeenCalledWith("/ws", "office/documents/B.docx");
		expect(screen.getByRole("status").textContent).toMatch(/insertion/);
		// The words only this document has are marked as added, and the other's as deleted
		const all = (tag: string) => Array.from(document.body.querySelectorAll(tag)).map((n) => n.textContent).join(" ");
		expect(all("ins")).toContain("this");
		expect(all("del")).toContain("other");
	});

	it("offers a comparison with the version from before the last visit", async () => {
		versions.push({ id: 7, createdAt: "2026-01-01T00:00:00Z", source: "save", label: null, author: null }, { id: 8, createdAt: "2026-03-01T00:00:00Z", source: "save", label: null, author: null });
		versionLines.mockResolvedValueOnce(["Old line"]);
		render(<CompareDialog workspacePath="/ws" rel="a.docx" others={[]} lastSeen={Date.parse("2026-02-01T00:00:00Z")} lines={() => ["New line"]} onClose={() => {}} />);
		fireEvent.click(await screen.findByRole("button", { name: /Since I was last here/ }));
		await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
		expect(versionLines).toHaveBeenCalledWith("/ws", 7, "docx");
		versions.length = 0;
	});

	it("has no choice to make when there is no other document", () => {
		render(<CompareDialog workspacePath="/ws" rel="a.docx" others={[]} lines={() => []} onClose={() => {}} />);
		expect(screen.queryByLabelText("Another document")).toBeNull();
	});
});
