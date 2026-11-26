const $ = (id) => document.getElementById(id);

let activeDict = null;

function resolveLocale(pref) {
  if (pref === 'en' || pref === 'zh_CN') return pref;
  const ui = chrome.i18n?.getUILanguage?.() || navigator.language || 'en';
  return /^zh/i.test(ui) ? 'zh_CN' : 'en';
}

async function loadLocaleDict(pref) {
  const loc = resolveLocale(pref);
  try {
    const res = await fetch(chrome.runtime.getURL(`_locales/${loc}/messages.json`));
    if (res.ok) {
      activeDict = await res.json();
      return;
    }
  } catch (_) {}
  activeDict = null;
}

function msg(key, fallback = '') {
  if (activeDict && activeDict[key] && activeDict[key].message) {
    return activeDict[key].message;
  }
  return chrome.i18n.getMessage(key) || fallback;
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = msg(el.getAttribute('data-i18n'));
    if (val) el.textContent = val;
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const val = msg(el.getAttribute('data-i18n-ph'));
    if (val) el.placeholder = val;
  });
}

let toastTimer = null;
function showToast(text) {
  const el = $('toast');
  if (!el) return;
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.textContent = '';
  }, 1600);
}

function parseList(str) {
  return String(str || '')
    .split(/[,，\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function populate(s) {
  $('enabled').checked = s.enabled !== false;
  $('uiLanguage').value = s.uiLanguage || 'auto';
  $('badgeStyle').value = s.badgeStyle || 'pill';
  $('showBookmarks').checked = s.showBookmarks !== false;
  $('showLeaderboard').checked = s.showLeaderboard !== false;
  $('enableImageViewer').checked = s.enableImageViewer !== false;
  $('rateFilterEnabled').checked = Boolean(s.rateFilterEnabled);
  $('minViewsPerMinShort').value = s.minViewsPerMinShort ?? 10;
  $('minViewsPerMinLong').value = s.minViewsPerMinLong ?? 5;
  $('minTotalViews').value = s.minTotalViews ?? 500;
  $('contentFilterEnabled').checked = s.contentFilterEnabled !== false;
  $('contentFilterStrength').value = s.contentFilterStrength || 'standard';
  $('customBlockedKeywords').value = (s.customBlockedKeywords || []).join(', ');
  $('anchorHandles').value = (s.anchorHandles || []).join(', ');
}

function collect() {
  return {
    enabled: $('enabled').checked,
    uiLanguage: $('uiLanguage').value || 'auto',
    badgeStyle: $('badgeStyle').value,
    showBookmarks: $('showBookmarks').checked,
    showLeaderboard: $('showLeaderboard').checked,
    enableImageViewer: $('enableImageViewer').checked,
    rateFilterEnabled: $('rateFilterEnabled').checked,
    minViewsPerMinShort: Math.max(0, Number($('minViewsPerMinShort').value) || 0),
    minViewsPerMinLong: Math.max(0, Number($('minViewsPerMinLong').value) || 0),
    minTotalViews: Math.max(0, Number($('minTotalViews').value) || 0),
    contentFilterEnabled: $('contentFilterEnabled').checked,
    contentFilterStrength: $('contentFilterStrength').value,
    customBlockedKeywords: parseList($('customBlockedKeywords').value),
    anchorHandles: parseList($('anchorHandles').value).map((h) => h.replace(/^@/, ''))
  };
}

async function saveNow() {
  try {
    const next = collect();
    await loadLocaleDict(next.uiLanguage);
    applyI18n();
    const res = await chrome.runtime.sendMessage({
      type: 'XVM_SAVE_SETTINGS',
      settings: next
    });
    if (res && res.ok) showToast(msg('savedMsg', 'Saved'));
  } catch (_) {}
}

async function init() {
  let settings = { uiLanguage: 'auto' };
  try {
    const res = await chrome.runtime.sendMessage({ type: 'XVM_GET_SETTINGS' });
    if (res && res.settings) settings = res.settings;
  } catch (_) {}

  await loadLocaleDict(settings.uiLanguage || 'auto');
  applyI18n();
  populate(settings);

  const ids = [
    'enabled',
    'uiLanguage',
    'badgeStyle',
    'showBookmarks',
    'showLeaderboard',
    'enableImageViewer',
    'rateFilterEnabled',
    'minViewsPerMinShort',
    'minViewsPerMinLong',
    'minTotalViews',
    'contentFilterEnabled',
    'contentFilterStrength',
    'customBlockedKeywords',
    'anchorHandles'
  ];
  ids.forEach((id) => {
    $(id)?.addEventListener('change', saveNow);
  });

  $('resetBtn').addEventListener('click', async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'XVM_RESET_SETTINGS' });
      if (res && res.settings) {
        await loadLocaleDict(res.settings.uiLanguage || 'auto');
        applyI18n();
        populate(res.settings);
        showToast(msg('resetMsg', 'Defaults restored'));
      }
    } catch (_) {}
  });
}

init();
