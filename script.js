const certesSubs = ['ACCURACY', 'PHYSICALITY', 'MOVEMENT', 'PERCEPTION'];
const qualiaSubs = ['INTERACTION', 'INTELLECT', 'SORCERY', 'SORTILEGE'];

// ── Status helper ──────────────────────────────────────────────
function setStatus(msg, type = '') {
    const el = document.getElementById('char-status');
    el.textContent = msg;
    el.className = 'char-status' + (type ? ' ' + type : '') + (msg ? ' visible' : '');
    if (type === 'ok') setTimeout(() => {
        if (el.textContent === msg) {
            el.textContent = '';
            el.className = 'char-status';
        }
    }, 3000);
}

// Display-only: dice bonus shown next to a level
function diceBonus(level) {
    if (!Number.isInteger(level)) return '';
    if (level >= 14 && level <= 17) return ' (+4 dice)';
    if (level >= 11 && level <= 13) return ' (+3 dice)';
    if (level >= 8 && level <= 10) return ' (+2 dice)';
    if (level >= 1 && level <= 7) return ' (+1 die)';
    return '';
}
// ── Collect current UI state into a plain object ───────────────
// Item-granted dots (.item-sub) are never saved: they are recomputed
// from the character's items every time the sheet loads.
function collectState() {
    const state = { stats: {}, dynamic: {}, trackers: {} };

    document.querySelectorAll('.stats-dots').forEach(container => {
        state.stats[container.id] = Array.from(container.querySelectorAll('.dot'))
            .map(dot => dot.classList.contains('active'));
    });

    document.querySelectorAll('.section').forEach(sec => {
        const secTitle = sec.querySelector('.section-title').innerText;
        if (secTitle === 'STATS' || secTitle === 'TRACKERS & CURRENCY') return;
        state.dynamic[secTitle] = {};
        sec.querySelectorAll('.subsection').forEach(sub => {
            const subTitle = sub.querySelector('.subsection-title').innerText;
            state.dynamic[secTitle][subTitle] = {
                beneCount:      parseInt(sub.querySelector('.num-input[data-type="bene-perm"]').value) || 0,
                beneTempCount:  parseInt(sub.querySelector('.num-input[data-type="bene-temp"]').value) || 0,
                vexCount:       parseInt(sub.querySelector('.num-input[data-type="vex-perm"]').value) || 0,
                vexTempCount:   parseInt(sub.querySelector('.num-input[data-type="vex-temp"]').value) || 0,
                beneActive:     Array.from(sub.querySelectorAll('.bene-dots .perm-sub .dot')).map(d => d.classList.contains('active')),
                beneTempActive: Array.from(sub.querySelectorAll('.bene-dots .temp-sub .dot')).map(d => d.classList.contains('active')),
                vexActive:      Array.from(sub.querySelectorAll('.vex-dots .perm-sub .dot')).map(d => d.classList.contains('active')),
                vexTempActive:  Array.from(sub.querySelectorAll('.vex-dots .temp-sub .dot')).map(d => d.classList.contains('active')),
                // Filled dots across the whole row (base + item + temp). Saved as one
                // number so item dots appearing/disappearing can't shift saved positions.
                beneFilled:     getFilled(sub.querySelector('.bene-dots')),
                vexFilled:      getFilled(sub.querySelector('.vex-dots')),
                // Enhancement dice currently held for this pool (transient tokens)
                enhCount:       getEnh(sub)
            };
        });
    });

    state.trackers = {
        ACUMEN_AVAIL: parseInt(document.getElementById('val-ACUMEN-AVAIL').innerText) || 0,
        ACUMEN_SPENT: parseInt(document.getElementById('val-ACUMEN-SPENT').innerText) || 0,
        JOY:          parseInt(document.getElementById('val-JOY').innerText) || 0,
        DESPAIR:      parseInt(document.getElementById('val-DESPAIR').innerText) || 0,
        CRUX_SPENT:   parseInt(document.getElementById('val-CRUX-SPENT').innerText) || 0,
        crystal:      document.getElementById('val-crystal').value || '',
        gem:          document.getElementById('val-gem').value || '',
        mage:         document.getElementById('val-mage').value || '',
        knowledge:    document.getElementById('val-knowledge').value || '' // NEW
    };

    return state;
}

// ── Auto-save to localStorage on every change ────────────────
function saveState() {
    try { localStorage.setItem('trackerState', JSON.stringify(collectState())); } catch(e) {}
    scheduleAutosave();
}

// ── Current character tracking ─────────────────────────────────
let currentCharacter = '';

function setCurrentCharacter(name) {
    currentCharacter = name || '';
    const label = document.getElementById('char-name-label');
    label.textContent = currentCharacter;
    try {
        if (currentCharacter) {
            localStorage.setItem('lastCharacter', currentCharacter);
        } else {
            localStorage.removeItem('lastCharacter');
        }
    } catch (e) {}

    const manageLink = document.getElementById('assets-manage-link');
    if (manageLink) {
        manageLink.href = currentCharacter
            ? 'assets.html?character=' + encodeURIComponent(currentCharacter)
            : 'assets.html';
    }

    const skillsLink = document.getElementById('skills-manage-link');
    if (skillsLink) {
        skillsLink.href = currentCharacter
            ? 'skills.html?character=' + encodeURIComponent(currentCharacter)
            : 'skills.html';
    }

    const itemsLink = document.getElementById('items-manage-link');
    if (itemsLink) {
        itemsLink.href = currentCharacter
            ? 'items.html?character=' + encodeURIComponent(currentCharacter)
            : 'items.html';
    }

    fetchCharacterAssets(currentCharacter);
    fetchCharacterSkills(currentCharacter);
    fetchCharacterItems(currentCharacter);
}

// ── Assets tied to the current character ────────────────────────
const ASSET_TYPE_ORDER = ['Order', 'Forte', 'Spell', 'Incantation', 'Ephemera', 'Kindled', 'Secret'];

function getAssetCharacters(asset) {
    if (Array.isArray(asset.characters)) return asset.characters;
    if (asset.character) return [asset.character];
    return [];
}

// ── Type tabs: which type is currently isolated ("__all__" = no filter) ──
let selectedAssetType = '__all__';
let lastOwnedAssets = [];

