// ── Effects reference tab ───────────────────────────────────────
// Read-only lookup of effects.json (generated from Effects_by_Level.xlsx).
// Nothing here is saved with the character: filters live in memory only, so
// they survive switching tabs (panes stay in the DOM) but reset on reload.
(function () {
    const listEl   = document.getElementById('fx-list');
    if (!listEl) return;

    const searchEl = document.getElementById('fx-search');
    const clearSearchBtn = document.getElementById('fx-search-clear');
    const typeChips  = document.getElementById('fx-type-chips');
    const levelChips = document.getElementById('fx-level-chips');
    const countEl    = document.getElementById('fx-count');
    const clearAllBtn = document.getElementById('fx-clear-all');
    const typeSum    = document.getElementById('fx-type-sum');
    const levelSum   = document.getElementById('fx-level-sum');

    const filters = { query: '', types: new Set(), levels: new Set() };
    let effects = [];

    // The sheet mixes minus signs / dashes / curly quotes. Fold them to plain
    // ASCII one-for-one so "-1" finds "−1" and highlight positions still line
    // up with the original text.
    const fold = s => s.replace(/[−–—]/g, '-').replace(/[‘’]/g, "'");

    const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    function dice(level) {
        return typeof diceBonus === 'function' ? diceBonus(level) : '';
    }

    function words() {
        return fold(filters.query).toLowerCase().split(/\s+/).filter(Boolean);
    }

    function matches(e, terms) {
        if (filters.levels.size && !filters.levels.has(e.level)) return false;
        if (filters.types.size && !filters.types.has(e.type)) return false;
        if (!terms.length) return true;
        const hay = fold(e.effect).toLowerCase();
        return terms.every(t => hay.includes(t));
    }

    // Effect text with every search word wrapped in <mark> (built with DOM
    // nodes, never innerHTML, so odd characters in the data are harmless)
    function fillText(el, text, terms) {
        if (!terms.length) { el.textContent = text; return; }
        const re = new RegExp(terms.map(escapeRe).join('|'), 'gi');
        const folded = fold(text);
        let last = 0, m;
        while ((m = re.exec(folded)) !== null) {
            if (m[0].length === 0) { re.lastIndex++; continue; }
            if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
            const mark = document.createElement('mark');
            mark.textContent = text.slice(m.index, m.index + m[0].length);
            el.appendChild(mark);
            last = m.index + m[0].length;
        }
        if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
    }

    function tag(cls, label, value) {
        const s = document.createElement('span');
        s.className = 'fx-tag' + (cls ? ' ' + cls : '');
        if (label) {
            const k = document.createElement('span');
            k.className = 'fx-tag-k';
            k.textContent = label;
            s.appendChild(k);
        }
        s.appendChild(document.createTextNode(value));
        return s;
    }

    function render() {
        const terms = words();
        const shown = effects.filter(e => matches(e, terms));
        listEl.innerHTML = '';

        const active = !!(terms.length || filters.types.size || filters.levels.size);
        countEl.textContent = shown.length + (shown.length === 1 ? ' effect' : ' effects');
        clearAllBtn.classList.toggle('visible', active);
        clearSearchBtn.classList.toggle('visible', filters.query.length > 0);

        // Selections stay visible in the headers while a group is collapsed
        typeSum.textContent = Array.from(filters.types).sort((a, b) => a.localeCompare(b)).join(', ');
        const picked = Array.from(filters.levels).sort((a, b) => a - b);
        levelSum.textContent = picked.length ? (picked.length === 1 ? 'Level ' : 'Levels ') + picked.join(', ') : '';

        if (!shown.length) {
            const empty = document.createElement('div');
            empty.className = 'fx-empty';
            empty.textContent = 'No effects match.';
            listEl.appendChild(empty);
            return;
        }

        // One group per level (heading + its rows). The heading is sticky
        // inside its own group, so it stays on screen while that level is
        // visible and is pushed off by the next level's heading.
        let currentLevel = null;
        let group = null;
        shown.forEach(e => {
            if (e.level !== currentLevel) {
                currentLevel = e.level;
                group = document.createElement('div');
                group.className = 'fx-group';
                listEl.appendChild(group);
                const head = document.createElement('div');
                head.className = 'fx-level-head';
                head.textContent = 'LEVEL ' + e.level;
                const d = dice(e.level).trim();
                if (d) {
                    const span = document.createElement('span');
                    span.className = 'fx-dice';
                    span.textContent = d;
                    head.appendChild(document.createTextNode(' '));
                    head.appendChild(span);
                }
                group.appendChild(head);
            }

            const row = document.createElement('div');
            row.className = 'fx-row';

            const text = document.createElement('div');
            text.className = 'fx-text';
            fillText(text, e.effect, terms);
            row.appendChild(text);

            const meta = document.createElement('div');
            meta.className = 'fx-meta';
            if (e.type)     meta.appendChild(tag('fx-tag-type', '', e.type));
            if (e.target)   meta.appendChild(tag('', 'Target', e.target));
            if (e.area)     meta.appendChild(tag('', 'Area', e.area));
            if (e.duration) meta.appendChild(tag('', 'Duration', e.duration));
            row.appendChild(meta);

            group.appendChild(row);
        });
    }

    function chip(label, extraClass) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fx-chip' + (extraClass ? ' ' + extraClass : '');
        b.textContent = label;
        b.setAttribute('aria-pressed', 'false');
        return b;
    }

    function setPressed(btn, on) {
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function buildChips() {
        typeChips.innerHTML = '';
        levelChips.innerHTML = '';

        // Types: multi-select (none selected = all types)
        const types = Array.from(new Set(effects.map(e => e.type).filter(Boolean))).sort((a, b) => a.localeCompare(b));
        types.forEach(t => {
            const b = chip(t);
            b.dataset.type = t;
            b.addEventListener('click', () => {
                if (filters.types.has(t)) filters.types.delete(t); else filters.types.add(t);
                setPressed(b, filters.types.has(t));
                render();
            });
            typeChips.appendChild(b);
        });

        // Levels: multi-select like Type (none selected = all levels)
        const levels = Array.from(new Set(effects.map(e => e.level))).sort((a, b) => a - b);
        levels.forEach(l => {
            const b = chip(String(l), 'fx-level');
            b.dataset.level = l;
            b.addEventListener('click', () => {
                if (filters.levels.has(l)) filters.levels.delete(l); else filters.levels.add(l);
                setPressed(b, filters.levels.has(l));
                render();
            });
            levelChips.appendChild(b);
        });
    }

    function clearAll() {
        filters.query = '';
        filters.types.clear();
        filters.levels.clear();
        searchEl.value = '';
        document.querySelectorAll('#fx-type-chips .fx-chip, #fx-level-chips .fx-chip').forEach(c => setPressed(c, false));
        render();
    }

    // Tap a Type / Level header to fold or unfold its chips
    document.querySelectorAll('.fx-filter-head').forEach(head => {
        head.addEventListener('click', () => {
            const target = document.getElementById(head.dataset.target);
            const open = head.getAttribute('aria-expanded') !== 'true';
            head.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (target) target.hidden = !open;
        });
    });

    searchEl.addEventListener('input', () => { filters.query = searchEl.value; render(); });
    clearSearchBtn.addEventListener('click', () => {
        searchEl.value = '';
        filters.query = '';
        render();
        searchEl.focus();
    });
    clearAllBtn.addEventListener('click', clearAll);

    // ── Jump-to-top button: bottom-right circle with an up arrow. Shown only
    //    while this tab is open and the page is scrolled down a bit. Created
    //    here (not in index.html) so it can't linger on the other tabs. ──
    const pane = listEl.closest('.view-pane');
    const toTop = document.createElement('button');
    toTop.type = 'button';
    toTop.className = 'fx-to-top';
    toTop.setAttribute('aria-label', 'Back to top');
    toTop.title = 'Back to top';
    toTop.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 17V8M8 11.5l4-4 4 4"/></svg>';
    document.body.appendChild(toTop);

    function updateToTop() {
        const show = pane && pane.classList.contains('active') && window.scrollY > 300;
        toTop.classList.toggle('visible', !!show);
    }
    window.addEventListener('scroll', updateToTop, { passive: true });
    // Switching tabs changes what's visible without a scroll event
    document.querySelectorAll('.view-tab').forEach(t => t.addEventListener('click', () => setTimeout(updateToTop, 0)));
    toTop.addEventListener('click', () => {
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    });
    updateToTop();

    // Level headings pin themselves just below the sticky search bar, so they
    // need its height. It changes (and is 0 while this tab is hidden), so a
    // ResizeObserver keeps a CSS variable up to date.
    const stickyBar = document.querySelector('.fx-sticky');
    function syncStickyHeight() {
        if (stickyBar && stickyBar.offsetHeight) {
            listEl.style.setProperty('--fx-stick', stickyBar.offsetHeight + 'px');
        }
    }
    if (stickyBar) {
        if (typeof ResizeObserver === 'function') new ResizeObserver(syncStickyHeight).observe(stickyBar);
        window.addEventListener('resize', syncStickyHeight);
        syncStickyHeight();
    }

    fetch('effects.json')
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(data => {
            effects = (Array.isArray(data) ? data : [])
                .filter(e => e && Number.isInteger(e.level) && e.effect)
                .sort((a, b) => a.level - b.level);   // stable: sheet order kept within a level
            buildChips();
            render();
        })
        .catch(() => {
            countEl.textContent = '';
            listEl.innerHTML = '<div class="fx-empty">Could not load effects.json.</div>';
        });
})();
