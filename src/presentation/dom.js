export function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

export function render(container, html) {
    container.innerHTML = html;
    return selector => container.querySelector(selector);
}

/** 안내 칸에 성공 문구를 초록색으로 (오류는 빨간색 그대로) */
export function showSuccess(box, message) {
    box.textContent = message;
    box.classList.add("is-success");
}

// 폼 제출 중 버튼 잠금 + 오류 표시를 한곳에서 처리
export function handleSubmit(form, { onSubmit, errorBox, toMessage }) {
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector("button[type=submit]");
        const label = button.textContent;
        button.disabled = true;
        button.textContent = "잠시만요...";
        errorBox.textContent = "";
        errorBox.classList.remove("is-success");
        try {
            await onSubmit(new FormData(form));
        } catch (error) {
            errorBox.textContent = toMessage(error);
        } finally {
            button.disabled = false;
            button.textContent = label;
        }
    });
}
