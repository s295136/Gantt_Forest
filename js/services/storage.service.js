const GAS_URL_KEY = 'gantt_gas_url';
const GSHEET_ID_KEY = 'gantt_gsheet_id';

export class StorageService {
    static getSettings() {
        // 瀏覽器若還存著舊的 GAS 網址（舊部署），自動換成新網址
        const saved = localStorage.getItem(GAS_URL_KEY);
        if (saved && saved.includes('AKfycbxJ-W0kB3GdWp9721zfMyDV88Mo673i4XbHALTUS2CP1GvY6h-aKLXDmpzI2amoQSJA0Q')) localStorage.removeItem(GAS_URL_KEY);
        return {
            spreadsheetId: localStorage.getItem(GSHEET_ID_KEY) || '1BayDM5Y9pMS9uVzaldHUTo7CLulD_etfZufXR6QrigY',
            gasWebappUrl: localStorage.getItem(GAS_URL_KEY) || 'https://script.google.com/macros/s/AKfycbwTyhATftcwvjdoelh7_6ei2e5E4CzOOTeTkhXa3YjTA3dNmn_HOl6qHHy_FeXOyNuUSg/exec'
        };
    }

    static saveSettings(spreadsheetId, gasWebappUrl) {
        localStorage.setItem(GSHEET_ID_KEY, spreadsheetId);
        localStorage.setItem(GAS_URL_KEY, gasWebappUrl);
    }

    static exportJSON(tasks, filename) {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tasks, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", filename);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    }
}
