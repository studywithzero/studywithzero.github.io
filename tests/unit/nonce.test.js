import { describe, expect, it } from "vitest";
import { createNonce, sha256Hex } from "../../src/domain/nonce.js";

describe("구글 버튼 로그인 nonce", () => {
    it("SHA-256을 16진수로 만든다", async () => {
        expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    });

    it("원본과 해시가 짝이 맞고, 매번 다르다", async () => {
        const a = await createNonce();
        const b = await createNonce();
        expect(a.raw).toMatch(/^[0-9a-f]{32}$/);
        expect(a.hashed).toBe(await sha256Hex(a.raw));
        expect(a.raw).not.toBe(b.raw);
    });
});