async function fetchCharacterAssets(name) {
    const container = document.getElementById('char-assets-list');
    if (!container) return;

    if (!name) {
        container.innerHTML = '<div class="asset-empty">Load a character to see their assets.</div>';
        const tabs = document.getElementById('char-asset-type-tabs');
        if (tabs) tabs.innerHTML = '';
        return;
    }

    try {
        const res = await fetch('asset_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        lastOwnedAssets = (json.assets || []).filter(a => getAssetCharacters(a).includes(name));
        renderAssetTypeTabs('char-asset-type-tabs', lastOwnedAssets, renderCharacterAssetCards);
        renderCharacterAssetCards();
    } catch (e) {
        container.innerHTML = '<div class="asset-empty">Could not reach server.</div>';
    }
}

// ── Render the "All / Order / Forte / ..." tab row above the list.
//    Only types actually present get a tab, in ASSET_TYPE_ORDER order,
//    each labeled with a count. Falls back to "All" if the previously
//    selected type has vanished (e.g. its only asset got reassigned).
//    Rebuilds the tab buttons themselves (call only when the underlying
//    data changes); clicking a tab just toggles .active in place and
//    calls onSelect, so the tab row never flickers on a plain click. ──
function renderAssetTypeTabs(containerId, list, onSelect) {
    const tabsContainer = document.getElementById(containerId);
    if (!tabsContainer) return;
    tabsContainer.innerHTML = '';

    const counts = {};
    list.forEach(a => {
        const t = a.type || '';
        counts[t] = (counts[t] || 0) + 1;
    });

    const presentTypes = Object.keys(counts).sort((a, b) => {
        const indexA = ASSET_TYPE_ORDER.findIndex(t => t.toLowerCase() === a.toLowerCase());
        const indexB = ASSET_TYPE_ORDER.findIndex(t => t.toLowerCase() === b.toLowerCase());
        return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
    });

    if (selectedAssetType !== '__all__' && !presentTypes.some(t => t.toLowerCase() === selectedAssetType.toLowerCase())) {
        selectedAssetType = '__all__';
    }

    const setActiveTab = (type) => {
        tabsContainer.querySelectorAll('.asset-type-tab').forEach(btn => {
            btn.classList.toggle('active', (btn.dataset.type || '__all__') === type);
        });
    };

    const makeTab = (type, label, count) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'asset-type-tab' + (selectedAssetType === type ? ' active' : '');
        if (type !== '__all__') tab.dataset.type = type;
        tab.innerHTML = label + '<span class="asset-type-tab-count">' + count + '</span>';
        tab.addEventListener('click', () => {
            if (selectedAssetType === type) return;
            selectedAssetType = type;
            setActiveTab(type);
            onSelect();
        });
        tabsContainer.appendChild(tab);
    };

    makeTab('__all__', 'All', list.length);
    presentTypes.forEach(type => makeTab(type, type, counts[type]));
}

// ── Smoothly grow/shrink a list container instead of snapping straight
//    to its new height when the filtered item count changes. ──────────
function animateListResize(el, startHeight) {
    if (!startHeight) return;
    const endHeight = el.getBoundingClientRect().height;
    if (Math.abs(endHeight - startHeight) < 1) return;

    el.style.height = startHeight + 'px';
    el.style.overflow = 'hidden';
    void el.offsetHeight; // force layout so the browser registers the start height

    requestAnimationFrame(() => {
        el.style.transition = 'height 0.22s ease';
        el.style.height = endHeight + 'px';
    });

    el.addEventListener('transitionend', function done(e) {
        if (e.propertyName !== 'height') return;
        el.style.transition = '';
        el.style.height = '';
        el.style.overflow = '';
        el.removeEventListener('transitionend', done);
    });
}

