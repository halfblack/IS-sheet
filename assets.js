// ── Status helper ──────────────────────────────────────────────
function setStatus(msg, type = '') {
    const el = document.getElementById('asset-status');
    el.textContent = msg;
    el.className = 'char-status' + (type ? ' ' + type : '') + (msg ? ' visible' : '');
    if (type === 'ok') setTimeout(() => {
        if (el.textContent === msg) {
            el.textContent = '';
            el.className = 'char-status';
        }
    }, 3000);
}

// ── Helper: get an asset's assigned characters, tolerating the old
//    single-`character` schema from before multi-assignment existed ──
function getAssetCharacters(asset) {
    if (Array.isArray(asset.characters)) return asset.characters;
    if (asset.character) return [asset.character];
    return [];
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

let assets = [];
let characterNames = [];
const defaultCharacterForNewAsset = new URLSearchParams(window.location.search).get('character') || '';
let filterInitialized = false;

// ── Type tabs: same ordering the character sheet uses, and which
//    type is currently isolated ("__all__" = no filter) ──────────
const ASSET_TYPE_ORDER = ['Order', 'Forte', 'Spell', 'Incantation', 'Ephemera', 'Kindled', 'Secret'];
let selectedAssetType = '__all__';

// ── Render the "All / Order / Forte / ..." tab row above the list.
//    Only types actually present (under the current character filter)
//    get a tab, in ASSET_TYPE_ORDER order, each labeled with a count.
//    Rebuilds the tab buttons themselves (call only when the underlying
//    data changes); clicking a tab just toggles .active in place and
//    calls onSelect, so the tab row never flickers on a plain click. ──
function renderAssetTypeTabs(list, onSelect) {
    const tabsContainer = document.getElementById('asset-type-tabs');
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

// ── Server: fetch known character names (for the pickers) ──────
async function fetchCharacterNames() {
    try {
        const res = await fetch('list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        characterNames = json.characters || [];
    } catch (e) {
        characterNames = [];
    }
    populateCharacterCheckboxes();
    populateFilterDropdown();
}

// ── Form: checkbox group so an asset can belong to several characters ──
function populateCharacterCheckboxes() {
    const group = document.getElementById('asset-characters-group');
    // Remember which boxes were checked so a re-population (e.g. after
    // adding a new character elsewhere) doesn't lose in-progress edits.
    const previouslyChecked = new Set(
        Array.from(group.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.value)
    );

    group.innerHTML = '';

    if (characterNames.length === 0) {
        group.innerHTML = '<div class="asset-checkbox-empty">No saved characters yet.</div>';
        return;
    }

    characterNames.forEach(name => {
        const label = document.createElement('label');
        label.className = 'asset-checkbox-item';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = name;
        checkbox.checked = previouslyChecked.has(name);

        label.appendChild(checkbox);
        label.appendChild(document.createTextNode(name));
        group.appendChild(label);
    });
}

function setCheckedCharacters(names) {
    const group = document.getElementById('asset-characters-group');
    const wanted = new Set(names);
    group.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.checked = wanted.has(cb.value);
    });
}

function getCheckedCharacters() {
    const group = document.getElementById('asset-characters-group');
    return Array.from(group.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.value);
}

// ── Filter dropdown: scope the library to one character ─────────
function populateFilterDropdown() {
    const filterSelect = document.getElementById('asset-filter-character');
    const filterPrevValue = filterSelect.value;
    filterSelect.innerHTML = '<option value="__all__">All characters</option><option value="">— Unassigned —</option>';
    characterNames.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        filterSelect.appendChild(opt);
    });

    if (!filterInitialized && defaultCharacterForNewAsset) {
        filterSelect.value = defaultCharacterForNewAsset;
        filterInitialized = true;
    } else {
        filterSelect.value = filterPrevValue || filterSelect.value;
    }

    renderAssetList();
}

