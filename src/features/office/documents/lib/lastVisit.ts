import type { FileVersion } from "@/types/workspace";

// When this device last had a document open, kept in localStorage (per device, not synced).
const key = (workspacePath: string, rel: string) => `nexsync.lastVisit:${workspacePath}:${rel.replace(/^\/+/, "")}`;

export function getLastVisit(workspacePath: string, rel: string): number | null {
	try {
		const n = Number(localStorage.getItem(key(workspacePath, rel)));
		return n > 0 ? n : null;
	} catch {
		return null;
	}
}

export function setLastVisit(workspacePath: string, rel: string, at = Date.now()) {
	try {
		localStorage.setItem(key(workspacePath, rel), String(at));
	} catch {
		// Storage unavailable: the feature just stays quiet
	}
}

// The newest version saved at or before `at`; works whatever order the list comes in.
export function versionBefore(versions: FileVersion[], at: number): FileVersion | undefined {
	let best: FileVersion | undefined;
	let bestAt = -Infinity;
	for (const v of versions) {
		const t = new Date(v.createdAt).getTime();
		if (t <= at && t > bestAt) (best = v), (bestAt = t);
	}
	return best;
}
