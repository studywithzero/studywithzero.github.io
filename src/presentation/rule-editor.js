// 그룹 규칙 하나를 고치는 작은 창 (예전 사이트의 시간·상점·벌금 창과 같은 모양).
// 머리글 규칙 칩과 그룹 관리 화면의 설정 줄이 같이 쓴다.
import { errorMessage } from "../application/errors.js";
import { finishHours, parseRuleValue, typeHours } from "../application/settings-form.js";
import { finishClockPart, typeClockPart } from "../domain/time-input.js";
import * as repo from "../infrastructure/groups-repo.js";
import { escapeHtml } from "./dom.js";
import { openModal } from "./modals.js";
import { showToast } from "./toast.js";

const time = value => String(value ?? "").slice(0, 5);
const hours = value => String(Number(value));

export const RULE_EDITORS = {
    name: { title: "그룹 이름", done: "그룹 이름을 바꿨어요.", unit: "", mode: "text", max: 40, wide: true, value: g => g.name },
    default_start_time: { title: "공부 시작 시간", done: "공부 시작 시간을 바꿨어요.", unit: "", mode: "numeric", max: 5, isTime: true, value: g => time(g.default_start_time) },
    wake_time: { title: "기상 시간", done: "기상 시간을 바꿨어요.", unit: "", mode: "numeric", max: 5, isTime: true, value: g => time(g.wake_time) },
    min_study_hours: { title: "최소 공부 시간", done: "최소 공부 시간을 바꿨어요.", unit: "시간 이상", mode: "numeric", max: 2, isHours: true, value: g => hours(g.min_study_hours) },
    bonus_hours: { title: "상점 공부 시간", done: "상점 공부 시간을 바꿨어요.", unit: "시간 이상", mode: "numeric", max: 2, isHours: true, value: g => hours(g.bonus_hours) },
    fine_unit: { title: "상벌금 단위", done: "상벌금 단위를 바꿨어요.", unit: "원 / 점", mode: "numeric", max: 9, wide: true, value: g => String(g.fine_unit) },
    max_members: { title: "인원", done: "인원을 바꿨어요.", unit: "명까지 (비우면 제한 없음)", mode: "numeric", max: 2, value: g => (Number.isInteger(g.max_members) ? String(g.max_members) : "") },
    day_off_limit: { title: "Day Off 주당 횟수", done: "Day Off 횟수를 바꿨어요.", unit: "회 / 주", mode: "numeric", max: 1, value: g => (Number.isInteger(g.day_off_limit) ? String(g.day_off_limit) : "") },
};

const EDIT_MODES = [
    ["self", "자유 모드", ["그룹원도 자신의 기록 수정 가능", "방장은 그룹원의 기록도 수정 가능"]],
    ["admin_only", "관리 모드", ["방장만 그룹원의 기록 수정 가능"]],
];
export const editModeLabel = mode => (mode === "admin_only" ? "관리 모드" : "자유 모드");

// 시각(공부 시작·기상): 시 칸과 분 칸을 따로. 시 두 자리를 쓰면 분 칸으로 넘어간다
function askClock(group, field) {
    const editor = RULE_EDITORS[field];
    const [hh, mm] = editor.value(group).split(":");
    return openModal({
        title: editor.title,
        body: `
            <div class="setting-picker-row clock-picker">
                <input class="setting-number-input is-clock" data-hh inputmode="numeric" autocomplete="off" maxlength="2" value="${escapeHtml(hh)}" aria-label="시">
                <span class="clock-colon">:</span>
                <input class="setting-number-input is-clock" data-mm inputmode="numeric" autocomplete="off" maxlength="2" value="${escapeHtml(mm)}" aria-label="분">
            </div>`,
        read: panel => `${finishClockPart(panel.querySelector("[data-hh]").value, 23)}:${finishClockPart(panel.querySelector("[data-mm]").value, 59)}`,
        onOpen: panel => {
            const hour = panel.querySelector("[data-hh]");
            const minute = panel.querySelector("[data-mm]");
            hour.addEventListener("input", () => {
                hour.value = typeClockPart(hour.value, 23);
                if (hour.value.length === 2) { minute.focus(); minute.select(); }
            });
            minute.addEventListener("input", () => { minute.value = typeClockPart(minute.value, 59); });
            for (const input of [hour, minute]) {
                input.addEventListener("focus", () => input.select());
                input.addEventListener("keydown", event => { if (event.key === "Enter") panel.querySelector("[data-ok]").click(); });
            }
            minute.addEventListener("keydown", event => {
                if (event.key === "Backspace" && minute.value === "") hour.focus();
            });
            hour.focus();
            hour.select();
        },
    });
}

function askText(group, field) {
    const editor = RULE_EDITORS[field];
    return openModal({
        title: editor.title,
        body: `
            <div class="setting-picker-row">
                <input class="setting-number-input ${editor.wide ? "is-wide" : ""}" data-rule-input inputmode="${editor.mode}"
                    autocomplete="off" maxlength="${editor.max}" value="${escapeHtml(editor.value(group))}">
                ${editor.unit ? `<span>${editor.unit}</span>` : ""}
            </div>`,
        read: panel => {
            const value = panel.querySelector("[data-rule-input]").value;
            return editor.isHours ? finishHours(value) : value;
        },
        onOpen: panel => {
            const input = panel.querySelector("[data-rule-input]");
            // 시간(1~24): 숫자만, 24를 넘게 쓰면 바로 24로
            if (editor.isHours) input.addEventListener("input", () => { input.value = typeHours(input.value); });
            input.addEventListener("keydown", event => { if (event.key === "Enter") panel.querySelector("[data-ok]").click(); });
            input.focus();
            input.select();
        },
    });
}

function askEditMode(group) {
    return openModal({
        title: "기록 모드",
        body: `<div class="choice-list">${EDIT_MODES.map(([value, label, note]) => `
            <label class="choice-item"><input type="radio" name="edit_mode" value="${value}" ${group.edit_mode === value ? "checked" : ""}>
                <span><strong>${label}</strong><small>${note.join("<br>")}</small></span></label>`).join("")}
        </div>`,
        read: panel => panel.querySelector("input[name=edit_mode]:checked")?.value ?? group.edit_mode,
    });
}

/** field 하나를 작은 창으로 고치고 저장한다. 저장하면 refresh(안내 문구) */
export async function editRule(group, field, refresh) {
    const raw = field === "edit_mode" ? await askEditMode(group)
        : RULE_EDITORS[field].isTime ? await askClock(group, field)
        : await askText(group, field);
    if (raw === null) return;
    try {
        await repo.updateGroup(group.id, parseRuleValue(field, raw));
        await refresh(field === "edit_mode" ? "기록 모드를 바꿨어요." : RULE_EDITORS[field].done);
    } catch (error) {
        showToast(errorMessage(error));
    }
}

/** 기상·상점 켜고 끄기 */
export async function toggleRule(group, field, on, refresh) {
    try {
        await repo.updateGroup(group.id, { [field]: on });
        await refresh(); // 스위치 모양으로 바로 보이니 알림은 띄우지 않는다
    } catch (error) {
        showToast(errorMessage(error));
    }
}
