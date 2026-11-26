/**
 * Viral Radar for X — Isolated World Bridge (`bridge.js`)
 * Relays settings and UI locale between Chrome storage and the MAIN world renderer.
 */
(function () {
  'use strict';

  const uiLang = (chrome.i18n && typeof chrome.i18n.getUILanguage === 'function')
    ? chrome.i18n.getUILanguage()
    : navigator.language || 'en';

  function broadcastToMainWorld(type, payload) {
    window.postMessage(
      {
        source: 'XVM_BRIDGE',
        type,
        payload,
        uiLang
      },
      '*'
    );
  }

  async function pushInitialSettings() {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'XVM_GET_SETTINGS' });
      if (res && res.settings) {
        broadcastToMainWorld('XVM_SETTINGS_SYNC', res.settings);
      }
    } catch (_) {
      // Ignore context invalidated errors during extension reload
    }
  }

  pushInitialSettings();

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.xvm_settings && changes.xvm_settings.newValue) {
      broadcastToMainWorld('XVM_SETTINGS_SYNC', changes.xvm_settings.newValue);
    }
  });

  window.addEventListener('message', async (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'XVM_MAIN') {
      return;
    }

    const { type, payload } = event.data;

    if (type === 'XVM_REQUEST_SETTINGS') {
      await pushInitialSettings();
    } else if (type === 'XVM_UPDATE_SETTINGS' && payload) {
      try {
        const res = await chrome.runtime.sendMessage({ type: 'XVM_SAVE_SETTINGS', settings: payload });
        if (res && res.settings) {
          broadcastToMainWorld('XVM_SETTINGS_SYNC', res.settings);
        }
      } catch (_) {}
    }
  });
})();
