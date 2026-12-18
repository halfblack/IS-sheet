// ── Status helper ──────────────────────────────────────────────
function setStatus(msg, type = '') {
    const el = document.getElementById('item-status');
    el.textContent = msg;
    el.className = 'char-status' + (type ? ' ' + type : '') + (msg ? ' visible' : '');
    if (type === 'ok') setTimeout(() => {
        if (el.textContent === msg) {
            el.textContent = '';
            el.className = 'char-status';
        }
    }, 3000);
}

let items = [];
let characterNames = [];
const defaultCharacterForNewItem = new URLSearchParams(window.location.search).get('character') || '';
let filterInitialized = false;

// Display-only: dice bonus shown next to a level
function diceBonus(level) {
    if (!Number.isInteger(level)) return '';
    if (level >= 14 && level <= 17) return ' (+4 dice)';
    if (level >= 11 && level <= 13) return ' (+3 dice)';
    if (level >= 8 && level <= 10) return ' (+2 dice)';
    if (level >= 1 && level <= 7) return ' (+1 die)';
    return '';
}

// ── Item types ──────────────────────────────────────────────────
const TYPE_MUNDANE = 'Mundane';
const TYPE_POWER = 'Object of Power';

// Items saved before types existed have no "type": a Kindled one was
// necessarily an Object of Power, anything else is Mundane.
function getItemType(item) {
    if (item.type === TYPE_POWER || item.type === TYPE_MUNDANE) return item.type;
    return item.kindled ? TYPE_POWER : TYPE_MUNDANE;
}

// Which colour tag an item gets: Kindled (orange) overrides Object of Power
// (navy); Mundane has none. Returns '' for no tag.
function getItemTag(item) {
    if (getItemType(item) !== TYPE_POWER) return '';
    return item.kindled ? 'Kindled' : TYPE_POWER;
}

// ── Effects: which Bene/Vex pools an item can raise ─────────────
// Must match the whitelist in item_save.php and the data-target values
// the character sheet puts on its Certes/Qualia subsections.
const EFFECT_TARGETS = {
    CERTES: ['ACCURACY', 'PHYSICALITY', 'MOVEMENT', 'PERCEPTION'],
    QUALIA: ['INTERACTION', 'INTELLECT', 'SORCERY', 'SORTILEGE']
};

function titleCase(s) {
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

// "+1 Bene · Accuracy"
function formatEffect(e) {
    const part = (e.target || '').split('/')[1] || e.target || '';
    return '+' + e.amount + ' ' + (e.pool === 'vex' ? 'Vex' : 'Bene') + ' · ' + titleCase(part);
}

function getItemEffects(item) {
    return Array.isArray(item.effects) ? item.effects : [];
}

// ── Helper: an item's assigned characters (always an array) ─────
function getItemCharacters(item) {
    return Array.isArray(item.characters) ? item.characters : [];
}

// ── Smoothly grow/shrink the list when the filtered count changes ──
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

// ── Form: checkbox group so an item can belong to several characters ──
function populateCharacterCheckboxes() {
    const group = document.getElementById('item-characters-group');
    // Remember which boxes were checked so a re-population doesn't
    // lose in-progress edits.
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
    const group = document.getElementById('item-characters-group');
    const wanted = new Set(names);
    group.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.checked = wanted.has(cb.value);
    });
}

function getCheckedCharacters() {
    const group = document.getElementById('item-characters-group');
    return Array.from(group.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.value);
}

// ── Form: effect rows (target, Bene/Vex, amount) ────────────────
function addEffectRow(effect = null) {
    const list = document.getElementById('item-effects-list');

    const row = document.createElement('div');
    row.className = 'effect-row';

    const target = document.createElement('select');
    target.className = 'mgr-input asset-select effect-target';
    Object.keys(EFFECT_TARGETS).forEach(group => {
        const og = document.createElement('optgroup');
        og.label = titleCase(group);
        EFFECT_TARGETS[group].forEach(sub => {
            const opt = document.createElement('option');
            opt.value = group + '/' + sub;
            opt.textContent = titleCase(sub);
            og.appendChild(opt);
        });
        target.appendChild(og);
    });
    target.value = effect?.target || 'CERTES/ACCURACY';

    const pool = document.createElement('select');
    pool.className = 'mgr-input asset-select effect-pool';
    [['bene', 'Bene'], ['vex', 'Vex']].forEach(([value, label]) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        pool.appendChild(opt);
    });
    pool.value = effect?.pool === 'vex' ? 'vex' : 'bene';

    const amount = document.createElement('input');
    amount.type = 'number';
    amount.className = 'mgr-input effect-amount';
    amount.min = '1';
    amount.max = '99';
    amount.step = '1';
    amount.value = effect?.amount ?? 1;
    amount.title = 'Permanent dots granted';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'effect-remove';
    remove.textContent = '✕';
    remove.title = 'Remove effect';
    remove.addEventListener('click', () => row.remove());

    row.appendChild(target);
    row.appendChild(pool);
    row.appendChild(amount);
    row.appendChild(remove);
    list.appendChild(row);
}

