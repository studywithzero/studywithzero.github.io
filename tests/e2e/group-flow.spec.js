// 4~6단계 확인 항목을 실제 브라우저에서 돌려 본다. A = 그룹 만든 사람, B = 초대받은 친구
import { expect, test } from "@playwright/test";
import { login, loginOnScreen, makeUser, mark, screens, todayIndex } from "./helpers.js";

test.describe.configure({ mode: "serial" });

let A, B, pageA, pageB, groupId, inviteCode;

test.beforeAll(async ({ browser }) => {
    [A, B] = await Promise.all([makeUser("a", "에이"), makeUser("b", "비이")]);
    pageA = await (await browser.newContext()).newPage();
    pageB = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
    await pageA?.context().close();
    await pageB?.context().close();
});

const groupUrl = tab => `/#/g/${groupId}/${tab}`;

/** 그룹 관리의 설정 줄을 눌러 작은 창에 값을 넣고 확인 (typed: 한 글자씩 입력해 자동 정리 확인) */
async function editSetting(page, field, value, { typed = false, expectValue, done } = {}) {
    await page.locator(`[data-edit=${field}]`).click();
    if (value.includes(":")) { // 시각: 시 칸, 분 칸 따로
        const [h, m] = value.split(":");
        await page.locator("[data-hh]").fill("");
        await page.locator("[data-hh]").pressSequentially(h);
        await expect(page.locator("[data-mm]")).toBeFocused(); // 시 두 자리 쓰면 분 칸으로
        await page.locator("[data-mm]").pressSequentially(m);
        await page.locator(".study-modal [data-ok]").click();
        if (done) await expect(page.getByText(done).last()).toBeVisible();
        return;
    }
    const input = page.locator("[data-rule-input]");
    await input.fill("");
    if (typed) await input.pressSequentially(value); else await input.fill(value);
    if (expectValue) await expect(input).toHaveValue(expectValue);
    await page.locator(".study-modal [data-ok]").click();
    if (done) await expect(page.getByText(done).last()).toBeVisible();
}

// 이미 같은 주소면 goto가 화면을 다시 그리지 않으므로 새로고침까지 해서 서버 상태를 본다
async function visit(page, url) {
    await page.goto(url);
    await page.reload();
}

test("첫 화면 로고 → Sign in to start → 처음 로그인하면 빈 그룹 목록", async () => {
    await pageA.goto("/");
    await expect(pageA.getByRole("heading", { name: "STUDY MATE" })).toBeVisible();
    await screens(pageA, "00-landing");
    await pageA.getByRole("link", { name: "→ Sign in to start" }).click();
    await expect(pageA.getByRole("button", { name: "구글 계정으로 계속하기" })).toBeVisible();
    await screens(pageA, "01-login");
    await loginOnScreen(pageA, A);
    await expect(pageA.getByText("아직 들어간 그룹이 없어요.")).toBeVisible();
    await screens(pageA, "02-groups-empty");
    // 왼쪽 위 이름은 로고 첫 화면이 아니라 내 그룹(홈)으로 간다
    await pageA.locator(".study-title-link").click();
    await expect(pageA.getByRole("heading", { name: "내 그룹" })).toBeVisible();
});