// ── Server: fetch full asset list ───────────────────────────────
async function fetchAssets() {
    const list = document.getElementById('asset-list');
    try {
        const res = await fetch('asset_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        assets = json.assets || [];
        renderAssetList();
    } catch (e) {
        list.innerHTML = '<div class="asset-empty">Could not reach server.</div>';
    }
}

// ── Render the asset list ───────────────────────────────────────
let lastByCharacter = [];

function renderAssetList() {
    const filterValue = document.getElementById('asset-filter-character').value;
    lastByCharacter = filterValue === '__all__'
        ? assets
        : assets.filter(a => {
            const owners = getAssetCharacters(a);
            return filterValue === '' ? owners.length === 0 : owners.includes(filterValue);
        });

    renderAssetTypeTabs(lastByCharacter, renderAssetCards);
    renderAssetCards();
}

function renderAssetCards() {
    const list = document.getElementById('asset-list');
    const startHeight = list.getBoundingClientRect().height;

    const filtered = selectedAssetType === '__all__'
        ? lastByCharacter
        : lastByCharacter.filter(a => (a.type || '').toLowerCase() === selectedAssetType.toLowerCase());

    list.innerHTML = '';

    if (filtered.length === 0) {
        list.innerHTML = assets.length === 0
            ? '<div class="asset-empty">No assets yet. Use + ADD ASSET to create one.</div>'
            : '<div class="asset-empty">No assets match this filter.</div>';
        animateListResize(list, startHeight);
        return;
    }

    const sorted = [...filtered].sort((a, b) => {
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

        const owners = getAssetCharacters(asset);
        const ownerLine = document.createElement('div');
        ownerLine.className = 'asset-owner';
        if (owners.length > 0) {
            ownerLine.textContent = '→ ' + owners.join(', ');
        } else {
            ownerLine.textContent = 'Unassigned';
            ownerLine.classList.add('unassigned');
        }

        const actions = document.createElement('div');
        actions.className = 'asset-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'asset-edit-btn';
        editBtn.type = 'button';
        editBtn.textContent = 'EDIT';
        editBtn.addEventListener('click', () => openAssetDialog(asset));

        const delBtn = document.createElement('button');
        delBtn.className = 'asset-del-btn';
        delBtn.type = 'button';
        delBtn.textContent = 'DELETE';
        delBtn.addEventListener('click', () => deleteAsset(asset));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        card.appendChild(header);
        card.appendChild(level);
        card.appendChild(colorLine);
        card.appendChild(ownerLine);

        if (asset.description) {
            const desc = document.createElement('div');
            desc.className = 'asset-desc';
            desc.textContent = asset.description;
            card.appendChild(desc);
        }

        card.appendChild(actions);
        list.appendChild(card);
    });

    animateListResize(list, startHeight);
}

// ── Dialog open/close ───────────────────────────────────────────
function openAssetDialog(asset = null) {
    const form = document.getElementById('asset-form');
    form.reset();

    document.getElementById('asset-dialog-title').textContent = asset ? 'EDIT ASSET' : 'ADD ASSET';

    // Safely parse properties to prevent "undefined" strings from breaking the form or ID allocation
    document.getElementById('asset-id').value = asset?.id || '';
    document.getElementById('asset-name').value = asset?.name || '';
    document.getElementById('asset-type').value = asset?.type || '';
    document.getElementById('asset-color').value = asset?.color || 'N/A';
    document.getElementById('asset-level').value = asset?.level ?? 1;
    document.getElementById('asset-no-cost').checked = !!asset?.noCost;
    document.getElementById('asset-description').value = asset?.description || '';

    const checkedNames = asset ? getAssetCharacters(asset) : (defaultCharacterForNewAsset ? [defaultCharacterForNewAsset] : []);
    setCheckedCharacters(checkedNames);

    document.getElementById('asset-overlay').classList.add('open');
    document.getElementById('asset-name').focus();
}

function closeAssetDialog() {
    document.getElementById('asset-overlay').classList.remove('open');
}

// ── Server: save (create or update) ─────────────────────────────
async function saveAsset(e) {
    e.preventDefault();

    const idVal = document.getElementById('asset-id').value;
    const payload = {
        name: document.getElementById('asset-name').value.trim(),
        type: document.getElementById('asset-type').value,
        color: document.getElementById('asset-color').value,
        level: parseInt(document.getElementById('asset-level').value) || 0,
        noCost: document.getElementById('asset-no-cost').checked,
        description: document.getElementById('asset-description').value.trim(),
        characters: getCheckedCharacters()
    };
    if (idVal) payload.id = idVal;

    if (!payload.name || !payload.type) {
        setStatus('Name and type are required.', 'err');
        return;
    }

    setStatus('Saving...');
    try {
        const res = await fetch('asset_save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        closeAssetDialog();
        await fetchAssets();
        setStatus('Saved: ' + json.asset.name, 'ok');
    } catch (err) {
        setStatus('Save failed: ' + err.message, 'err');
    }
}

// ── Server: delete ───────────────────────────────────────────────
async function deleteAsset(asset) {
    if (!confirm('Delete "' + asset.name + '"? This cannot be undone.')) return;
    try {
        const res = await fetch('asset_delete.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: asset.id })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        await fetchAssets();
        setStatus('Deleted: ' + asset.name, 'ok');
    } catch (e) {
        setStatus('Delete failed: ' + e.message, 'err');
    }
}

// ── Wiring ───────────────────────────────────────────────────────
document.getElementById('btn-add-asset').addEventListener('click', () => openAssetDialog());
document.getElementById('asset-close').addEventListener('click', closeAssetDialog);
document.getElementById('asset-cancel-btn').addEventListener('click', closeAssetDialog);
document.getElementById('asset-overlay').addEventListener('click', function (e) {
    if (e.target === this) closeAssetDialog();
});
document.getElementById('asset-form').addEventListener('submit', saveAsset);
document.getElementById('asset-filter-character').addEventListener('change', renderAssetList);

fetchCharacterNames();
fetchAssets();