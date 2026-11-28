// 그룹 칩 줄: 누르면 그 그룹으로, 길게 누르면 들어서 좌우로 끌어 순서를 바꾼다 (터치·마우스 공통)
const HOLD_MS = 400;        // 이만큼 누르고 있으면 끌기 시작
const MOVE_TOLERANCE = 8;   // 그 전에 이만큼 움직이면 옆으로 밀기(스크롤)로 본다
const EDGE = 32;            // 끌다가 줄 끝에 닿으면 줄을 밀어 준다

/**
 * @param {HTMLElement} bar  [data-chip="그룹id"] 버튼들이 든 칩 줄
 * @param {{ onSelect: (id: string) => void, onReorder: (ids: string[]) => void }} handlers
 */
export function enableChipReorder(bar, { onSelect, onReorder }) {
    let press = null;
    let suppressClick = false;
    const chips = () => [...bar.querySelectorAll("[data-chip]")];
    const ids = () => chips().map(chip => chip.dataset.chip);

    const reset = () => {
        if (!press) return;
        clearTimeout(press.timer);
        press.chip.classList.remove("is-lifted");
        bar.classList.remove("is-reordering");
        press = null;
    };

    bar.addEventListener("pointerdown", event => {
        const chip = event.target.closest("[data-chip]");
        if (!chip || event.button > 0) return;
        press = { chip, pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, before: ids() };
        press.timer = setTimeout(() => {
            if (!press) return;
            press.dragging = true;
            chip.classList.add("is-lifted");
            bar.classList.add("is-reordering");
            try { chip.setPointerCapture(press.pointerId); } catch { /* 이미 손을 뗀 경우 */ }
            navigator.vibrate?.(10);
        }, HOLD_MS);
    });

    bar.addEventListener("pointermove", event => {
        if (!press || event.pointerId !== press.pointerId) return;
        if (!press.dragging) {
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_TOLERANCE) reset();
            return;
        }
        event.preventDefault();
        const others = chips().filter(chip => chip !== press.chip);
        const target = others.find(chip => {
            const rect = chip.getBoundingClientRect();
            return event.clientX < rect.left + rect.width / 2;
        });
        if (target) {
            if (press.chip.nextElementSibling !== target) bar.insertBefore(press.chip, target);
        } else if (others.length && others[others.length - 1].nextElementSibling !== press.chip) {
            // 맨 끝 [+] 칩보다는 앞에 둔다 (others는 그룹 칩만)
            others[others.length - 1].after(press.chip);
        }
        const rect = bar.getBoundingClientRect();
        if (event.clientX < rect.left + EDGE) bar.scrollLeft -= 10;
        else if (event.clientX > rect.right - EDGE) bar.scrollLeft += 10;
    });

    const finish = event => {
        if (!press || event.pointerId !== press.pointerId) return;
        const { dragging, before } = press;
        reset();
        if (!dragging) return;
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
        const after = ids();
        if (after.join() !== before.join()) onReorder(after);
    };
    bar.addEventListener("pointerup", finish);
    bar.addEventListener("pointercancel", finish);

    // 끄는 동안 화면·줄이 같이 밀리지 않게, 길게 누를 때 뜨는 메뉴도 막는다
    bar.addEventListener("touchmove", event => { if (press?.dragging) event.preventDefault(); }, { passive: false });
    bar.addEventListener("contextmenu", event => { if (event.target.closest("[data-chip]")) event.preventDefault(); });

    bar.addEventListener("click", event => {
        const chip = event.target.closest("[data-chip]");
        if (!chip || suppressClick) return;
        onSelect(chip.dataset.chip);
    });
}
