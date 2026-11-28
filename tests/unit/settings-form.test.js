import { describe, expect, it } from "vitest";
import { parseSettingsForm } from "../../src/application/settings-form.js";

const form = values => new Map(Object.entries({
    name: "수능 스터디", min_study_hours: "3", bonus_enabled: "on", bonus_hours: "7",
    fine_unit: "500", default_start_time: "8:40", edit_mode: "self", ...values,
}));

describe("parseSettingsForm", () => {
    it("입력값을 DB 컬럼 값으로 바꾼다", () => {
        expect(parseSettingsForm(form({}))).toEqual({
            name: "수능 스터디", min_study_hours: 3, bonus_enabled: true, bonus_hours: 7,
            fine_unit: 500, default_start_time: "08:40", edit_mode: "self",
        });
    });

    it("체크 해제된 상점은 false, 소수 시간과 쉼표 금액 허용", () => {
        const map = form({ min_study_hours: "2.5", fine_unit: "1,000", edit_mode: "admin_only" });
        map.delete("bonus_enabled");
        expect(parseSettingsForm(map)).toMatchObject({ min_study_hours: 2.5, bonus_enabled: false, fine_unit: 1000, edit_mode: "admin_only" });
    });

    it.each([
        [{ name: "  " }, "Enter a group name."],
        [{ min_study_hours: "25" }, "Min. study hours must be between 0 and 24 hours."],
        [{ bonus_hours: "abc" }, "Bonus hours must be between 0 and 24 hours."],
        [{ fine_unit: "-1" }, "Fine per point must be between ₩0 and ₩1,000,000."],
        [{ edit_mode: "x" }, "Choose who can check."],
    ])("%j → 오류", (values, message) => {
        expect(() => parseSettingsForm(form(values))).toThrow(expect.objectContaining({ userMessage: message }));
    });
});
