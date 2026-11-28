import { describe, expect, it } from "vitest";
import { errorMessage } from "../../src/application/errors.js";

describe("errorMessage", () => {
    it.each([
        ["Invalid login credentials", "Wrong email or password."],
        ["Email not confirmed", "Your email isn't verified yet. Check your inbox for the verification email."],
        ["User already registered", "This email is already registered. Sign in or reset your password."],
        ["Password should be at least 6 characters.", "Password must be at least 6 characters."],
        ["New password should be different from the old password.", "Choose a password different from your old one."],
        ["For security purposes, you can only request this after 42 seconds.", "Please try again in 42 seconds."],
        ["Email rate limit exceeded", "Too many emails requested. Please try again later."],
        ["Unable to validate email address: invalid format", "That email address doesn't look right."],
        ["not_admin", "Only admins can do this."],
        ["last_admin", "A group needs at least one admin. Make another member an admin first."],
        ["dday_limit", "You can add up to 3 D-days."],
        ["invalid_invite_code", "That invite code isn't valid. Ask an admin for a new link."],
        ["invalid_nickname", "Nicknames must be 1–20 characters."],
    ])("%s", (message, expected) => {
        expect(errorMessage({ message })).toBe(expected);
    });

    it("RLS 거부는 권한 안내로", () => {
        expect(errorMessage({ code: "42501", message: "new row violates row-level security policy" }))
            .toBe("You don't have permission to change this.");
    });

    it("RLS로 걸러져 바뀐 행이 없을 때도 권한 안내로", () => {
        expect(errorMessage({ code: "PGRST116", message: "Cannot coerce the result to a single JSON object" }))
            .toBe("You don't have permission to change this.");
    });

    it("모르는 오류는 원문과 함께 일반 안내", () => {
        expect(errorMessage({ message: "boom" })).toBe("Something went wrong. Please try again in a moment. (boom)");
        expect(errorMessage(null)).toBe("Something went wrong. Please try again in a moment.");
    });

    it("화면에서 만든 안내 문장은 그대로", () => {
        expect(errorMessage({ userMessage: "비밀번호 확인이 일치하지 않아요." })).toBe("비밀번호 확인이 일치하지 않아요.");
    });

    it("네트워크 오류", () => {
        expect(errorMessage(new TypeError("Failed to fetch"))).toBe("Check your internet connection.");
    });
});
