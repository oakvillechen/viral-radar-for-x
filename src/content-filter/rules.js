/**
 * X Viral Monitor Clone — Built-in Reply Spam & Funnel Filter Rules
 * Categorized by severity: "block" | "high" | "medium" | "low"
 */
(function () {
  "use strict";

  window.XVM_DEFAULT_FILTER_RULES = {
    version: "2026.10.1",
    updatedAt: "2026-10-22T00:00:00Z",
    rules: [
      {
        id: "crypto-airdrop-scam",
        category: "spam",
        severity: "block",
        type: "regex",
        pattern: "(claim\\s+your\\s+airdrop|free\\s+\\$[A-Z]{2,8}\\s+tokens|connect\\s+wallet\\s+to\\s+claim|presale\\s+is\\s+live)",
        description: "Crypto phishing & fake airdrop spam"
      },
      {
        id: "telegram-funnel",
        category: "funnel",
        severity: "high",
        type: "regex",
        pattern: "(t\\.me/[a-zA-Z0-9_]{4,}|telegram\\s*[:：]\\s*@?[a-zA-Z0-9_]{4,}|join\\s+my\\s+telegram|看置顶.*电报|私信领|资源在主页)",
        description: "Telegram funnel & off-platform redirect spam"
      },
      {
        id: "nsfw-bio-bait",
        category: "nsfw",
        severity: "high",
        type: "regex",
        pattern: "(onlyfans\\.com/|fansly\\.com/|check\\s+my\\s+pinned\\s+for\\s+18\\+|nudes\\s+in\\s+bio|哥哥.*看主页|同城.*约|免费看.*置顶)",
        description: "NSFW bio bait & adult funnel replies"
      },
      {
        id: "whatsapp-forex-bot",
        category: "spam",
        severity: "high",
        type: "regex",
        pattern: "(wa\\.me/[0-9]+|whatsapp\\s+\\+?[0-9]{8,}|dm\\s+me\\s+for\\s+signals)",
        description: "WhatsApp / trading signal bot spam"
      },
      {
        id: "low-effort-symbol-only",
        category: "low-effort",
        severity: "low",
        type: "short-symbol",
        maxLength: 2,
        description: "Single emoji or 1-2 character noise replies"
      }
    ]
  };
})();
