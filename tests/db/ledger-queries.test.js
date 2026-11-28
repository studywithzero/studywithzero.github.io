// 주간 장부 저장 방식(ledger-repo.js)이 실제 DB에서 기대대로 동작하는지 확인
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";

globalThis.WebSocket ??= WebSocket;

const env = Object.fromEntries(
    execSync("npx supabase status -o env", { encoding: "utf8" })
        .split("\n").map(l => l.match(/^(\w+)="?(.*?)"?$/)).filter(Boolean).map(([, k, v]) => [k, v]),
);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

let A, gid;

beforeAll(async () => {
    const email = `ledger-${Date.now()}@test.local`;
    const { data } = await admin.auth.admin.createUser({ email, password: "password-1234", email_confirm: true });
    const client = createClient(env.API_URL, env.ANON_KEY, options);
    await client.auth.signInWithPassword({ email, password: "password-1234" });
    A = { id: data.user.id, client };
    gid = ok(await client.rpc("create_group", { p_name: "장부", p_nickname: "에이" }));
});

describe("기록 저장", () => {
    it("한 칸만 upsert해도 같은 날의 다른 칸은 그대로 남는다", async () => {
        const row = { group_id: gid, user_id: A.id, date: "2026-10-05" };
        ok(await A.client.from("daily_records").upsert({ ...row, study_done: false }));
        ok(await A.client.from("daily_records").upsert({ ...row, start_done: true }));
        ok(await A.client.from("daily_records").upsert({ ...row, is_day_off: true }));
        const saved = ok(await A.client.from("daily_records").select("study_done, start_done, bonus_done, is_day_off").match(row).single());
        expect(saved).toEqual({ study_done: false, start_done: true, bonus_done: null, is_day_off: true });
    });

    it("요일별 시작 시간 7개를 한 번에 저장·덮어쓴다", async () => {
        const times = ["09:00", "08:40", "08:40", "08:40", "08:40", "10:00", "10:30"];
        const save = list => A.client.from("member_day_targets").upsert(list.map((start_time, weekday) => ({ group_id: gid, user_id: A.id, weekday, start_time })));
        ok(await save(times));
        ok(await save(times.map(() => "07:00")));
        const rows = ok(await A.client.from("member_day_targets").select("weekday, start_time").eq("group_id", gid).order("weekday"));
        expect(rows.map(r => r.start_time)).toEqual(Array(7).fill("07:00:00"));
    });

    it("1000행이 넘는 기록도 페이지로 나눠 모두 읽는다", async () => {
        const rows = [];
        const start = new Date(2023, 0, 2);
        for (let i = 0; i < 1100; i++) {
            const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            rows.push({ group_id: gid, user_id: A.id, date: key, study_done: true });
        }
        ok(await A.client.from("daily_records").upsert(rows));

        const one = ok(await A.client.from("daily_records").select("date").eq("group_id", gid));
        expect(one.length).toBe(1000); // 한 번에는 1000행까지만 온다

        const all = [];
        for (let from = 0; ; from += 1000) {
            const page = ok(await A.client.from("daily_records").select("date").eq("group_id", gid)
                .order("date").order("user_id").range(from, from + 999));
            all.push(...page);
            if (page.length < 1000) break;
        }
        expect(all.length).toBe(1101);
    });
});

describe("Day Off 주당 횟수·기상 시간 (18단계)", () => {
    const day = date => ({ group_id: gid, user_id: A.id, date });

    it("방장이 규칙(주당 Day Off, 기상 시간)을 바꿀 수 있다", async () => {
        ok(await A.client.from("groups").update({ day_off_limit: 1, wake_enabled: true, wake_time: "06:30" }).eq("id", gid).select("id").single());
        const g = ok(await A.client.from("groups").select("day_off_limit, wake_enabled, wake_time").eq("id", gid).single());
        expect(g).toEqual({ day_off_limit: 1, wake_enabled: true, wake_time: "06:30:00" });
    });

    it("같은 주에 횟수를 넘는 Day Off는 거절, 다른 주나 해제 후에는 된다", async () => {
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-02"), is_day_off: true })); // 월
        const over = await A.client.from("daily_records").upsert({ ...day("2026-11-04"), is_day_off: true }); // 같은 주 수
        expect(over.error?.message).toBe("day_off_limit");
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-09"), is_day_off: true })); // 다음 주
        // 화면처럼: 먼저 풀고 새로 고르기
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-02"), is_day_off: false }));
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-04"), is_day_off: true }));
    });

    it("기상 체크를 저장한다", async () => {
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-03"), wake_done: false }));
        const saved = ok(await A.client.from("daily_records").select("wake_done").match(day("2026-11-03")).single());
        expect(saved.wake_done).toBe(false);
    });

    it("제한을 비우면(null) 다시 마음대로 쓸 수 있다", async () => {
        ok(await A.client.from("groups").update({ day_off_limit: null }).eq("id", gid).select("id").single());
        ok(await A.client.from("daily_records").upsert({ ...day("2026-11-05"), is_day_off: true }));
    });
});
