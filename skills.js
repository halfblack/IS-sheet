// ── Status helper ──────────────────────────────────────────────
function setStatus(msg, type = '') {
    const el = document.getElementById('skill-status');
    el.textContent = msg;
    el.className = 'char-status' + (type ? ' ' + type : '') + (msg ? ' visible' : '');
    if (type === 'ok') setTimeout(() => {
        if (el.textContent === msg) {
            el.textContent = '';
            el.className = 'char-status';
        }
    }, 3000);
}

const SKILL_CATEGORIES = ['Action', 'Narrative', 'Development'];

let skills = [];
let characterNames = [];
const defaultCharacterForNewSkill = new URLSearchParams(window.location.search).get('character') || '';
let filterInitialized = false;
let selectedCategory = '__all__';
let lastByCharacter = [];

// A skill's characters are [{ name, level }, ...]. Level is per character.
function getSkillCharacters(skill) {
    return Array.isArray(skill.characters) ? skill.characters.filter(c => c && c.name) : [];
}

// ── Category tabs: All + one per category, each with a count ────
function renderCategoryTabs(list) {
    const tabsContainer = document.getElementById('skill-category-tabs');
    tabsContainer.innerHTML = '';

    const makeTab = (category, label, count) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'asset-type-tab' + (selectedCategory === category ? ' active' : '');
        if (category !== '__all__') tab.dataset.type = category;
        tab.innerHTML = label + '<span class="asset-type-tab-count">' + count + '</span>';
        tab.addEventListener('click', () => {
            if (selectedCategory === category) return;
            selectedCategory = category;
            tabsContainer.querySelectorAll('.asset-type-tab').forEach(btn => {
                btn.classList.toggle('active', (btn.dataset.type || '__all__') === category);
            });
            renderSkillCards();
        });
        tabsContainer.appendChild(tab);
    };

    makeTab('__all__', 'All', list.length);
    SKILL_CATEGORIES.forEach(cat => makeTab(cat, cat, list.filter(s => s.category === cat).length));
}

// ── Smoothly grow/shrink the list when the filtered count changes ──
function animateListResize(el, startHeight) {
    if (!startHeight) return;
    const endHeight = el.getBoundingClientRect().height;
    if (Math.abs(endHeight - startHeight) < 1) return;

    el.style.height = startHeight + 'px';
    el.style.overflow = 'hidden';
    void el.offsetHeight;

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

// ── Server: fetch known character names ─────────────────────────
async function fetchCharacterNames() {
    try {
        const res = await fetch('list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        characterNames = json.characters || [];
    } catch (e) {
        characterNames = [];
    }
    populateFilterDropdown();
}

function populateFilterDropdown() {
    const filterSelect = document.getElementById('skill-filter-character');
    const prevValue = filterSelect.value;
    filterSelect.innerHTML = '<option value="__all__">All characters</option><option value="">— Unassigned —</option>';
    characterNames.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        filterSelect.appendChild(opt);
    });

    if (!filterInitialized && characterNames.includes(defaultCharacterForNewSkill)) {
        filterSelect.value = defaultCharacterForNewSkill;
    } else {
        filterSelect.value = prevValue;
    }
    filterInitialized = true;

    renderSkillList();
}

// ── Server: fetch full skill list ───────────────────────────────
async function fetchSkills() {
    const list = document.getElementById('skill-list');
    try {
        const res = await fetch('skill_list.php');
        if (!res.ok) throw new Error('Server error');
        const json = await res.json();
        skills = json.skills || [];
        renderSkillList();
    } catch (e) {
        list.innerHTML = '<div class="asset-empty">Could not reach server.</div>';
    }
}

// ── Render ──────────────────────────────────────────────────────
function renderSkillList() {
    const filterValue = document.getElementById('skill-filter-character').value;
    lastByCharacter = filterValue === '__all__'
        ? skills
        : skills.filter(s => {
            const owners = getSkillCharacters(s);
            return filterValue === '' ? owners.length === 0 : owners.some(o => o.name === filterValue);
        });

    renderCategoryTabs(lastByCharacter);
    renderSkillCards();
}

