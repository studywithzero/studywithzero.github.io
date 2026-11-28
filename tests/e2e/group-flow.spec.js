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
    await expect(pageA.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await screens(pageA, "01-login");
    await loginOnScreen(pageA, A);
    await expect(pageA.getByText("You're not in a group yet.")).toBeVisible();
    await screens(pageA, "02-groups-empty");
    // 왼쪽 위 이름은 로고 첫 화면이 아니라 내 그룹(홈)으로 간다
    await pageA.locator(".study-title-link").click();
    await expect(pageA.getByRole("heading", { name: "My group" })).toBeVisible();
});

test("A가 그룹을 만들면 관리 탭에서 초대 링크를 받는다", async () => {
    await pageA.getByRole("link", { name: "Add a group" }).click();
    await pageA.locator("input[name=name]").fill("E2E 스터디");
    await expect(pageA.locator("input[name=nickname]")).toHaveValue("에이");
    await pageA.getByRole("button", { name: "Create", exact: true }).click();

    await expect(pageA.getByText("Group created!")).toBeVisible();
    groupId = pageA.url().match(/#\/g\/([^/]+)\/manage/)[1];
    inviteCode = (await pageA.locator(".invite-code strong").textContent()).trim();
    expect(inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    await expect(pageA.locator("[data-invite-link]")).toHaveText(`http://localhost:5173/#/join/${inviteCode}`);
    await screens(pageA, "03-manage-admin");
});

test("로그아웃 상태의 B가 초대 링크를 열면 로그인 후 가입 화면으로 돌아온다", async () => {
    await pageB.goto(`/#/join/${inviteCode}`);
    await expect(pageB.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await loginOnScreen(pageB, B);

    await expect(pageB.getByText("E2E 스터디")).toBeVisible();
    await expect(pageB.getByText("1 member so far")).toBeVisible();
    await expect(pageB.locator("input[name=nickname]")).toHaveValue("비이");
    await screens(pageB, "04-join");
    await pageB.getByRole("button", { name: "Join" }).click();

    await expect(pageB.getByText("You joined E2E 스터디!")).toBeVisible();
    await expect(pageB).toHaveURL(new RegExp(`#/g/${groupId}`));
    await expect(pageB.locator(".friend-card")).toHaveCount(2);
});

test("이미 가입한 그룹의 초대 링크를 다시 열면 그룹 화면으로 간다", async () => {
    await pageB.goto(`/#/join/${inviteCode}`);
    await expect(pageB.getByText("You're already in this group.")).toBeVisible();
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
    const time = pageA.locator("input[name=default_start_time]");
    await time.fill("");
    await time.pressSequentially("930");
    await time.blur();
    await expect(time).toHaveValue("09:30");
    await pageA.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageA.getByText("Settings saved.")).toBeVisible();

    await visit(pageB, groupUrl("week"));
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await expect(pageB.locator("#header-rulebar")).toContainText("Start: 09:30");
    await expect(cardB.getByText("Start 09:30")).toBeVisible();
    await expect(cardB.getByRole("button", { name: "시작 시간 설정" })).toHaveCount(0);

    // 오늘이 아닌 요일 하나를 Day Off로
    const offDay = (todayIndex() + 1) % 7;
    await cardB.getByRole("button", { name: "Day Off" }).click();
    const offDialog = pageB.getByRole("dialog", { name: "Choose Day Off days" });
    await offDialog.locator(`[data-day='${offDay}']`).click();
    await offDialog.locator("[data-ok]").click();
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
    await pageB.waitForTimeout(500);

    await pageB.reload();
    await expect(cardB.getByText("Start 09:30")).toBeVisible();
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
});

test("방장 관리 모드: B는 조회만, A는 B 기록을 고칠 수 있다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator("input[name=edit_mode][value=admin_only]").check();
    await pageA.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageA.getByText("Settings saved.")).toBeVisible();

    await visit(pageB, groupUrl("week"));
    await expect(pageB.getByText("Admins check")).toBeVisible();
    await expect(mark(pageB, B.id, "study")).toBeDisabled();
    await expect(pageB.getByRole("button", { name: "Day Off" })).toHaveCount(0);
    await screens(pageB, "08-week-member-readonly");

    await visit(pageA, groupUrl("week"));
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
    await pageA.locator("input[name=bonus_enabled]").uncheck();
    await pageA.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageA.getByText("Settings saved.")).toBeVisible();

    await pageB.reload();
    await expect(pageB.locator("#header-rulebar")).not.toContainText("Bonus");
    await expect(pageB.locator("[data-kind=bonus]")).toHaveCount(0);
    await expect(cardB.locator(".fine-amount")).toHaveText("-₩500");
});

