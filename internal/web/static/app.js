/* ═══════════════════════════════════════════════
   dotagen — Modern Minimal Control Plane app.js
   ═══════════════════════════════════════════════ */

// ── State ──
let agents = [];
let skills = [];
let config = { targets: [], agents: {}, skills: {} };
let knownTargets = [];
let statusLinks = [];
let currentView = 'overview';
let searchQuery = '';
let statusSearchQuery = '';
let statusPlatformFilter = 'all';
let categoryFilter = 'all';
let agentStateFilter = 'all'; // all | enabled | disabled
let skillCategoryFilter = 'all';
let skillVendorFilter = 'all';
let skillStateFilter = 'all'; // all | enabled | disabled
let statusFilter = 'all';
let drawerMode = null;
let drawerItemType = 'agent'; // 'agent' | 'skill'
let drawerAgent = null;
let selectedAgents = new Set();
let selectedSkills = new Set();
let skillPage = 1;
let agentPage = 1;
const PAGE_SIZE = 50;

const PLATFORM_LABELS = {
    'antigravity': 'AG',
    'claude-code': 'CC',
    'codex': 'CX',
    'cursor': 'CR',
    'gemini-cli': 'GC',
    'github-copilot': 'CP',
    'opencode': 'OC',
    'windsurf': 'WS',
};

const PLATFORM_NAMES = {
    'antigravity': 'Antigravity',
    'claude-code': 'Claude Code',
    'codex': 'Codex',
    'cursor': 'Cursor',
    'gemini-cli': 'Gemini CLI',
    'github-copilot': 'GitHub Copilot',
    'opencode': 'OpenCode',
    'windsurf': 'Windsurf',
};

const PLATFORM_PATHS = {
    'antigravity': '.agent/skills',
    'claude-code': '.claude/skills',
    'codex': '.agents/skills',
    'cursor': '.cursor/skills',
    'gemini-cli': '.gemini/skills',
    'github-copilot': '.github/skills',
    'opencode': '.opencode/skills',
    'windsurf': '.windsurf/skills',
};

// ── Theme Toggle ──
function updateThemeIcon() {
    const icon = document.getElementById('theme-icon');
    if (!icon) return;
    icon.textContent = document.documentElement.classList.contains('dark') ? 'light_mode' : 'dark_mode';
}

function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('dotagen-theme', isDark ? 'dark' : 'light'); } catch (e) {}
    updateThemeIcon();
}

function catLabel(cat) {
    const labels = {
        'core-development': 'Core Dev',
        'language-specialists': 'Languages',
        'infrastructure': 'Infra',
        'quality-security': 'Quality',
        'data-ai': 'Data & AI',
        'developer-experience': 'DevEx',
        'specialized-domains': 'Specialized',
        'business-product': 'Business',
        'meta-orchestration': 'Orchestration',
        'research-analysis': 'Research',
        'game-development': 'Game Dev',
        'Developer Tools': 'Dev Tools',
        'Product & Strategy': 'Product',
        'AI & Machine Learning': 'AI/ML',
        'Testing & QA': 'Testing',
        'Cloud & Infrastructure': 'Cloud',
        'Backend & APIs': 'Backend',
        'DevOps & Monitoring': 'DevOps',
        'Databases & Data': 'Data',
        'Frontend & UI': 'Frontend',
        'Productivity & Collaboration': 'Productivity',
        'Security': 'Security',
        'Documents & Content': 'Documents',
        'Search & Web': 'Search',
        'Mobile & Desktop': 'Mobile',
        'Game Development': 'Game Dev',
    };
    return labels[cat] || cat || '—';
}

function agentCategories(a) {
    return (a.categories && a.categories.length) ? a.categories : (a.category ? a.category.split(',').map(c => c.trim()).filter(Boolean) : []);
}

function allCategories() {
    const s = new Set();
    agents.forEach(a => agentCategories(a).forEach(c => s.add(c)));
    return [...s].sort();
}

function skillCategories(s) {
    return (s.categories && s.categories.length) ? s.categories : (s.category ? s.category.split(',').map(c => c.trim()).filter(Boolean) : []);
}

function skillVendor(s) {
    return s.frontmatter?.vendor || '';
}

function allSkillVendors() {
    const s = new Set();
    skills.forEach(sk => { const v = skillVendor(sk); if (v) s.add(v); });
    return [...s].sort();
}

function allSkillCategories() {
    const s = new Set();
    skills.forEach(sk => skillCategories(sk).forEach(c => s.add(c)));
    return [...s].sort();
}

function shortName(fullName) {
    const parts = fullName.split('-');
    if (parts[0] === 'dotagent' && parts.length > 2) return parts.slice(2).join('-');
    return fullName;
}

function displaySkillName(sk) {
    if (sk.frontmatter?.name) return sk.frontmatter.name;
    return sk.name;
}

function resolveTargets(entry, platforms) {
    if (!entry || entry.disabled) return [];
    const t = entry.targets || [];
    if (t.length === 1 && t[0] === 'all') return [...platforms];
    return t;
}

function isEnabled(entry) {
    return resolveTargets(entry, knownTargets).length > 0;
}

// ── API ──
async function api(path, opts = {}) {
    const res = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...opts,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || res.statusText);
    }
    return res.json();
}

// ── Utils ──
function esc(s) {
    if (!s) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showSnackbar('Copied path')).catch(() => showSnackbar('Copy failed'));
    } else {
        showSnackbar('Copied path');
    }
}

function showSnackbar(msg, ms = 3000) {
    const el = document.getElementById('snackbar');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), ms);
}

// ═══════════════════════════════════
// VIEW NAVIGATION
// ═══════════════════════════════════
function switchView(view) {
    currentView = view;
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.view === view);
    });
    document.querySelectorAll('[id^="view-"]').forEach(v => v.classList.add('hidden'));
    const viewEl = document.getElementById('view-' + view);
    if (viewEl) viewEl.classList.remove('hidden');

    updateTopbar();

    if (view === 'overview') renderOverview();
    else if (view === 'agents') loadAgents();
    else if (view === 'skills') loadSkills();
    else if (view === 'status') loadStatus();
}

function updateTopbar() {
    const titles = {
        overview: 'Overview',
        agents: 'Agent Library',
        skills: 'Skill Library',
        status: 'Sync Status',
    };
    document.getElementById('topbar-title').textContent = titles[currentView] || currentView;

    const enabledAgents = agents.filter(a => isEnabled(config.agents?.[a.name])).length;
    const enabledSkills = skills.filter(s => isEnabled(config.skills?.[s.name])).length;
    const vendorCount = allSkillVendors().length;
    const catCount = allSkillCategories().length;

    let sub = '';
    if (currentView === 'overview') {
        sub = `${knownTargets.length} platforms · ${vendorCount} vendors · ${catCount} categories`;
    } else if (currentView === 'agents') {
        sub = `${enabledAgents} enabled of ${agents.length} agents`;
    } else if (currentView === 'skills') {
        sub = `${enabledSkills} enabled of ${skills.length} skills · ${vendorCount} vendors`;
    } else if (currentView === 'status') {
        sub = `${statusLinks.length} managed symlinks across ${knownTargets.length} platforms`;
    }
    document.getElementById('topbar-subtitle').textContent = sub;
}

function quickCreate() {
    if (currentView === 'skills') showCreateSkill();
    else showCreateAgent();
}

// ═══════════════════════════════════
// DATA LOADING
// ═══════════════════════════════════
async function loadAll() {
    try {
        const [a, c, t, s, sk] = await Promise.all([
            api('/api/agents'),
            api('/api/config'),
            api('/api/targets'),
            api('/api/status'),
            api('/api/skills').catch(() => []),
        ]);
        agents = a || [];
        skills = sk || [];
        config = c || { targets: [], agents: {}, skills: {} };
        if (!config.agents) config.agents = {};
        if (!config.skills) config.skills = {};
        knownTargets = (t && t.targets) || config.targets || [];
        statusLinks = (s && s.symlinks) || [];
        updateNavBadges();
        updateTopbar();
        updateFooter();
    } catch (e) {
        showSnackbar('Failed to load data: ' + e.message, 5000);
    }
}

async function refreshStatus() {
    try {
        const s = await api('/api/status');
        statusLinks = (s && s.symlinks) || [];
        updateNavBadges();
        updateTopbar();
        updateFooter();
        if (currentView === 'overview') renderOverview();
        if (currentView === 'status') { renderStatusFilters(); renderStatusList(); }
    } catch (e) { /* silent */ }
}

