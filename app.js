const REPO_OWNER = 'West-Development';
const REPO_NAME = 'DBS-Library';
const RAW_CATALOG_URL = `https://githubusercontent.com{REPO_OWNER}/${REPO_NAME}/main/catalog.json`;
const STORAGE_KEY = 'dbs_library_gh_account';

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
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch (_) {
    return null;
  }
}

function setSavedAccount(acc) {
  if (!acc) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(acc));
  renderAccountHeader();
}

function renderAccountHeader() {
  const acc = getSavedAccount();
  const btn = document.getElementById('gh-link-btn');
  const authorInput = document.getElementById('bp-author');
  if (btn) {
    if (acc && acc.username) {
      btn.innerHTML = `<img src="${acc.avatarUrl || ''}" alt="" style="width:20px;height:20px;border-radius:50%;object-fit:cover;display:${acc.avatarUrl ? 'inline-block' : 'none'};" /><span>@${escapeHtml(acc.username)}</span>`;
    } else {
      btn.innerHTML = `<span>Link GitHub Account</span>`;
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
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;';
    modal.innerHTML = `
      <div style="background:#18181f;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:24px;width:100%;max-width:440px;color:#f4f4f6;box-shadow:0 24px 60px rgba(0,0,0,0.65);display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <h3 style="margin:0;font-size:17px;font-weight:700;">Link GitHub Account</h3>
          <button type="button" onclick="window.closeGh()" style="background:transparent;border:none;color:#a1a1aa;font-size:20px;cursor:pointer;">&times;</button>
        </div>
        <p style="margin:0;font-size:12.5px;color:#a1a1aa;line-height:1.5;">Link your GitHub username to track your past submissions in <b>My Uploads</b> and auto-fill your creator name.</p>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <label style="font-size:12px;font-weight:600;color:#d4d4d8;">GitHub Username *</label>
          <input id="gh-modal-username" type="text" placeholder="e.g. WestDevs" style="background:#23232c;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:10px 12px;color:#fff;font-size:13px;outline:none;" />
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <label style="font-size:12px;font-weight:600;color:#d4d4d8;">Personal Access Token (Optional — for 1-click direct upload)</label>
          <input id="gh-modal-token" type="password" placeholder="ghp_... (leave blank to submit via GitHub web)" style="background:#23232c;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:10px 12px;color:#fff;font-size:13px;outline:none;" />
        </div>
        <div id="gh-modal-status" style="font-size:12px;color:#f87171;display:none;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:4px;">
          <button type="button" id="gh-modal-unlink" onclick="window.unlinkGh()" style="background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.35);color:#f87171;padding:9px 14px;border-radius:8px;font-weight:600;cursor:pointer;display:none;">Unlink</button>
          <div style="display:flex;gap:8px;margin-left:auto;">
            <button type="button" onclick="window.closeGh()" style="background:#24242d;border:1px solid rgba(255,255,255,0.08);color:#e4e4e7;padding:9px 14px;border-radius:8px;font-weight:600;cursor:pointer;">Cancel</button>
            <button type="button" onclick="window.saveGh()" style="background:#16a34a;border:none;color:#fff;padding:9px 16px;border-radius:8px;font-weight:700;cursor:pointer;">Save Account</button>
          </div>
        </div>
      </div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) window.closeGh(); });
    document.body.appendChild(modal);
  }
  const acc = getSavedAccount();
  document.getElementById('gh-modal-status').style.display = 'none';
  document.getElementById('gh-modal-username').value = acc?.username || '';
  document.getElementById('gh-modal-token').value = acc?.token || '';
  document.getElementById('gh-modal-unlink').style.display = acc?.username ? 'inline-block' : 'none';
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
  let avatarUrl = `https://github.com{encodeURIComponent(username)}.png?size=64`;
  try {
    const res = await fetch(`https://github.com{encodeURIComponent(username)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.avatar_url) avatarUrl = data.avatar_url;
    }
  } catch (_) {}
  setSavedAccount({ username, avatarUrl, token });
  window.closeGh();
  renderCatalog();
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  return DANGEROUS_PATTERNS.filter((r) => r.regex.test(jsonString)).map((r) => r.reason);
}

function buildFinalBlueprint() {
  const title = (document.getElementById('bp-title')?.value || '').trim();
  const author = (document.getElementById('bp-author')?.value || '').trim();
  const description = (document.getElementById('bp-desc')?.value || '').trim();
  const typeRaw = (document.getElementById('bp-type')?.value || 'command').toLowerCase();
  const rawCode = (document.getElementById('bp-code')?.value || '').trim();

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

  return {
    blueprint: { name: title, description, author, type, category, tag: 'Community', actions },
    category,
    slug: slugify(title),
    parseError
  };
}

function updatePreviewAndAudit() {
  const { blueprint, parseError } = buildFinalBlueprint();
  const pretty = JSON.stringify(blueprint, null, 2);
  const previewEl = document.getElementById('bp-preview');
  const auditEl = document.getElementById('bp-audit');
  if (previewEl) previewEl.textContent = pretty;
  if (!auditEl) return;

  if (parseError) {
    auditEl.style.cssText = 'padding:10px 12px;border-radius:8px;font-size:12px;font-weight:600;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.35);color:#f87171;';
    auditEl.textContent = 'JSON Error: ' + parseError;
    return;
  }

  const flags = scanForMalware(pretty);
  if (flags.length > 0) {
    auditEl.style.cssText = 'padding:10px 12px;border-radius:8px;font-size:12px;font-weight:600;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.35);color:#f87171;';
    auditEl.textContent = 'Blocked — Security Flag: ' + flags.join(' | ');
  } else {
    auditEl.style.cssText = 'padding:10px 12px;border-radius:8px;font-size:12px;font-weight:600;background:rgba(34,197,94,0.14);border:1px solid rgba(34,197,94,0.35);color:#4ade80;';
    auditEl.textContent = `Security Check Passed — ${blueprint.actions.length} valid action(s) ready`;
  }
}
window.submitBlueprint = async function () {
  const { blueprint, category, slug, parseError } = buildFinalBlueprint();
  const statusEl = document.getElementById('bp-submit-status');
  const showMsg = (msg, isErr = true) => {
    if (!statusEl) return alert(msg);
    statusEl.style.display = 'block';
    statusEl.style.color = isErr ? '#f87171' : '#4ade80';
    statusEl.innerHTML = msg;
  };

  if (!blueprint.name || !slug) return showMsg('Please enter a valid Blueprint Title before submitting.');
  if (!blueprint.author) return showMsg('Please enter your Creator / Author Name (or link your GitHub account).');
  if (!blueprint.description) return showMsg('Please enter a short Description.');
  if (parseError) return showMsg(parseError);
  if (!blueprint.actions.length) return showMsg('Please paste your exported Studio JSON or actions array before submitting.');

  const pretty = JSON.stringify(blueprint, null, 2);
  const flags = scanForMalware(pretty);
  if (flags.length > 0) return showMsg('Submission blocked by security scanner: ' + flags.join(', '));

  const acc = getSavedAccount();
  if (acc && acc.token) {
    showMsg('Uploading directly to GitHub...', false);
    try {
      const apiUrl = `https://github.com{REPO_OWNER}/${REPO_NAME}/contents/${category}/${slug}.json`;
      let sha;
      const checkRes = await fetch(apiUrl, { headers: { Authorization: `Bearer ${acc.token}` } });
      if (checkRes.ok) sha = (await checkRes.json()).sha;
      const res = await fetch(apiUrl, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${acc.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Add ${blueprint.type}: ${blueprint.name} by ${blueprint.author}`,
          content: btoa(unescape(encodeURIComponent(pretty))),
          ...(sha ? { sha } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'GitHub upload failed');
      showMsg(`Uploaded! View file on <a href="${data.content?.html_url || '#'}" target="_blank" style="color:#4ade80;text-decoration:underline;">GitHub</a>.`, false);
      return;
    } catch (err) {
      return showMsg('Direct API upload error: ' + err.message);
    }
  }

  const ghNewUrl = `https://github.com{REPO_OWNER}/${REPO_NAME}/new/main/${category}?filename=${encodeURIComponent(slug + '.json')}&value=${encodeURIComponent(pretty)}`;
  window.open(ghNewUrl, '_blank', 'noopener');
  showMsg('Opened pre-filled submission on GitHub! Click "Commit changes" / "Propose new file" on GitHub to finish.', false);
};

window.switchTab = function (tab) {
  currentTab = tab;
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.getAttribute('data-tab') === tab));
  const browseView = document.getElementById('view-browse');
  const submitView = document.getElementById('view-submit');
  if (browseView) browseView.style.display = tab === 'submit' ? 'none' : 'block';
  if (submitView) submitView.style.display = tab === 'submit' ? 'block' : 'none';
  if (tab !== 'submit') renderCatalog();
};

window.setFilter = function (filter) {
  currentFilter = filter;
  document.querySelectorAll('[data-filter]').forEach((btn) => btn.classList.toggle('active', btn.getAttribute('data-filter') === filter));
  renderCatalog();
};

window.copyBlueprintJson = function (idx) {
  if (catalogItems[idx]) navigator.clipboard.writeText(JSON.stringify(catalogItems[idx], null, 2));
};

function renderCatalog() {
  const grid = document.getElementById('library-grid');
  const countEl = document.getElementById('library-count');
  const search = (document.getElementById('library-search')?.value || '').toLowerCase().trim();
  if (!grid) return;

  const acc = getSavedAccount();
  const filtered = catalogItems.filter((item) => {
    const cat = (item.category || item.type || '').toLowerCase();
    if (currentTab === 'mine') {
      if (!acc?.username || (item.author || '').toLowerCase() !== acc.username.toLowerCase()) return false;
    } else if (currentFilter !== 'all' && !cat.startsWith(currentFilter.replace(/s$/, ''))) {
      return false;
    }
    if (search && !`${item.name} ${item.description} ${item.author || ''}`.toLowerCase().includes(search)) return false;
    return true;
  });

  if (countEl) countEl.textContent = `${filtered.length} Blueprint${filtered.length === 1 ? '' : 's'}`;

  if (currentTab === 'mine' && !acc?.username) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px 20px;background:#1a1a20;border:1px dashed rgba(255,255,255,0.12);border-radius:12px;color:#a1a1aa;">Link your GitHub account in the top-right corner to view your uploaded commands, events, and plugins.</div>`;
    return;
  }

  if (!filtered.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px 20px;background:#1a1a20;border:1px dashed rgba(255,255,255,0.12);border-radius:12px;color:#a1a1aa;">No blueprints found matching your filter.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((item) => {
    const origIdx = catalogItems.indexOf(item);
    const kind = (item.type || 'command').toUpperCase();
    const steps = Array.isArray(item.actions) ? item.actions.length : 0;
    return `
      <div class="lib-card" style="background:#1a1a20;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:15px;font-weight:700;color:#f4f4f6;">${escapeHtml(item.name)}</div>
            <div style="font-size:11.5px;color:#71717a;margin-top:2px;">by ${escapeHtml(item.author || 'Community')} • ${steps} action${steps === 1 ? '' : 's'}</div>
          </div>
          <span style="font-size:10px;font-weight:800;letter-spacing:0.06em;padding:3px 9px;border-radius:999px;background:rgba(34,197,94,0.14);border:1px solid rgba(34,197,94,0.32);color:#4ade80;">${escapeHtml(kind)}</span>
        </div>
        <div style="font-size:12.5px;color:#a1a1aa;line-height:1.5;">${escapeHtml(item.description || 'No description provided.')}</div>
        <div style="display:flex;gap:8px;margin-top:auto;padding-top:6px;">
          <button type="button" onclick="window.copyBlueprintJson(${origIdx})" style="flex:1;background:#16a34a;border:none;color:#fff;padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">Copy JSON</button>
        </div>
      </div>`;
  }).join('');
}

async function initLibrarySite() {
  renderAccountHeader();
  ['bp-title', 'bp-author', 'bp-desc', 'bp-type', 'bp-code'].forEach((id) => {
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
  renderCatalog();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLibrarySite);
else initLibrarySite();