test("A가 그룹을 만들면 관리 탭에서 초대 코드를 받는다 (링크 없음)", async () => {
    await pageA.getByRole("link", { name: "그룹 추가" }).click();
    await pageA.locator("input[name=name]").fill("E2E 스터디");
    await expect(pageA.locator("input[name=nickname]")).toHaveValue("에이");
    await pageA.getByRole("button", { name: "만들기", exact: true }).click();

    await expect(pageA.getByText("그룹을 만들었어요!")).toBeVisible();
    groupId = pageA.url().match(/#\/g\/([^/]+)\/manage/)[1];
    inviteCode = (await pageA.locator(".invite-code-value").textContent()).trim();
    expect(inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    await expect(pageA.locator("[data-invite-link]")).toHaveCount(0);
    await expect(pageA.locator("[data-action=copy-code]")).toBeVisible();
    await screens(pageA, "03-manage-admin");
});

test("B가 로그인해서 그룹 추가 화면에 초대 코드를 넣으면 가입 화면이 나온다", async () => {
    await login(pageB, B);
    await pageB.getByRole("link", { name: "그룹 추가" }).click();
    await pageB.locator("input[name=code]").fill(inviteCode);
    await pageB.locator("form[data-join]").getByRole("button", { name: "참여하기" }).click();

    await expect(pageB.getByText("E2E 스터디")).toBeVisible();
    await expect(pageB.getByText("지금 멤버 1명")).toBeVisible();
    await expect(pageB.locator("input[name=nickname]")).toHaveValue("비이");
    await screens(pageB, "04-join");
    await pageB.getByRole("button", { name: "참여하기" }).click();

    await expect(pageB.getByText("E2E 스터디 그룹에 참여했어요!")).toBeVisible();
    await expect(pageB).toHaveURL(new RegExp(`#/g/${groupId}`));
    await expect(pageB.locator(".friend-card")).toHaveCount(2);
});

test("이미 가입한 그룹의 코드로 가입 화면을 열면 그룹 화면으로 간다", async () => {
    await pageB.goto(`/#/join/${inviteCode}`);
    await expect(pageB.getByText("이미 참여한 그룹이에요.")).toBeVisible();
    await expect(pageB).toHaveURL(new RegExp(`#/g/${groupId}`));
});

test("자율 모드: B는 본인 카드만 조작할 수 있다", async () => {
    await visit(pageB, groupUrl("week"));
    await expect(mark(pageB, B.id, "study")).toBeEnabled();
    await expect(mark(pageB, A.id, "study")).toBeDisabled();
    const cardA = pageB.locator(".friend-card", { hasText: "에이" });
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await expect(cardA.getByRole("button", { name: "Day Off" })).toHaveCount(0);
    await expect(cardB.getByRole("button", { name: "Day Off" })).toBeVisible();

    // 빈칸 → ○ → X : 공부 시간 못 지킴 = 벌점 1
    await mark(pageB, B.id, "study").click();
    await expect(mark(pageB, B.id, "study")).toHaveText("○");
    await mark(pageB, B.id, "study").click();
    await expect(mark(pageB, B.id, "study")).toHaveText("X");
    await mark(pageB, B.id, "start").click();
    await expect(mark(pageB, B.id, "start")).toHaveText("○");
    await pageB.waitForTimeout(500); // 저장 요청이 끝나도록

    await pageB.reload();
    await expect(mark(pageB, B.id, "study")).toHaveText("X");
    await expect(mark(pageB, B.id, "start")).toHaveText("○");
    await expect(cardB.locator(".fine-amount")).toHaveText("-₩500");
    await screens(pageB, "05-week-member-self");

    // A 화면에도 반영
    await visit(pageA, groupUrl("week"));
    await expect(mark(pageA, B.id, "study")).toHaveText("X");
    await expect(mark(pageA, B.id, "study")).toBeEnabled();
    await screens(pageA, "06-week-admin");
});

test("방장이 정한 시작 시간이 모든 멤버 장부에 쓰이고, Day Off를 저장한다", async () => {
    await visit(pageA, groupUrl("manage"));
    await editSetting(pageA, "default_start_time", "09:30", { done: "시작 시간을 바꿨어요." });
    await expect(pageA.locator("[data-edit=default_start_time]")).toContainText("09:30");

    await visit(pageB, groupUrl("week"));
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await expect(pageB.locator("#header-rulebar")).toContainText("시작: 09:30");
    await expect(cardB.locator(".row-label", { hasText: "시작" }).filter({ hasText: "09:30" })).toBeVisible();
    await expect(cardB.getByRole("button", { name: "시작 시간 설정" })).toHaveCount(0);

    // 오늘이 아닌 요일 하나를 Day Off로
    const offDay = (todayIndex() + 1) % 7;
    await cardB.getByRole("button", { name: "Day Off" }).click();
    const offDialog = pageB.getByRole("dialog", { name: "Day Off 요일 선택" });
    await offDialog.locator(`[data-day='${offDay}']`).click();
    await offDialog.locator("[data-ok]").click();
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
    await pageB.waitForTimeout(500);

    await pageB.reload();
    await expect(cardB.locator(".row-label", { hasText: "시작" }).filter({ hasText: "09:30" })).toBeVisible();
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
});

test("규칙 칩은 보기만 하고, 고치는 건 그룹 관리에서", async () => {
    await visit(pageA, groupUrl("week"));
    await expect(pageA.locator("#header-rulebar [data-rule], #header-rulebar .fa-pen")).toHaveCount(0);
    await pageA.locator("#header-rulebar .rulebar-manage").click();
    await expect(pageA).toHaveURL(/\/manage$/);
    await expect(pageA.locator("#header-rulebar .rulebar-manage.is-active")).toBeVisible(); // 눌린 상태(회색)
    await editSetting(pageA, "default_start_time", "10:00", { done: "시작 시간을 바꿨어요." });
    await expect(pageA.locator("#header-rulebar")).toContainText("시작: 10:00");
    // 시간 칸은 숫자만, 24를 넘게 쓰면 24로
    await pageA.locator("[data-edit=min_study_hours]").click();
    const hours = pageA.locator("[data-rule-input]");
    await hours.fill("");
    await hours.pressSequentially("3a0");
    await expect(hours).toHaveValue("24");
    await pageA.locator(".study-modal [data-cancel]").click();
    await screens(pageA, "07-rule-chips");
    await pageA.locator("#header-rulebar .rulebar-manage").click(); // 다시 누르면 장부로
    await expect(pageA).toHaveURL(/\/week$/);
});

test("기상 시간을 켜면 기상 줄이 생기고, Day Off는 주당 횟수만큼만 고를 수 있다", async () => {
    await visit(pageA, groupUrl("manage"));
    await expect(pageA.locator("[data-edit=wake_time]")).toHaveCount(0); // 꺼져 있으면 기상 시각 줄 없음
    await pageA.locator("[data-toggle=wake_enabled]").check();
    await expect(pageA.locator("[data-edit=wake_time]")).toBeVisible(); // 켜면 기상 시각 줄이 생김 (알림 없음)
    await editSetting(pageA, "wake_time", "06:30", { done: "기상 시간을 바꿨어요." });
    await editSetting(pageA, "day_off_limit", "1", { done: "Day Off 횟수를 바꿨어요." });
    await screens(pageA, "03-manage-list");
    await expect(pageA.locator("#header-rulebar")).toContainText("기상: 06:30");
    await expect(pageA.locator("#header-rulebar")).toContainText("Day Off: 주 1번");

    await visit(pageB, groupUrl("week"));
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await expect(cardB.locator(".row-label", { hasText: "기상" }).filter({ hasText: "06:30" })).toBeVisible();
    await expect(mark(pageB, B.id, "wake").first()).toBeVisible();

    // B는 이미 Day Off 1개 → 창을 열면 나머지 요일은 누를 수 없다
    await cardB.getByRole("button", { name: "Day Off" }).click();
    const dialog = pageB.getByRole("dialog", { name: "Day Off 요일 선택" });
    await expect(dialog.getByText("한 주에 1번까지 쓸 수 있어요.")).toBeVisible();
    await expect(dialog.locator("[data-day]:disabled")).toHaveCount(6);
    await screens(pageB, "07-dayoff-limit");
    await dialog.locator("[data-cancel]").click();

    // 원래대로 (뒤 시나리오는 기상 없이)
    await visit(pageA, groupUrl("manage"));
    await pageA.locator("[data-toggle=wake_enabled]").uncheck();
    await expect(pageA.locator("[data-edit=wake_time]")).toHaveCount(0);
    await editSetting(pageA, "day_off_limit", "", { done: "Day Off 횟수를 바꿨어요." });
});

test("공부 시작 시간은 끌 수 있고, 공부 인증은 켜면 ○/X 줄이 생긴다 (왼쪽 스위치)", async () => {
    await visit(pageA, groupUrl("manage"));
    // 최소 공부 시간은 스위치가 켜진 채 고정: 끄려 하면 안내만 뜨고 그대로
    const locked = pageA.locator("[data-locked]");
    await expect(locked).toBeChecked();
    await locked.click();
    await expect(pageA.getByText("최소 공부 시간은 끌 수 없어요.")).toBeVisible();
    await expect(locked).toBeChecked();
    await pageA.locator("[data-toggle=start_enabled]").uncheck();
    await expect(pageA.locator("[data-edit=default_start_time]")).toHaveCount(0);
    await expect(pageA.locator(".setting-row", { hasText: "공부 시작 시간" })).toContainText("사용 안 함");
    await pageA.locator("[data-toggle=cert_enabled]").check();
    await expect(pageA.locator("[data-toggle=cert_enabled]")).toBeChecked();
    await screens(pageA, "03-manage-penalty-bonus");

    await visit(pageA, groupUrl("week"));
    await expect(mark(pageA, B.id, "start")).toHaveCount(0);
    await expect(mark(pageA, B.id, "cert")).toBeVisible();
    await expect(pageA.locator("#header-rulebar")).not.toContainText("시작:");
    await expect(pageA.locator("#header-rulebar")).toContainText("공부 인증");

    // 원래대로
    await visit(pageA, groupUrl("manage"));
    await pageA.locator("[data-toggle=start_enabled]").check();
    await expect(pageA.locator("[data-edit=default_start_time]")).toBeVisible();
    await pageA.locator("[data-toggle=cert_enabled]").uncheck();
    await expect(pageA.locator("[data-toggle=cert_enabled]")).not.toBeChecked();
});

test("방장 관리 모드: B는 조회만, A는 B 기록을 고칠 수 있다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator("[data-edit=edit_mode]").click();
    await pageA.locator(".study-modal label:has(input[value=admin_only])").click();
    await pageA.locator(".study-modal [data-ok]").click();
    await expect(pageA.getByText("기록 모드를 바꿨어요.")).toBeVisible();

    await visit(pageB, groupUrl("week"));
    await expect(pageB.locator("#header-rulebar").getByText("관리 모드")).toBeVisible();
    await expect(mark(pageB, B.id, "study")).toBeDisabled();
    await expect(pageB.getByRole("button", { name: "Day Off" })).toHaveCount(0);
    await screens(pageB, "08-week-member-readonly");

    await visit(pageA, groupUrl("week"));
    await mark(pageA, B.id, "bonus").click();
    await expect(mark(pageA, B.id, "bonus")).toHaveText("○");
    // 상점은 ○ ↔ 빈칸만: 한 번 더 누르면 X가 아니라 빈칸, 다시 누르면 ○
    await mark(pageA, B.id, "bonus").click();
    await expect(mark(pageA, B.id, "bonus")).toHaveText("");
    await mark(pageA, B.id, "bonus").click();
    await expect(mark(pageA, B.id, "bonus")).toHaveText("○");
    await pageA.waitForTimeout(500);
    await pageB.reload();
    await expect(mark(pageB, B.id, "bonus")).toHaveText("○");
});

test("상점을 끄면 상점 줄이 사라지고 점수에서 빠진다", async () => {
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    // 상점 켜짐: 벌점 1 − 상점 1 = 0
    await expect(cardB.locator(".fine-amount")).toHaveText("₩0");

    await visit(pageA, groupUrl("manage"));
    await pageA.locator("[data-toggle=bonus_enabled]").uncheck();
    await expect(pageA.locator("[data-edit=bonus_hours]")).toHaveCount(0);

    await pageB.reload();
    await expect(pageB.locator("#header-rulebar")).not.toContainText("상점");
    await expect(pageB.locator("[data-kind=bonus]")).toHaveCount(0);
    await expect(cardB.locator(".fine-amount")).toHaveText("-₩500");
});

test("인원 제한을 정하면 멤버 수 옆에 보이고, 닉네임은 그룹 관리에 없다", async () => {
    await visit(pageA, groupUrl("manage"));
    await expect(pageA.locator("[data-action=nickname]")).toHaveCount(0); // 닉네임은 계정 관리에서만
    await editSetting(pageA, "max_members", "10", { done: "인원을 바꿨어요." });
    await expect(pageA.locator("[data-edit=max_members]")).toContainText("최대 10명");
    await expect(pageA.getByText("멤버 2 / 10명")).toBeVisible();
    await editSetting(pageA, "max_members", "", { done: "인원을 바꿨어요." });
    await expect(pageA.locator("[data-edit=max_members]")).toContainText("제한 없음");
});

test("디데이는 하나: 줄을 누르면 이름 + 달력, 날짜를 누르는 순간 저장", async () => {
    await visit(pageA, groupUrl("manage"));
    const row = pageA.locator("[data-action=dday]");
    await expect(row).toContainText("없음");
    await row.click();
    await pageA.locator("[data-dday-name]").fill("수능");
    await pageA.locator(".cal-nav[data-cal='1']").click(); // 다음 달
    await screens(pageA, "10-dday-picker");
    await pageA.locator(".cal-day:not([disabled])").nth(9).click(); // 날짜 누르면 바로 저장
    await expect(pageA.getByText("디데이를 저장했어요.")).toBeVisible();
    await expect(row).toContainText(/수능 · D-\d+/);
    await expect(pageA.locator("#header-metrics .study-chip")).toHaveCount(1);
    await screens(pageA, "10-manage-ddays");
});

test("방장 2명이면 둘 다 설정을 바꿀 수 있다", async () => {
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 지정" }).click();
    await expect(pageA.getByText("비이 님을 방장으로 지정했어요.")).toBeVisible();

    await visit(pageB, groupUrl("manage"));
    await expect(pageB.locator("[data-edit=fine_unit]")).toBeVisible();
    await editSetting(pageB, "fine_unit", "1000", { done: "벌금 단위를 바꿨어요." });

    await visit(pageA, groupUrl("week"));
    await expect(pageA.locator("#header-rulebar")).toContainText("₩1,000");
});

test("방장을 넘기면 이전 방장은 멤버 권한만 가진다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 해제" }).click();
    await expect(pageA.getByText("비이 님의 방장을 해제했어요.")).toBeVisible();
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 넘기기" }).click();
    await pageA.getByRole("dialog", { name: "방장 넘기기" }).locator("[data-ok]").click();
    await expect(pageA.getByText("비이 님에게 방장을 넘겼어요.")).toBeVisible();

    // A는 이제 규칙을 읽기만 하고, 방장 관리 모드라 기록도 못 고친다
    await expect(pageA.locator("[data-edit]")).toHaveCount(0); // 멤버는 보기만
    await expect(pageA.getByText("규칙은 방장이 바꿀 수 있어요.")).toBeVisible();
    await screens(pageA, "11-manage-member");
    await visit(pageA, groupUrl("week"));
    await expect(mark(pageA, A.id, "study")).toBeDisabled();
    await expect(mark(pageA, B.id, "study")).toBeDisabled();
});

