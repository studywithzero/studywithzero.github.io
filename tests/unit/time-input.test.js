import { describe, expect, it } from "vitest";
import { normalizeTimeText } from "../../src/domain/time-input.js";

describe("normalizeTimeText", () => {
    it.each([
        ["9", "09:00"], ["09", "09:00"], ["930", "09:30"], ["0930", "09:30"], ["9:5", "09:50"],
        ["13:00", "13:00"], ["25:99", "23:59"], ["", "08:40"], ["abc", "08:40"],
    ])("%s → %s", (input, expected) => {
        expect(normalizeTimeText(input)).toBe(expected);
    });
});

describe("시·분 칸 따로 입력", () => {
    it("숫자만, 시는 23·분은 59를 넘지 않게", async () => {
        const { typeClockPart, finishClockPart } = await import("../../src/domain/time-input.js");
        expect(typeClockPart("7a", 23)).toBe("7");
        expect(typeClockPart("25", 23)).toBe("23");
        expect(typeClockPart("75", 59)).toBe("59");
        expect(typeClockPart("123", 59)).toBe("12");
        expect(finishClockPart("7", 23)).toBe("07");
        expect(finishClockPart("", 59)).toBe("00");
    });
});