function renderCharacterAssetCards() {
    const container = document.getElementById('char-assets-list');
    const startHeight = container.getBoundingClientRect().height;

    const filtered = selectedAssetType === '__all__'
        ? lastOwnedAssets
        : lastOwnedAssets.filter(a => (a.type || '').toLowerCase() === selectedAssetType.toLowerCase());

    container.innerHTML = '';

    if (filtered.length === 0) {
        container.innerHTML = lastOwnedAssets.length === 0
            ? '<div class="asset-empty">No assets assigned to this character.</div>'
            : '<div class="asset-empty">No assets match this filter.</div>';
        animateListResize(container, startHeight);
        return;
    }

    const sorted = [...filtered].sort((a, b) => {
        // With case-insensitive lookup:
        const indexA = ASSET_TYPE_ORDER.findIndex(t => t.toLowerCase() === (a.type || '').toLowerCase());
        const indexB = ASSET_TYPE_ORDER.findIndex(t => t.toLowerCase() === (b.type || '').toLowerCase());
        const typeDiff = (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
        if (typeDiff !== 0) return typeDiff;
        return a.name.localeCompare(b.name);
    });

    sorted.forEach(asset => {
        const card = document.createElement('div');
        card.className = 'asset-card';
        card.dataset.type = asset.type;

        const header = document.createElement('div');
        header.className = 'asset-card-header';

        const name = document.createElement('span');
        name.className = 'asset-name';
        name.textContent = asset.name;

        const badge = document.createElement('span');
        badge.className = 'asset-type-badge';
        badge.dataset.type = asset.type;
        badge.textContent = asset.type;

        const badges = document.createElement('div');
        badges.className = 'asset-badges';
        badges.appendChild(badge);

        header.appendChild(name);
        header.appendChild(badges);

        const level = document.createElement('div');
        level.className = 'asset-level';
        level.textContent = 'Level: ' + (asset.level ?? 0) + diceBonus(asset.level ?? 0) + (asset.noCost ? ' (No Cost)' : '');

        const colorLine = document.createElement('div');
        colorLine.className = 'asset-level asset-color-line';
        colorLine.textContent = 'Color: ';
        const colorName = document.createElement('span');
        colorName.className = 'asset-color-name';
        colorName.dataset.color = asset.color || 'N/A';
        colorName.textContent = asset.color || 'N/A';
        colorLine.appendChild(colorName);

        card.appendChild(header);
        card.appendChild(level);
        card.appendChild(colorLine);

        if (asset.description) {
            const desc = document.createElement('div');
            desc.className = 'asset-desc';
            desc.textContent = asset.description;
            card.appendChild(desc);
        }

        container.appendChild(card);
    });

    animateListResize(container, startHeight);
}

// ── Skills tied to the current character ────────────────────────
// Each skill in skills.json has characters: [{ name, level }, ...], so the
// level shown here is this character's own level for the skill.
const SKILL_CATEGORIES = ['Action', 'Narrative', 'Development'];

async function fetchCharacterSkills(name) {
    const container = document.getElementById('char-skills-groups');
    if (!container) return;

    if (!name) {
        renderCharacterSkills([], 'Load a character to see their skills.');
        return;
    }

    try {
        const res = await fetch('skill_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        const owned = [];
        (json.skills || []).forEach(skill => {
            const entry = (Array.isArray(skill.characters) ? skill.characters : [])
                .find(c => c && c.name === name);
            if (entry) owned.push({ ...skill, level: entry.level ?? 0 });
        });
        renderCharacterSkills(owned, 'None');
    } catch (e) {
        renderCharacterSkills([], 'Could not reach server.');
    }
}

function renderCharacterSkills(owned, emptyMessage) {
    const container = document.getElementById('char-skills-groups');
    if (!container) return;
    container.innerHTML = '';

    SKILL_CATEGORIES.forEach(category => {
        const group = document.createElement('div');
        group.className = 'skill-group';
        group.dataset.category = category;

        const title = document.createElement('div');
        title.className = 'skill-group-title';
        title.textContent = category.toUpperCase() + ' SKILLS';
        group.appendChild(title);

        const inCategory = owned
            .filter(s => s.category === category)
            .sort((a, b) => a.name.localeCompare(b.name));

        if (inCategory.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'skill-empty';
            empty.textContent = emptyMessage;
            group.appendChild(empty);
        }

        inCategory.forEach(skill => {
            const row = document.createElement('div');
            row.className = 'skill-row';

            const head = document.createElement('div');
            head.className = 'skill-row-head';

            const name = document.createElement('span');
            name.className = 'skill-row-name';
            name.textContent = skill.name;

            const level = document.createElement('span');
            level.className = 'skill-row-level';
            level.textContent = 'Lv ' + skill.level;

            head.appendChild(name);
            head.appendChild(level);
            row.appendChild(head);

            if (skill.description) {
                const desc = document.createElement('div');
                desc.className = 'skill-row-desc';
                desc.textContent = skill.description;
                row.appendChild(desc);
            }

            group.appendChild(row);
        });

        container.appendChild(group);
    });
}

// ── Inventory items tied to the current character ───────────────
// Each item in items.json has characters: [name, ...] (same as assets)
// and an optional effects list: [{ target, pool, amount }, ...].
// Cost, Depletion and the Object of Power / Kindled tag are only
// rendered when set.
// An item can also carry disabledFor: [name, ...]: characters for whom
// its effects are switched off (tap the card to toggle; item_toggle.php
// stores it). Disabled items stay assigned but grant no dots.
function titleCase(s) {
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

// "+1 Bene · Accuracy"
function formatEffect(e) {
    const part = (e.target || '').split('/')[1] || e.target || '';
    return '+' + e.amount + ' ' + (e.pool === 'vex' ? 'Vex' : 'Bene') + ' · ' + titleCase(part);
}

// Items saved before types existed have no "type": a Kindled one was
// necessarily an Object of Power, anything else is Mundane.
function getItemType(item) {
    if (item.type === 'Object of Power' || item.type === 'Mundane') return item.type;
    return item.kindled ? 'Object of Power' : 'Mundane';
}

// Colour tag: Kindled (orange) overrides Object of Power (navy);
// Mundane has none ('' = plain grey, no badge).
function getItemTag(item) {
    if (getItemType(item) !== 'Object of Power') return '';
    return item.kindled ? 'Kindled' : 'Object of Power';
}

// The items currently shown on the sheet (kept so a toggle can re-render)
let lastOwnedItems = [];

function isItemDisabled(item) {
    return Array.isArray(item.disabledFor) && item.disabledFor.includes(currentCharacter);
}

async function fetchCharacterItems(name) {
    const container = document.getElementById('char-items-list');
    if (!container) return;

    if (!name) {
        lastOwnedItems = [];
        container.innerHTML = '<div class="asset-empty">Load a character to see their inventory.</div>';
        applyItemEffects([]);
        return;
    }

    try {
        const res = await fetch('item_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        const owned = (json.items || []).filter(it => Array.isArray(it.characters) && it.characters.includes(name));
        renderCharacterItems(owned);
        applyItemEffects(owned);
    } catch (e) {
        container.innerHTML = '<div class="asset-empty">Could not reach server.</div>';
    }
}

function renderCharacterItems(owned) {
    lastOwnedItems = owned || [];
    const container = document.getElementById('char-items-list');
    if (!container) return;
    container.innerHTML = '';

    if (owned.length === 0) {
        container.innerHTML = '<div class="asset-empty">No items assigned to this character.</div>';
        return;
    }

    [...owned].sort((a, b) => a.name.localeCompare(b.name)).forEach(item => {
        const card = document.createElement('div');
        card.className = 'asset-card';

        // Colour tag: Kindled (orange) > Object of Power (navy) > none (grey)
        const tag = getItemTag(item);
        if (tag) card.dataset.type = tag;

        const header = document.createElement('div');
        header.className = 'asset-card-header';

        const name = document.createElement('span');
        name.className = 'asset-name';
        name.textContent = item.name;
        header.appendChild(name);

        // Badge: only for Object of Power / Kindled
        if (tag) {
            const badge = document.createElement('span');
            badge.className = 'asset-type-badge';
            badge.dataset.type = tag;
            badge.textContent = tag;

            const badges = document.createElement('div');
            badges.className = 'asset-badges';
            badges.appendChild(badge);
            header.appendChild(badges);
        }
        card.appendChild(header);

        // Level / Color / Form: each line only present when filled in
        if (Number.isInteger(item.level)) {
            const level = document.createElement('div');
            level.className = 'asset-level';
            level.textContent = 'Level: ' + item.level + diceBonus(item.level);
            card.appendChild(level);
        }

        if (item.color) {
            const colorLine = document.createElement('div');
            colorLine.className = 'asset-level asset-color-line';
            colorLine.textContent = 'Color: ';
            const colorName = document.createElement('span');
            colorName.className = 'asset-color-name';
            colorName.dataset.color = item.color;
            colorName.textContent = item.color;
            colorLine.appendChild(colorName);
            card.appendChild(colorLine);
        }

        if (item.form) {
            // Same text formatting as the description (line breaks kept)
            const form = document.createElement('div');
            form.className = 'asset-desc';
            form.textContent = 'Form: ' + item.form;
            card.appendChild(form);
        }

        if (item.description) {
            const desc = document.createElement('div');
            desc.className = 'asset-desc';
            desc.textContent = item.description;
            card.appendChild(desc);
        }

        // Depletion: same treatment as Form, shown after the effect text
        if (item.depletion) {
            const depletion = document.createElement('div');
            depletion.className = 'asset-desc';
            depletion.textContent = 'Depletion: ' + item.depletion;
            card.appendChild(depletion);
        }

        // Price: only present when entered
        if (item.cost) {
            const price = document.createElement('div');
            price.className = 'asset-level';
            price.textContent = 'Price: ' + item.cost;
            card.appendChild(price);
        }

        // Effect lines: one per Bene/Vex bonus
        const effects = Array.isArray(item.effects) ? item.effects : [];
        effects.forEach(effect => {
            const line = document.createElement('div');
            line.className = 'asset-level item-effect-line';
            line.textContent = formatEffect(effect);
            card.appendChild(line);
        });

        // Items with effects can be switched off/on by tapping the card.
        // Only the outline dims (see item-toggle.css).
        if (effects.length > 0) {
            const off = isItemDisabled(item);
            card.classList.add('item-toggle');
            card.classList.toggle('item-disabled', off);
            card.title = off ? 'Effects off. Tap to enable.' : 'Effects on. Tap to disable.';
            card.addEventListener('click', () => toggleItemEffects(item));
        }

        container.appendChild(card);
    });
}

// ── Switch one item's effects on/off for the current character ──────
// Updates the sheet immediately, then stores it on the server; if the
// server call fails the change is rolled back.
async function toggleItemEffects(item) {
    if (!currentCharacter) return;
    const name = currentCharacter;
    const enable = isItemDisabled(item);
    const previous = item.disabledFor;

    const list = Array.isArray(previous) ? previous.filter(n => n !== name) : [];
    if (!enable) list.push(name);
    item.disabledFor = list;
    renderCharacterItems(lastOwnedItems);
    applyItemEffects(lastOwnedItems);

    try {
        const res = await fetch('item_toggle.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id, character: name, enabled: enable })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
    } catch (e) {
        item.disabledFor = previous;
        renderCharacterItems(lastOwnedItems);
        applyItemEffects(lastOwnedItems);
        setStatus('Toggle failed: ' + e.message, 'err');
    }
}

// ── Item effects: sum the owned items' Bene/Vex bonuses per subsection
//    and draw them as item dots between the base and temp dots. Items
//    switched off for this character are skipped. Nothing here is saved;
//    calling it again with a new item list fully replaces the previous
//    result, so it is safe to run any number of times. ──
function applyItemEffects(owned) {
    const totals = {}; // 'CERTES/ACCURACY' -> { bene: { amount, sources[] }, vex: {...} }

    (owned || []).forEach(item => {
        if (isItemDisabled(item)) return;
        (Array.isArray(item.effects) ? item.effects : []).forEach(e => {
            if (!e || typeof e.target !== 'string' || (e.pool !== 'bene' && e.pool !== 'vex')) return;
            const amount = parseInt(e.amount) || 0;
            if (amount < 1) return;
            if (!totals[e.target]) totals[e.target] = {};
            if (!totals[e.target][e.pool]) totals[e.target][e.pool] = { amount: 0, sources: [] };
            totals[e.target][e.pool].amount += amount;
            totals[e.target][e.pool].sources.push({ name: item.name, amount });
        });
    });

    document.querySelectorAll('.subsection[data-target]').forEach(sub => {
        ['bene', 'vex'].forEach(type => {
            const row = sub.querySelector(`.${type}-dots`);
            const itemSub = row && row.querySelector('.item-sub');
            if (!itemSub) return;

            const entry = totals[sub.dataset.target]?.[type];
            updateDots(itemSub, entry ? entry.amount : 0, [], 'item');

            const tip = entry ? entry.sources.map(s => s.name + ' +' + s.amount).join(', ') : '';
            itemSub.querySelectorAll('.dot').forEach(d => { d.title = tip; });

            applyFilled(row);
        });
        refreshCounts(sub);
    });
}

// ── Server: save ───────────────────────────────────────────────
async function serverSave() {
    const name = currentCharacter;
    if (!name) { setStatus('Load or select a character first.', 'err'); return; }

    setStatus('Saving...');
    try {
        const res = await fetch('save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, state: collectState() })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        setStatus('Saved: ' + json.name, 'ok');
        setCurrentCharacter(json.name);
    } catch (e) {
        setStatus('Save failed: ' + e.message, 'err');
    }
}

// ── Server: load ───────────────────────────────────────────────
async function serverLoad(name) {
    if (!name) return;
    setStatus('Loading...');
    try {
        const res = await fetch('load.php?name=' + encodeURIComponent(name));
        if (!res.ok) throw new Error('Character not found');
        const state = await res.json();
        applyState(state);
        setCurrentCharacter(name);
        markAutosaved(autosaveKey()); // just loaded: not a change worth an autosave
        saveState();
        setStatus('Loaded: ' + name, 'ok');
    } catch (e) {
        setStatus('Load failed: ' + e.message, 'err');
    }
}

// ── Populate the character picker list ────────────────────────
async function renderPickerList() {
    const list = document.getElementById('picker-list');
    list.innerHTML = '';
    try {
        const res = await fetch('list.php');
        const json = await res.json();
        const chars = json.characters || [];
        if (chars.length === 0) {
            list.innerHTML = '<div class="mgr-empty">No saved characters yet. Use MANAGE to add one.</div>';
            return;
        }
        chars.forEach(name => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'picker-item' + (name === currentCharacter ? ' current' : '');
            item.textContent = name;
            item.addEventListener('click', () => {
                closePicker();
                serverLoad(name);
            });
            list.appendChild(item);
        });
    } catch (_) {
        list.innerHTML = '<div class="mgr-empty">Could not reach server.</div>';
    }
}

function openPicker() {
    renderPickerList();
    document.getElementById('picker-overlay').classList.add('open');
}

function closePicker() {
    document.getElementById('picker-overlay').classList.remove('open');
}

// ── Server: autosave (dedicated JSON files, last 10 kept) ──
// The 60s clock always runs, but a tick only writes a file if the sheet
// differs from the newest autosave FILE ON THE SERVER for this character.
// That file is fetched once per character per page load (the first time an
// autosave is considered), so reopening the page with nothing changed
// creates no new file, whichever device or browser the page is opened on.
// The first change after an idle stretch (no autosave attempt in the last
// 60s) is saved immediately and restarts the clock.
const AUTOSAVE_INTERVAL = 60 * 1000;
let lastAutosaveKey = '';   // key of the newest autosave: '' = none exists yet
let baselineChar = '';      // character whose lastAutosaveKey is known (server-checked)
let lastAutosaveAt = 0;     // when the last autosave was attempted
let autosaveClock = null;
let autosaveBusy = false;   // one autosave at a time
let autosaveAgain = false;  // a change arrived while one was running

// Stable text form of a state object, used only for comparing states: keys
// sorted, and an empty {} equals an empty [] (autosave_save.php re-encodes
// the state through PHP, which turns {} into []).
function canonState(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return v.length ? '[' + v.map(canonState).join(',') + ']' : '{}';
    const keys = Object.keys(v).sort();
    return keys.length
        ? '{' + keys.map(k => JSON.stringify(k) + ':' + canonState(v[k])).join(',') + '}'
        : '{}';
}

function autosaveKey() {
    return currentCharacter + '|' + canonState(collectState());
}

// The state is now known to be on the server (or deliberately not worth a file)
function markAutosaved(key, name = currentCharacter) {
    lastAutosaveKey = key;
    baselineChar = name;
}

// Key of the character's newest autosave file: '' if there is none yet,
// null if the server couldn't be asked (then the caller just autosaves).
async function fetchLatestAutosaveKey(name) {
    try {
        const listRes = await fetch('autosave_list.php?name=' + encodeURIComponent(name), { cache: 'no-store' });
        if (!listRes.ok) return null;
        const list = (await listRes.json()).autosaves || [];
        if (list.length === 0) return '';
        const fileRes = await fetch('autosave_load.php?name=' + encodeURIComponent(name) +
            '&file=' + encodeURIComponent(list[0].file), { cache: 'no-store' }); // list is newest first
        if (!fileRes.ok) return null;
        return name + '|' + canonState(await fileRes.json());
    } catch (e) {
        return null;
    }
}

async function serverAutosave() {
    if (!currentCharacter) return; // nothing loaded/selected to autosave against
    if (autosaveBusy) { autosaveAgain = true; return; }
    autosaveBusy = true;
    try {
        await runAutosave();
    } finally {
        autosaveBusy = false;
    }
    if (autosaveAgain) { autosaveAgain = false; serverAutosave(); }
}

async function runAutosave() {
    const name = currentCharacter;

    // First time for this character in this page load: learn what the newest
    // autosave file contains, so an unchanged sheet isn't saved again.
    if (baselineChar !== name) {
        const remote = await fetchLatestAutosaveKey(name);
        if (currentCharacter !== name) return; // switched meanwhile; next tick handles it
        if (remote !== null) markAutosaved(remote, name);
    }

    const state = collectState();
    const key = name + '|' + canonState(state);
    if (key === lastAutosaveKey) return; // nothing changed: no file

    lastAutosaveAt = Date.now();
    try {
        const res = await fetch('autosave_save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, state })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        markAutosaved(key, name); // remembered only after a successful save
        setStatus('Autosaved', 'ok');
    } catch (e) {
        // Silent failure — the next tick retries because the key wasn't updated
    }
}

function startAutosaveClock() {
    clearInterval(autosaveClock);
    autosaveClock = setInterval(serverAutosave, AUTOSAVE_INTERVAL);
}

// Called on every change (from saveState). Idle for 60s+ -> save now and
// restart the clock. Otherwise the running clock picks the change up.
function scheduleAutosave() {
    if (!currentCharacter) return;
    if (Date.now() - lastAutosaveAt >= AUTOSAVE_INTERVAL) {
        serverAutosave();
        startAutosaveClock();
    }
}

startAutosaveClock();

// ── Autosave picker: turn a filename timestamp into a readable string ──
// Filenames look like "2026-09-03T14-05-00Z.json" (a "-N" suffix may be
// appended on same-second collisions, which this regex simply ignores).
function formatAutosaveTimestamp(ts) {
    const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})Z/);
    if (!m) return ts;
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
    const d = new Date(iso);
    if (isNaN(d)) return ts;
    // "Wednesday, 18.11.2026, 22:02:57" (local time, 24-hour clock)
    const p = n => String(n).padStart(2, '0');
    const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
    return weekday + ', ' + p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() +
        ', ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

async function renderAutosavePickerList() {
    const list = document.getElementById('autosave-picker-list');
    list.innerHTML = '<div class="mgr-empty">Loading…</div>';
    try {
        const res = await fetch('autosave_list.php?name=' + encodeURIComponent(currentCharacter));
        const json = await res.json();
        const autosaves = json.autosaves || [];
        list.innerHTML = '';
        if (autosaves.length === 0) {
            list.innerHTML = '<div class="mgr-empty">No autosaves yet for this character.</div>';
            return;
        }
        autosaves.forEach(a => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'picker-item';
            item.textContent = formatAutosaveTimestamp(a.timestamp);
            item.addEventListener('click', () => {
                closeAutosavePicker();
                serverLoadAutosave(a.file);
            });
            list.appendChild(item);
        });
    } catch (e) {
        list.innerHTML = '<div class="mgr-empty">Could not reach server.</div>';
    }
}

function openAutosavePicker() {
    if (!currentCharacter) {
        setStatus('Load or select a character first.', 'err');
        return;
    }
    renderAutosavePickerList();
    document.getElementById('autosave-picker-overlay').classList.add('open');
}

function closeAutosavePicker() {
    document.getElementById('autosave-picker-overlay').classList.remove('open');
}

async function serverLoadAutosave(file) {
    setStatus('Loading autosave...');
    try {
        const res = await fetch('autosave_load.php?name=' + encodeURIComponent(currentCharacter) + '&file=' + encodeURIComponent(file));
        if (!res.ok) throw new Error('Autosave not found');
        const state = await res.json();
        applyState(state);
        markAutosaved(autosaveKey()); // just loaded: not a change worth an autosave
        saveState();
        setStatus('Loaded autosave', 'ok');
    } catch (e) {
        setStatus('Load failed: ' + e.message, 'err');
    }
}

// ── Saved filled-dot count for one pool row. Newer saves store it
//    directly; older saves only have per-group arrays, whose true
//    flags add up to the same left-filled count. ──
function savedFilledCount(savedData, type) {
    if (!savedData) return 0;
    const direct = savedData[type + 'Filled'];
    if (Number.isInteger(direct) && direct >= 0) return direct;
    const perm = savedData[type + 'Active'] || [];
    const temp = savedData[type + 'TempActive'] || [];
    return perm.concat(temp).filter(Boolean).length;
}

// ── Apply a loaded state object to the UI ─────────────────────
function applyState(state) {
    // Stats dots
    document.querySelectorAll('.stats-dots').forEach(container => {
        const saved = state?.stats?.[container.id];
        if (!saved) return;
        Array.from(container.querySelectorAll('.dot')).forEach((dot, i) => {
            dot.classList.toggle('active', !!saved[i]);
        });
    });

    // Trackers
    if (state?.trackers) {
        const t = state.trackers;
        document.getElementById('val-ACUMEN-AVAIL').innerText = t.ACUMEN_AVAIL ?? t.ACUMEN ?? 0;
        document.getElementById('val-ACUMEN-SPENT').innerText = t.ACUMEN_SPENT ?? 0;
        document.getElementById('val-JOY').innerText          = t.JOY          ?? 0;
        document.getElementById('val-DESPAIR').innerText      = t.DESPAIR      ?? 0;
        document.getElementById('val-CRUX-SPENT').innerText   = t.CRUX_SPENT   ?? 0;
        document.getElementById('val-crystal').value          = t.crystal      ?? '';
        document.getElementById('val-gem').value              = t.gem          ?? '';
        document.getElementById('val-mage').value             = t.mage         ?? '';
        document.getElementById('val-knowledge').value        = t.knowledge    ?? ''; // NEW
        recalcAcumen();
        recalcCrux();
    }

    // Dynamic sections (CERTES / QUALIA)
    document.querySelectorAll('.section').forEach(sec => {
        const secTitle = sec.querySelector('.section-title').innerText;
        if (secTitle === 'STATS' || secTitle === 'TRACKERS & CURRENCY') return;
        sec.querySelectorAll('.subsection').forEach(sub => {
            const subTitle = sub.querySelector('.subsection-title').innerText;
            const savedData = state?.dynamic?.[secTitle]?.[subTitle];
            if (!savedData) return;

            ['bene', 'vex'].forEach(type => {
                ['perm', 'temp'].forEach(variant => {
                    const isTemp = variant === 'temp';
                    const countKey = type === 'bene'
                        ? (isTemp ? 'beneTempCount' : 'beneCount')
                        : (isTemp ? 'vexTempCount'  : 'vexCount');
                    const activeKey = type === 'bene'
                        ? (isTemp ? 'beneTempActive' : 'beneActive')
                        : (isTemp ? 'vexTempActive'  : 'vexActive');

                    const count = savedData[countKey] || 0;
                    const activeArr = savedData[activeKey] || [];

                    const input = sub.querySelector(`.num-input[data-type="${type}-${variant}"]`);
                    if (input) input.value = count;

                    const subCont = sub.querySelector(`.${type}-dots .${isTemp ? 'temp' : 'perm'}-sub`);
                    if (subCont) updateDots(subCont, count, activeArr, variant);
                });

                // Filled state is one count across base + item + temp dots
                const row = sub.querySelector(`.${type}-dots`);
                if (row) setFilled(row, savedFilledCount(savedData, type));
            });
            setEnh(sub, savedData.enhCount); // missing in old saves -> 0
            refreshCounts(sub);
        });
    });
}

// ── Enhancements: transient "+1 die" tokens held per Certes/Qualia pool.
//    The count lives in sub.dataset.enh; tapping +ENH adds a token,
//    tapping a token removes it. Saved as enhCount (see collectState). ──
function getEnh(sub) {
    return sub ? (parseInt(sub.dataset.enh) || 0) : 0;
}

function setEnh(sub, count) {
    const n = Math.max(0, Math.min(99, parseInt(count) || 0));
    sub.dataset.enh = n;
    const box = sub.querySelector('.enh-tokens');
    if (!box) return;
    box.innerHTML = '';
    for (let i = 0; i < n; i++) {
        const token = document.createElement('button');
        token.type = 'button';
        token.className = 'enh-token';
        token.title = 'Enhancement (+1 die). Tap to spend.';
        token.setAttribute('aria-label', 'Spend enhancement');
        token.addEventListener('click', () => {
            setEnh(sub, getEnh(sub) - 1);
            saveState();
        });
        box.appendChild(token);
    }
}

// ── loadState from localStorage (auto-save) ─────────────────
function loadState() {
    try {
        const saved = localStorage.getItem('trackerState');
        return saved ? JSON.parse(saved) : null;
    } catch(e) { return null; }
}

function setupStats(savedState) {
    document.querySelectorAll('.stats-dots').forEach(container => {
        const id = container.id;
        const count = parseInt(container.getAttribute('data-count'));
        const savedDots = savedState?.stats?.[id];

        if (id === 'stats-REST') {
            const restLabels = ['1A', '1A', '10M', '1H'];
            for (let i = 0; i < count; i++) {
                const wrap = document.createElement('div');
                wrap.className = 'rest-dot-wrap';

                const dot = document.createElement('div');
                dot.className = 'dot';
                if (savedDots && savedDots[i]) dot.classList.add('active');

                dot.addEventListener('click', () => {
                    dot.classList.toggle('active');
                    saveState();
                });

                const label = document.createElement('div');
                label.className = 'rest-dot-label';
                label.textContent = restLabels[i] || '';

                wrap.appendChild(dot);
                wrap.appendChild(label);
                container.appendChild(wrap);
            }
        } else {
            for (let i = 0; i < count; i++) {
                const dot = createDot(container, 'perm');
                if (savedDots && savedDots[i]) dot.classList.add('active');
            }
        }
    });
}

function recalcCrux() {
    const joy = parseInt(document.getElementById('val-JOY').innerText) || 0;
    const despair = parseInt(document.getElementById('val-DESPAIR').innerText) || 0;
    const cruxReady = Math.min(joy, despair);
    document.getElementById('val-CRUX-TOTAL').innerText = cruxReady;

    const cruxSpent = parseInt(document.getElementById('val-CRUX-SPENT').innerText) || 0;
    document.getElementById('val-CRUX-GRANDTOTAL').innerText = cruxReady + cruxSpent;
}

function recalcAcumen() {
    const avail = parseInt(document.getElementById('val-ACUMEN-AVAIL').innerText) || 0;
    const spent = parseInt(document.getElementById('val-ACUMEN-SPENT').innerText) || 0;
    document.getElementById('val-ACUMEN-TOTAL').innerText = avail + spent;
}

function setupTrackers(savedState) {
    if (savedState && savedState.trackers) {
        const t = savedState.trackers;
        // Support old single-field saves gracefully
        document.getElementById('val-ACUMEN-AVAIL').innerText = t.ACUMEN_AVAIL ?? t.ACUMEN ?? 0;
        document.getElementById('val-ACUMEN-SPENT').innerText = t.ACUMEN_SPENT ?? 0;
        document.getElementById('val-JOY').innerText          = t.JOY          || 0;
        document.getElementById('val-DESPAIR').innerText      = t.DESPAIR      || 0;
        document.getElementById('val-CRUX-SPENT').innerText   = t.CRUX_SPENT   || 0;
        document.getElementById('val-crystal').value          = t.crystal      || '';
        document.getElementById('val-gem').value              = t.gem          || '';
        document.getElementById('val-mage').value             = t.mage         || '';
        document.getElementById('val-knowledge').value        = t.knowledge    || ''; // NEW
    }
    recalcAcumen();
    recalcCrux();
}

function updateTracker(id, delta) {
    const el = document.getElementById('val-' + id);
    let val = parseInt(el.innerText) || 0;
    val = Math.max(0, val + delta);
    el.innerText = val;

    if (id === 'JOY' || id === 'DESPAIR' || id === 'CRUX-SPENT') {
        recalcCrux();
    }
    if (id === 'ACUMEN-AVAIL' || id === 'ACUMEN-SPENT') {
        recalcAcumen();
    }

    saveState();
}

// ── Header count: "X/Y (base+item+temp)" where Y is the total. The item term
//    only appears when an item grants something. Colors come from effects.css. ──────────
function refreshCounts(sub) {
    ['bene', 'vex'].forEach(type => {
        const row = sub.querySelector(`.${type}-dots`);
        const span = sub.querySelector(`.dot-count[data-for="${type}"]`);
        if (!row || !span) return;

        const countIn = sel => row.querySelectorAll(`${sel} .dot`).length;
        const base = countIn('.perm-sub');
        const item = countIn('.item-sub');
        const temp = countIn('.temp-sub');
        const active = row.querySelectorAll('.dot.active').length;

        span.textContent = '';
        if (base + item + temp === 0) return;

        const part = (cls, value) => {
            const s = document.createElement('span');
            s.className = cls;
            s.textContent = value;
            return s;
        };

        span.appendChild(document.createTextNode(active + '/' + (base + item + temp) + ' ('));
        span.appendChild(part('cnt-base', base));
        if (item > 0) {
            span.appendChild(document.createTextNode('+'));
            span.appendChild(part('cnt-item', item));
        }
        span.appendChild(document.createTextNode('+'));
        span.appendChild(part('cnt-temp', temp));
        span.appendChild(document.createTextNode(')'));
    });
}

function applyActiveCount(dotsContainer, count) {
    const allDots = Array.from(dotsContainer.querySelectorAll('.dot'));
    allDots.forEach((d, i) => d.classList.toggle('active', i < count));
}

// ── Filled count for a Bene/Vex row (.dots-container). The wanted count
//    lives in data-filled and is drawn clamped to the dots that exist, so
//    an item dot that's briefly missing (items still loading) doesn't
//    erase the saved count. ──
function getFilled(row) {
    return row ? (parseInt(row.dataset.filled) || 0) : 0;
}

function applyFilled(row) {
    const total = row.querySelectorAll('.dot').length;
    applyActiveCount(row, Math.min(getFilled(row), total));
}

function setFilled(row, count) {
    row.dataset.filled = Math.max(0, count);
    applyFilled(row);
}

// kind: 'perm' (base), 'item' (granted by items), or 'temp'
function createDot(container, kind = 'perm') {
    const dot = document.createElement('div');
    dot.className = 'dot';
    if (kind === 'temp') dot.classList.add('temp-dot');
    if (kind === 'item') dot.classList.add('item-dot');
    dot.addEventListener('click', () => {
        const dotsContainer = container.closest('.dots-container') || container;
        const allDots = Array.from(dotsContainer.querySelectorAll('.dot'));
        const index = allDots.indexOf(dot);
        const activeCount = allDots.filter(d => d.classList.contains('active')).length;
        const newCount = (index === activeCount - 1) ? index : index + 1;
        if (dotsContainer.classList.contains('dots-container')) {
            setFilled(dotsContainer, newCount);
        } else {
            applyActiveCount(dotsContainer, newCount);
        }
        const sub = dotsContainer.closest('.subsection');
        if (sub) refreshCounts(sub);
        saveState();
    });
    container.appendChild(dot);
    return dot;
}

function makeStepper(delta, symbol) {
    const btn = document.createElement('button');
    btn.className = 'stepper-btn';
    btn.setAttribute('data-delta', delta);
    btn.type = 'button';
    const sym = document.createElement('span');
    sym.className = 'btn-symbol';
    sym.textContent = symbol;
    btn.appendChild(sym);
    return btn;
}

function renderDynamicSections(list, targetId, secName, savedState) {
    const container = document.getElementById(targetId);
    list.forEach(name => {
        const sub = document.createElement('div');
        sub.className = 'subsection';
        // Matches the "target" an item effect uses, e.g. "CERTES/ACCURACY"
        sub.dataset.target = secName + '/' + name;

        const savedData = savedState?.dynamic?.[secName]?.[name];

        // Head row: title (kept as its own element so save/load can still
        // match pools by its text) plus the +ENH button, then the token row.
        const head = document.createElement('div');
        head.className = 'subsection-head';

        const title = document.createElement('div');
        title.className = 'subsection-title';
        title.textContent = name;
        head.appendChild(title);

        const enhBtn = document.createElement('button');
        enhBtn.type = 'button';
        enhBtn.className = 'enh-add-btn';
        enhBtn.textContent = '+ENH';
        enhBtn.title = 'Add an enhancement (+1 die)';
        enhBtn.addEventListener('click', () => {
            setEnh(sub, getEnh(sub) + 1);
            saveState();
        });
        head.appendChild(enhBtn);
        sub.appendChild(head);

        const enhTokens = document.createElement('div');
        enhTokens.className = 'enh-tokens';
        sub.appendChild(enhTokens);
        setEnh(sub, savedData?.enhCount);

        ['bene', 'vex'].forEach((type) => {
            const pCount = (type === 'bene') ? (savedData?.beneCount || 0) : (savedData?.vexCount || 0);
            const tCount = (type === 'bene') ? (savedData?.beneTempCount || 0) : (savedData?.vexTempCount || 0);
            const label = type === 'bene' ? 'BENE' : 'VEX';

            const hiddenPerm = document.createElement('input');
            hiddenPerm.type = 'number'; hiddenPerm.min = '0'; hiddenPerm.value = pCount;
            hiddenPerm.className = 'num-input'; hiddenPerm.setAttribute('data-type', `${type}-perm`);

            const hiddenTemp = document.createElement('input');
            hiddenTemp.type = 'number'; hiddenTemp.min = '0'; hiddenTemp.value = tCount;
            hiddenTemp.className = 'num-input'; hiddenTemp.setAttribute('data-type', `${type}-temp`);

            sub.appendChild(hiddenPerm);
            sub.appendChild(hiddenTemp);

            const poolRow = document.createElement('div');
            poolRow.className = 'pool-row stacked';

            const poolLabel = document.createElement('div');
            poolLabel.className = 'pool-label';
            poolLabel.textContent = label + ' ';
            const countSpan = document.createElement('span');
            countSpan.className = 'dot-count';
            countSpan.setAttribute('data-for', type);
            poolLabel.appendChild(countSpan);

            const controls = document.createElement('div');
            controls.className = 'controls';

            const permGroup = document.createElement('div');
            permGroup.className = 'stepper-group';
            const permLabel = document.createElement('div');
            permLabel.className = 'stepper-label';
            permLabel.textContent = 'P';
            const permStepper = document.createElement('div');
            permStepper.className = 'stepper';
            permStepper.setAttribute('data-type', `${type}-perm`);
            permStepper.appendChild(makeStepper('-1', '−'));
            permStepper.appendChild(makeStepper('1', '+'));
            permGroup.appendChild(permLabel);
            permGroup.appendChild(permStepper);

            const tempGroup = document.createElement('div');
            tempGroup.className = 'stepper-group';
            const tempLabel = document.createElement('div');
            tempLabel.className = 'stepper-label';
            tempLabel.textContent = 'T';
            const tempStepper = document.createElement('div');
            tempStepper.className = 'stepper';
            tempStepper.setAttribute('data-type', `${type}-temp`);
            tempStepper.appendChild(makeStepper('-1', '−'));
            tempStepper.appendChild(makeStepper('1', '+'));
            tempGroup.appendChild(tempLabel);
            tempGroup.appendChild(tempStepper);

            controls.appendChild(permGroup);
            controls.appendChild(tempGroup);

            poolRow.appendChild(poolLabel);
            poolRow.appendChild(controls);
            sub.appendChild(poolRow);

            const dotsRow = document.createElement('div');
            dotsRow.className = 'dots-row';
            const dotsContainer = document.createElement('div');
            dotsContainer.className = `dots-container ${type}-dots`;

            // Row order: base (perm) dots, item-granted dots, temp dots.
            // The steppers only edit perm and temp; item dots come from items.
            const permSub = document.createElement('div');
            permSub.className = 'dot-subcontainer perm-sub';
            const itemSub = document.createElement('div');
            itemSub.className = 'dot-subcontainer item-sub';
            const tempSub = document.createElement('div');
            tempSub.className = 'dot-subcontainer temp-sub';

            dotsContainer.appendChild(permSub);
            dotsContainer.appendChild(itemSub);
            dotsContainer.appendChild(tempSub);
            dotsRow.appendChild(dotsContainer);
            sub.appendChild(dotsRow);

            ['perm', 'temp'].forEach(variant => {
                const dataType = `${type}-${variant}`;
                const isTemp = variant === 'temp';
                const dotContainer = isTemp ? tempSub : permSub;

                let activeArr;
                if (type === 'bene') {
                    activeArr = isTemp ? savedData?.beneTempActive : savedData?.beneActive;
                } else {
                    activeArr = isTemp ? savedData?.vexTempActive : savedData?.vexActive;
                }

                const initCount = isTemp ? tCount : pCount;
                updateDots(dotContainer, initCount, activeArr || [], variant);

                const targetStepper = sub.querySelector(`.stepper[data-type="${dataType}"]`);
                const targetInput = sub.querySelector(`.num-input[data-type="${dataType}"]`);

                targetStepper.querySelectorAll('.stepper-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        let val = parseInt(targetInput.value) || 0;
                        const delta = parseInt(btn.getAttribute('data-delta'));
                        val = Math.max(0, val + delta);
                        targetInput.value = val;
                        // Rebuild this group's dots, then keep the row's filled
                        // count (capped to the new total)
                        const row = dotContainer.closest('.dots-container');
                        updateDots(dotContainer, val, [], variant);
                        const totalDots = row.querySelectorAll('.dot').length;
                        setFilled(row, Math.min(getFilled(row), totalDots));
                        refreshCounts(sub);
                        saveState();
                    });
                });
            });

            setFilled(dotsContainer, savedFilledCount(savedData, type));
        });

        refreshCounts(sub);
        container.appendChild(sub);
    });
}

