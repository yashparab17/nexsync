import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const documentBacklinks = vi.fn();
vi.mock("@/features/office/documents/lib/documentLinks", () => ({ documentBacklinks: (...a: unknown[]) => documentBacklinks(...a) }));

import DocumentBacklinks from "@/features/office/documents/components/DocumentBacklinks";

const Where = () => <p data-testid="where">{useLocation().pathname + useLocation().search}</p>;
const show = (rel = "/office/documents/Quarterly Review.docx") =>
	render(
		<MemoryRouter>
			<DocumentBacklinks workspacePath="/w" rel={rel} />
			<Where />
		</MemoryRouter>,
	);

afterEach(() => {
	cleanup();
	documentBacklinks.mockReset();
});

describe("Linked from", () => {
	it("lists the documents and notes that link here, and opens one on click", async () => {
		documentBacklinks.mockResolvedValue({ documents: [{ path: "office/documents/Roadmap.docx", name: "Roadmap.docx" }], notes: [{ path: "notes/Idea.md", name: "Idea.md" }] });
		show();
		expect(await screen.findByText("Roadmap")).toBeTruthy();
		expect(screen.getByText("Idea")).toBeTruthy();
		// the leading slash on the file's path is dropped before the lookup
		expect(documentBacklinks).toHaveBeenCalledWith("/w", { path: "office/documents/Quarterly Review.docx", name: "Quarterly Review.docx" });
		fireEvent.click(screen.getByText("Roadmap"));
		expect(screen.getByTestId("where").textContent).toBe("/workspace/office/documents?open=office%2Fdocuments%2FRoadmap.docx");
		fireEvent.click(screen.getByText("Idea"));
		expect(screen.getByTestId("where").textContent).toBe("/workspace/notes?open=notes%2FIdea.md");
	});

	it("tells what to write when nothing links here", async () => {
		documentBacklinks.mockResolvedValue({ documents: [], notes: [] });
		show();
		await waitFor(() => expect(documentBacklinks).toHaveBeenCalled());
		expect(await screen.findByText(/No document or note links here yet/)).toBeTruthy();
		expect(screen.getByText(/\[\[Quarterly Review\]\]/)).toBeTruthy();
	});
});
