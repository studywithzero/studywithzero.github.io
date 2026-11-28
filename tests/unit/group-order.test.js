import { describe, expect, it } from "vitest";
import { moveItem, orderGroups } from "../../src/application/groups.js";

const g = id => ({ id, name: id.toUpperCase() });
const joined = [g("a"), g("b"), g("c"), g("d")]; // 가입순

describe("orderGroups (그룹 칩 순서)", () => {
    it("저장된 순서가 없으면 가입순", () => {
        expect(orderGroups(joined, undefined).map(x => x.id)).toEqual(["a", "b", "c", "d"]);
        expect(orderGroups(joined, "망가진 값").map(x => x.id)).toEqual(["a", "b", "c", "d"]);
    });

    it("저장된 순서대로, 새로 들어간 그룹은 가입순으로 뒤에", () => {
        expect(orderGroups(joined, ["c", "a"]).map(x => x.id)).toEqual(["c", "a", "b", "d"]);
    });

    it("이미 나간 그룹 id는 무시한다", () => {
        expect(orderGroups(joined, ["x", "d", "y", "b"]).map(x => x.id)).toEqual(["d", "b", "a", "c"]);
    });
});

describe("moveItem (끌어서 옮기기)", () => {
    it("앞으로·뒤로 옮긴다", () => {
        expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
        expect(moveItem(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    });

    it("범위를 벗어나면 끝에 맞추고, 원본은 바꾸지 않는다", () => {
        const list = ["a", "b", "c"];
        expect(moveItem(list, 0, 99)).toEqual(["b", "c", "a"]);
        expect(moveItem(list, 5, 0)).toEqual(["a", "b", "c"]);
        expect(list).toEqual(["a", "b", "c"]);
    });
});
