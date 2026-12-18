// ── Tab switching for index.html ───────────────────────────────
// Purely a view toggle: all sections stay in the DOM (just hidden), so
// script.js state collection, autosave and loading work as before.
(function () {
    const KEY = 'activeTab';
    const tabs = Array.from(document.querySelectorAll('.view-tab'));
    const panes = Array.from(document.querySelectorAll('.view-pane'));

    function showTab(name) {
        if (!tabs.some(t => t.dataset.tab === name)) name = 'stats';
        tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === name));
        panes.forEach(p => p.classList.toggle('active', p.dataset.tab === name));
        try { localStorage.setItem(KEY, name); } catch (e) {}
    }

    tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));

    let initial = 'stats';
    try { initial = localStorage.getItem(KEY) || 'stats'; } catch (e) {}
    showTab(initial);
})();