function updateDots(container, targetCount, activeArray = [], kind = 'perm') {
    const currentDots = container.querySelectorAll('.dot');
    if (currentDots.length < targetCount) {
        for (let i = currentDots.length; i < targetCount; i++) {
            const dot = createDot(container, kind);
            if (activeArray[i]) dot.classList.add('active');
        }
    } else if (currentDots.length > targetCount) {
        for (let i = currentDots.length - 1; i >= targetCount; i--) {
            currentDots[i].remove();
        }
    }
}

const savedState = loadState(); // always null now; kept for compat
setupStats(savedState);
setupTrackers(savedState);
renderDynamicSections(certesSubs, 'certes-subsections', 'CERTES', savedState);
renderDynamicSections(qualiaSubs, 'qualia-subsections', 'QUALIA', savedState);
fetchCharacterAssets(currentCharacter);
fetchCharacterSkills(currentCharacter);
fetchCharacterItems(currentCharacter);

// ── Button wiring ──────────────────────────────────────────────
document.getElementById('btn-save').addEventListener('click', serverSave);

// Manager dialog open/close
document.getElementById('btn-manager').addEventListener('click', openManager);
document.getElementById('mgr-close').addEventListener('click', closeManager);
document.getElementById('mgr-overlay').addEventListener('click', function(e) {
    if (e.target === this) closeManager();
});

