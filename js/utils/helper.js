/**
 * 解析「來自 GAS / 匯入 JSON」的進度值，統一成 0~100 的整數。
 * 新版 GAS 已直接回傳 0~100；這裡仍相容 "52%" 字串與 0.52 這類小數。
 * 注意：整數 1 視為 1%（不再當成 100%）。
 */
export function parseRawProgress(val) {
    if (val === null || val === undefined || val === '') return 0;
    const str = String(val).trim();
    let num = parseFloat(str);
    if (isNaN(num)) return 0;
    if (!str.endsWith('%') && num > 0 && num < 1) num = num * 100;
    return clamp(Math.round(num), 0, 100);
}

/** 解析「使用者在畫面上輸入」的進度：輸入 1 就是 1%，不做小數換算 */
export function parsePercentInput(val) {
    const num = parseFloat(val);
    return isNaN(num) ? 0 : clamp(Math.round(num), 0, 100);
}

/** 解析工期（天數）：非負整數，沒有上限 */
export function parseDuration(val) {
    const num = parseInt(val, 10);
    return isNaN(num) || num < 0 ? 0 : num;
}

export function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
}

/** 放進 innerHTML 前先跳脫，避免任務名稱中的 < > & " 破壞版面或被當成程式碼執行 */
export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
