// 첫 화면 로고: 너무 빨리 깜빡이지 않게 최소 시간은 보여 준 뒤 부드럽게 사라진다
const MIN_VISIBLE_MS = 800;
export function hideSplash() {
    const splash = document.getElementById("splash");
    if (!splash) return;
    // performance.now()는 페이지를 열기 시작한 때부터 잰 시간
    const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
    setTimeout(() => {
        splash.classList.add("is-hidden");
        splash.addEventListener("transitionend", () => splash.remove(), { once: true });
    }, wait);
}