function setEffectRows(effects) {
    document.getElementById('item-effects-list').innerHTML = '';
    effects.forEach(e => addEffectRow(e));
}

function getEffectRows() {
    return Array.from(document.querySelectorAll('#item-effects-list .effect-row')).map(row => ({
        target: row.querySelector('.effect-target').value,
        pool: row.querySelector('.effect-pool').value,
        amount: Math.max(1, parseInt(row.querySelector('.effect-amount').value) || 1)
    }));
}

// ── Form: Kindled checkbox only exists for Object of Power ──────
function syncKindledVisibility() {
    const isPower = document.getElementById('item-type').value === TYPE_POWER;
    document.getElementById('item-kindled-wrap').style.display = isPower ? '' : 'none';
    if (!isPower) document.getElementById('item-kindled').checked = false;
}

// ── Filter dropdown: scope the library to one character ─────────
function populateFilterDropdown() {
    const filterSelect = document.getElementById('item-filter-character');
    const prevValue = filterSelect.value;
    filterSelect.innerHTML = '<option value="__all__">All characters</option><option value="">— Unassigned —</option>';
    characterNames.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        filterSelect.appendChild(opt);
    });

    // First load: preselect the character we were linked here from (?character=...)
    if (!filterInitialized && characterNames.includes(defaultCharacterForNewItem)) {
        filterSelect.value = defaultCharacterForNewItem;
    } else {
        filterSelect.value = prevValue;
    }
    filterInitialized = true;

    renderItemList();
}

// ── Server: fetch full item list ────────────────────────────────
async function fetchItems() {
    const list = document.getElementById('item-list');
    try {
        const res = await fetch('item_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        items = json.items || [];
        renderItemList();
    } catch (e) {
        list.innerHTML = '<div class="asset-empty">Could not reach server.</div>';
    }
}

// ── Render the item list (cards, masonry columns via .asset-list) ──
function renderItemList() {
    const list = document.getElementById('item-list');
    const startHeight = list.getBoundingClientRect().height;
    const filterValue = document.getElementById('item-filter-character').value;

    const filtered = filterValue === '__all__'
        ? items
        : items.filter(it => {
            const owners = getItemCharacters(it);
            return filterValue === '' ? owners.length === 0 : owners.includes(filterValue);
        });

    list.innerHTML = '';

    if (filtered.length === 0) {
        list.innerHTML = items.length === 0
            ? '<div class="asset-empty">No items yet. Use + ADD ITEM to create one.</div>'
            : '<div class="asset-empty">No items match this filter.</div>';
        animateListResize(list, startHeight);
        return;
    }

    const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name));

    sorted.forEach(item => {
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
        getItemEffects(item).forEach(effect => {
            const line = document.createElement('div');
            line.className = 'asset-level item-effect-line';
            line.textContent = formatEffect(effect);
            card.appendChild(line);
        });

        // Assignment: very bottom of the card, just above the buttons
        const owners = getItemCharacters(item);
        const ownerLine = document.createElement('div');
        ownerLine.className = 'asset-owner';
        if (owners.length > 0) {
            ownerLine.textContent = '→ ' + owners.join(', ');
        } else {
            ownerLine.textContent = 'Unassigned';
            ownerLine.classList.add('unassigned');
        }
        card.appendChild(ownerLine);

        const actions = document.createElement('div');
        actions.className = 'asset-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'asset-edit-btn';
        editBtn.type = 'button';
        editBtn.textContent = 'EDIT';
        editBtn.addEventListener('click', () => openItemDialog(item));

        const delBtn = document.createElement('button');
        delBtn.className = 'asset-del-btn';
        delBtn.type = 'button';
        delBtn.textContent = 'DELETE';
        delBtn.addEventListener('click', () => deleteItem(item));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        card.appendChild(actions);

        list.appendChild(card);
    });

    animateListResize(list, startHeight);
}

