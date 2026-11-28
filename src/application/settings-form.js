import { normalizeTimeText } from "../domain/time-input.js";

const fail = userMessage => { throw { userMessage }; };

function hours(value, label) {
    const n = Number(String(value ?? "").trim());
    if (!Number.isFinite(n) || n < 0 || n > 24 || String(value).trim() === "") fail(`${label} must be between 0 and 24 hours.`);
    return Math.round(n * 10) / 10;
}

/** 그룹 설정 폼(FormData 또는 Map) → groups 컬럼 값. 잘못된 값이면 { userMessage } 를 던진다 */
export function parseSettingsForm(form) {
    const name = String(form.get("name") ?? "").trim();
    if (!name || name.length > 40) fail("Enter a group name.");

    const fine = Number(String(form.get("fine_unit") ?? "").replace(/[,\s]/g, ""));
    if (!Number.isInteger(fine) || fine < 0 || fine > 1000000) fail("Fine per point must be between ₩0 and ₩1,000,000.");

    const editMode = form.get("edit_mode");
    if (editMode !== "self" && editMode !== "admin_only") fail("Choose who can check.");

    return {
        name,
        min_study_hours: hours(form.get("min_study_hours"), "Min. study hours"),
        bonus_enabled: form.get("bonus_enabled") === "on",
        bonus_hours: hours(form.get("bonus_hours"), "Bonus hours"),
        fine_unit: fine,
        default_start_time: normalizeTimeText(form.get("default_start_time")),
        edit_mode: editMode,
    };
}
