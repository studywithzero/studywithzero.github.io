// 디데이 고르기 창: 이름 칸 + 사이트 스타일 달력. 날짜를 누르는 순간 저장(창 닫힘).
import { formatDday, getDday, monthGrid, parseDateKey } from "../domain/dates.js";
import { escapeHtml } from "./dom.js";
import { openModal } from "./modals.js";

const WEEK = ["월", "화", "수", "목", "금", "토", "일"];
const pad = n => String(n).padStart(2, "0");
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/**
 * @param {{label: string, target_date: string} | null} current 지금 디데이 (없으면 null)
 * @returns {Promise<{label: string, date: string} | {remove: true} | null>}
 */
export function pickDday(current) {
    const start = current ? parseDateKey(current.target_date) : new Date();
    let year = start.getFullYear();
    let month = start.getMonth();
    let chosen = current?.target_date ?? null;

    const calendar = () => `
        <div class="cal-head">
            <button type="button" class="cal-nav" data-cal="-1" aria-label="이전 달">‹</button>
            <span class="cal-title">${year}년 ${month + 1}월</span>
            <button type="button" class="cal-nav" data-cal="1" aria-label="다음 달">›</button>
        </div>
        <div class="cal-grid">
            ${WEEK.map(w => `<span class="cal-week">${w}</span>`).join("")}
            ${monthGrid(year, month).flat().map(cell => cell
                ? `<button type="button" class="cal-day ${cell.key === chosen ? "is-chosen" : ""} ${cell.key === todayKey() ? "is-today" : ""}"
                       data-date="${cell.key}" ${cell.key < todayKey() ? "disabled" : ""}>${cell.day}</button>`
                : `<span></span>`).join("")}
        </div>`;

    return openModal({
        title: "디데이",
        okLabel: "확인",
        body: `
            <div class="dday-picker">
                <input class="dday-name" data-dday-name maxlength="20" placeholder="이름 (예: 수능)" value="${escapeHtml(current?.label ?? "")}" aria-label="디데이 이름">
                <div data-calendar>${calendar()}</div>
                ${current
                    ? `<div class="dday-current"><span>${escapeHtml(current.target_date)} · ${formatDday(getDday(parseDateKey(current.target_date)))}</span>
                           <button type="button" class="dday-remove" data-dday-remove>삭제</button></div>`
                    : `<p class="dday-hint">날짜를 누르면 바로 저장돼요.</p>`}
            </div>`,
        // 확인: 이름만 바꾼 경우 (날짜는 그대로)
        read: panel => {
            const label = panel.querySelector("[data-dday-name]").value.trim();
            return chosen ? { label, date: chosen } : null;
        },
        onOpen: (panel, close) => {
            const name = panel.querySelector("[data-dday-name]");
            const box = panel.querySelector("[data-calendar]");
            box.addEventListener("click", event => {
                const nav = event.target.closest("[data-cal]");
                if (nav) {
                    month += Number(nav.dataset.cal);
                    if (month < 0) { month = 11; year -= 1; }
                    if (month > 11) { month = 0; year += 1; }
                    box.innerHTML = calendar();
                    return;
                }
                const day = event.target.closest("[data-date]");
                if (!day || day.disabled) return;
                close({ label: name.value.trim(), date: day.dataset.date }); // 누르는 순간 저장
            });
            panel.querySelector("[data-dday-remove]")?.addEventListener("click", () => close({ remove: true }));
            name.focus();
        },
    });
}
