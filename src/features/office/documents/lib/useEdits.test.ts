import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useEdits } from "./useEdits";

afterEach(() => void vi.useRealTimers());

describe("useEdits", () => {
	it("goes up once after typing stops, so the word count follows the text", () => {
		vi.useFakeTimers();
		let change = () => {};
		const editor = { onChange: (f: () => void) => ((change = f), () => {}) };
		const { result } = renderHook(() => useEdits(editor));
		act(() => {
			change();
			vi.advanceTimersByTime(200);
			change();
			vi.advanceTimersByTime(200);
		});
		expect(result.current).toBe(0);
		act(() => void vi.advanceTimersByTime(300));
		expect(result.current).toBe(1);
	});
});
