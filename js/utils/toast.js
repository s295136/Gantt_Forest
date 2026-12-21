export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const styles = {
        success: { bg: 'bg-slate-800 border border-slate-700', icon: 'fa-circle-check text-emerald-400' },
        info:    { bg: 'bg-slate-700 border border-slate-600', icon: 'fa-circle-info text-sky-300' },
        error:   { bg: 'bg-rose-600', icon: 'fa-circle-exclamation text-rose-300' }
    };
    const s = styles[type] || styles.success;

    const toast = document.createElement('div');
    toast.className = `px-4 py-2.5 rounded-lg shadow-xl text-xs font-semibold text-white flex items-center gap-2 transform transition-all duration-300 translate-y-2 opacity-0 pointer-events-auto ${s.bg}`;

    const icon = document.createElement('i');
    icon.className = `fa-solid ${s.icon}`;
    const text = document.createElement('span');
    text.textContent = message; // 用 textContent，任務名稱不會被當成 HTML
    toast.append(icon, text);
    container.appendChild(toast);

    setTimeout(() => toast.classList.remove('translate-y-2', 'opacity-0'), 10);
    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, type === 'error' ? 5000 : 3000);
}
