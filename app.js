const REPO_OWNER = 'West-Development';
const REPO_NAME = 'DBS-Library';
const RAW_CATALOG_URL = 'https://raw.githubusercontent.com' + REPO_OWNER + '/' + REPO_NAME + '/main/catalog.json';
const STORAGE_KEY = 'dbs_library_gh_account';
const CATALOG_STORAGE_KEY = 'dbs_library_catalog';

let catalogItems = [];
let currentTab = 'browse';
let currentFilter = 'all';

const DANGEROUS_PATTERNS = [
  { regex: /discord(?:app)?\.com\/api\/webhooks\//i, reason: 'Hardcoded Discord Webhook URL detected' },
  { regex: /(grabify|iplogger|blasze|ps3cfw|2no\.co|yip\.su)/i, reason: 'IP logger / tracking domain detected' },
  { regex: /(child_process|execSync|execFile|spawnSync|\bexec\s*\(|\bspawn\s*\()/i, reason: 'System shell / process execution detected' },
  { regex: /(powershell|cmd\.exe|wscript\.exe|cscript\.exe|mshta)/i, reason: 'Windows command/script host execution detected' },
  { regex: /(\beval\s*\(|new\s+Function\s*\()/i, reason: 'Dynamic code evaluation (eval/Function) detected' },
  { regex: /(localStorage|leveldb|discord\\Local Storage|discordcanary|discordptb)/i, reason: 'Browser/Discord local storage access detected' },
  { regex: /https?:\/\/[^\s"'`]+\.(exe|bat|cmd|vbs|ps1|scr|msi|dll)\b/i, reason: 'Direct executable/script download link detected' }
];

function getSavedAccount() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (_) { return null; }
}

function setSavedAccount(acc) {
  if (!acc) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(acc));
  renderAccountHeader();
}

function renderAccountHeader() {
  const acc = getSavedAccount();
  const btn = document.getElementById('gh-link-btn');
  const authorInput = document.getElementById('sub-author');
  if (btn) {
    if (acc && acc.username) {
      btn.innerHTML = '<span class="gh-avatar-dot" style="background-image:url(\'' + (acc.avatarUrl || '') + '\')"></span><span>@' + escapeHtml(acc.username) + '</span>';
    } else {
      btn.innerHTML = '<span>Link GitHub Account</span>';
    }
  }
  if (authorInput && acc && acc.username && !authorInput.value.trim()) {
    authorInput.value = acc.username;
    updatePreviewAndAudit();
  }
}

window.openGh = function () {
  let modal = document.getElementById('gh-link-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'gh-link-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML =
      '<div class="modal-card">' +
        '<div class="modal-top">' +
          '<h3>Link GitHub Account</h3>' +
          '<button type="button" class="icon-close-btn" onclick="window.closeGh()">&times;</button>' +
        '</div>' +
        '<p class="modal-desc">Enter your GitHub username so your uploads are credited to you and tracked under <b>My Uploads</b>.</p>' +
        '<div class="form-group">' +
          '<label for="gh-modal-username">GitHub Username *</label>' +
          '<input id="gh-modal-username" type="text" placeholder="e.g. WestDevs" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="gh-modal-token">GitHub Personal Access Token (Optional — for 1-Click Direct Upload)</label>' +
          '<input id="gh-modal-token" type="password" placeholder="ghp_... (leave blank to submit via GitHub web)" />' +
        '</div>' +
        '<div id="gh-modal-status" class="alert-box error" style="display:none;"></div>' +
        '<div class="modal-actions" style="justify-content:space-between;">' +
          '<button type="button" id="gh-modal-unlink" class="danger-btn" onclick="window.unlinkGh()" style="display:none;">Unlink Account</button>' +
          '<div style="display:flex;gap:10px;margin-left:auto;">' +
            '<button type="button" class="secondary-btn" onclick="window.closeGh()">Cancel</button>' +
            '<button type="button" class="primary-submit-btn" style="width:auto;" onclick="window.saveGh()">Save Account</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    modal.addEventListener('click', function (e) { if (e.target === modal) window.closeGh(); });
    document.body.appendChild(modal);
  }
  const acc = getSavedAccount();
  document.getElementById('gh-modal-status').style.display = 'none';
  document.getElementById('gh-modal-username').value = (acc && acc.username) || '';
  document.getElementById('gh-modal-token').value = (acc && acc.token) || '';
  document.getElementById('gh-modal-unlink').style.display = (acc && acc.username) ? 'inline-block' : 'none';
  modal.style.display = 'flex';
};
window.closeGh = function () {
  const modal = document.getElementById('gh-link-modal');
  if (modal) modal.style.display = 'none';
};

window.unlinkGh = function () {
  setSavedAccount(null);
  window.closeGh();
  renderCatalog();
};

window.saveGh = async function () {
  const username = (document.getElementById('gh-modal-username')?.value || '').trim().replace(/^@/, '');
  const token = (document.getElementById('gh-modal-token')?.value || '').trim();
  const statusEl = document.getElementById('gh-modal-status');
  if (!username) {
    if (statusEl) { statusEl.textContent = 'Please enter your GitHub username.'; statusEl.style.display = 'block'; }
    return;
  }
  let avatarUrl = 'https://github.com' + encodeURIComponent(username) + '.png?size=64';
  try {
    const res = await fetch('https://github.com' + encodeURIComponent(username));
    if (res.ok) {
      const data = await res.json();
      if (data.avatar_url) avatarUrl = data.avatar_url;
    }
  } catch (_) {}
  setSavedAccount({ username: username, avatarUrl: avatarUrl, token: token });
  window.closeGh();
  renderCatalog();
};

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function slugify(text) {
  return String(text || '').toLowerCase().trim().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
}

function cleanEmptyKeys(obj) {
  if (Array.isArray(obj)) return obj.map(cleanEmptyKeys);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k !== '') out[k] = cleanEmptyKeys(v);
    }
    return out;
  }
  return obj;
}

function scanForMalware(jsonString) {
  return DANGEROUS_PATTERNS.filter(function (r) { return r.regex.test(jsonString); }).map(function (r) { return r.reason; });
}

function buildFinalBlueprint() {
  const title = (document.getElementById('sub-title')?.value || '').trim();
  const author = (document.getElementById('sub-author')?.value || '').trim();
  const description = (document.getElementById('sub-desc')?.value || '').trim();
  const typeRaw = (document.getElementById('sub-type')?.value || 'command').toLowerCase();
  const rawCode = (document.getElementById('sub-code')?.value || '').trim();

  const type = typeRaw === 'event' ? 'event' : typeRaw === 'plugin' ? 'plugin' : 'command';
  const category = type === 'event' ? 'events' : type === 'plugin' ? 'plugins' : 'commands';

  let actions = [];
  let parseError = '';
  if (rawCode) {
    try {
      const parsed = JSON.parse(rawCode);
      if (Array.isArray(parsed)) actions = cleanEmptyKeys(parsed);
      else if (parsed && Array.isArray(parsed.actions)) actions = cleanEmptyKeys(parsed.actions);
      else parseError = 'JSON must contain an "actions" array or be an array of actions.';
    } catch (e) {
      parseError = 'Invalid JSON: ' + e.message;
    }
  }

  const slug = slugify(title) || 'untitled';
  return {
    blueprint: { name: title, description: description, author: author, type: type, category: category, tag: 'Community', actions: actions },
    category: category,
    slug: slug,
    parseError: parseError
  };
}

window.formatCode = function () {
  const codeEl = document.getElementById('sub-code');
  if (!codeEl || !codeEl.value.trim()) return;
  try {
    const cleaned = cleanEmptyKeys(JSON.parse(codeEl.value));
    codeEl.value = JSON.stringify(cleaned, null, 2);
  } catch (_) {}
  updatePreviewAndAudit();
};

function updatePreviewAndAudit() {
  const built = buildFinalBlueprint();
  const pretty = JSON.stringify(built.blueprint, null, 2);
  const previewEl = document.getElementById('sub-preview');
  const auditEl = document.getElementById('sub-audit');
  const pathEl = document.getElementById('sub-target-path');
  const countEl = document.getElementById('sub-action-count');

  if (previewEl) previewEl.textContent = pretty;
  if (pathEl) pathEl.textContent = built.category + '/' + built.slug + '.json';
  if (countEl) countEl.textContent = String(built.blueprint.actions.length);
  if (!auditEl) return;

  if (!document.getElementById('sub-code')?.value.trim()) {
    auditEl.className = 'security-badge pending';
    auditEl.innerHTML = '<span class="sec-dot"></span><span>Waiting for valid blueprint code...</span>';
    return;
  }

  if (built.parseError) {
    auditEl.className = 'security-badge danger';
    auditEl.innerHTML = '<span class="sec-dot"></span><span>JSON Error: ' + escapeHtml(built.parseError) + '</span>';
    return;
  }

  const flags = scanForMalware(pretty);
  if (flags.length > 0) {
    auditEl.className = 'security-badge danger';
    auditEl.innerHTML = '<span class="sec-dot"></span><span>Blocked — ' + escapeHtml(flags.join(' | ')) + '</span>';
  } else {
    auditEl.className = 'security-badge clean';
    auditEl.innerHTML = '<span class="sec-dot"></span><span>Security Check Passed — ' + built.blueprint.actions.length + ' valid action(s) ready</span>';
  }
}

const WORKER_URL = 'https:' + String.fromCharCode(47) + String.fromCharCode(47) + 'dbs-library-upload.sheldrakebrady.workers.dev';

window.submitBlueprint = async function () {
  const built = buildFinalBlueprint();
  const bp = built.blueprint;
  const statusEl = document.getElementById('sub-status');
  function showMsg(msg, isErr) {
    if (!statusEl) return alert(msg);
    statusEl.style.display = 'block';
    statusEl.className = 'alert-box ' + (isErr ? 'error' : 'success');
    statusEl.innerHTML = msg;
  }

  if (!bp.name || built.slug === 'untitled') return showMsg('Please enter a valid Blueprint Title before submitting.', true);
  if (!bp.author) return showMsg('Please enter your Creator / Author Name (or link your GitHub account).', true);
  if (!bp.description) return showMsg('Please enter a short Description.', true);
  if (built.parseError) return showMsg(built.parseError, true);
  if (!bp.actions.length) return showMsg('Please paste your exported Studio JSON or actions array before submitting.', true);

  const pretty = JSON.stringify(bp, null, 2);
  const flags = scanForMalware(pretty);
  if (flags.length > 0) return showMsg('Submission blocked by security scanner: ' + flags.join(', '), true);

  showMsg('Creating ' + built.category + '/' + built.slug + '.json directly in DBS-Library...', false);
  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: built.category,
        slug: built.slug,
        content: pretty,
        author: bp.author,
        name: bp.name
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Upload failed');
    const htmlUrl = (data.content && data.content.html_url) || '#';
    showMsg('Published! Created <a href="' + htmlUrl + '" target="_blank" style="color:#4ade80;text-decoration:underline;">' + built.category + '/' + built.slug + '.json</a> in DBS-Library.', false);
    catalogItems.push(Object.assign({}, bp, { slug: built.slug }));
    try { localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalogItems)); } catch (_) {}
    window.switchTab('browse');
  } catch (err) {
    showMsg('Upload error: ' + err.message, true);
  }
};