// Add character from manager
document.getElementById('mgr-add-btn').addEventListener('click', managerAdd);
document.getElementById('mgr-new-name').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') managerAdd();
});

// LOAD button opens the character picker
document.getElementById('btn-load').addEventListener('click', openPicker);
document.getElementById('picker-close').addEventListener('click', closePicker);
document.getElementById('picker-overlay').addEventListener('click', function(e) {
    if (e.target === this) closePicker();
});

// LOAD AUTOSAVE button opens the autosave picker
document.getElementById('btn-load-autosave').addEventListener('click', openAutosavePicker);
document.getElementById('autosave-picker-close').addEventListener('click', closeAutosavePicker);
document.getElementById('autosave-picker-overlay').addEventListener('click', function(e) {
    if (e.target === this) closeAutosavePicker();
});

// Restore last-loaded character (if any) after refresh.
// The UI was already built from localStorage's autosaved state above
// (which may include edits never written to the server file), so if
// that autosave exists we must NOT re-fetch from the server here —
// that would overwrite those unsaved changes. We only set which
// character is "current" so SAVE and the picker highlight work.
// If there's no local autosave at all (e.g. cleared storage), it's
// safe to pull the character fresh from the server.
(function restoreLastCharacter() {
    let lastName = '';
    let hasAutosave = false;
    try {
        lastName = localStorage.getItem('lastCharacter') || '';
        hasAutosave = !!localStorage.getItem('trackerState');
    } catch (e) {}
    if (!lastName) return;
    if (hasAutosave) {
        setCurrentCharacter(lastName);
    } else {
        serverLoad(lastName);
    }
})();

