// 주간 장부 탭 – 멤버 카드, 체크 토글, Day Off (시작 시간은 방장이 관리 탭에서 그룹 전체로 정한다)
import { errorMessage } from "../../application/errors.js";
import { buildLedger, nextBonusValue, nextCheckValue, toDateKey } from "../../application/ledger.js";
import { mondayOf } from "../../domain/dates.js";
import * as repo from "../../infrastructure/ledger-repo.js";
import { escapeHtml } from "../dom.js";
import { pickDayOffs } from "../modals.js";
import { showToast } from "../toast.js";

const FIELD_OF_ROW = { wake: "wake_done", start: "start_done", study: "study_done", bonus: "bonus_done" };

// 그룹별로 보고 있던 주를 기억 (탭을 오가도 유지)
const mondayByGroup = new Map();

function formatHours(value) {
    const n = Number(value);
    return `${Number.isInteger(n) ? n : n.toFixed(1)}h`;
}

function markButton(row, dayIndex, kind, rawValue, day) {
    const value = kind === "bonus" && rawValue === false ? null : rawValue; // 상점은 ○ 또는 빈칸만
    const locked = !row.canEdit || day.isFuture || day.isOff;
    const state = day.isOff ? "is-off" : day.isFuture ? "is-locked" : value === true ? "is-on" : value === false ? "is-fail" : "is-empty";
    const text = day.isOff ? "OFF" : day.isFuture ? "" : value === true ? "○" : value === false ? "X" : "";
    return `
        <div class="flex justify-center">
            <button type="button" class="mark-button ${state} ${!row.canEdit ? "is-readonly" : ""} w-6 h-6 rounded-md flex items-center justify-center border ${kind === "start" || kind === "wake" ? "text-xs" : "text-sm"}"
                data-action="mark" data-user="${row.userId}" data-day="${dayIndex}" data-kind="${kind}"
                ${locked ? "disabled" : ""} aria-label="${day.key} ${kind}">${text}</button>
        </div>`;
}

// 줄 이름: 항목(진하게) + 옆에 기준(시간 등, 회색). 한 줄, 왼쪽 정렬
function markRow(row, kind, name, detail = "") {
    return `
        <div class="grid grid-cols-8 items-center text-center">
            <div class="row-label row-label-split"><span class="rl-name">${escapeHtml(name)}</span>${detail ? `<span class="rl-detail">${escapeHtml(detail)}</span>` : ""}</div>
            ${row.days.map((day, i) => markButton(row, i, kind, day[kind], day)).join("")}
        </div>`;
}

function card(row, ledger, group) {
    // 방장: [입금]은 [Day Off] 옆(왼쪽 아래 버튼 줄). 멤버: 금액 아래에 정산 상태만
    const paidButton = ledger.canMarkPaid
        ? `<button type="button" class="fine-paid-button ${row.fine.status === "paid" ? "is-paid" : row.fine.overdue ? "is-overdue" : "is-open"} ${row.fine.paidThisWeek ? "is-current-paid" : ""}"
               data-action="paid" data-user="${row.userId}" aria-pressed="${row.fine.paidThisWeek}">입금</button>`
        : "";
    const paidStatus = ledger.canMarkPaid
        ? ""
        : `<span class="fine-status ${row.fine.status === "paid" ? "is-paid" : ""}">${{ paid: "정산 완료", unpaid: "미입금" }[row.fine.status] ?? ""}</span>`;

    return `
        <section class="friend-card ledger-row bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden relative">
            <div class="ledger-row-head">
                <div class="ledger-person">
                    <h3 class="text-lg font-bold text-slate-900">${escapeHtml(row.nickname)}${row.role === "admin" ? ` <span class="role-badge" role="img" aria-label="방장" title="방장"><i class="fa-solid fa-crown" aria-hidden="true"></i></span>` : ""}</h3>
                </div>
                ${row.canEdit || paidButton ? `
                <div class="ledger-actions">
                    ${row.canEdit ? `<button type="button" class="dayoff-button ${row.dayOffIndices.length ? "is-active" : ""} text-xs font-bold px-3 py-1.5 rounded-xl border transition cursor-pointer" data-action="dayoff" data-user="${row.userId}">Day Off</button>` : ""}
                    ${paidButton}
                </div>` : ""}
            </div>
            <div class="ledger-row-body">
                <div class="card-grid space-y-3">
                    <div class="card-grid-header grid grid-cols-8 text-center text-[10px] font-bold text-slate-400 pb-1 border-b border-slate-100">
                        <div class="row-label">구분</div>${ledger.days.map(d => `<div>${d.label}</div>`).join("")}
                    </div>
                    ${ledger.wakeEnabled ? markRow(row, "wake", "기상시간", ledger.wakeTime) : ""}
                    ${ledger.startEnabled ? markRow(row, "start", "시작시간", ledger.startTime) : ""}
                    ${markRow(row, "study", "벌점공시", `${formatHours(group.min_study_hours)}↑`)}
                    ${ledger.bonusEnabled ? markRow(row, "bonus", "상점공시", `${formatHours(group.bonus_hours)}↑`) : ""}
                    <div class="score-row grid grid-cols-8 items-center text-center pt-1 border-t border-slate-100">
                        <div class="row-label row-label-split"><span class="rl-name">일일 점수</span></div>
                        ${row.days.map(d => `<div class="text-[11px] ${d.score.cls}">${d.score.text}</div>`).join("")}
                    </div>
                </div>
            </div>
            <div class="ledger-row-foot">
                <div class="fine-summary bg-rose-50 px-6 py-3.5 border-t border-rose-100 flex justify-between items-center ${row.fine.tone} ${row.fine.status === "paid" ? "is-paid" : ""}">
                    ${paidStatus}
                    <span class="fine-amount text-sm font-extrabold text-rose-700">${row.fine.display}</span>
                </div>
            </div>
        </section>`;
}