test("디데이는 3개까지", async () => {
    await visit(pageA, groupUrl("manage"));
    const year = new Date().getFullYear() + 1;
    for (const [label, date] of [["수능", `${year}-11-12`], ["모의고사", `${year}-06-04`], ["기말", `${year}-07-01`]]) {
        await pageA.locator("[data-form=dday] input[name=label]").fill(label);
        await pageA.locator("[data-form=dday] input[name=date]").fill(date);
        await pageA.getByRole("button", { name: "Add D-day" }).click();
        await expect(pageA.getByText("D-day added.").last()).toBeVisible();
        await expect(pageA.locator(".manage-section", { hasText: label }).first()).toBeVisible();
    }
    await expect(pageA.getByText("D-days (3/3)")).toBeVisible();
    await expect(pageA.locator("[data-form=dday]")).toHaveCount(0);
    await expect(pageA.locator("#header-metrics .study-chip")).toHaveCount(3);
    await screens(pageA, "10-manage-ddays");
});

test("방장 2명이면 둘 다 설정을 바꿀 수 있다", async () => {
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "Make admin" }).click();
    await expect(pageA.getByText("비이 is now an admin.")).toBeVisible();

    await visit(pageB, groupUrl("manage"));
    await expect(pageB.locator("[data-form=settings]")).toBeVisible();
    await pageB.locator("input[name=fine_unit]").fill("1000");
    await pageB.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageB.getByText("Settings saved.")).toBeVisible();

    await visit(pageA, groupUrl("week"));
    await expect(pageA.locator("#header-rulebar")).toContainText("₩1,000");
});

test("방장을 넘기면 이전 방장은 멤버 권한만 가진다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "Remove admin" }).click();
    await expect(pageA.getByText("비이 is no longer an admin.")).toBeVisible();
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "Transfer admin" }).click();
    await pageA.getByRole("dialog", { name: "Transfer admin" }).locator("[data-ok]").click();
    await expect(pageA.getByText("Admin transferred to 비이.")).toBeVisible();

    // A는 이제 규칙을 읽기만 하고, 방장 관리 모드라 기록도 못 고친다
    await expect(pageA.locator("[data-form=settings]")).toHaveCount(0);
    await expect(pageA.getByText("Only admins can change the rules.")).toBeVisible();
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
    await expect(pageB.locator("#header-rulebar")).toContainText("Manage");
    await screens(pageB, "12-one-group-home");

    await visit(pageB, "/#/add");
    await expect(pageB).toHaveURL(/#\/g\/.+\/week$/);

    const C = await makeUser("c", "씨이");
    const pageC = await (await browser.newContext()).newPage();
    await login(pageC, C);
    await pageC.getByRole("link", { name: "Add a group" }).click();
    await expect(pageC.getByRole("heading", { name: "Add a group" })).toBeVisible();
    await screens(pageC, "12-add-group");
    await pageC.locator("input[name=name]").fill("다른 그룹");
    await pageC.getByRole("button", { name: "Create", exact: true }).click();
    await expect(pageC.getByText("Group created!")).toBeVisible();
    const otherCode = (await pageC.locator(".invite-code strong").textContent()).trim();
    await pageC.context().close();

    await visit(pageB, `/#/join/${otherCode}`);
    await expect(pageB.getByText("You can only be in one group.")).toBeVisible();
    await expect(pageB.getByRole("button", { name: "Join" })).toHaveCount(0);
});

test("내보낸 멤버는 그룹을 더 이상 볼 수 없다", async () => {
    await visit(pageB, groupUrl("manage"));
    await pageB.locator(".member-item", { hasText: "에이" }).getByRole("button", { name: "Remove" }).click();
    await pageB.getByRole("dialog", { name: "Remove member" }).locator("[data-ok]").click();
    await expect(pageB.getByText("에이 was removed.")).toBeVisible();

    await visit(pageA, "/#/groups");
    await expect(pageA.getByText("You're not in a group yet.")).toBeVisible();
    await visit(pageA, groupUrl("week"));
    await expect(pageA.getByText("Can't open this group")).toBeVisible();
});

test("내 계정 화면", async () => {
    await visit(pageB, "/#/account");
    await expect(pageB.getByText(B.email)).toBeVisible();
    // 닉네임: 내 그룹에서 쓰는 이름을 여기서 바꾼다
    const nickname = pageB.locator("[data-nickname] input[name=nickname]");
    await expect(nickname).toHaveValue("비이");
    await nickname.fill("비이짱");
    await pageB.getByRole("button", { name: "Save nickname" }).click();
    await expect(pageB.getByText("Nickname saved.")).toBeVisible();
    await expect(pageB.getByText("Password changed.")).toHaveCount(0); // 닉네임 저장이 비밀번호 변경을 부르면 안 됨
    await expect(nickname).toHaveValue("비이짱");
    await screens(pageB, "13-account");
    await visit(pageB, groupUrl("week"));
    await expect(pageB.locator(".friend-card h3").first()).toContainText("비이짱");
    await visit(pageB, "/#/account");
});

test("로그아웃하면 로고 첫 화면으로 돌아간다", async () => {
    await pageB.getByRole("button", { name: "Sign out" }).click();
    await expect(pageB.getByRole("heading", { name: "STUDY MATE" })).toBeVisible();
    await expect(pageB.getByRole("link", { name: "→ Sign in to start" })).toBeVisible();
});
