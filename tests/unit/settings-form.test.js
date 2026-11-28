import { describe, expect, it } from "vitest";
import { finishHours, parseRuleValue, parseSettingsForm, typeHours } from "../../src/application/settings-form.js";

const form = values => new Map(Object.entries({
    name: "수능 스터디", min_study_hours: "3", bonus_enabled: "on", bonus_hours: "7",
    fine_unit: "500", default_start_time: "8:40", edit_mode: "self", ...values,
}));

describe("parseSettingsForm", () => {
    it("입력값을 DB 컬럼 값으로 바꾼다", () => {
        expect(parseSettingsForm(form({}))).toEqual({
            name: "수능 스터디", min_study_hours: 3, bonus_enabled: true, bonus_hours: 7,
            fine_unit: 500, default_start_time: "08:40", edit_mode: "self",
            wake_enabled: false, wake_time: "07:00", day_off_limit: null,
        });
        expect(parseSettingsForm(form({ wake_enabled: "on", wake_time: "630", day_off_limit: "1" })))
            .toMatchObject({ wake_enabled: true, wake_time: "06:30", day_off_limit: 1 });
    });

    it("체크 해제된 상점은 false, 소수 시간과 쉼표 금액 허용", () => {
        const map = form({ min_study_hours: "2.5", fine_unit: "1,000", edit_mode: "admin_only" });
        map.delete("bonus_enabled");
        expect(parseSettingsForm(map)).toMatchObject({ min_study_hours: 2.5, bonus_enabled: false, fine_unit: 1000, edit_mode: "admin_only" });
    });

    it.each([
        [{ name: "  " }, "그룹 이름을 입력해 주세요."],
        [{ min_study_hours: "25" }, "공부 시간은 0~24시간 사이로 입력해 주세요."],
        [{ bonus_hours: "abc" }, "상점 기준 시간은 0~24시간 사이로 입력해 주세요."],
        [{ fine_unit: "-1" }, "벌금 단위는 0원 이상 1,000,000원 이하로 입력해 주세요."],
        [{ edit_mode: "x" }, "기록 모드를 골라 주세요."],
    ])("%j → 오류", (values, message) => {
        expect(() => parseSettingsForm(form(values))).toThrow(expect.objectContaining({ userMessage: message }));
    });
});

describe("parseRuleValue (규칙 칩 하나만 고치기)", () => {
    it("칸마다 알맞은 값으로 바꾼다", () => {
        expect(parseRuleValue("default_start_time", "930")).toEqual({ default_start_time: "09:30" });
        expect(parseRuleValue("min_study_hours", "2.5")).toEqual({ min_study_hours: 2.5 });
        expect(parseRuleValue("bonus_hours", "7")).toEqual({ bonus_hours: 7 });
        expect(parseRuleValue("fine_unit", "1,000")).toEqual({ fine_unit: 1000 });
        expect(parseRuleValue("wake_time", "630")).toEqual({ wake_time: "06:30" });
        expect(parseRuleValue("day_off_limit", "1")).toEqual({ day_off_limit: 1 });
        expect(parseRuleValue("day_off_limit", "")).toEqual({ day_off_limit: null });
        expect(parseRuleValue("name", "  새벽 스터디 ")).toEqual({ name: "새벽 스터디" });
        expect(parseRuleValue("edit_mode", "admin_only")).toEqual({ edit_mode: "admin_only" });
        expect(parseRuleValue("max_members", "10")).toEqual({ max_members: 10 });
        expect(parseRuleValue("max_members", "")).toEqual({ max_members: null });
    });

    it.each([
        ["min_study_hours", "25", "공부 시간은 0~24시간 사이로 입력해 주세요."],
        ["bonus_hours", "", "상점 기준 시간은 0~24시간 사이로 입력해 주세요."],
        ["fine_unit", "-1", "벌금 단위는 0원 이상 1,000,000원 이하로 입력해 주세요."],
        ["fine_unit", "", "벌금 단위는 0원 이상 1,000,000원 이하로 입력해 주세요."],
        ["invite_code", "x", "바꿀 수 없는 항목이에요."],
        ["name", "  ", "그룹 이름을 입력해 주세요."],
        ["edit_mode", "x", "기록 모드를 골라 주세요."],
        ["max_members", "1", "인원은 2~50명으로 입력해 주세요. 제한이 없으면 비워 두세요."],
        ["day_off_limit", "8", "Day Off 횟수는 0~7번으로 입력해 주세요. 제한이 없으면 비워 두세요."],
    ])("%s = %j → 오류", (field, raw, message) => {
        expect(() => parseRuleValue(field, raw)).toThrow(expect.objectContaining({ userMessage: message }));
    });
});

describe("시간 칸 입력 (1~24 숫자만)", () => {
    it.each([["3", "3"], ["3a", "3"], ["2.5", "24"], ["24", "24"], ["25", "24"], ["99", "24"], ["007", "7"], ["", ""]])("입력 %j → %j", (typed, shown) => {
        expect(typeHours(typed)).toBe(shown);
    });

    it("확인할 때 비었거나 0이면 1", () => {
        expect(finishHours("")).toBe("1");
        expect(finishHours("0")).toBe("1");
        expect(finishHours("12")).toBe("12");
    });
});