// ── Manager helpers ────────────────────────────────────────────
function openManager() {
    renderManagerList();
    document.getElementById('mgr-overlay').classList.add('open');
    document.getElementById('mgr-new-name').focus();
}

function closeManager() {
    document.getElementById('mgr-overlay').classList.remove('open');
    document.getElementById('mgr-new-name').value = '';
}

async function renderManagerList() {
    const list = document.getElementById('mgr-list');
    list.innerHTML = '';
    try {
        const res = await fetch('list.php');
        const json = await res.json();
        const chars = json.characters || [];
        if (chars.length === 0) {
            list.innerHTML = '<div class="mgr-empty">No saved characters yet.</div>';
            return;
        }
        chars.forEach(name => {
            const item = document.createElement('div');
            item.className = 'mgr-item';

            const nameEl = document.createElement('span');
            nameEl.className = 'mgr-item-name';
            nameEl.textContent = name;

            const delBtn = document.createElement('button');
            delBtn.className = 'mgr-del-btn';
            delBtn.type = 'button';
            delBtn.textContent = 'DELETE';
            delBtn.addEventListener('click', () => managerDelete(name));

            item.appendChild(nameEl);
            item.appendChild(delBtn);
            list.appendChild(item);
        });
    } catch (_) {
        list.innerHTML = '<div class="mgr-empty">Could not reach server.</div>';
    }
}

