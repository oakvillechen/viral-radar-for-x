/**
 * Viral Radar for X — Background Service Worker
 * Persists user settings locally via chrome.storage.local (no external requests).
 */

const DEFAULT_SETTINGS = {
  enabled: true,
  uiLanguage: 'auto', // 'auto' | 'en' | 'zh_CN'
  badgeStyle: 'pill',
  showBookmarks: true,
  showLeaderboard: true,
  enableImageViewer: true,
  rateFilterEnabled: false,
  minViewsPerMinShort: 10,
  minViewsPerMinLong: 5,
  minTotalViews: 500,
  rateFilterScopes: {
    home: true,
    lists: true,
    profile: false,
    detail: false
  },
  contentFilterEnabled: true,
  contentFilterStrength: 'standard',
  customBlockedKeywords: [],
  customBlockedHandles: [],
  whitelistedHandles: [],
  anchorHandles: []
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const current = await chrome.storage.local.get('xvm_settings');
    const merged = { ...DEFAULT_SETTINGS, ...(current.xvm_settings || {}) };
    await chrome.storage.local.set({ xvm_settings: merged });
  } catch (err) {
    console.error('[Viral Radar] onInstalled error:', err);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'XVM_GET_SETTINGS') {
    (async () => {
      try {
        const res = await chrome.storage.local.get('xvm_settings');
        sendResponse({ settings: { ...DEFAULT_SETTINGS, ...(res.xvm_settings || {}) } });
      } catch (err) {
        sendResponse({ settings: DEFAULT_SETTINGS, error: String(err) });
      }
    })();
    return true;
  }

  if (message.type === 'XVM_SAVE_SETTINGS') {
    (async () => {
      try {
        const res = await chrome.storage.local.get('xvm_settings');
        const next = {
          ...DEFAULT_SETTINGS,
          ...(res.xvm_settings || {}),
          ...(message.settings || {})
        };
        await chrome.storage.local.set({ xvm_settings: next });
        sendResponse({ ok: true, settings: next });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message.type === 'XVM_RESET_SETTINGS') {
    (async () => {
      try {
        await chrome.storage.local.set({ xvm_settings: DEFAULT_SETTINGS });
        sendResponse({ ok: true, settings: DEFAULT_SETTINGS });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  return false;
});
