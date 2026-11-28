import { escapeHtml } from "./dom.js";

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

/**
 * 확인/취소 모달. 확인하면 read(panel)의 결과, 취소·바깥 클릭·Esc면 null.
 */
export function openModal({ title, body, read, onOpen, okLabel = "확인" }) {
    return new Promise(resolve => {
        const modal = document.createElement("div");
        modal.className = "study-modal";
        modal.innerHTML = `
            <div class="study-modal-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
                <h3 class="target-week-title">${escapeHtml(title)}</h3>
                ${body}
                <div class="modal-actions">
                    <button type="button" class="study-modal-button" data-cancel>취소</button>
                    <button type="button" class="study-modal-button is-primary" data-ok>${escapeHtml(okLabel)}</button>
                </div>
            </div>`;
        const panel = modal.firstElementChild;
        const close = value => {
            document.removeEventListener("keydown", onKey);
            modal.remove();
            resolve(value);
        };
        const onKey = event => { if (event.key === "Escape") close(null); };
        modal.addEventListener("click", event => { if (event.target === modal) close(null); });
        panel.querySelector("[data-cancel]").addEventListener("click", () => close(null));
        panel.querySelector("[data-ok]").addEventListener("click", () => close(read(panel)));
        document.addEventListener("keydown", onKey);
        document.body.appendChild(modal);
        onOpen?.(panel, close); // 창 안에서 바로 닫고 값을 돌려줄 때 (예: 달력에서 날짜 누르기)
        // 입력 칸이 있으면 그 칸에 커서를 두고, 없을 때만 확인 버튼에
        if (!panel.contains(document.activeElement)) panel.querySelector("[data-ok]").focus();
    });
}

/** limit: 한 주에 고를 수 있는 Day Off 수 (null이면 제한 없음). 다 고르면 나머지 요일은 누를 수 없다 */
export function pickDayOffs(selected, limit = null) {
    const chosen = new Set(selected);
    return openModal({
        title: "Day Off 요일 선택",
        body: `${limit === null ? "" : `<p class="modal-message" data-limit-note>한 주에 ${limit}회까지 쓸 수 있어요.</p>`}
        <div class="dayoff-week-fields">${DAY_LABELS.map((day, i) => `
            <button type="button" data-day="${i}" class="dayoff-week-button ${chosen.has(i) ? "is-selected" : ""}" aria-pressed="${chosen.has(i)}">${day}</button>`).join("")}
        </div>`,
        onOpen: panel => {
            const buttons = [...panel.querySelectorAll("[data-day]")];
            const sync = () => {
                if (limit === null) return;
                const full = buttons.filter(b => b.classList.contains("is-selected")).length >= limit;
                buttons.forEach(b => { b.disabled = full && !b.classList.contains("is-selected"); });
            };
            buttons.forEach(button => button.addEventListener("click", () => {
                const on = button.classList.toggle("is-selected");
                button.setAttribute("aria-pressed", String(on));
                sync();
            }));
            sync();
        },
        read: panel => [...panel.querySelectorAll("[data-day].is-selected")].map(b => Number(b.dataset.day)),
    });
}


export function confirmModal(title, message, okLabel = "확인") {
    return openModal({
        title,
        body: `<p class="modal-message">${escapeHtml(message)}</p>`,
        okLabel,
        read: () => true,
    }).then(Boolean);
}
