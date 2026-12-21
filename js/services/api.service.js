export class ApiService {
    static fetchFromGoogleSheet(gasUrl) {
        return new Promise((resolve, reject) => {
            if (!gasUrl) {
                return reject(new Error('未設定 GAS URL'));
            }
            const callbackName = 'ganttGasCallback_' + Date.now();
            const oldScript = document.getElementById('gas-jsonp-script');
            if (oldScript) oldScript.remove();

            const cleanup = () => {
                clearTimeout(timer);
                delete window[callbackName];
                const scriptElem = document.getElementById('gas-jsonp-script');
                if (scriptElem) scriptElem.remove();
            };

            // GAS 偶爾冷啟動很慢，但不能無限等待
            const timer = setTimeout(() => {
                cleanup();
                reject(new Error('Google Apps Script 回應逾時'));
            }, 20000);

            window[callbackName] = (resData) => {
                cleanup();
                if (resData && resData.error) return reject(new Error(resData.error));
                resolve(resData);
            };

            const script = document.createElement('script');
            script.id = 'gas-jsonp-script';
            const sep = gasUrl.includes('?') ? '&' : '?';
            script.src = `${gasUrl}${sep}callback=${callbackName}&_=${Date.now()}`;
            script.onerror = () => {
                cleanup();
                reject(new Error('連線至 Google Apps Script 失敗'));
            };
            document.body.appendChild(script);
        });
    }

    /**
     * 原本用 mode:'no-cors'，瀏覽器拿不到回應內容，
     * 密鑰錯誤時仍會顯示「成功」。改用 text/plain（不會觸發 CORS 預檢），
     * GAS 的回應會帶 Access-Control-Allow-Origin，因此可以讀到真正的結果。
     */
    static async pushToGoogleSheet(gasUrl, token, tasks) {
        if (!gasUrl) throw new Error('未設定 GAS URL');
        const res = await fetch(gasUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ token, tasks })
        });
        let data;
        try {
            data = await res.json();
        } catch {
            throw new Error(`伺服器回應無法解析（HTTP ${res.status}）`);
        }
        if (!res.ok || data.error) {
            throw new Error(data.error || `HTTP ${res.status}`);
        }
        return data; // { result: 'success', count }
    }
}