window.switchTab = function (tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-tab').forEach(function (btn) {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
  });
  const browseView = document.getElementById('view-browse');
  const submitView = document.getElementById('view-submit');
  const mineBanner = document.getElementById('mine-banner');
  if (browseView) browseView.classList.toggle('active', tab !== 'submit');
  if (submitView) submitView.classList.toggle('active', tab === 'submit');
  if (mineBanner) mineBanner.style.display = tab === 'mine' ? 'flex' : 'none';
  if (tab !== 'submit') renderCatalog();
};

window.setFilter = function (filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-pill').forEach(function (btn) {
    btn.classList.toggle('active', btn.getAttribute('data-filter') === filter);
  });
  renderCatalog();
};

window.importBlueprintToDBS = function (idx) {
  if (!catalogItems[idx]) return;
  const data = JSON.stringify(catalogItems[idx], null, 2);
  const b64 = btoa(unescape(encodeURIComponent(data)));
  location.href = 'dbs://import?data=' + encodeURIComponent(b64);
};

window.deleteBlueprint = async function (idx) {
  const item = catalogItems[idx];
  if (!item) return;
  const acc = getSavedAccount();
  if (!acc || !acc.username || (item.author || '').toLowerCase() !== acc.username.toLowerCase()) return;
  if (!confirm('Delete "' + escapeHtml(item.name) + '"? This removes it from your uploads.')) return;
  try {
    await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        category: item.category,
        slug: item.slug,
        author: item.author
      })
    });
  } catch (_) {}
  catalogItems.splice(idx, 1);
  try { localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalogItems)); } catch (_) {}
  renderCatalog();
};

