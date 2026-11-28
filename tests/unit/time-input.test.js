import { describe, expect, it } from "vitest";
import { formatTimeTyping, normalizeTimeText } from "../../src/domain/time-input.js";

describe("normalizeTimeText", () => {
    it.each([
        ["9", "09:00"], ["09", "09:00"], ["930", "09:30"], ["0930", "09:30"], ["9:5", "09:50"],
        ["13:00", "13:00"], ["25:99", "23:59"], ["", "08:40"], ["abc", "08:40"],
    ])("%s → %s", (input, expected) => {
        expect(normalizeTimeText(input)).toBe(expected);
    });
});

describe("formatTimeTyping", () => {
    it.each([
        ["0", "0"], ["09", "09"], ["093", "09:3"], ["0930", "09:30"], ["0977", "09:59"],
        // 첫 자리가 3 이상이거나 앞 두 자리가 24 이상이면 한 자리 시로 본다
        ["9", "9"], ["93", "09:3"], ["930", "09:30"], ["25", "02:5"], ["2359", "23:59"],
    ])("%s → %s", (input, expected) => {
        expect(formatTimeTyping(input)).toBe(expected);
    });

    // 실제 입력처럼 한 글자씩 칠 때마다 정리한 뒤, 칸을 벗어날 때 normalizeTimeText
    const typeAndBlur = keys => normalizeTimeText([...keys].reduce((value, key) => formatTimeTyping(value + key), ""));

    it.each([["930", "09:30"], ["0840", "08:40"], ["1230", "12:30"], ["9", "09:00"], ["2215", "22:15"], ["730", "07:30"]])(
        "한 글자씩 %s 입력 → %s",
        (keys, expected) => {
            expect(typeAndBlur(keys)).toBe(expected);
        },
    );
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