test("한 사람은 그룹 하나만: 홈은 내 그룹 장부, 그룹 추가·다른 그룹 초대는 막힌다", async ({ browser }) => {
    await visit(pageB, "/#/groups");
    await expect(pageB).toHaveURL(/#\/g\/.+\/week$/);
    await expect(pageB.locator(".group-title")).toHaveText("E2E 스터디");
    await expect(pageB.locator(".group-chip, .group-tabs")).toHaveCount(0); // 그룹 칩·탭 없음
    await expect(pageB.locator("#header-rulebar")).toContainText("그룹 관리");
    await screens(pageB, "12-one-group-home");

    await visit(pageB, "/#/add");
    await expect(pageB).toHaveURL(/#\/g\/.+\/week$/);

    const C = await makeUser("c", "씨이");
    const pageC = await (await browser.newContext()).newPage();
    await login(pageC, C);
    await pageC.getByRole("link", { name: "그룹 추가" }).click();
    await expect(pageC.getByRole("heading", { name: "그룹 추가" })).toBeVisible();
    await screens(pageC, "12-add-group");
    await pageC.locator("input[name=name]").fill("다른 그룹");
    await pageC.getByRole("button", { name: "만들기", exact: true }).click();
    await expect(pageC.getByText("그룹을 만들었어요!")).toBeVisible();
    const otherCode = (await pageC.locator(".invite-code-value").textContent()).trim();
    await pageC.context().close();

    await visit(pageB, `/#/join/${otherCode}`);
    await expect(pageB.getByText("그룹은 하나만 참여할 수 있어요.")).toBeVisible();
    await expect(pageB.getByRole("button", { name: "참여하기" })).toHaveCount(0);
});

test("내보낸 멤버는 그룹을 더 이상 볼 수 없다", async () => {
    await visit(pageB, groupUrl("manage"));
    await pageB.locator(".member-item", { hasText: "에이" }).getByRole("button", { name: "내보내기" }).click();
    await pageB.getByRole("dialog", { name: "멤버 내보내기" }).locator("[data-ok]").click();
    await expect(pageB.getByText("에이 님을 내보냈어요.")).toBeVisible();

    await visit(pageA, "/#/groups");
    await expect(pageA.getByText("아직 들어간 그룹이 없어요.")).toBeVisible();
    await visit(pageA, groupUrl("week"));
    await expect(pageA.getByText("그룹을 볼 수 없어요")).toBeVisible();
});

test("계정 관리 화면", async () => {
    await visit(pageB, "/#/account");
    await expect(pageB.getByText(B.email)).toBeVisible();
    // 닉네임: 내 그룹에서 쓰는 이름을 여기서 바꾼다
    const nickname = pageB.locator("[data-nickname] input[name=nickname]");
    await expect(nickname).toHaveValue("비이");
    await nickname.fill("비이짱");
    await pageB.getByRole("button", { name: "닉네임 저장" }).click();
    await expect(pageB.getByText("닉네임을 바꿨어요.")).toBeVisible();
    await expect(pageB.getByText("닉네임을 바꿨어요.")).toHaveCSS("color", "rgb(59, 135, 123)"); // 성공은 초록
    await expect(pageB.getByText("비밀번호를 바꿨어요.")).toHaveCount(0); // 닉네임 저장이 비밀번호 변경을 부르면 안 됨
    await expect(nickname).toHaveValue("비이짱");
    await screens(pageB, "13-account");
    await visit(pageB, groupUrl("week"));
    await expect(pageB.locator(".friend-card h3").first()).toContainText("비이짱");
    await visit(pageB, "/#/account");
});

test("로그아웃하면 로고 첫 화면으로 돌아간다", async () => {
    await pageB.getByRole("button", { name: "로그아웃" }).click();
    await expect(pageB.getByRole("heading", { name: "STUDY MATE" })).toBeVisible();
    await expect(pageB.getByRole("link", { name: "→ Sign in to start" })).toBeVisible();
});
