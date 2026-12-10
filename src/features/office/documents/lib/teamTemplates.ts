// Team templates: .docx and .odt files directly in the workspace's top-level Templates folder, offered as starting points for a new document.
// ponytail: .md templates are left out; the Documents page has no Markdown-to-document step on the TypeScript side, only a file copy.

export const TEAM_PREFIX = "team:";

export interface TeamTemplate {
	id: string;
	label: string;
	group: string;
}

export function teamTemplates(files: readonly { name: string; path: string }[]): TeamTemplate[] {
	return files
		.map((f) => ({ name: f.name, rel: f.path.replace(/^\/+/, "") }))
		.filter((f) => /^Templates\/[^/]+$/.test(f.rel) && /\.(docx|odt)$/i.test(f.name))
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((f) => ({ id: TEAM_PREFIX + f.rel, label: f.name.replace(/\.[^.]+$/, ""), group: "Team templates" }));
}
