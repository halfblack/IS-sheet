// ── Notes tab ───────────────────────────────────────────────────
// Per-character notes, saved inside the character state (state.notes), so
// they go through SAVE, autosave, LOAD and LOAD AUTOSAVE like everything
// else. Load this file AFTER script.js: it wraps script.js's collectState()
// and applyState() so script.js itself needs no changes.
(function () {
    const section = document.getElementById('notes-section');
    if (!section) return;

    const listEl     = document.getElementById('notes-list');
    const addBtn     = document.getElementById('btn-notes-add');
    const headEl     = document.getElementById('notes-editor-head');
    const nameEl     = document.getElementById('notes-editor-name');
    const editBtn    = document.getElementById('notes-edit-btn');
    const delBtn     = document.getElementById('notes-del-btn');
    const textEl     = document.getElementById('notes-text');
    const placeholder = document.getElementById('notes-placeholder');

    const overlay    = document.getElementById('notes-overlay');
    const form       = document.getElementById('notes-form');
    const idInput    = document.getElementById('notes-id');
    const nameInput  = document.getElementById('notes-name');
    const colorInput = document.getElementById('notes-color');
    const colorHex   = document.getElementById('notes-color-hex');

    const DEFAULT_COLOR = '#00adb5';
    let entries = [];       // [{ id, name, color, text }]
    let selectedId = '';    // not saved: just which entry is open

    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
    const find = id => entries.find(e => e.id === id);
    const changed = () => { if (typeof saveState === 'function') saveState(); };

    // ── Rendering ───────────────────────────────────────────────
    function renderList() {
        listEl.innerHTML = '';
        if (!entries.length) {
            const empty = document.createElement('div');
            empty.className = 'notes-empty';
            empty.textContent = 'No entries yet.';
            listEl.appendChild(empty);
            return;
        }
        [...entries].sort(byName).forEach(e => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'notes-item' + (e.id === selectedId ? ' active' : '');
            b.textContent = e.name;
            b.style.borderColor = e.color;
            b.style.setProperty('--note-color', e.color);
            b.addEventListener('click', () => select(e.id));
            listEl.appendChild(b);
        });
    }

    // Fills the right-hand side from the selected entry (only on selection
    // changes, never while typing, so the caret is never disturbed).
    function renderEditor() {
        const e = find(selectedId);
        headEl.hidden = !e;
        placeholder.hidden = !!e;
        textEl.hidden = !e;
        if (!e) { textEl.value = ''; return; }
        nameEl.textContent = e.name;
        headEl.style.borderColor = e.color;
        textEl.value = e.text;
    }

    function select(id) {
        selectedId = id;
        renderList();
        renderEditor();
    }

    // ── Editing text ────────────────────────────────────────────
    textEl.addEventListener('input', () => {
        const e = find(selectedId);
        if (!e) return;
        e.text = textEl.value;
        changed();
    });

    // ── Dialog (add / edit) ─────────────────────────────────────
    function openDialog(entry) {
        document.getElementById('notes-dialog-title').textContent = entry ? 'EDIT ENTRY' : 'NEW ENTRY';
        idInput.value = entry ? entry.id : '';
        nameInput.value = entry ? entry.name : '';
        colorInput.value = entry ? entry.color : DEFAULT_COLOR;
        colorHex.textContent = colorInput.value.toUpperCase();
        overlay.classList.add('open');
        nameInput.focus();
    }

    function closeDialog() { overlay.classList.remove('open'); }

    colorInput.addEventListener('input', () => { colorHex.textContent = colorInput.value.toUpperCase(); });

    form.addEventListener('submit', ev => {
        ev.preventDefault();
        const name = nameInput.value.trim();
        if (!name) { nameInput.focus(); return; }
        const color = colorInput.value;
        const id = idInput.value;
        if (id && find(id)) {
            const e = find(id);
            e.name = name;
            e.color = color;
            selectedId = id;
        } else {
            const e = { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name, color, text: '' };
            entries.push(e);
            selectedId = e.id;
        }
        closeDialog();
        renderList();
        renderEditor();
        changed();
    });

    addBtn.addEventListener('click', () => openDialog(null));
    editBtn.addEventListener('click', () => { const e = find(selectedId); if (e) openDialog(e); });
    delBtn.addEventListener('click', () => {
        const e = find(selectedId);
        if (!e || !confirm('Delete "' + e.name + '"? This cannot be undone.')) return;
        entries = entries.filter(x => x.id !== e.id);
        const next = [...entries].sort(byName)[0];
        selectedId = next ? next.id : '';
        renderList();
        renderEditor();
        changed();
    });
    document.getElementById('notes-close').addEventListener('click', closeDialog);
    document.getElementById('notes-cancel-btn').addEventListener('click', closeDialog);
    overlay.addEventListener('click', ev => { if (ev.target === overlay) closeDialog(); });
    document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && overlay.classList.contains('open')) closeDialog();
    });

    // ── Hooks used by script.js ─────────────────────────────────
    window.collectNotes = function () {
        return { entries: entries.map(e => ({ id: e.id, name: e.name, color: e.color, text: e.text })) };
    };

    // Replaces all notes with the saved ones (missing/old saves = no notes)
    window.applyNotes = function (data) {
        const raw = data && Array.isArray(data.entries) ? data.entries : [];
        entries = raw
            .filter(e => e && typeof e.id === 'string' && typeof e.name === 'string')
            .map(e => ({
                id: e.id,
                name: e.name,
                color: /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : DEFAULT_COLOR,
                text: typeof e.text === 'string' ? e.text : ''
            }));
        if (!find(selectedId)) {
            const first = [...entries].sort(byName)[0];
            selectedId = first ? first.id : '';
        }
        renderList();
        renderEditor();
    };

    // ── Plug into script.js's save/load ─────────────────────────
    // script.js's functions are globals and are looked up by name on every
    // call, so wrapping them here makes SAVE, autosave, localStorage, LOAD
    // and LOAD AUTOSAVE all carry state.notes without editing script.js.
    if (typeof window.collectState === 'function' && typeof window.applyState === 'function') {
        const origCollect = window.collectState;
        const origApply = window.applyState;
        window.collectState = function () {
            const state = origCollect.apply(this, arguments);
            state.notes = window.collectNotes();
            return state;
        };
        window.applyState = function (state) {
            origApply.apply(this, arguments);
            window.applyNotes(state && state.notes);
        };
    } else {
        console.warn('notes.js: load it after script.js, otherwise notes are not saved.');
    }

    // ── Fit the section to the screen (below the tab bar) ───────
    function fit() {
        const pane = section.closest('.view-pane');
        if (!pane || !pane.classList.contains('active')) return;
        const top = section.getBoundingClientRect().top + window.scrollY;
        const h = window.innerHeight - top - 5;   // 5px = body padding
        section.style.height = Math.max(260, h) + 'px';
    }
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', () => setTimeout(fit, 150));
    window.addEventListener('load', fit);
    document.querySelectorAll('.view-tab').forEach(t => t.addEventListener('click', () => setTimeout(fit, 0)));

    // ── Initial state: same source the stats use on a page refresh ──
    // (local autosave, if any; otherwise script.js loads the character
    // from the server and calls applyNotes via applyState).
    try {
        const saved = JSON.parse(localStorage.getItem('trackerState') || 'null');
        window.applyNotes(saved && saved.notes);
    } catch (e) {
        window.applyNotes(null);
    }
})();