function updateNavBadges() {
    document.getElementById('nav-agent-count').textContent = agents.length || '';
    document.getElementById('nav-skill-count').textContent = skills.length || '';
    const broken = statusLinks.filter(l => l.broken).length;
    const badge = document.getElementById('nav-status-badge');
    if (broken > 0) {
        badge.textContent = broken;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

function updateFooter() {
    const info = document.getElementById('footer-info');
    const synced = statusLinks.filter(l => !l.broken).length;
    const broken = statusLinks.filter(l => l.broken).length;
    info.textContent = `${agents.length} agents · ${skills.length} skills · ${synced} synced${broken > 0 ? ` · ${broken} broken` : ''}`;
}

function updateClock() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    document.getElementById('footer-clock').textContent = `${h}:${m}:${s}`;
}

// ═══════════════════════════════════
// OVERVIEW DASHBOARD
// ═══════════════════════════════════
async function renderOverview() {
    if (agents.length === 0 && skills.length === 0 && statusLinks.length === 0) await loadAll();

    const enabledAgents = agents.filter(a => isEnabled(config.agents?.[a.name])).length;
    const enabledSkills = skills.filter(s => isEnabled(config.skills?.[s.name])).length;

    document.getElementById('stat-agents').textContent = enabledAgents;
    document.getElementById('stat-agents-total').textContent = `/ ${agents.length} total`;
    document.getElementById('stat-agents-bar').style.width = agents.length > 0 ? Math.max(enabledAgents > 0 ? 4 : 0, Math.round((enabledAgents / agents.length) * 100)) + '%' : '0%';
    document.getElementById('stat-agents-detail').textContent = `${Math.max(0, agents.length - enabledAgents)} disabled`;

    document.getElementById('stat-skills').textContent = enabledSkills;
    document.getElementById('stat-skills-total').textContent = `/ ${skills.length} total`;
    document.getElementById('stat-skills-bar').style.width = skills.length > 0 ? Math.max(enabledSkills > 0 ? 4 : 0, Math.round((enabledSkills / skills.length) * 100)) + '%' : '0%';
    document.getElementById('stat-skills-detail').textContent = `${Math.max(0, skills.length - enabledSkills)} disabled`;

    const total = statusLinks.length;
    const brokenLinks = statusLinks.filter(l => l.broken);
    const healthy = total - brokenLinks.length;
    const healthPct = total > 0 ? ((healthy / total) * 100).toFixed(total === healthy ? 0 : 1) : '100';

    document.getElementById('stat-health').textContent = total > 0 ? healthPct + '%' : 'Idle';
    document.getElementById('stat-health-detail').textContent = total > 0 ? `${healthy} / ${total}` : '0 symlinks';

    const badge = document.getElementById('stat-health-badge');
    const bar = document.getElementById('stat-health-bar');
    const platNote = document.getElementById('stat-health-platforms');

    if (brokenLinks.length > 0) {
        badge.textContent = `${brokenLinks.length} Broken`;
        badge.className = 'px-2 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm tabular-nums';
        bar.className = 'h-full bg-light-warning dark:bg-dark-warning rounded-full transition-all duration-300';
        bar.style.width = Math.round((healthy / Math.max(1, total)) * 100) + '%';
        const affected = [...new Set(brokenLinks.map(l => PLATFORM_NAMES[l.platform] || l.platform))];
        platNote.textContent = affected.join(' & ');
        platNote.className = 'font-body text-body-sm text-light-warning dark:text-dark-warning truncate';
    } else if (total > 0) {
        badge.textContent = 'Healthy';
        badge.className = 'px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm';
        bar.className = 'h-full bg-light-success dark:bg-dark-success rounded-full transition-all duration-300';
        bar.style.width = '100%';
        platNote.textContent = 'All symlinks up to date';
        platNote.className = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate';
    } else {
        badge.className = 'hidden';
        bar.className = 'h-full bg-light-outline dark:bg-dark-outline rounded-full transition-all duration-300';
        bar.style.width = '0%';
        platNote.textContent = 'Enable an agent or skill to sync';
        platNote.className = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate';
    }

    renderOverviewPlatforms();
    renderOverviewCategories();
    renderOverviewRecent();
}

function renderOverviewPlatforms() {
    const countEl = document.getElementById('overview-platform-count');
    countEl.textContent = `${knownTargets.length} targets`;
    const container = document.getElementById('overview-platforms');
    if (knownTargets.length === 0) {
        container.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant col-span-2">No platforms configured.</p>';
        return;
    }

    container.innerHTML = knownTargets.map(t => {
        const links = statusLinks.filter(l => l.platform === t);
        const total = links.length;
        const broken = links.filter(l => l.broken).length;
        const hasErr = broken > 0;
        const borderCls = hasErr
            ? 'border-light-warning dark:border-dark-warning'
            : 'border-light-outline-variant dark:border-dark-outline-variant';
        const abbrCls = hasErr
            ? 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
            : total > 0
                ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
        const pillHtml = hasErr
            ? `<span class="px-2 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm shrink-0">${broken} Broken</span>`
            : total > 0
                ? `<span class="px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm shrink-0">Synced</span>`
                : `<span class="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm shrink-0">Idle</span>`;

        return `<div class="p-3.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border ${borderCls} flex items-center justify-between gap-2">
            <div class="min-w-0">
                <div class="flex items-center gap-2">
                    <span class="font-mono text-mono-sm px-1.5 py-0.5 rounded-sm font-semibold ${abbrCls}">${esc(PLATFORM_LABELS[t] || '?')}</span>
                    <span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">${esc(PLATFORM_NAMES[t] || t)}</span>
                </div>
                <span class="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 truncate">${esc(PLATFORM_PATHS[t] || '')} · ${total} link${total === 1 ? '' : 's'}</span>
            </div>
            ${pillHtml}
        </div>`;
    }).join('');
}

function renderOverviewCategories() {
    const counts = {};
    skills.forEach(sk => {
        const cats = skillCategories(sk);
        if (cats.length === 0) counts['uncategorized'] = (counts['uncategorized'] || 0) + 1;
        else cats.forEach(c => counts[c] = (counts[c] || 0) + 1);
    });
    const source = Object.keys(counts).length > 0 ? counts : (() => {
        const ac = {};
        agents.forEach(a => {
            const cats = agentCategories(a);
            if (cats.length === 0) ac['uncategorized'] = (ac['uncategorized'] || 0) + 1;
            else cats.forEach(c => ac[c] = (ac[c] || 0) + 1);
        });
        return ac;
    })();
    const maxCount = Math.max(1, ...Object.values(source));
    const entries = Object.entries(source).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const metaEl = document.getElementById('overview-cat-meta');
    metaEl.textContent = `${Object.keys(source).length} categories`;
    const container = document.getElementById('overview-categories');

    if (entries.length === 0) {
        container.innerHTML = '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No skills or agents loaded.</p>';
        return;
    }

    container.innerHTML = entries.map(([cat, n]) => {
        const pct = Math.max(4, Math.round((n / maxCount) * 100));
        return `<div class="space-y-1">
            <div class="flex items-center justify-between text-body-sm">
                <span class="text-light-on-surface dark:text-dark-on-surface truncate">${esc(catLabel(cat))}</span>
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${n}</span>
            </div>
            <div class="h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                <div class="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300" style="width: ${pct}%"></div>
            </div>
        </div>`;
    }).join('');
}

function renderOverviewRecent() {
    const container = document.getElementById('overview-recent');
    if (statusLinks.length === 0) {
        container.innerHTML = '<tr><td colspan="5" class="px-5 py-8 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No symlinks yet. Enable a platform on any agent or skill to get started.</td></tr>';
        return;
    }

    const sorted = [...statusLinks].sort((a, b) => (b.broken ? 1 : 0) - (a.broken ? 1 : 0)).slice(0, 8);
    container.innerHTML = sorted.map(l => {
        const pill = l.broken
            ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm">Broken</span>'
            : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm">Synced</span>';
        return `<tr class="hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors cursor-pointer" onclick="switchView('status')">
            <td class="px-5 py-3">${pill}</td>
            <td class="px-5 py-3 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">${esc(l.agent)}</td>
            <td class="px-5 py-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant capitalize">${esc(l.type || 'agent')}</td>
            <td class="px-5 py-3 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">${esc(PLATFORM_NAMES[l.platform] || l.platform)}</td>
            <td class="px-5 py-3 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[300px]">${esc(l.path)}</td>
        </tr>`;
    }).join('');
}

// ═══════════════════════════════════
// AGENT LIBRARY
// ═══════════════════════════════════
async function loadAgents() {
    await loadAll();
    renderAgentFilters();
    renderAgentsTable();
}

function renderAgentFilters() {
    const enabledCount = agents.filter(a => isEnabled(config.agents?.[a.name])).length;
    const disabledCount = agents.length - enabledCount;
    const stateContainer = document.getElementById('agent-status-filters');
    stateContainer.innerHTML = `
        <button type="button" class="filter-chip ${agentStateFilter === 'all' ? 'active' : ''}" onclick="setAgentState('all')">All (${agents.length})</button>
        <button type="button" class="filter-chip ${agentStateFilter === 'enabled' ? 'active' : ''}" onclick="setAgentState('enabled')">Enabled (${enabledCount})</button>
        <button type="button" class="filter-chip ${agentStateFilter === 'disabled' ? 'active' : ''}" onclick="setAgentState('disabled')">Disabled (${disabledCount})</button>
    `;

    const counts = {};
    agents.forEach(a => {
        const cats = agentCategories(a);
        if (cats.length === 0) counts['uncategorized'] = (counts['uncategorized'] || 0) + 1;
        else cats.forEach(c => counts[c] = (counts[c] || 0) + 1);
    });
    const catWrap = document.getElementById('agent-category-filter');
    let ch = `<select aria-label="Filter agents by category" class="dp-select" onchange="setCategory(this.value)">`;
    ch += `<option value="all" ${categoryFilter === 'all' ? 'selected' : ''}>All Categories (${Object.keys(counts).length})</option>`;
    Object.entries(counts).sort((a, b) => b[1] - a[1]).forEach(([cat, n]) => {
        ch += `<option value="${esc(cat)}" ${categoryFilter === cat ? 'selected' : ''}>${esc(catLabel(cat))} (${n})</option>`;
    });
    ch += `</select>`;
    catWrap.innerHTML = ch;
}

function setAgentState(st) { agentStateFilter = st; agentPage = 1; renderAgentFilters(); renderAgentsTable(); }
function setCategory(cat) { categoryFilter = cat; agentPage = 1; renderAgentFilters(); renderAgentsTable(); }

function normalizeSearchText(s) {
    return (s || '').toLowerCase().replace(/[-_:/]+/g, ' ');
}

function matchesSearch(query, ...fields) {
    const normQ = normalizeSearchText(query).trim();
    if (!normQ) return true;
    const tokens = normQ.split(/\s+/).filter(Boolean);
    const haystack = normalizeSearchText(fields.filter(Boolean).join(' '));
    return tokens.every(tok => haystack.includes(tok));
}

function getFilteredAgents() {
    let list = agents;
    if (agentStateFilter === 'enabled') list = list.filter(a => isEnabled(config.agents?.[a.name]));
    else if (agentStateFilter === 'disabled') list = list.filter(a => !isEnabled(config.agents?.[a.name]));
    if (categoryFilter !== 'all') {
        list = list.filter(a => {
            const cats = agentCategories(a);
            return cats.includes(categoryFilter) || (cats.length === 0 && categoryFilter === 'uncategorized');
        });
    }
    if (searchQuery) {
        list = list.filter(a =>
            matchesSearch(
                searchQuery,
                a.name,
                shortName(a.name),
                a.description,
                ...agentCategories(a),
                ...agentCategories(a).map(catLabel)
            )
        );
    }
    return list;
}

function renderAgentsTable() {
    const filtered = getFilteredAgents();
    const empty = document.getElementById('agent-empty');
    const matrixView = document.getElementById('agent-matrix-view');
    const countEl = document.getElementById('agent-count');
    const head = document.getElementById('agent-list-head');
    const body = document.getElementById('agent-matrix-body');

    if (agents.length === 0) {
        empty.classList.remove('hidden'); empty.classList.add('flex');
        matrixView.classList.add('hidden');
        countEl.textContent = '';
        return;
    }
    empty.classList.add('hidden'); empty.classList.remove('flex');
    matrixView.classList.remove('hidden');

    const visible = filtered.slice(0, agentPage * PAGE_SIZE);
    countEl.textContent = `Showing ${visible.length} of ${filtered.length}`;

    const allSelected = filtered.length > 0 && filtered.every(a => selectedAgents.has(a.name));
    head.innerHTML = `<div class="grid grid-cols-12 items-center gap-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <div class="col-span-6 flex items-center gap-3">
            <input type="checkbox" ${allSelected ? 'checked' : ''} aria-label="Select all visible agents" onchange="toggleSelectAll(this.checked)">
            <span class="font-label text-label-sm uppercase">Agent &amp; Description</span>
        </div>
        <div class="col-span-5 font-label text-label-sm uppercase">Platforms (${knownTargets.map(t => PLATFORM_LABELS[t] || t).join(' · ')})</div>
        <div class="col-span-1 text-right font-label text-label-sm uppercase">Inspect</div>
    </div>`;

    if (filtered.length === 0) {
        body.innerHTML = '<div class="px-5 py-10 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No agents match your filters.</div>';
        updateAgentBulkBar();
        return;
    }

    body.innerHTML = visible.map(a => {
        const entry = config.agents?.[a.name];
        const active = resolveTargets(entry, knownTargets);
        const cats = agentCategories(a);
        const catText = cats.length ? esc(catLabel(cats[0])) : '';
        const checked = selectedAgents.has(a.name);

        const chips = knownTargets.map(t => {
            const on = active.includes(t);
            const broken = statusLinks.some(l => l.agent === a.name && l.platform === t && l.broken);
            const cls = broken ? 'broken' : (on ? 'on' : '');
            const title = `${PLATFORM_NAMES[t] || t} (${broken ? 'Broken' : on ? 'On' : 'Off'})`;
            return `<button type="button" class="pchip ${cls}" title="${esc(title)}" aria-pressed="${on}" onclick="event.stopPropagation();togglePlatform('${esc(a.name)}','${esc(t)}',${!on})">${esc(PLATFORM_LABELS[t] || t)}</button>`;
        }).join('');

        return `<div class="lib-row px-5 py-3.5 grid grid-cols-12 items-center gap-4 ${checked ? 'row-selected' : ''}" onclick="viewAgent('${esc(a.name)}')">
            <div class="col-span-6 flex items-start gap-3 min-w-0">
                <input type="checkbox" class="mt-1" ${checked ? 'checked' : ''} aria-label="Select ${esc(a.name)}" onclick="event.stopPropagation()" onchange="toggleAgentSelect('${esc(a.name)}', this.checked)">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface truncate" title="${esc(a.name)}">${esc(shortName(a.name))}</span>
                        ${catText ? `<span class="px-2 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${catText}</span>` : ''}
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">${esc(a.description || a.name)}</p>
                </div>
            </div>
            <div class="col-span-5 flex items-center gap-1.5 flex-wrap">${chips}</div>
            <div class="col-span-1 flex justify-end">
                <button type="button" aria-label="Open ${esc(a.name)} details" class="w-8 h-8 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
                </button>
            </div>
        </div>`;
    }).join('');

    if (visible.length < filtered.length) {
        body.innerHTML += `<div class="px-5 py-4 text-center bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50"><button type="button" class="h-9 px-5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90" onclick="agentPage++;renderAgentsTable()">Load More (${filtered.length - visible.length} remaining)</button></div>`;
    }
    updateAgentBulkBar();
}

async function togglePlatform(agentName, platform, enable) {
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'agent', items: [{ name: agentName, platform, enable }] }) });
        if (res.config) { config.agents = res.config.agents || {}; config.skills = res.config.skills || {}; }
        renderAgentFilters();
        renderAgentsTable();
        refreshStatus();
        showSnackbar(`${shortName(agentName)}: ${PLATFORM_NAMES[platform] || platform} ${enable ? 'enabled' : 'disabled'}`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

function toggleAgentSelect(name, checked) {
    if (checked) selectedAgents.add(name); else selectedAgents.delete(name);
    renderAgentsTable();
}

function toggleSelectAll(checked) {
    const filtered = getFilteredAgents();
    if (checked) filtered.forEach(a => selectedAgents.add(a.name));
    else filtered.forEach(a => selectedAgents.delete(a.name));
    renderAgentsTable();
}

function clearSelection() { selectedAgents.clear(); renderAgentsTable(); }

function updateAgentBulkBar() {
    const bar = document.getElementById('agent-bulk-bar');
    if (selectedAgents.size === 0) { bar.classList.add('hidden'); bar.classList.remove('flex'); return; }
    bar.classList.remove('hidden'); bar.classList.add('flex');
    document.getElementById('agent-bulk-count').textContent = `${selectedAgents.size} selected`;
    document.getElementById('agent-bulk-enable').innerHTML = knownTargets.map(t =>
        `<button type="button" class="bulk-btn" title="${esc(PLATFORM_NAMES[t] || t)}" onclick="bulkTogglePlatform('${esc(t)}', true)">${esc(PLATFORM_LABELS[t] || t)}</button>`
    ).join('');
}

async function bulkTogglePlatform(platform, enable) {
    const items = [...selectedAgents].map(name => ({ name, platform, enable }));
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'agent', items }) });
        if (res.config) { config.agents = res.config.agents || {}; }
        renderAgentFilters();
        renderAgentsTable();
        refreshStatus();
        showSnackbar(`${selectedAgents.size} agents: ${PLATFORM_NAMES[platform] || platform} ${enable ? 'enabled' : 'disabled'}`);
    } catch (e) { showSnackbar('Bulk failed: ' + e.message, 4000); }
}

async function bulkEnableAll() {
    const items = [];
    for (const name of selectedAgents) for (const t of knownTargets) items.push({ name, platform: t, enable: true });
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'agent', items }) });
        if (res.config) { config.agents = res.config.agents || {}; }
        renderAgentFilters();
        renderAgentsTable();
        refreshStatus();
        showSnackbar(`${selectedAgents.size} agents: all platforms enabled`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

async function bulkDisableAll() {
    const items = [];
    for (const name of selectedAgents) for (const t of knownTargets) items.push({ name, platform: t, enable: false });
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'agent', items }) });
        if (res.config) { config.agents = res.config.agents || {}; }
        renderAgentFilters();
        renderAgentsTable();
        refreshStatus();
        showSnackbar(`${selectedAgents.size} agents: all platforms disabled`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

// ═══════════════════════════════════
// SKILL LIBRARY
// ═══════════════════════════════════
async function loadSkills() {
    await loadAll();
    renderSkillFilters();
    renderSkillsTable();
}

function renderSkillFilters() {
    const enabledCount = skills.filter(s => isEnabled(config.skills?.[s.name])).length;
    const disabledCount = skills.length - enabledCount;
    const stateContainer = document.getElementById('skill-status-filters');
    stateContainer.innerHTML = `
        <button type="button" class="filter-chip ${skillStateFilter === 'all' ? 'active' : ''}" onclick="setSkillState('all')">All (${skills.length})</button>
        <button type="button" class="filter-chip ${skillStateFilter === 'enabled' ? 'active' : ''}" onclick="setSkillState('enabled')">Enabled (${enabledCount})</button>
        <button type="button" class="filter-chip ${skillStateFilter === 'disabled' ? 'active' : ''}" onclick="setSkillState('disabled')">Disabled (${disabledCount})</button>
    `;

    const counts = {};
    skills.forEach(sk => {
        const cats = skillCategories(sk);
        if (cats.length === 0) counts['uncategorized'] = (counts['uncategorized'] || 0) + 1;
        else cats.forEach(c => counts[c] = (counts[c] || 0) + 1);
    });
    const catWrap = document.getElementById('skill-filters');
    let ch = `<select aria-label="Filter skills by category" class="dp-select" onchange="setSkillCategory(this.value)">`;
    ch += `<option value="all" ${skillCategoryFilter === 'all' ? 'selected' : ''}>All ${Object.keys(counts).length} Categories</option>`;
    Object.entries(counts).sort((a, b) => b[1] - a[1]).forEach(([cat, n]) => {
        ch += `<option value="${esc(cat)}" ${skillCategoryFilter === cat ? 'selected' : ''}>${esc(catLabel(cat))} (${n})</option>`;
    });
    ch += `</select>`;
    catWrap.innerHTML = ch;

    const vendorCounts = {};
    skills.forEach(sk => { const v = skillVendor(sk); if (v) vendorCounts[v] = (vendorCounts[v] || 0) + 1; });
    const vendorWrap = document.getElementById('skill-vendor-filter');
    let vh = `<select aria-label="Filter skills by vendor" class="dp-select" onchange="setSkillVendor(this.value)">`;
    vh += `<option value="all" ${skillVendorFilter === 'all' ? 'selected' : ''}>All ${Object.keys(vendorCounts).length} Vendors</option>`;
    Object.entries(vendorCounts).sort((a, b) => b[1] - a[1]).forEach(([v, n]) => {
        vh += `<option value="${esc(v)}" ${skillVendorFilter === v ? 'selected' : ''}>${esc(v)} (${n})</option>`;
    });
    vh += `</select>`;
    vendorWrap.innerHTML = vh;
}

function setSkillState(st) { skillStateFilter = st; skillPage = 1; renderSkillFilters(); renderSkillsTable(); }
function setSkillCategory(cat) { skillCategoryFilter = cat; skillPage = 1; renderSkillFilters(); renderSkillsTable(); }
function setSkillVendor(v) { skillVendorFilter = v; skillPage = 1; renderSkillFilters(); renderSkillsTable(); }

function getFilteredSkills() {
    let list = skills;
    if (skillStateFilter === 'enabled') list = list.filter(sk => isEnabled(config.skills?.[sk.name]));
    else if (skillStateFilter === 'disabled') list = list.filter(sk => !isEnabled(config.skills?.[sk.name]));
    if (skillCategoryFilter !== 'all') {
        list = list.filter(sk => {
            const cats = skillCategories(sk);
            return cats.includes(skillCategoryFilter) || (cats.length === 0 && skillCategoryFilter === 'uncategorized');
        });
    }
    if (skillVendorFilter !== 'all') {
        list = list.filter(sk => skillVendor(sk) === skillVendorFilter);
    }
    if (searchQuery) {
        list = list.filter(sk =>
            matchesSearch(
                searchQuery,
                sk.name,
                shortName(sk.name),
                displaySkillName(sk),
                skillVendor(sk),
                sk.description,
                ...skillCategories(sk),
                ...skillCategories(sk).map(catLabel)
            )
        );
    }
    return list;
}

function renderSkillsTable() {
    const filtered = getFilteredSkills();
    const empty = document.getElementById('skill-empty');
    const countEl = document.getElementById('skill-count');
    const head = document.getElementById('skill-list-head');
    const body = document.getElementById('skill-matrix-body');

    if (skills.length === 0) {
        empty.classList.remove('hidden'); empty.classList.add('flex');
        head.innerHTML = ''; body.innerHTML = ''; countEl.textContent = '';
        return;
    }
    empty.classList.add('hidden'); empty.classList.remove('flex');

    const visible = filtered.slice(0, skillPage * PAGE_SIZE);
    countEl.textContent = `Showing ${visible.length} of ${filtered.length}`;

    const allSelected = filtered.length > 0 && filtered.every(s => selectedSkills.has(s.name));
    head.innerHTML = `<div class="grid grid-cols-12 items-center gap-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <div class="col-span-6 flex items-center gap-3">
            <input type="checkbox" ${allSelected ? 'checked' : ''} aria-label="Select all visible skills" onchange="toggleSkillSelectAll(this.checked)">
            <span class="font-label text-label-sm uppercase">Skill &amp; Description</span>
        </div>
        <div class="col-span-5 font-label text-label-sm uppercase">Platforms (${knownTargets.map(t => PLATFORM_LABELS[t] || t).join(' · ')})</div>
        <div class="col-span-1 text-right font-label text-label-sm uppercase">Inspect</div>
    </div>`;

    if (filtered.length === 0) {
        body.innerHTML = '<div class="px-5 py-10 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No skills match your filters.</div>';
        updateSkillBulkBar();
        return;
    }

    body.innerHTML = visible.map(sk => {
        const entry = config.skills?.[sk.name];
        const active = resolveTargets(entry, knownTargets);
        const cats = skillCategories(sk);
        const catText = cats.length ? esc(catLabel(cats[0])) : '';
        const vendor = skillVendor(sk);
        const checked = selectedSkills.has(sk.name);

        const chips = knownTargets.map(t => {
            const on = active.includes(t);
            const broken = statusLinks.some(l => l.agent === sk.name && l.platform === t && l.broken);
            const cls = broken ? 'broken' : (on ? 'on' : '');
            const title = `${PLATFORM_NAMES[t] || t} (${broken ? 'Broken' : on ? 'On' : 'Off'})`;
            return `<button type="button" class="pchip ${cls}" title="${esc(title)}" aria-pressed="${on}" onclick="event.stopPropagation();toggleSkillPlatform('${esc(sk.name)}','${esc(t)}',${!on})">${esc(PLATFORM_LABELS[t] || t)}</button>`;
        }).join('');

        return `<div class="lib-row px-5 py-3.5 grid grid-cols-12 items-center gap-4 ${checked ? 'row-selected' : ''}" onclick="viewSkill('${esc(sk.name)}')">
            <div class="col-span-6 flex items-start gap-3 min-w-0">
                <input type="checkbox" class="mt-1" ${checked ? 'checked' : ''} aria-label="Select ${esc(sk.name)}" onclick="event.stopPropagation()" onchange="toggleSkillSelect('${esc(sk.name)}', this.checked)">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface truncate" title="${esc(sk.name)}">${esc(displaySkillName(sk))}</span>
                        ${vendor ? `<span class="px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(vendor)}</span>` : ''}
                        ${catText ? `<span class="px-2 py-0.5 rounded-sm bg-light-primary-container/10 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary font-label text-[11px]">${catText}</span>` : ''}
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">${esc(sk.description || sk.name)}</p>
                </div>
            </div>
            <div class="col-span-5 flex items-center gap-1.5 flex-wrap">${chips}</div>
            <div class="col-span-1 flex justify-end">
                <button type="button" aria-label="Open ${esc(sk.name)} details" class="w-8 h-8 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
                </button>
            </div>
        </div>`;
    }).join('');

    if (visible.length < filtered.length) {
        body.innerHTML += `<div class="px-5 py-4 text-center bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50"><button type="button" class="h-9 px-5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90" onclick="skillPage++;renderSkillsTable()">Load More (${filtered.length - visible.length} remaining)</button></div>`;
    }
    updateSkillBulkBar();
}

async function toggleSkillPlatform(name, platform, enable) {
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'skill', items: [{ name, platform, enable }] }) });
        if (res.config) { config.skills = res.config.skills || {}; }
        renderSkillFilters();
        renderSkillsTable();
        refreshStatus();
        showSnackbar(`${shortName(name)}: ${PLATFORM_NAMES[platform] || platform} ${enable ? 'enabled' : 'disabled'}`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

function toggleSkillSelect(name, checked) { if (checked) selectedSkills.add(name); else selectedSkills.delete(name); renderSkillsTable(); }
function toggleSkillSelectAll(checked) { const f = getFilteredSkills(); if (checked) f.forEach(s => selectedSkills.add(s.name)); else f.forEach(s => selectedSkills.delete(s.name)); renderSkillsTable(); }
function clearSkillSelection() { selectedSkills.clear(); renderSkillsTable(); }

function updateSkillBulkBar() {
    const bar = document.getElementById('skill-bulk-bar');
    if (!bar) return;
    if (selectedSkills.size === 0) { bar.classList.add('hidden'); bar.classList.remove('flex'); return; }
    bar.classList.remove('hidden'); bar.classList.add('flex');
    document.getElementById('skill-bulk-count').textContent = `${selectedSkills.size} selected`;
    document.getElementById('skill-bulk-enable').innerHTML = knownTargets.map(t =>
        `<button type="button" class="bulk-btn" title="${esc(PLATFORM_NAMES[t] || t)}" onclick="skillBulkToggle('${esc(t)}', true)">${esc(PLATFORM_LABELS[t] || t)}</button>`).join('');
}

async function skillBulkToggle(platform, enable) {
    const items = [...selectedSkills].map(name => ({ name, platform, enable }));
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'skill', items }) });
        if (res.config) { config.skills = res.config.skills || {}; }
        renderSkillFilters();
        renderSkillsTable();
        refreshStatus();
        showSnackbar(`${selectedSkills.size} skills: ${PLATFORM_NAMES[platform] || platform} ${enable ? 'enabled' : 'disabled'}`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

async function skillBulkEnableAll() {
    const items = [];
    for (const name of selectedSkills) for (const t of knownTargets) items.push({ name, platform: t, enable: true });
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'skill', items }) });
        if (res.config) { config.skills = res.config.skills || {}; }
        renderSkillFilters();
        renderSkillsTable();
        refreshStatus();
        showSnackbar(`${selectedSkills.size} skills: all platforms enabled`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

async function skillBulkDisableAll() {
    const items = [];
    for (const name of selectedSkills) for (const t of knownTargets) items.push({ name, platform: t, enable: false });
    try {
        const res = await api('/api/toggle', { method: 'POST', body: JSON.stringify({ type: 'skill', items }) });
        if (res.config) { config.skills = res.config.skills || {}; }
        renderSkillFilters();
        renderSkillsTable();
        refreshStatus();
        showSnackbar(`${selectedSkills.size} skills: all platforms disabled`);
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

// ═══════════════════════════════════
// DETAIL DRAWER (AGENTS & SKILLS)
// ═══════════════════════════════════
function openDrawer() {
    document.getElementById('drawer-overlay').classList.remove('hidden');
    document.getElementById('detail-drawer').classList.add('open');
}

function closeDrawer() {
    document.getElementById('drawer-overlay').classList.add('hidden');
    document.getElementById('detail-drawer').classList.remove('open');
    document.getElementById('drawer-banner').classList.add('hidden');
    document.getElementById('drawer-banner').classList.remove('flex');
    drawerMode = null;
    drawerAgent = null;
}

function markDrawerDirty(dirty) {
    const banner = document.getElementById('drawer-banner');
    if (dirty) { banner.classList.remove('hidden'); banner.classList.add('flex'); }
    else { banner.classList.add('hidden'); banner.classList.remove('flex'); }
}

function renderDrawerTargets(active) {
    const lbl = document.getElementById('drawer-targets-label');
    if (lbl) lbl.textContent = `Target Platforms (${active.length} active)`;
    const container = document.getElementById('drawer-targets');
    container.innerHTML = knownTargets.map(t => {
        const checked = active.includes(t);
        return `<label class="target-chip ${checked ? 'checked' : ''}" onclick="event.preventDefault(); const inp=this.querySelector('input'); inp.checked=!inp.checked; inp.dispatchEvent(new Event('change'));">
            <input type="checkbox" name="drawer-target" value="${esc(t)}" ${checked ? 'checked' : ''} onchange="drawerToggleTarget('${esc(t)}', this.checked); this.closest('label').classList.toggle('checked', this.checked);">
            ${esc(PLATFORM_NAMES[t] || t)}
        </label>`;
    }).join('');
}

async function drawerToggleTarget(platform, enable) {
    if (!drawerAgent) return;
    if (drawerItemType === 'skill') await toggleSkillPlatform(drawerAgent.name, platform, enable);
    else await togglePlatform(drawerAgent.name, platform, enable);

    const entry = drawerItemType === 'skill' ? config.skills?.[drawerAgent.name] : config.agents?.[drawerAgent.name];
    const active = resolveTargets(entry, knownTargets);
    const lbl = document.getElementById('drawer-targets-label');
    if (lbl) lbl.textContent = `Target Platforms (${active.length} active)`;

    if (drawerMode === 'view') {
        const metaEl = document.getElementById('drawer-meta');
        const rows = metaEl.querySelectorAll('.detail-row');
        rows.forEach(r => {
            if (r.querySelector('.detail-label')?.textContent === 'PLATFORMS') {
                r.querySelector('.detail-value').textContent = active.length ? active.map(t => PLATFORM_NAMES[t] || t).join(', ') : 'None';
            }
        });
    } else if (drawerMode === 'edit') {
        renderPreviewTabs(active);
    }
}

async function viewAgent(name) {
    try {
        const a = await api('/api/agents/' + name);
        drawerAgent = a;
        drawerMode = 'view';
        drawerItemType = 'agent';
        markDrawerDirty(false);

        const entry = config.agents?.[a.name];
        const active = resolveTargets(entry, knownTargets);
        document.getElementById('drawer-title').textContent = a.name;
        const cats = agentCategories(a);
        const catEl = document.getElementById('drawer-category');
        if (cats.length) { catEl.textContent = catLabel(cats[0]); catEl.classList.remove('hidden'); }
        else { catEl.classList.add('hidden'); }
        document.getElementById('drawer-vendor').classList.add('hidden');
        document.getElementById('drawer-path').textContent = `~/.dotagen/agents/${a.name}.md`;

        renderDrawerTargets(active);
        document.getElementById('drawer-view-mode').classList.remove('hidden');
        document.getElementById('drawer-edit-mode').classList.add('hidden');
        document.getElementById('drawer-edit-mode').classList.remove('flex');

        document.getElementById('drawer-meta').innerHTML = `
            ${a.description ? `<div class="detail-row"><span class="detail-label">Description</span><span class="detail-value">${esc(a.description)}</span></div>` : ''}
            <div class="detail-row"><span class="detail-label">Categories</span><span class="detail-value">${cats.map(c => esc(catLabel(c))).join(', ') || '—'}</span></div>
            <div class="detail-row"><span class="detail-label">PLATFORMS</span><span class="detail-value">${active.length ? active.map(t => esc(PLATFORM_NAMES[t] || t)).join(', ') : 'None'}</span></div>
        `;
        document.getElementById('drawer-content').textContent = a.content || '(empty)';

        document.getElementById('drawer-footer').innerHTML = `
            <button type="button" class="h-9 px-3.5 rounded-sm bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 flex items-center gap-1.5" onclick="deleteAgent('${esc(a.name)}')">
                <span class="material-symbols-outlined text-[16px]">delete</span> Delete
            </button>
            <div class="flex items-center gap-2">
                <button type="button" class="h-9 px-3.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:opacity-90 flex items-center gap-1.5" onclick="duplicateAgent('${esc(a.name)}')">
                    <span class="material-symbols-outlined text-[16px]">content_copy</span> Duplicate
                </button>
                <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="editAgent('${esc(a.name)}')">
                    <span class="material-symbols-outlined text-[16px]">edit</span> Edit
                </button>
            </div>
        `;
        openDrawer();
    } catch (e) { showSnackbar('Failed to load: ' + e.message, 4000); }
}

function showCreateAgent() {
    drawerMode = 'create';
    drawerItemType = 'agent';
    drawerAgent = null;
    markDrawerDirty(false);
    document.getElementById('drawer-title').textContent = 'New Agent';
    document.getElementById('drawer-category').classList.add('hidden');
    document.getElementById('drawer-vendor').classList.add('hidden');
    document.getElementById('drawer-path').textContent = '~/.dotagen/agents/';
    renderDrawerTargets([...knownTargets]);
    renderAgentEditForm({ name: '', description: '', categories: [], content: '', targets: [...knownTargets] });
    document.getElementById('drawer-footer').innerHTML = `
        <span></span>
        <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="submitCreateAgent()">
            <span class="material-symbols-outlined text-[16px]">add</span> Create Agent
        </button>
    `;
    openDrawer();
    setTimeout(() => { const inp = document.getElementById('form-name'); if (inp) inp.focus(); }, 250);
}

async function editAgent(name) {
    try {
        const a = await api('/api/agents/' + name);
        drawerAgent = a;
        drawerMode = 'edit';
        drawerItemType = 'agent';
        markDrawerDirty(false);
        const entry = config.agents?.[a.name];
        const active = resolveTargets(entry, knownTargets);

        document.getElementById('drawer-title').textContent = a.name;
        document.getElementById('drawer-path').textContent = `~/.dotagen/agents/${a.name}.md`;
        const cats = agentCategories(a);
        const catEl = document.getElementById('drawer-category');
        if (cats.length) { catEl.textContent = catLabel(cats[0]); catEl.classList.remove('hidden'); }
        else { catEl.classList.add('hidden'); }
        document.getElementById('drawer-vendor').classList.add('hidden');

        renderDrawerTargets(active);
        renderAgentEditForm({ name: a.name, description: a.description || '', categories: cats, content: a.content || '', targets: active, isEdit: true });
        document.getElementById('drawer-footer').innerHTML = `
            <button type="button" class="h-9 px-3.5 rounded-sm bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 flex items-center gap-1.5" onclick="deleteAgent('${esc(a.name)}')">
                <span class="material-symbols-outlined text-[16px]">delete</span> Delete
            </button>
            <div class="flex items-center gap-2">
                <button type="button" class="h-9 px-3.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high" onclick="viewAgent('${esc(a.name)}')">Cancel</button>
                <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="submitEditAgent('${esc(a.name)}')">
                    <span class="material-symbols-outlined text-[16px]" style="font-variation-settings: 'FILL' 1;">save</span> Save &amp; Sync
                </button>
            </div>
        `;
        openDrawer();
    } catch (e) { showSnackbar('Failed to load: ' + e.message, 4000); }
}

function renderAgentEditForm({ name, description, categories = [], content, targets, isEdit = false }) {
    document.getElementById('drawer-view-mode').classList.add('hidden');
    document.getElementById('drawer-edit-mode').classList.remove('hidden');
    document.getElementById('drawer-edit-mode').classList.add('flex');

    const container = document.getElementById('edit-form-container');
    container.innerHTML = `
        <div class="form-group"><label class="form-label" for="form-name">Name</label><input class="form-input" id="form-name" value="${esc(name)}" placeholder="my-agent" ${isEdit ? 'disabled' : ''}></div>
        <div class="form-group"><label class="form-label" for="form-desc">Description</label><input class="form-input" id="form-desc" value="${esc(description)}" placeholder="Short description…"></div>
        <div class="form-group"><label class="form-label">Categories</label><div class="cat-dropdown" id="agent-cat-dropdown"></div></div>
        <div class="form-group"><label class="form-label" for="form-content">Prompt (Markdown)</label><textarea class="form-textarea" id="form-content" placeholder="# Agent Name\n\nDescribe what this agent does…">${esc(content)}</textarea></div>
    `;
    renderCategoryDropdown('agent-cat-dropdown', allCategories(), categories, 'form-category');
    container.querySelectorAll('input, textarea').forEach(el => el.addEventListener('input', () => markDrawerDirty(true)));
    renderPreviewTabs(targets);
}

function renderPreviewTabs(targets) {
    const tabContainer = document.getElementById('preview-tabs');
    if (targets.length === 0) {
        tabContainer.innerHTML = '<span class="text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No targets</span>';
        document.getElementById('preview-output').textContent = 'Enable at least one platform to preview rendered output.';
        return;
    }
    tabContainer.innerHTML = targets.map((t, i) =>
        `<button type="button" class="preview-tab ${i === 0 ? 'active' : ''}" data-target="${esc(t)}" onclick="loadDrawerPreview('${esc(t)}'); document.querySelectorAll('.preview-tab').forEach(b => b.classList.remove('active')); this.classList.add('active');">${esc(PLATFORM_LABELS[t] || t)}</button>`
    ).join('');
    loadDrawerPreview(targets[0]);
}

async function loadDrawerPreview(target) {
    if (!drawerAgent && drawerMode !== 'create') return;
    const name = drawerAgent?.name;
    if (!name) {
        document.getElementById('preview-output').textContent = 'Save first to preview rendered platform output.';
        return;
    }
    document.getElementById('preview-output').textContent = 'Loading…';
    try {
        const url = drawerItemType === 'skill'
            ? '/api/preview/skill/' + name + '/' + target
            : '/api/preview/' + name + '/' + target;
        const res = await api(url);
        document.getElementById('preview-output').textContent = res.content || '(empty)';
    } catch (e) {
        document.getElementById('preview-output').textContent = 'Error: ' + e.message;
    }
}

function getFormData() {
    const name = document.getElementById('form-name').value.trim();
    const description = document.getElementById('form-desc').value.trim();
    const category = getCategoryDropdownValues().join(',');
    const content = document.getElementById('form-content').value;
    const checks = document.querySelectorAll('input[name="drawer-target"]:checked');
    const targets = Array.from(checks).map(c => c.value);
    return { name, description, category, content, targets };
}

async function submitCreateAgent() {
    const data = getFormData();
    if (!data.name) { showSnackbar('Name is required'); return; }
    if (data.targets.length === 0) { showSnackbar('Select at least one platform'); return; }
    try {
        await api('/api/agents', { method: 'POST', body: JSON.stringify(data) });
        closeDrawer();
        showSnackbar(`Agent "${data.name}" created`);
        loadAgents();
    } catch (e) { showSnackbar('Create failed: ' + e.message, 5000); }
}

async function submitEditAgent(name) {
    const data = getFormData();
    if (data.targets.length === 0) { showSnackbar('Select at least one platform'); return; }
    try {
        await api('/api/agents/' + name, { method: 'PUT', body: JSON.stringify({ content: data.content, description: data.description, category: data.category, targets: data.targets }) });
        closeDrawer();
        showSnackbar(`Agent "${name}" saved & synced`);
        loadAgents();
    } catch (e) { showSnackbar('Save failed: ' + e.message, 5000); }
}

async function deleteAgent(name) {
    const ok = await showConfirm(`Delete "${name}"?`, 'This removes the agent file and its config entry. This cannot be undone.');
    if (!ok) return;
    try {
        await api('/api/agents/' + name, { method: 'DELETE' });
        closeDrawer();
        showSnackbar(`Agent "${name}" deleted`);
        loadAgents();
    } catch (e) { showSnackbar('Delete failed: ' + e.message, 5000); }
}

async function duplicateAgent(name) {
    try {
        const a = await api('/api/agents/' + name);
        const entry = config.agents?.[name];
        const active = resolveTargets(entry, knownTargets);
        drawerMode = 'create';
        drawerItemType = 'agent';
        drawerAgent = null;
        markDrawerDirty(true);
        document.getElementById('drawer-title').textContent = 'Duplicate Agent';
        document.getElementById('drawer-path').textContent = '~/.dotagen/agents/';
        renderDrawerTargets(active);
        renderAgentEditForm({ name: name + '-copy', description: a.description || '', categories: agentCategories(a), content: a.content || '', targets: active });
        document.getElementById('drawer-footer').innerHTML = `
            <span></span>
            <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="submitCreateAgent()">
                <span class="material-symbols-outlined text-[16px]">add</span> Create Copy
            </button>
        `;
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

// ── Skill Drawer ──
async function viewSkill(name) {
    try {
        const sk = await api('/api/skills/' + name);
        drawerAgent = sk;
        drawerMode = 'view';
        drawerItemType = 'skill';
        markDrawerDirty(false);

        const entry = config.skills?.[sk.name];
        const active = resolveTargets(entry, knownTargets);
        document.getElementById('drawer-title').textContent = displaySkillName(sk);
        const cats = skillCategories(sk);
        const catEl = document.getElementById('drawer-category');
        if (cats.length) { catEl.textContent = catLabel(cats[0]); catEl.classList.remove('hidden'); }
        else { catEl.classList.add('hidden'); }
        const vendorEl = document.getElementById('drawer-vendor');
        const vendor = skillVendor(sk);
        if (vendor) { vendorEl.textContent = vendor; vendorEl.classList.remove('hidden'); }
        else { vendorEl.classList.add('hidden'); }
        document.getElementById('drawer-path').textContent = `~/.dotagen/skills/${sk.name}/SKILL.md`;

        renderDrawerTargets(active);
        document.getElementById('drawer-view-mode').classList.remove('hidden');
        document.getElementById('drawer-edit-mode').classList.add('hidden');
        document.getElementById('drawer-edit-mode').classList.remove('flex');

        const refList = (sk.references && sk.references.length) ? sk.references.map(r => esc(r.name)).join(', ') : 'None';
        document.getElementById('drawer-meta').innerHTML = `
            ${sk.description ? `<div class="detail-row"><span class="detail-label">Description</span><span class="detail-value">${esc(sk.description)}</span></div>` : ''}
            <div class="detail-row"><span class="detail-label">Category</span><span class="detail-value">${cats.map(c => esc(catLabel(c))).join(', ') || '—'}</span></div>
            <div class="detail-row"><span class="detail-label">PLATFORMS</span><span class="detail-value">${active.length ? active.map(t => esc(PLATFORM_NAMES[t] || t)).join(', ') : 'None'}</span></div>
            <div class="detail-row"><span class="detail-label">References</span><span class="detail-value">${refList}</span></div>
        `;
        document.getElementById('drawer-content').textContent = sk.content || '(empty)';

        document.getElementById('drawer-footer').innerHTML = `
            <button type="button" class="h-9 px-3.5 rounded-sm bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 flex items-center gap-1.5" onclick="deleteSkill('${esc(sk.name)}')">
                <span class="material-symbols-outlined text-[16px]">delete</span> Delete
            </button>
            <div class="flex items-center gap-2">
                <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="editSkill('${esc(sk.name)}')">
                    <span class="material-symbols-outlined text-[16px]">edit</span> Edit
                </button>
            </div>
        `;
        openDrawer();
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

function showCreateSkill() {
    drawerMode = 'create';
    drawerItemType = 'skill';
    drawerAgent = null;
    markDrawerDirty(false);
    document.getElementById('drawer-title').textContent = 'New Skill';
    document.getElementById('drawer-category').classList.add('hidden');
    document.getElementById('drawer-vendor').classList.add('hidden');
    document.getElementById('drawer-path').textContent = '~/.dotagen/skills/';
    renderDrawerTargets([...knownTargets]);
    renderSkillEditForm({ name: '', description: '', categories: [], content: '', targets: [...knownTargets] });
    document.getElementById('drawer-footer').innerHTML = `
        <span></span>
        <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="submitCreateSkill()">
            <span class="material-symbols-outlined text-[16px]">add</span> Create Skill
        </button>
    `;
    openDrawer();
    setTimeout(() => { const inp = document.getElementById('form-name'); if (inp) inp.focus(); }, 250);
}

async function editSkill(name) {
    try {
        const sk = await api('/api/skills/' + name);
        drawerAgent = sk;
        drawerMode = 'edit';
        drawerItemType = 'skill';
        markDrawerDirty(false);
        const entry = config.skills?.[sk.name];
        const active = resolveTargets(entry, knownTargets);

        document.getElementById('drawer-title').textContent = displaySkillName(sk);
        document.getElementById('drawer-path').textContent = `~/.dotagen/skills/${sk.name}/SKILL.md`;
        const cats = skillCategories(sk);
        const catEl = document.getElementById('drawer-category');
        if (cats.length) { catEl.textContent = catLabel(cats[0]); catEl.classList.remove('hidden'); }
        else { catEl.classList.add('hidden'); }
        const vendorEl = document.getElementById('drawer-vendor');
        const vendor = skillVendor(sk);
        if (vendor) { vendorEl.textContent = vendor; vendorEl.classList.remove('hidden'); }
        else { vendorEl.classList.add('hidden'); }

        renderDrawerTargets(active);
        renderSkillEditForm({ name: sk.name, description: sk.frontmatter?.description || '', categories: cats, content: sk.content || '', targets: active, isEdit: true });
        document.getElementById('drawer-footer').innerHTML = `
            <button type="button" class="h-9 px-3.5 rounded-sm bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 flex items-center gap-1.5" onclick="deleteSkill('${esc(sk.name)}')">
                <span class="material-symbols-outlined text-[16px]">delete</span> Delete
            </button>
            <div class="flex items-center gap-2">
                <button type="button" class="h-9 px-3.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high" onclick="viewSkill('${esc(sk.name)}')">Cancel</button>
                <button type="button" class="h-9 px-4 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 flex items-center gap-1.5" onclick="submitEditSkill('${esc(sk.name)}')">
                    <span class="material-symbols-outlined text-[16px]" style="font-variation-settings: 'FILL' 1;">save</span> Save &amp; Sync
                </button>
            </div>
        `;
        openDrawer();
    } catch (e) { showSnackbar('Failed: ' + e.message, 4000); }
}

function renderSkillEditForm({ name, description, categories = [], content, targets, isEdit = false }) {
    document.getElementById('drawer-view-mode').classList.add('hidden');
    document.getElementById('drawer-edit-mode').classList.remove('hidden');
    document.getElementById('drawer-edit-mode').classList.add('flex');
    const container = document.getElementById('edit-form-container');
    container.innerHTML = `
        <div class="form-group"><label class="form-label" for="form-name">Name</label><input class="form-input" id="form-name" value="${esc(name)}" placeholder="my-skill" ${isEdit ? 'disabled' : ''}></div>
        <div class="form-group"><label class="form-label" for="form-desc">Description</label><input class="form-input" id="form-desc" value="${esc(description)}" placeholder="When to trigger this skill…"></div>
        <div class="form-group"><label class="form-label">Categories</label><div class="cat-dropdown" id="agent-cat-dropdown"></div></div>
        <div class="form-group"><label class="form-label" for="form-content">SKILL.md Content</label><textarea class="form-textarea" id="form-content" placeholder="# Skill Name\n\n## When to Use\n\n…">${esc(content)}</textarea></div>
    `;
    renderCategoryDropdown('agent-cat-dropdown', allSkillCategories(), categories, 'form-category');
    container.querySelectorAll('input, textarea').forEach(el => el.addEventListener('input', () => markDrawerDirty(true)));
    renderPreviewTabs(targets);
}

function getSkillFormData() {
    const category = getCategoryDropdownValues().join(',');
    return {
        name: document.getElementById('form-name').value.trim(),
        description: document.getElementById('form-desc').value.trim(),
        category,
        content: document.getElementById('form-content').value,
        targets: Array.from(document.querySelectorAll('input[name="drawer-target"]:checked')).map(c => c.value),
    };
}

async function submitCreateSkill() {
    const data = getSkillFormData();
    if (!data.name) { showSnackbar('Name is required'); return; }
    try { await api('/api/skills', { method: 'POST', body: JSON.stringify(data) }); closeDrawer(); showSnackbar(`Skill "${data.name}" created`); loadSkills(); } catch (e) { showSnackbar('Create failed: ' + e.message, 5000); }
}

async function submitEditSkill(name) {
    const data = getSkillFormData();
    try { await api('/api/skills/' + name, { method: 'PUT', body: JSON.stringify({ content: data.content, description: data.description, category: data.category, targets: data.targets }) }); closeDrawer(); showSnackbar(`Skill "${name}" saved & synced`); loadSkills(); } catch (e) { showSnackbar('Save failed: ' + e.message, 5000); }
}

async function deleteSkill(name) {
    const ok = await showConfirm(`Delete "${name}"?`, 'This removes the skill directory and config entry. Cannot be undone.');
    if (!ok) return;
    try { await api('/api/skills/' + name, { method: 'DELETE' }); closeDrawer(); showSnackbar(`Skill "${name}" deleted`); loadSkills(); } catch (e) { showSnackbar('Delete failed: ' + e.message, 5000); }
}

// ═══════════════════════════════════
// STATUS VIEW
// ═══════════════════════════════════
async function loadStatus() {
    try {
        if (statusLinks.length === 0 && agents.length === 0) await loadAll();
        renderStatusFilters();
        renderStatusList();
    } catch (e) { showSnackbar('Failed to load status: ' + e.message, 4000); }
}

function renderStatusFilters() {
    const broken = statusLinks.filter(l => l.broken).length;
    const healthy = statusLinks.length - broken;
    document.getElementById('status-fix-label').textContent = broken > 0 ? `Fix Broken (${broken})` : 'Fix Broken';

    document.getElementById('status-filters').innerHTML = `
        <button type="button" class="filter-chip ${statusFilter === 'all' ? 'active' : ''}" onclick="setStatusFilter('all')">All (${statusLinks.length})</button>
        <button type="button" class="filter-chip ${statusFilter === 'healthy' ? 'active' : ''}" onclick="setStatusFilter('healthy')">
            <span class="w-2 h-2 rounded-full bg-light-success dark:bg-dark-success"></span>
            <span>Synced (${healthy})</span>
        </button>
        <button type="button" class="filter-chip ${statusFilter === 'broken' ? 'active' : ''}" onclick="setStatusFilter('broken')">
            <span class="w-2 h-2 rounded-full bg-light-error dark:bg-dark-error"></span>
            <span>Broken (${broken})</span>
        </button>
    `;

    const sel = document.getElementById('status-platform-filter');
    if (sel) {
        let ph = `<option value="all" ${statusPlatformFilter === 'all' ? 'selected' : ''}>All ${knownTargets.length} Platforms</option>`;
        knownTargets.forEach(t => {
            ph += `<option value="${esc(t)}" ${statusPlatformFilter === t ? 'selected' : ''}>${esc(PLATFORM_NAMES[t] || t)}</option>`;
        });
        sel.innerHTML = ph;
    }
}

function setStatusFilter(f) { statusFilter = f; renderStatusFilters(); renderStatusList(); }
function setStatusPlatform(p) { statusPlatformFilter = p; renderStatusList(); }

function renderStatusList() {
    const tbody = document.getElementById('status-tbody');
    const empty = document.getElementById('status-empty');
    const countEl = document.getElementById('status-count');

    let filtered = statusLinks;
    if (statusFilter === 'healthy') filtered = filtered.filter(l => !l.broken);
    else if (statusFilter === 'broken') filtered = filtered.filter(l => l.broken);
    if (statusPlatformFilter !== 'all') filtered = filtered.filter(l => l.platform === statusPlatformFilter);
    if (statusSearchQuery) {
        const q = statusSearchQuery.toLowerCase();
        filtered = filtered.filter(l => (l.agent || '').toLowerCase().includes(q) || (l.path || '').toLowerCase().includes(q));
    }

    countEl.textContent = `Showing ${filtered.length} of ${statusLinks.length} symlinks`;

    if (statusLinks.length === 0) {
        tbody.innerHTML = '';
        empty.classList.remove('hidden'); empty.classList.add('flex');
        return;
    }
    empty.classList.add('hidden'); empty.classList.remove('flex');

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-8 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No symlinks match your filters.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(l => {
        const pill = l.broken
            ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm">Broken</span>'
            : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm">Synced</span>';
        const actionBtn = l.broken
            ? `<button type="button" onclick="triggerCleanBroken()" class="px-2.5 py-1 rounded-sm bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container font-label text-label-sm hover:opacity-90">Fix Link</button>`
            : `<button type="button" onclick="quickPreview('${esc(l.agent)}','${esc(l.platform)}','${esc(l.type || 'agent')}')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:opacity-90">Preview</button>`;
        return `<tr class="hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors">
            <td class="px-4 py-3">${pill}</td>
            <td class="px-4 py-3 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">${esc(l.agent)}</td>
            <td class="px-4 py-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant capitalize">${esc(l.type || 'agent')}</td>
            <td class="px-4 py-3 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">${esc(PLATFORM_NAMES[l.platform] || l.platform)}</td>
            <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                    <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[320px]" title="${esc(l.path)}">${esc(l.path)}</span>
                    <button type="button" aria-label="Copy path" onclick="copyText('${esc(l.path)}')" class="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">content_copy</span>
                    </button>
                </div>
            </td>
            <td class="px-4 py-3 text-right">${actionBtn}</td>
        </tr>`;
    }).join('');
}

function quickPreview(agent, platform, type) {
    if (type === 'skill') viewSkill(agent);
    else viewAgent(agent);
    setTimeout(() => {
        if (drawerMode === 'view') {
            document.getElementById('drawer-view-mode').classList.add('hidden');
            document.getElementById('drawer-edit-mode').classList.remove('hidden');
            document.getElementById('drawer-edit-mode').classList.add('flex');
            renderPreviewTabs([platform]);
        }
    }, 300);
}

// ═══════════════════════════════════
// GLOBAL ACTIONS
// ═══════════════════════════════════
async function triggerSyncAll() {
    document.getElementById('footer-status').textContent = 'SYNCING…';
    try {
        await Promise.all([
            api('/api/sync', { method: 'POST' }),
            api('/api/sync-skills', { method: 'POST' }),
        ]);
        showSnackbar('All enabled agents & skills synced');
        await refreshStatus();
        document.getElementById('footer-status').textContent = 'READY';
    } catch (e) {
        showSnackbar('Sync failed: ' + e.message, 5000);
        document.getElementById('footer-status').textContent = 'ERROR';
    }
}

async function triggerClean() {
    const ok = await showConfirm('Remove ALL generated files?', 'All symlinks and generated output will be deleted. Source files are kept.');
    if (!ok) return;
    try {
        const res = await api('/api/clean', { method: 'POST' });
        if (res.config) { config.agents = res.config.agents || {}; config.skills = res.config.skills || {}; }
        showSnackbar(`Removed ${res.removed || 0} files`);
        await refreshStatus();
        if (currentView === 'agents') { renderAgentFilters(); renderAgentsTable(); }
        if (currentView === 'skills') { renderSkillFilters(); renderSkillsTable(); }
        if (currentView === 'overview') renderOverview();
    } catch (e) { showSnackbar('Clean failed: ' + e.message, 5000); }
}

async function triggerCleanBroken() {
    try {
        const res = await api('/api/clean-broken', { method: 'POST' });
        if (res.config) { config.agents = res.config.agents || {}; config.skills = res.config.skills || {}; }
        const parts = [];
        if (res.fixed) parts.push(`fixed ${res.fixed}`);
        if (res.removed) parts.push(`removed ${res.removed}`);
        showSnackbar(parts.length ? `Broken symlinks: ${parts.join(', ')}` : 'No broken symlinks found');
        await refreshStatus();
        if (currentView === 'agents') { renderAgentFilters(); renderAgentsTable(); }
        if (currentView === 'skills') { renderSkillFilters(); renderSkillsTable(); }
        if (currentView === 'overview') renderOverview();
    } catch (e) { showSnackbar('Failed: ' + e.message, 5000); }
}

async function triggerInit() {
    const ok = await showConfirm('Reinitialize ~/.dotagen?', 'This recreates all built-in agents and skills with fresh config. Your existing agents/skills and custom edits will be overwritten.');
    if (!ok) return;
    document.getElementById('footer-status').textContent = 'INITIALIZING…';
    try {
        const res = await api('/api/init', { method: 'POST' });
        showSnackbar(`Reinitialized: ${res.agents || 0} agents, ${res.skills || 0} skills`);
        await loadAll();
        document.getElementById('footer-status').textContent = 'READY';
        if (currentView === 'overview') renderOverview();
        if (currentView === 'agents') { renderAgentFilters(); renderAgentsTable(); }
        if (currentView === 'skills') { renderSkillFilters(); renderSkillsTable(); }
        if (currentView === 'status') { renderStatusFilters(); renderStatusList(); }
    } catch (e) {
        showSnackbar('Init failed: ' + e.message, 5000);
        document.getElementById('footer-status').textContent = 'ERROR';
    }
}

// ═══════════════════════════════════
// CONFIRM MODAL
// ═══════════════════════════════════
function showConfirm(title, body) {
    return new Promise(resolve => {
        const modal = document.getElementById('modal');
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-body').textContent = body;
        document.getElementById('modal-actions').innerHTML = `
            <button type="button" class="h-9 px-3.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high" id="confirm-no">Cancel</button>
            <button type="button" class="h-9 px-4 rounded-sm bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-lg hover:opacity-90" id="confirm-yes">Confirm</button>
        `;
        modal.classList.remove('hidden');
        const cleanup = (result) => { modal.classList.add('hidden'); resolve(result); };
        document.getElementById('confirm-no').onclick = () => cleanup(false);
        document.getElementById('confirm-yes').onclick = () => cleanup(true);
        modal.onclick = (e) => { if (e.target === modal) cleanup(false); };
    });
}

// ═══════════════════════════════════
// CATEGORY DROPDOWN COMPONENT
// ═══════════════════════════════════
let _catDropdownState = { selected: new Set(), allCats: [], containerId: '', inputName: '' };

function renderCategoryDropdown(containerId, allCats, selectedCats, inputName) {
    _catDropdownState = { selected: new Set(selectedCats), allCats: [...new Set([...allCats, ...selectedCats])].sort(), containerId, inputName };
    _rebuildDropdown();
}

function _rebuildDropdown() {
    const { selected, allCats, containerId } = _catDropdownState;
    const container = document.getElementById(containerId);
    if (!container) return;
    const tags = [...selected].map(c => `<span class="cat-tag">${esc(catLabel(c))}<span class="cat-tag-x" data-cat="${esc(c)}">&times;</span></span>`).join('');
    const placeholder = selected.size === 0 ? '<span class="cat-dropdown-placeholder">Select categories…</span>' : '';
    const items = allCats.map(c => { const sel = selected.has(c) ? 'selected' : ''; return `<div class="cat-dropdown-item ${sel}" data-cat="${esc(c)}"><span class="cat-check">${sel ? '✓' : ''}</span>${esc(catLabel(c))}</div>`; }).join('');
    container.innerHTML = `<div class="cat-dropdown-trigger" id="${containerId}-trigger">${tags}${placeholder}<span class="cat-dropdown-arrow">▾</span></div><div class="cat-dropdown-menu" id="${containerId}-menu">${items || '<div style="padding:6px 10px;font-size:12px;opacity:.6">No categories yet</div>'}<div class="cat-dropdown-add"><input id="${containerId}-new" placeholder="New category…" onclick="event.stopPropagation()"><button type="button" onclick="event.stopPropagation();_catDropdownAddNew('${containerId}')">Add</button></div></div>`;
    document.getElementById(`${containerId}-trigger`).onclick = (e) => {
        if (e.target.classList.contains('cat-tag-x')) { e.stopPropagation(); _catDropdownToggle(e.target.dataset.cat); return; }
        const menu = document.getElementById(`${containerId}-menu`);
        const trigger = document.getElementById(`${containerId}-trigger`);
        const isOpen = menu.classList.contains('open');
        menu.classList.toggle('open', !isOpen);
        trigger.classList.toggle('open', !isOpen);
    };
    container.querySelectorAll('.cat-dropdown-item').forEach(item => { item.onclick = (e) => { e.stopPropagation(); _catDropdownToggle(item.dataset.cat); }; });
    const newInput = document.getElementById(`${containerId}-new`);
    if (newInput) { newInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); _catDropdownAddNew(containerId); } }; }
}

function _catDropdownToggle(cat) { if (_catDropdownState.selected.has(cat)) _catDropdownState.selected.delete(cat); else _catDropdownState.selected.add(cat); _rebuildDropdown(); }
function _catDropdownAddNew(containerId) { const input = document.getElementById(`${containerId}-new`); if (!input) return; const val = input.value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''); if (!val) return; if (!_catDropdownState.allCats.includes(val)) { _catDropdownState.allCats.push(val); _catDropdownState.allCats.sort(); } _catDropdownState.selected.add(val); _rebuildDropdown(); }
function getCategoryDropdownValues() { return [..._catDropdownState.selected]; }

document.addEventListener('click', (e) => {
    const dropdown = e.target.closest('.cat-dropdown');
    document.querySelectorAll('.cat-dropdown-menu.open').forEach(menu => { if (!dropdown || !dropdown.contains(menu)) { menu.classList.remove('open'); menu.previousElementSibling?.classList.remove('open'); } });
});

// ═══════════════════════════════════
// SEARCH & SHORTCUTS
// ═══════════════════════════════════
const searchInput = document.getElementById('global-search');
let searchDebounce = null;
searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
        skillPage = 1;
        agentPage = 1;
        if (currentView === 'agents') renderAgentsTable();
        else if (currentView === 'skills') renderSkillsTable();
        else if (searchQuery) {
            const hasSkill = skills.some(sk => matchesSearch(searchQuery, sk.name, shortName(sk.name), displaySkillName(sk), skillVendor(sk), sk.description, ...skillCategories(sk), ...skillCategories(sk).map(catLabel)));
            const hasAgent = agents.some(a => matchesSearch(searchQuery, a.name, shortName(a.name), a.description, ...agentCategories(a), ...agentCategories(a).map(catLabel)));
            switchView(hasSkill || !hasAgent ? 'skills' : 'agents');
        }
    }, 180);
});

const statusSearchInput = document.getElementById('status-search');
if (statusSearchInput) {
    statusSearchInput.addEventListener('input', (e) => {
        statusSearchQuery = e.target.value.trim().toLowerCase();
        renderStatusList();
    });
}

document.addEventListener('keydown', (e) => {
    const active = document.activeElement;
    const typing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable);

    if (e.key === 'Escape') {
        if (!document.getElementById('modal').classList.contains('hidden')) { document.getElementById('modal').classList.add('hidden'); }
        else if (document.getElementById('detail-drawer').classList.contains('open')) { closeDrawer(); }
        return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); searchInput.focus(); return; }
    if (typing || e.metaKey || e.ctrlKey) return;

    if (e.key === '/') { e.preventDefault(); searchInput.focus(); return; }
    if (e.key === 'g') { e.preventDefault(); switchView('overview'); return; }
    if (e.key === 'a') { e.preventDefault(); switchView('agents'); return; }
    if (e.key === 's') { e.preventDefault(); switchView('skills'); return; }
    if (e.key === 'n') { e.preventDefault(); quickCreate(); return; }
});

// ═══════════════════════════════════
// INIT
// ═══════════════════════════════════
updateThemeIcon();
updateClock();
setInterval(updateClock, 1000);
loadAll().then(() => renderOverview());