function renderCatalog() {
  const grid = document.getElementById('library-grid');
  const countEl = document.getElementById('library-count');
  const search = (document.getElementById('library-search')?.value || '').toLowerCase().trim();
  if (!grid) return;

  const acc = getSavedAccount();
  const filtered = catalogItems.filter(function (item) {
    const cat = (item.category || item.type || '').toLowerCase();
    if (currentTab === 'mine') {
      if (!acc || !acc.username || (item.author || '').toLowerCase() !== acc.username.toLowerCase()) return false;
    } else if (currentFilter !== 'all' && !cat.startsWith(currentFilter.replace(/s$/, ''))) {
      return false;
    }
    if (search && !(item.name + ' ' + item.description + ' ' + (item.author || '')).toLowerCase().includes(search)) return false;
    return true;
  });

  if (countEl) countEl.textContent = filtered.length + ' Blueprint' + (filtered.length === 1 ? '' : 's');

  if (currentTab === 'mine' && (!acc || !acc.username)) {
    grid.innerHTML = '<div class="empty-state">Link your GitHub account in the top-right corner to view your uploaded commands, events, and plugins.</div>';
    return;
  }

  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-state">No blueprints found matching your filter.</div>';
    return;
  }

  grid.innerHTML = filtered.map(function (item) {
    const origIdx = catalogItems.indexOf(item);
    const kind = (item.type || 'command').toUpperCase();
    const steps = Array.isArray(item.actions) ? item.actions.length : 0;
    return '<div class="bp-card">' +
      '<div class="bp-card-top">' +
        '<div>' +
          '<div class="bp-title">' + escapeHtml(item.name) + '</div>' +
          '<div class="bp-author">by ' + escapeHtml(item.author || 'Community') + ' • ' + steps + ' action' + (steps === 1 ? '' : 's') + '</div>' +
        '</div>' +
        '<span class="type-badge">' + escapeHtml(kind) + '</span>' +
      '</div>' +
      '<div class="bp-desc">' + escapeHtml(item.description || 'No description provided.') + '</div>' +
        '<div class="bp-actions">' +
          '<button type="button" class="primary-submit-btn" style="padding:8px 12px;font-size:12px;" onclick="window.importBlueprintToDBS(' + origIdx + ')">Import to DBS App</button>' +
          (acc && acc.username && (item.author || '').toLowerCase() === acc.username.toLowerCase() ? '<button type="button" class="danger-btn" style="padding:8px 12px;font-size:12px;" onclick="window.deleteBlueprint(' + origIdx + ')">Delete</button>' : '') +
        '</div>' +
    '</div>';
  }).join('');
}

async function initLibrarySite() {
  renderAccountHeader();
  ['sub-title', 'sub-author', 'sub-desc', 'sub-type', 'sub-code'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updatePreviewAndAudit);
  });
  const searchEl = document.getElementById('library-search');
  if (searchEl) searchEl.addEventListener('input', renderCatalog);
  updatePreviewAndAudit();

  try {
    let res = await fetch('./catalog.json?t=' + Date.now());
    if (!res.ok) res = await fetch(RAW_CATALOG_URL + '?t=' + Date.now());
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) catalogItems = data;
    }
  } catch (_) {}
  try {
    const stored = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const existing = catalogItems.map(function (i) { return i.category + '/' + i.slug; });
        parsed.forEach(function (i) { if (!existing.includes(i.category + '/' + i.slug)) catalogItems.push(i); });
      }
    }
  } catch (_) {}
  renderCatalog();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLibrarySite);
else initLibrarySite();