// ── Dialog open/close ───────────────────────────────────────────
function openItemDialog(item = null) {
    document.getElementById('item-form').reset();

    document.getElementById('item-dialog-title').textContent = item ? 'EDIT ITEM' : 'ADD ITEM';

    document.getElementById('item-id').value = item?.id || '';
    document.getElementById('item-type').value = item ? getItemType(item) : TYPE_MUNDANE;
    document.getElementById('item-name').value = item?.name || '';
    document.getElementById('item-level').value = Number.isInteger(item?.level) ? item.level : '';
    document.getElementById('item-color').value = item?.color || '';
    document.getElementById('item-form-text').value = item?.form || '';
    document.getElementById('item-description').value = item?.description || '';
    document.getElementById('item-depletion').value = item?.depletion || '';
    document.getElementById('item-price').value = item?.cost || '';
    document.getElementById('item-kindled').checked = !!item?.kindled;
    syncKindledVisibility();

    // Old items have no effects field: treated as an empty list.
    setEffectRows(item ? getItemEffects(item) : []);

    // Editing: use the item's owners. Adding: preselect the linked character, if any.
    const checkedNames = item ? getItemCharacters(item) : (defaultCharacterForNewItem ? [defaultCharacterForNewItem] : []);
    setCheckedCharacters(checkedNames);

    document.getElementById('item-overlay').classList.add('open');
    document.getElementById('item-name').focus();
}

function closeItemDialog() {
    document.getElementById('item-overlay').classList.remove('open');
}

// ── Server: save (create or update) ─────────────────────────────
async function saveItem(e) {
    e.preventDefault();

    const idVal = document.getElementById('item-id').value;
    const type = document.getElementById('item-type').value;
    const payload = {
        type: type,
        name: document.getElementById('item-name').value.trim(),
        level: document.getElementById('item-level').value.trim(), // '' = no level
        color: document.getElementById('item-color').value,
        form: document.getElementById('item-form-text').value.trim(),
        description: document.getElementById('item-description').value.trim(),
        depletion: document.getElementById('item-depletion').value.trim(),
        cost: document.getElementById('item-price').value.trim(), // shown as "Price"
        kindled: type === TYPE_POWER && document.getElementById('item-kindled').checked,
        characters: getCheckedCharacters(),
        effects: getEffectRows()
    };
    if (idVal) payload.id = idVal;

    if (!payload.name) {
        setStatus('Name is required.', 'err');
        return;
    }

    setStatus('Saving...');
    try {
        const res = await fetch('item_save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        closeItemDialog();
        await fetchItems();
        setStatus('Saved: ' + json.item.name, 'ok');
    } catch (err) {
        setStatus('Save failed: ' + err.message, 'err');
    }
}

// ── Server: delete ──────────────────────────────────────────────
async function deleteItem(item) {
    if (!confirm('Delete "' + item.name + '"? This cannot be undone.')) return;
    try {
        const res = await fetch('item_delete.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        await fetchItems();
        setStatus('Deleted: ' + item.name, 'ok');
    } catch (e) {
        setStatus('Delete failed: ' + e.message, 'err');
    }
}

// ── Wiring ──────────────────────────────────────────────────────
document.getElementById('btn-add-item').addEventListener('click', () => openItemDialog());
document.getElementById('item-close').addEventListener('click', closeItemDialog);
document.getElementById('item-cancel-btn').addEventListener('click', closeItemDialog);
document.getElementById('item-overlay').addEventListener('click', function (e) {
    if (e.target === this) closeItemDialog();
});
document.getElementById('item-form').addEventListener('submit', saveItem);
document.getElementById('item-filter-character').addEventListener('change', renderItemList);
document.getElementById('item-add-effect-btn').addEventListener('click', () => addEffectRow());
document.getElementById('item-type').addEventListener('change', syncKindledVisibility);

fetchCharacterNames();
fetchItems();
