// 화면 자동 테스트: 로컬 Supabase(`npm run db:start`)가 떠 있어야 한다. `npm run test:e2e`
// CI에서는 돌리지 않는다 (로컬 DB 필요). 화면 캡처는 test-results/screens/ 에 남는다.
import { defineConfig } from "@playwright/test";

// 다른 개발 서버가 5173을 쓰고 있으면 E2E_PORT=5180 npm run test:e2e 처럼 포트를 바꾼다
const port = Number(process.env.E2E_PORT ?? 5173);

export default defineConfig({
    testDir: "tests/e2e",
    fullyParallel: false,
    workers: 1,
    timeout: 120_000,
    expect: { timeout: 10_000 },
    reporter: "list",
    use: {
        baseURL: `http://localhost:${port}`,
        channel: "chrome",
        locale: "ko-KR",
        timezoneId: "Asia/Seoul",
        viewport: { width: 390, height: 844 },
        trace: "retain-on-failure",
    },
    webServer: {
        command: `npm run dev -- --port ${port} --strictPort`,
        url: `http://localhost:${port}`,
        reuseExistingServer: true,
    },
});
