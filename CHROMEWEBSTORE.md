# Chrome Web Store Listing — Viral Radar for X

> Last Updated: 2026-11-26

## Store Listing

**Extension Name** [REQUIRED]
Viral Radar for X

*(zh_CN localized name: 爆款雷达 for X)*

**Short Description** [REQUIRED]
Display real-time post velocity badges, viral scorecards, live leaderboards, Markdown export, and spam reply folding on X.

*(zh_CN: 在 X 时间线实时显示推文浏览流速徽章、爆帖指数卡片、实时流速排行榜、一键复制 Markdown 与评论区垃圾回复折叠。)*

**Detailed Description** [REQUIRED]
Spot fast-rising posts on X the moment they take off — with real-time velocity badges, viral scorecards, a live timeline leaderboard, and automatic spam-reply folding.

FEATURES
• Real-Time Velocity Badges — See views per hour and a 0–100 Viral Index right next to every post as you scroll your X timeline.
• Detailed Hover Scorecard — Hover over any velocity badge to inspect live vs. average views/hr, engagement rate, repost-to-like ratio, bookmark-to-like ratio, and post age.
• Floating Live Leaderboard — Rank visible posts by early momentum, velocity, viral index, total views, or bookmarks, and click any row to jump straight to that post.
• Priority Account Highlighting — Add favorite accounts in the popup to spotlight their fresh posts immediately.
• Reply Spam Folding — Automatically collapse promotional, scam, or custom-keyword replies on post detail pages, with a one-click toggle to reveal them anytime.
• Optional Velocity Feed Filter — Hide low-velocity posts on your Home or Lists timelines using customizable views/min and total-view thresholds.
• Inline Bookmark Counter & Markdown Copy — View bookmark counts directly on the action bar and copy any post with its link and metrics as clean Markdown in one click.
• Zoomable Image Reader — Smooth scroll-wheel zoom and tall-image reading inside photo overlays.
• Bilingual Interface — Automatically switches between English and Simplified Chinese based on your browser language.

HOW TO USE
1. Install Viral Radar for X and open x.com.
2. Scroll your Home, Lists, or Search timeline — velocity badges and bookmark counts appear automatically.
3. Hover any badge for the full scorecard, or click the bottom-right Viral Radar pill to expand the live leaderboard.
4. Click the extension toolbar icon anytime to customize badge style, spam filter strength, velocity filter thresholds, or priority accounts.

PRIVACY
Viral Radar for X processes everything 100% locally in your browser. It does not collect, track, or transmit any personal data, browsing history, or X content to external servers. Your preferences are stored locally on your device.

PERMISSIONS
• Storage — Saves your display preferences, filter thresholds, muted keywords, and priority account list locally on your device.
• Access to x.com, twitter.com, and pro.x.com — Required to read visible post metrics on X pages and display velocity badges, the leaderboard, and reply filters.

SUPPORT
Questions or bug reports? Contact chenguodong@gmail.com or open an issue at https://github.com/oakvillechen/viral-radar-for-x.

Version 1.0.0 — Initial public release.

**Category** [REQUIRED]
Social & Communication

**Single Purpose** [REQUIRED]
Displays real-time post velocity metrics, viral scorecards, and optional spam or velocity filtering while browsing X.

**Primary Language** [REQUIRED]
English (with Simplified Chinese `zh_CN` localization)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon128.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `store-assets/promo-small-440x280.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ⬜ Capture on x.com | `store-assets/screenshot-1-badges.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ⬜ Capture on x.com | `store-assets/screenshot-2-leaderboard.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 PNG | ⬜ Capture on x.com | `store-assets/screenshot-3-popup.png` |

### Screenshot Notes
1. **Screenshot 1 (1280×800)**: X Home timeline showing velocity badges (`🔥 14.2K/h · Score 88`), hover scorecard open, and inline bookmark counts + `MD` button.
2. **Screenshot 2 (1280×800)**: Floating Viral Radar leaderboard expanded in the bottom-right corner with Early Momentum / Velocity sorting.
3. **Screenshot 3 (1280×800)**: Extension popup open showing clean filter and display controls.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Stores user preferences (badge style, spam filter strength, custom muted keywords, velocity filter thresholds, and priority account handles) locally on the user's device. |
| `https://x.com/*`, `https://twitter.com/*`, `https://pro.x.com/*` | host_permissions | Needed to read post metrics already loaded on X pages and render velocity badges, scorecards, bookmark counts, Markdown copy buttons, spam-reply folding, and the floating leaderboard. Never accesses any other websites. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | — | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No | No | — | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | — | No |
| Website content | No (processed in memory only on x.com, never transmitted) | No | — | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://oakvillechen.github.io/viral-radar-for-x/privacy-policy.html`
*(Ready-to-host file created at `docs/privacy-policy.html` — enable GitHub Pages on `docs/` in a public repo before submitting.)*

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
Cortex Dream

**Contact Email** [REQUIRED]
chenguodong@gmail.com

**Support URL / Email** [RECOMMENDED]
`https://github.com/oakvillechen/viral-radar-for-x/issues`

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.1 | 2026-11-26 | Added manual language switcher (`Auto / EN / 中文`) in the toolbar popup with live in-page language switching. | Draft |
| 1.0.0 | 2026-11-26 | Uploaded to CWS (Item ID: fpcjpkkbnckphagninkjgpaibeclbgnj). | Draft |

## Review Notes

### Known Issues / Limitations
- Only runs on `x.com`, `twitter.com`, and `pro.x.com`.
- Uses only `storage` permission (no `tabs`, `scripting`, `alarms`, or broad host permissions).
- Zero remote code, zero external network requests, zero analytics.