function renderSkillCards() {
    const list = document.getElementById('skill-list');
    const startHeight = list.getBoundingClientRect().height;

    const filtered = selectedCategory === '__all__'
        ? lastByCharacter
        : lastByCharacter.filter(s => s.category === selectedCategory);

    list.innerHTML = '';

    if (filtered.length === 0) {
        list.innerHTML = skills.length === 0
            ? '<div class="asset-empty">No skills yet. Use + ADD SKILL to create one.</div>'
            : '<div class="asset-empty">No skills match this filter.</div>';
        animateListResize(list, startHeight);
        return;
    }

    const sorted = [...filtered].sort((a, b) => {
        const diff = SKILL_CATEGORIES.indexOf(a.category) - SKILL_CATEGORIES.indexOf(b.category);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    sorted.forEach(skill => {
        const card = document.createElement('div');
        card.className = 'asset-card';
        card.dataset.type = skill.category;

        const header = document.createElement('div');
        header.className = 'asset-card-header';

        const name = document.createElement('span');
        name.className = 'asset-name';
        name.textContent = skill.name;

        const badge = document.createElement('span');
        badge.className = 'asset-type-badge';
        badge.dataset.type = skill.category;
        badge.textContent = skill.category;

        const badges = document.createElement('div');
        badges.className = 'asset-badges';
        badges.appendChild(badge);

        header.appendChild(name);
        header.appendChild(badges);
        card.appendChild(header);

        const owners = getSkillCharacters(skill);
        if (owners.length > 0) {
            const ownerWrap = document.createElement('div');
            ownerWrap.className = 'skill-owners';
            owners.forEach(o => {
                const chip = document.createElement('span');
                chip.className = 'skill-owner-chip';
                chip.appendChild(document.createTextNode(o.name));
                const lvl = document.createElement('span');
                lvl.className = 'skill-owner-level';
                lvl.textContent = 'Lv ' + (o.level ?? 0);
                chip.appendChild(lvl);
                ownerWrap.appendChild(chip);
            });
            card.appendChild(ownerWrap);
        } else {
            const ownerLine = document.createElement('div');
            ownerLine.className = 'asset-owner unassigned';
            ownerLine.textContent = 'Unassigned';
            card.appendChild(ownerLine);
        }

        if (skill.description) {
            const desc = document.createElement('div');
            desc.className = 'asset-desc';
            desc.textContent = skill.description;
            card.appendChild(desc);
        }

        const actions = document.createElement('div');
        actions.className = 'asset-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'asset-edit-btn';
        editBtn.type = 'button';
        editBtn.textContent = 'EDIT';
        editBtn.addEventListener('click', () => openSkillDialog(skill));

        const delBtn = document.createElement('button');
        delBtn.className = 'asset-del-btn';
        delBtn.type = 'button';
        delBtn.textContent = 'DELETE';
        delBtn.addEventListener('click', () => deleteSkill(skill));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        card.appendChild(actions);

        list.appendChild(card);
    });

    animateListResize(list, startHeight);
}

// ── Dialog: one checkbox + level input per character ────────────
function buildCharacterRows(entries) {
    const group = document.getElementById('skill-characters-group');
    group.innerHTML = '';

    if (characterNames.length === 0) {
        group.innerHTML = '<div class="asset-checkbox-empty">No saved characters yet.</div>';
        return;
    }

    const levelByName = new Map(entries.map(e => [e.name, e.level]));

    characterNames.forEach(name => {
        const row = document.createElement('div');
        row.className = 'skill-char-row';

        const label = document.createElement('label');
        label.className = 'asset-checkbox-item';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = name;
        checkbox.checked = levelByName.has(name);

        const level = document.createElement('input');
        level.type = 'number';
        level.className = 'mgr-input skill-char-level';
        level.min = '0';
        level.max = '999';
        level.step = '1';
        level.value = levelByName.get(name) ?? 1;
        level.disabled = !checkbox.checked;
        level.title = 'Level for ' + name;

        checkbox.addEventListener('change', () => { level.disabled = !checkbox.checked; });

        label.appendChild(checkbox);
        label.appendChild(document.createTextNode(name));
        row.appendChild(label);
        row.appendChild(level);
        group.appendChild(row);
    });
}

function getCharacterEntries() {
    const group = document.getElementById('skill-characters-group');
    return Array.from(group.querySelectorAll('.skill-char-row'))
        .filter(row => row.querySelector('input[type="checkbox"]').checked)
        .map(row => ({
            name: row.querySelector('input[type="checkbox"]').value,
            level: parseInt(row.querySelector('.skill-char-level').value) || 0
        }));
}

function openSkillDialog(skill = null) {
    document.getElementById('skill-form').reset();
    document.getElementById('skill-dialog-title').textContent = skill ? 'EDIT SKILL' : 'ADD SKILL';

    document.getElementById('skill-id').value = skill?.id || '';
    document.getElementById('skill-name').value = skill?.name || '';
    document.getElementById('skill-category').value = skill?.category || '';
    document.getElementById('skill-description').value = skill?.description || '';

    const entries = skill
        ? getSkillCharacters(skill)
        : (defaultCharacterForNewSkill ? [{ name: defaultCharacterForNewSkill, level: 1 }] : []);
    buildCharacterRows(entries);

    document.getElementById('skill-overlay').classList.add('open');
    document.getElementById('skill-name').focus();
}

function closeSkillDialog() {
    document.getElementById('skill-overlay').classList.remove('open');
}

// ── Server: save (create or update) ─────────────────────────────
async function saveSkill(e) {
    e.preventDefault();

    const idVal = document.getElementById('skill-id').value;
    const payload = {
        name: document.getElementById('skill-name').value.trim(),
        category: document.getElementById('skill-category').value,
        description: document.getElementById('skill-description').value.trim(),
        characters: getCharacterEntries()
    };
    if (idVal) payload.id = idVal;

    if (!payload.name || !payload.category) {
        setStatus('Name and category are required.', 'err');
        return;
    }

    setStatus('Saving...');
    try {
        const res = await fetch('skill_save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        closeSkillDialog();
        await fetchSkills();
        setStatus('Saved: ' + json.skill.name, 'ok');
    } catch (err) {
        setStatus('Save failed: ' + err.message, 'err');
    }
}

// ── Server: delete ──────────────────────────────────────────────
async function deleteSkill(skill) {
    if (!confirm('Delete "' + skill.name + '"? This cannot be undone.')) return;
    try {
        const res = await fetch('skill_delete.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: skill.id })
        });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error || res.statusText);
        await fetchSkills();
        setStatus('Deleted: ' + skill.name, 'ok');
    } catch (e) {
        setStatus('Delete failed: ' + e.message, 'err');
    }
}

// ── Wiring ──────────────────────────────────────────────────────
document.getElementById('btn-add-skill').addEventListener('click', () => openSkillDialog());
document.getElementById('skill-close').addEventListener('click', closeSkillDialog);
document.getElementById('skill-cancel-btn').addEventListener('click', closeSkillDialog);
document.getElementById('skill-overlay').addEventListener('click', function (e) {
    if (e.target === this) closeSkillDialog();
});
document.getElementById('skill-form').addEventListener('submit', saveSkill);
document.getElementById('skill-filter-character').addEventListener('change', renderSkillList);

fetchCharacterNames();
fetchSkills();