export async function weekTab(body, { group, members, me }) {
    let monday = mondayByGroup.get(group.id) ?? mondayOf(new Date());
    let data = null;
    let ledger = null;

    const sundayKey = () => toDateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6));

    function draw() {
        ledger = buildLedger({ group, members, ...data, monday, me });
        const first = ledger.days[0].label.split("(")[0];
        const last = ledger.days[6].label.split("(")[0];
        body.innerHTML = `
            <div class="study-toolbar">
                <div class="study-week-control">
                    <button type="button" class="study-week-button" data-week="-1" aria-label="이전 주">‹</button>
                    <h3 id="week-title" class="week-title text-sm md:text-base font-bold text-slate-800 px-2 min-w-[180px] text-center">${first} ~ ${last}</h3>
                    <button type="button" class="study-week-button" data-week="1" aria-label="다음 주">›</button>
                </div>
                ${toDateKey(mondayOf(new Date())) !== ledger.mondayKey ? `<button type="button" class="study-chip-button" data-week="0"><span>이번 주</span></button>` : ""}
            </div>
            ${ledger.rows.length === 0
                ? `<p class="auth-note coming-soon">이 주에는 기록할 멤버가 없어요.</p>`
                : `<div class="ledger-list">${ledger.rows.map(row => card(row, ledger, group)).join("")}</div>`}`;
    }

    async function load() {
        body.innerHTML = `<p class="auth-note coming-soon">불러오는 중...</p>`;
        try {
            data = await repo.loadLedgerData(group.id, sundayKey());
            draw();
        } catch (error) {
            body.innerHTML = `<p class="auth-error">${escapeHtml(errorMessage(error))}</p>`;
        }
    }

    // 화면을 먼저 바꾸고 저장은 순서대로 보낸다. 실패하면 서버 상태로 다시 불러온다.
    let saving = Promise.resolve();
    function optimistic(apply, save) {
        apply();
        draw();
        saving = saving.then(save).catch(async error => {
            showToast(errorMessage(error));
            await load();
        });
        return saving;
    }

    function upsertLocalRecord(userId, dateKey, values) {
        const existing = data.records.find(r => r.user_id === userId && r.date === dateKey);
        if (existing) Object.assign(existing, values);
        else data.records.push({ user_id: userId, date: dateKey, study_done: null, start_done: null, bonus_done: null, wake_done: null, is_day_off: false, ...values });
    }

    body.onclick = async event => {
        const button = event.target.closest("[data-action], [data-week]");
        if (!button || button.disabled) return;

        if (button.dataset.week !== undefined) {
            const step = Number(button.dataset.week);
            monday = step === 0 ? mondayOf(new Date()) : new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + step * 7);
            mondayByGroup.set(group.id, monday);
            await load();
            return;
        }

        const userId = button.dataset.user;
        const row = ledger.rows.find(r => r.userId === userId);
        if (!row) return;

        if (button.dataset.action === "mark") {
            const dayIndex = Number(button.dataset.day);
            const day = row.days[dayIndex];
            const field = FIELD_OF_ROW[button.dataset.kind];
            const kind = button.dataset.kind;
            const next = kind === "bonus" ? nextBonusValue(day.bonus) : nextCheckValue(day[kind]);
            await optimistic(
                () => upsertLocalRecord(userId, day.key, { [field]: next }),
                () => repo.setDayValue(group.id, userId, day.key, field, next),
            );
        } else if (button.dataset.action === "dayoff") {
            const chosen = await pickDayOffs(row.dayOffIndices, ledger.dayOffLimit);
            if (!chosen) return;
            const keys = row.days.map(d => d.key);
            await optimistic(
                () => keys.forEach((key, i) => upsertLocalRecord(userId, key, { is_day_off: chosen.includes(i) })),
                () => repo.setDayOffs(group.id, userId, keys, chosen),
            );
        } else if (button.dataset.action === "paid") {
            const mondayKey = ledger.mondayKey;
            if (row.fine.paidThisWeek) {
                await optimistic(
                    () => { data.payments = data.payments.filter(p => !(p.user_id === userId && p.settled_through_week === mondayKey)); },
                    () => repo.unmarkPaid(group.id, userId, mondayKey),
                );
            } else {
                const amount = Math.max(0, -row.fine.amount);
                await optimistic(
                    () => data.payments.push({ user_id: userId, settled_through_week: mondayKey, amount }),
                    () => repo.markPaid(group.id, userId, mondayKey, amount),
                );
            }
        }
    };

    await load();
}
