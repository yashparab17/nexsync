import { beforeEach, describe, expect, it } from "vitest";

import { getLastVisit, setLastVisit, versionBefore } from "@/features/office/documents/lib/lastVisit";
import type { FileVersion } from "@/types/workspace";

const v = (id: number, createdAt: string) => ({ id, createdAt }) as FileVersion;

describe("versionBefore", () => {
	const list = [v(3, "2026-03-01T00:00:00Z"), v(2, "2026-02-01T00:00:00Z"), v(1, "2026-01-01T00:00:00Z")];
	it("picks the newest version at or before the time", () => {
		expect(versionBefore(list, Date.parse("2026-02-15T00:00:00Z"))?.id).toBe(2);
		expect(versionBefore(list, Date.parse("2026-02-01T00:00:00Z"))?.id).toBe(2);
		expect(versionBefore(list, Date.parse("2027-01-01T00:00:00Z"))?.id).toBe(3);
	});
	it("finds nothing when all are newer or the list is empty", () => {
		expect(versionBefore(list, Date.parse("2025-12-31T00:00:00Z"))).toBeUndefined();
		expect(versionBefore([], 1)).toBeUndefined();
	});
});

describe("last visit", () => {
	beforeEach(() => localStorage.clear());
	it("round-trips per workspace and document", () => {
		expect(getLastVisit("/ws", "a.docx")).toBeNull();
		setLastVisit("/ws", "/a.docx", 1234);
		expect(getLastVisit("/ws", "a.docx")).toBe(1234);
		expect(getLastVisit("/other", "a.docx")).toBeNull();
	});
});
