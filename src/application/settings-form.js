import { normalizeTimeText } from "../domain/time-input.js";

const fail = userMessage => { throw { userMessage }; };

function hours(value, label) {
    const n = Number(String(value ?? "").trim());
    if (!Number.isFinite(n) || n < 0 || n > 24 || String(value).trim() === "") fail(`${label}은 0~24시간 사이로 입력해 주세요.`);
    return Math.round(n * 10) / 10;
}

/** Day Off 주당 횟수: 비우면 제한 없음(null), 0~7 */
function dayOffLimit(value) {
    const text = String(value ?? "").trim();
    if (text === "") return null;
    const n = Number(text);
    if (!Number.isInteger(n) || n < 0 || n > 7) fail("Day Off 횟수는 0~7번으로 입력해 주세요. 제한이 없으면 비워 두세요.");
    return n;
}

/** 그룹 설정 폼(FormData 또는 Map) → groups 컬럼 값. 잘못된 값이면 { userMessage } 를 던진다 */
export function parseSettingsForm(form) {
    const name = String(form.get("name") ?? "").trim();
    if (!name || name.length > 40) fail("그룹 이름을 입력해 주세요.");

    const fine = Number(String(form.get("fine_unit") ?? "").replace(/[,\s]/g, ""));
    if (!Number.isInteger(fine) || fine < 0 || fine > 1000000) fail("벌금 단위는 0원 이상 1,000,000원 이하로 입력해 주세요.");

    const editMode = form.get("edit_mode");
    if (editMode !== "self" && editMode !== "admin_only") fail("기록 모드를 골라 주세요.");

    return {
        name,
        min_study_hours: hours(form.get("min_study_hours"), "공부 시간"),
        bonus_enabled: form.get("bonus_enabled") === "on",
        bonus_hours: hours(form.get("bonus_hours"), "상점 기준 시간"),
        fine_unit: fine,
        default_start_time: normalizeTimeText(form.get("default_start_time")),
        wake_enabled: form.get("wake_enabled") === "on",
        wake_time: normalizeTimeText(form.get("wake_time") ?? "07:00"),
        day_off_limit: dayOffLimit(form.get("day_off_limit")),
        edit_mode: editMode,
    };
}

/**
 * 규칙 칩 하나만 고칠 때 (예전 사이트처럼 칩을 누르면 작은 창): 칸 이름과 입력값 → 바꿀 컬럼 값.
 * 잘못된 값이면 { userMessage } 를 던진다
 */
export function parseRuleValue(field, raw) {
    if (field === "name") {
        const name = String(raw ?? "").trim();
        if (!name || name.length > 40) fail("그룹 이름을 입력해 주세요.");
        return { name };
    }
    if (field === "edit_mode") {
        if (raw !== "self" && raw !== "admin_only") fail("기록 모드를 골라 주세요.");
        return { edit_mode: raw };
    }
    if (field === "default_start_time") return { default_start_time: normalizeTimeText(raw) };
    if (field === "wake_time") return { wake_time: normalizeTimeText(raw) };
    if (field === "day_off_limit") return { day_off_limit: dayOffLimit(raw) };
    if (field === "max_members") {
        const text = String(raw ?? "").trim();
        if (text === "") return { max_members: null };
        const n = Number(text);
        if (!Number.isInteger(n) || n < 2 || n > 50) fail("인원은 2~50명으로 입력해 주세요. 제한이 없으면 비워 두세요.");
        return { max_members: n };
    }
    if (field === "min_study_hours") return { min_study_hours: hours(raw, "공부 시간") };
    if (field === "bonus_hours") return { bonus_hours: hours(raw, "상점 기준 시간") };
    if (field === "fine_unit") {
        const fine = Number(String(raw ?? "").replace(/[,\s₩원]/g, ""));
        if (String(raw ?? "").trim() === "" || !Number.isInteger(fine) || fine < 0 || fine > 1000000) {
            fail("벌금 단위는 0원 이상 1,000,000원 이하로 입력해 주세요.");
        }
        return { fine_unit: fine };
    }
    return fail("바꿀 수 없는 항목이에요.");
}

/** 시간 칸 입력 정리: 숫자만, 24를 넘으면 24 (예: "3a" → "3", "30" → "24") */
export function typeHours(value) {
    const digits = String(value ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 2);
    if (digits === "") return "";
    return String(Math.min(24, Number(digits)));
}

/** 확인 누를 때 시간 칸 값: 1~24 사이로 (비었거나 0이면 1) */
export function finishHours(value) {
    const n = Number(typeHours(value));
    return String(Math.min(24, Math.max(1, n || 1)));
}
