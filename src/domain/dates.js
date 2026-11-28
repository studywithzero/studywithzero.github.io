export function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    return new Date(y, m - 1, d);
}

export function parseWeekKeyDate(weekKey) {
    if (!weekKey || !weekKey.startsWith("week_")) return null;
    return parseDateKey(weekKey.replace("week_", ""));
}

export function weekKeyOf(date) {
    return `week_${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function mondayOf(date) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return monday;
}

export function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function datesForWeekKey(weekKey) {
    const monday = parseWeekKeyDate(weekKey);
    const arr = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(d.getDate() + i);
        arr.push(d);
    }
    return arr;
}

export function getWeekDates(offset) {
    const current = new Date();
    current.setDate(current.getDate() + (offset * 7));
    const distanceToMonday = (current.getDay() === 0 ? 7 : current.getDay()) - 1;
    const monday = new Date(current.setDate(current.getDate() - distanceToMonday));
    const days = ["월", "화", "수", "목", "금", "토", "일"];
    return days.map((day, idx) => {
        const nextDay = new Date(monday);
        nextDay.setDate(monday.getDate() + idx);
        return {
            label: `${nextDay.getMonth() + 1}/${nextDay.getDate()}(${day})`,
            storageKey: `${nextDay.getFullYear()}-${nextDay.getMonth() + 1}-${nextDay.getDate()}`
        };
    });
}

export function getDday(targetDate, today = new Date()) {
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const target = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    return Math.round((target - base) / (1000 * 60 * 60 * 24));
}

export function formatDday(days) {
    if (days > 0) return `D-${days}`;
    if (days === 0) return "D-Day";
    return `D+${Math.abs(days)}`;
}

/**
 * 달력 한 달: 월요일 시작 주 단위 칸. 이 달이 아닌 칸은 null.
 * @returns {Array<Array<{key: string, day: number} | null>>}
 */
export function monthGrid(year, monthIndex) {
    const first = new Date(year, monthIndex, 1);
    const lead = (first.getDay() + 6) % 7; // 월=0 … 일=6
    const days = new Date(year, monthIndex + 1, 0).getDate();
    const pad = n => String(n).padStart(2, "0");
    const cells = [
        ...Array(lead).fill(null),
        ...Array.from({ length: days }, (_, i) => ({ key: `${year}-${pad(monthIndex + 1)}-${pad(i + 1)}`, day: i + 1 })),
    ];
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
}