async function managerAdd() {
    const input = document.getElementById('mgr-new-name');
    const name = input.value.trim();
    if (!name) return;

    try {
        const res = await fetch('save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, state: collectState() })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        input.value = '';
        setCurrentCharacter(json.name);
        await renderManagerList();
        setStatus('Created: ' + json.name, 'ok');
    } catch (e) {
        setStatus('Add failed: ' + e.message, 'err');
    }
}

async function managerDelete(name) {
    if (!confirm('Delete "' + name + '"? This cannot be undone.')) return;
    try {
        const res = await fetch('delete.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        // If the deleted character was the loaded one, clear the label
        if (currentCharacter === name) setCurrentCharacter('');
        await renderManagerList();
        setStatus('Deleted: ' + name, 'ok');
    } catch (e) {
        setStatus('Delete failed: ' + e.message, 'err');
    }
}

// ── FULL REST button: clears Rest dots, Injuries, and every used
//    Bene/Vex dot (base, item and temp) in CERTES and QUALIA.
//    Wounds and Anguish are left alone. ─────────────────────────
document.getElementById('btn-reset-rest').addEventListener('click', () => {
    // Rest + Injuries (not Wounds / Anguish)
    document.querySelectorAll('#stats-REST .dot, .injuries-dots .dot').forEach(dot => {
        dot.classList.remove('active');
    });

    // Certes + Qualia + Ehnacements: empty every Bene and Vex row and remove Enhancements
    document.querySelectorAll('.subsection[data-target]').forEach(sub => {
        sub.querySelectorAll('.dots-container').forEach(row => setFilled(row, 0));
        setEnh(sub, 0);
        refreshCounts(sub);
    });

    saveState();
});
