/**
 * X Viral Monitor Clone — Local Reply Content Filter Engine
 * Evaluates reply tweets against built-in and user custom rules.
 */
(function () {
  "use strict";

  const STRENGTH_MAP = {
    relaxed: ["block"],
    standard: ["block", "high"],
    strict: ["block", "high", "medium", "low"]
  };

  class ContentFilterEngine {
    constructor() {
      this.rules = (window.XVM_DEFAULT_FILTER_RULES && window.XVM_DEFAULT_FILTER_RULES.rules) || [];
    }

    /**
     * Evaluate whether a reply tweet should be hidden.
     * @param {Object} tweet - Parsed tweet metadata ({ id, handle, text })
     * @param {Object} settings - Current extension settings
     * @returns {{ filtered: boolean, reason: string|null, ruleId: string|null }}
     */
    evaluate(tweet, settings) {
      if (!settings || !settings.contentFilterEnabled) {
        return { filtered: false, reason: null, ruleId: null };
      }

      const handle = (tweet.handle || "").replace(/^@/, "").toLowerCase();
      const text = (tweet.text || "").trim();

      // 1. Whitelist check
      if (Array.isArray(settings.whitelistedHandles)) {
        const isWhitelisted = settings.whitelistedHandles.some(
          (h) => h.replace(/^@/, "").toLowerCase() === handle
        );
        if (isWhitelisted) {
          return { filtered: false, reason: null, ruleId: null };
        }
      }

      // 2. Custom blocked handles
      if (Array.isArray(settings.customBlockedHandles) && handle) {
        const blockedHandle = settings.customBlockedHandles.some(
          (h) => h.replace(/^@/, "").toLowerCase() === handle
        );
        if (blockedHandle) {
          return { filtered: true, reason: `黑名单账号 (@${handle})`, ruleId: "custom-handle" };
        }
      }

      // 3. Custom blocked keywords
      if (Array.isArray(settings.customBlockedKeywords) && text) {
        const lowerText = text.toLowerCase();
        for (const kw of settings.customBlockedKeywords) {
          const cleanKw = (kw || "").trim().toLowerCase();
          if (cleanKw && lowerText.includes(cleanKw)) {
            return { filtered: true, reason: `自定义关键词 (${kw})`, ruleId: "custom-keyword" };
          }
        }
      }

      // 4. Built-in multi-level rules
      const activeSeverities = STRENGTH_MAP[settings.contentFilterStrength || "standard"] || STRENGTH_MAP.standard;

      for (const rule of this.rules) {
        if (!activeSeverities.includes(rule.severity)) continue;

        if (rule.type === "regex" && text) {
          try {
            const re = new RegExp(rule.pattern, "i");
            if (re.test(text)) {
              return { filtered: true, reason: rule.description || rule.id, ruleId: rule.id };
            }
          } catch (_) {}
        } else if (rule.type === "short-symbol") {
          const stripped = text.replace(/https?:\/\/\S+/g, "").replace(/@\w+/g, "").trim();
          // 按码点计数：👍 是 2 个 UTF-16 code unit，👍👍 是 4，原来的 .length 判断不准
          const len = [...stripped].length;
          if (len > 0 && len <= (rule.maxLength || 2)) {
            return { filtered: true, reason: rule.description || "过短无意义水贴", ruleId: rule.id };
          }
        }
      }

      return { filtered: false, reason: null, ruleId: null };
    }
  }

  window.XVMContentFilter = new ContentFilterEngine();
})();
