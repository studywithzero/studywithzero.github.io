// 시안 공통 데이터와 장부 표 그리기. 각 시안은 cell/total 그리는 방식만 다르게 넘긴다.
window.SWZ = {
    week: { label: "11월 4주차", range: "11.23 – 11.29", days: ["월", "화", "수", "목", "금", "토", "일"], dates: [23, 24, 25, 26, 27, 28, 29], today: 5 },
    group: "새벽 6시 스터디",
    // 칸: [공부, 시작시간] 'o' | 'x' | null(아직), 'off' = Day Off, null = 미래
    members: [
        { name: "서진", me: true, color: "#FF5A36", cells: [["o", "o"], ["o", "x"], ["o", "o"], "off", ["o", "o"], ["o", "o"], null], score: 1, fine: 0, status: "" },
        { name: "민지", color: "#3D7DD8", cells: [["o", "o"], ["x", "x"], ["o", "o"], ["o", "x"], ["x", "x"], ["o", null], null], score: -4, fine: -2000, status: "unpaid" },
        { name: "도윤", color: "#2E9E7B", cells: [["o", "o"], ["o", "o"], ["o", "o"], ["o", "o"], ["o", "o"], ["o", "o"], null], score: 2, fine: 0, status: "" },
        { name: "하은", color: "#E0A100", cells: [["x", "x"], ["o", "o"], "off", ["o", "o"], ["o", "x"], [null, null], null], score: -1, fine: -500, status: "paid" },
    ],
    won: n => (n < 0 ? "-₩" : "₩") + Math.abs(n).toLocaleString("ko-KR"),
    sign: n => (n > 0 ? "+" + n : String(n)),
    table({ cell, total, head = d => d, cls = "" }) {
        const w = this.week;
        return `<table class="ledger ${cls}"><thead><tr><th class="nm"></th>${w.days.map((d, i) =>
            `<th class="${i === w.today ? "today" : ""}">${head(d, w.dates[i], i)}</th>`).join("")}<th class="tt">점수</th></tr></thead><tbody>${
            this.members.map(m => `<tr class="${m.me ? "me" : ""}"><th class="nm">${m.name}</th>${m.cells.map((c, i) =>
                `<td class="${i === w.today ? "today" : ""}">${cell(c, m, i)}</td>`).join("")}<td class="tt">${total(m)}</td></tr>`).join("")
        }</tbody></table>`;
    },
};
