/**
 * Viral Radar for X — Main Content Script (`content.js`, MAIN World)
 * Renders real-time velocity badges, viral scorecards, bookmark counts,
 * Markdown quick-copy, reply spam folding, velocity filtering, and the live leaderboard.
 */
(function () {
  'use strict';

  if (window.__XVM_CONTENT_INITIALIZED__) return;
  window.__XVM_CONTENT_INITIALIZED__ = true;

  let browserUiLang = navigator.language || 'en';
  let isZh = /^zh/i.test(browserUiLang);
  const t = (zh, en) => (isZh ? zh : en);

  function computeIsZh(pref) {
    if (pref === 'zh_CN') return true;
    if (pref === 'en') return false;
    return /^zh/i.test(browserUiLang);
  }

  let settings = {
    enabled: true,
    uiLanguage: 'auto',
    badgeStyle: 'pill',
    showBookmarks: true,
    showLeaderboard: true,
    enableImageViewer: true,
    rateFilterEnabled: false,
    minViewsPerMinShort: 10,
    minViewsPerMinLong: 5,
    minTotalViews: 500,
    rateFilterScopes: { home: true, lists: true, profile: false, detail: false },
    contentFilterEnabled: true,
    contentFilterStrength: 'standard',
    customBlockedKeywords: [],
    customBlockedHandles: [],
    whitelistedHandles: [],
    anchorHandles: []
  };

  let filteredReplyCount = 0;
  let rateFilteredCount = 0;
  let leaderboardCollapsed = true;
  let leaderboardSortBy = 'sniperScore';

  function isAnchorHandle(handle) {
    if (!handle || !Array.isArray(settings.anchorHandles) || settings.anchorHandles.length === 0) return false;
    const clean = String(handle).replace(/^@/, '').toLowerCase();
    return settings.anchorHandles.some((h) => String(h).replace(/^@/, '').toLowerCase() === clean);
  }

  function effectiveSniperScore(metrics) {
    if (!metrics) return 0;
    const base = Number(metrics.sniperScore || 0);
    if (metrics.windowStage === 'expired' || metrics.isReply) return 0;
    return Math.min(100, base + (isAnchorHandle(metrics.handle) ? 25 : 0));
  }

  function tierLabelFor(tier) {
    if (tier === 'viral') return t('爆帖', 'Viral');
    if (tier === 'hot') return t('有热度', 'Rising');
    return t('正常', 'Normal');
  }

  function refreshLeaderboardChromeLocale() {
    const panel = document.getElementById('xvm-leaderboard-panel');
    if (!panel) return;
    const titleSpan = panel.querySelector('.xvm-lb-title > span:first-child');
    if (titleSpan) titleSpan.textContent = `🎯 ${t('实时流速榜', 'Viral Radar')}`;
    const langBtn = panel.querySelector('#xvm-lb-lang-btn');
    if (langBtn) {
      langBtn.textContent = isZh ? 'EN' : '中';
      langBtn.title = t('切换为 English', 'Switch to 中文');
    }
    const sortEl = panel.querySelector('#xvm-lb-sort');
    if (sortEl) {
      const opts = [
        ['sniperScore', `🎯 ${t('黄金早期(≤1h)', 'Early Momentum')}`],
        ['viewsPerHour', `⚡ ${t('按流速 (/h)', 'Velocity (/h)')}`],
        ['viralScore', `🔥 ${t('按爆帖指数', 'Viral Index')}`],
        ['views', `👁️ ${t('按总浏览量', 'Total Views')}`],
        ['bookmarks', `🔖 ${t('按收藏数', 'Bookmarks')}`]
      ];
      opts.forEach(([val, label]) => {
        const opt = sortEl.querySelector(`option[value="${val}"]`);
        if (opt) opt.textContent = label;
      });
    }
    const bodyEl = panel.querySelector('#xvm-lb-body');
    if (bodyEl) {
      delete bodyEl.dataset.renderedKey;
      delete bodyEl.dataset.renderedState;
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'XVM_BRIDGE') return;
    if (event.data.uiLang) {
      browserUiLang = event.data.uiLang;
    }
    if (event.data.type === 'XVM_SETTINGS_SYNC' && event.data.payload) {
      const prevIsZh = isZh;
      settings = { ...settings, ...event.data.payload };
      isZh = computeIsZh(settings.uiLanguage);
      if (prevIsZh !== isZh) {
        refreshLeaderboardChromeLocale();
        renderFilteredRepliesBanner();
        document.querySelectorAll('.xvm-md-copy-btn').forEach((btn) => {
          btn.title = t('复制推文为 Markdown', 'Copy post as Markdown');
        });
      }
      if (window.XVMImageViewer) {
        window.XVMImageViewer.setEnabled(settings.enableImageViewer);
      }
      refreshAllVisibleTweets();
      updateLeaderboardPanel();
    }
  });

  window.postMessage({ source: 'XVM_MAIN', type: 'XVM_REQUEST_SETTINGS' }, '*');

  function formatCompact(num) {
    const n = Number(num || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(n));
  }

  function formatAge(ageHours) {
    if (!ageHours || ageHours < 0.016) return t('刚刚', 'now');
    if (ageHours < 1) return `${Math.max(1, Math.round(ageHours * 60))}m`;
    if (ageHours < 24) return `${ageHours.toFixed(1)}h`;
    return `${(ageHours / 24).toFixed(1)}d`;
  }

  let hoverCardEl = null;
  let hoverHideTimer = null;

  function getOrCreateHoverCard() {
    if (!hoverCardEl) {
      hoverCardEl = document.createElement('div');
      hoverCardEl.id = 'xvm-floating-hover-card';
      hoverCardEl.className = 'xvm-hover-card';
      document.body.appendChild(hoverCardEl);

      hoverCardEl.addEventListener('mouseenter', () => clearTimeout(hoverHideTimer));
      hoverCardEl.addEventListener('mouseleave', () => scheduleHideHoverCard());
      window.addEventListener(
        'scroll',
        () => {
          if (hoverCardEl && hoverCardEl.classList.contains('xvm-visible')) {
            hoverCardEl.classList.remove('xvm-visible');
          }
        },
        { passive: true }
      );
    }
    return hoverCardEl;
  }

  function showHoverCardForBadge(badgeWrap) {
    clearTimeout(hoverHideTimer);
    const html = badgeWrap.dataset.hoverHtml;
    if (!html) return;
    const card = getOrCreateHoverCard();
    if (card.innerHTML !== html) card.innerHTML = html;

    const rect = badgeWrap.getBoundingClientRect();
    const cardW = 274;
    const cardH = card.offsetHeight || 195;
    const left = Math.max(8, Math.min(window.innerWidth - cardW - 12, rect.left));
    const top =
      rect.bottom + 8 + cardH > window.innerHeight - 8
        ? Math.max(8, rect.top - cardH - 8)
        : rect.bottom + 8;

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.classList.add('xvm-visible');
  }

  function scheduleHideHoverCard() {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = setTimeout(() => {
      if (hoverCardEl) hoverCardEl.classList.remove('xvm-visible');
    }, 90);
  }

  function extractTweetIdFromArticle(articleEl) {
    const timeEl = articleEl.querySelector('time[datetime]');
    if (timeEl) {
      const parentLink = timeEl.closest('a[href*="/status/"]');
      if (parentLink) {
        const m = parentLink.getAttribute('href').match(/\/status\/(\d+)/);
        if (m) return m[1];
      }
    }
    const anyStatusLink = articleEl.querySelector('a[href*="/status/"]');
    if (anyStatusLink) {
      const m = anyStatusLink.getAttribute('href').match(/\/status\/(\d+)/);
      if (m) return m[1];
    }
    return null;
  }

  function renderTweetEnhancements(articleEl) {
    if (!settings.enabled) {
      articleEl.querySelectorAll('.xvm-badge-container, .xvm-md-copy-btn, .xvm-bookmark-count').forEach((el) => el.remove());
      articleEl.classList.remove('xvm-rate-hidden', 'xvm-spam-hidden');
      return;
    }

    const tweetId = extractTweetIdFromArticle(articleEl);
    if (!tweetId) return;

    articleEl.dataset.xvmTweetId = tweetId;
    const metrics = window.XVMNetHook ? window.XVMNetHook.getOrExtractTweet(tweetId, articleEl) : null;
    if (!metrics) return;

    if (window.location.pathname.includes('/status/') && window.XVMContentFilter) {
      const statusMatch = window.location.pathname.match(/\/status\/(\d+)/);
      const isMainTweet = statusMatch && statusMatch[1] === String(tweetId);
      if (!isMainTweet) {
        const verdict = window.XVMContentFilter.evaluate(metrics, settings);
        if (verdict.filtered) {
          if (!articleEl.classList.contains('xvm-spam-hidden')) {
            articleEl.classList.add('xvm-spam-hidden');
            articleEl.dataset.xvmFilterReason = verdict.reason || 'Spam';
            filteredReplyCount++;
            renderFilteredRepliesBanner();
          }
          return;
        } else {
          articleEl.classList.remove('xvm-spam-hidden');
        }
      }
    }

    if (window.XVMRateFilter) {
      const rateDecision = window.XVMRateFilter.shouldHideTweet(metrics, settings);
      if (rateDecision.hide) {
        if (!articleEl.classList.contains('xvm-rate-hidden')) {
          articleEl.classList.add('xvm-rate-hidden');
          articleEl.dataset.xvmRateReason = rateDecision.reason || '';
          rateFilteredCount++;
        }
        return;
      } else {
        articleEl.classList.remove('xvm-rate-hidden');
      }
    }

    const userNameBar = articleEl.querySelector('[data-testid="User-Name"]');
    if (userNameBar) {
      let badgeWrap = articleEl.querySelector('.xvm-badge-container');
      if (!badgeWrap) {
        badgeWrap = document.createElement('span');
        badgeWrap.className = 'xvm-badge-container';
        badgeWrap.addEventListener('mouseenter', () => showHoverCardForBadge(badgeWrap));
        badgeWrap.addEventListener('mouseleave', () => scheduleHideHoverCard());
        badgeWrap.addEventListener('focusin', () => showHoverCardForBadge(badgeWrap));
        badgeWrap.addEventListener('focusout', () => scheduleHideHoverCard());
        userNameBar.appendChild(badgeWrap);
      }

      const styleClass = settings.badgeStyle === 'inline' ? 'xvm-badge-inline' : 'xvm-badge-pill';
      const tierClass = `xvm-tier-${metrics.tier}`;
      const vphText = `${formatCompact(metrics.viewsPerHour)}/h`;
      const isAnchor = isAnchorHandle(metrics.handle);
      const effSniper = effectiveSniperScore(metrics);
      const tierLabel = tierLabelFor(metrics.tier);
      const sopTag = metrics.vfRisk
        ? `<span class="xvm-sop-tag xvm-sop-vf" title="${t('原推含敏感或受限标记', 'Sensitive or limited visibility post')}">${t('⚠️ 受限', '⚠️ Limited')}</span>`
        : metrics.windowStage === 'expired'
        ? `<span class="xvm-sop-tag xvm-sop-exp" title="${t('发布已超过 48 小时', 'Older than 48h')}">💤 &gt;48h</span>`
        : isAnchor
        ? `<span class="xvm-sop-tag xvm-sop-anchor" title="${t('重点关注账号', 'Priority account')}">⭐ ${t('重点', 'Priority')}</span>`
        : metrics.windowStage === 'golden' && !metrics.isReply
        ? `<span class="xvm-sop-tag xvm-sop-gold" title="${t('30 分钟黄金互动窗口', 'Fresh 30m early window')}">🎯 ${t('黄金期', 'Fresh')}</span>`
        : '';
      const renderKey = `${isZh}:${metrics.tier}:${vphText}:${metrics.viralScore}:${effSniper}:${isAnchor}:${metrics.vfRisk}:${metrics.windowStage}:${settings.badgeStyle}:${metrics.bookmarks}`;

      if (badgeWrap.dataset.renderedKey !== renderKey) {
        badgeWrap.dataset.renderedKey = renderKey;
        badgeWrap.dataset.hoverHtml = `
          <div class="xvm-hover-header">
            <span>${metrics.tierIcon} ${t('爆帖指数', 'Viral Index')} <strong>${metrics.viralScore}</strong> · ${t('早期分', 'Early')} <strong>${effSniper}</strong></span>
            <span class="xvm-hover-tier-tag ${tierClass}">${tierLabel}</span>
          </div>
          <div class="xvm-hover-grid">
            <div class="xvm-hover-item">
              <span class="xvm-hover-label">${metrics.recentViewsPerHour != null ? t('实时流速 (40%)', 'Live Velocity (40%)') : t('平均流速 (40%)', 'Avg Velocity (40%)')}</span>
              <span class="xvm-hover-val">${metrics.viewsPerHour.toLocaleString()} /h${metrics.recentViewsPerHour != null ? ` · ${t('均', 'avg')} ${formatCompact(metrics.avgViewsPerHour)}/h` : ''}</span>
            </div>
            <div class="xvm-hover-item">
              <span class="xvm-hover-label">${t('互动率 (25%)', 'Engagement (25%)')}</span>
              <span class="xvm-hover-val">${(metrics.engagementRate * 100).toFixed(2)}%</span>
            </div>
            <div class="xvm-hover-item">
              <span class="xvm-hover-label">${t('转发/点赞比 (20%)', 'Repost/Like (20%)')}</span>
              <span class="xvm-hover-val">${(metrics.retweetRatio * 100).toFixed(1)}%</span>
            </div>
            <div class="xvm-hover-item">
              <span class="xvm-hover-label">${t('收藏/点赞比 (15%)', 'Bookmark/Like (15%)')}</span>
              <span class="xvm-hover-val">${(metrics.bookmarkRatio * 100).toFixed(1)}%</span>
            </div>
          </div>
          <div class="xvm-hover-footer">
            <span>${t('浏览', 'Views')} ${metrics.views.toLocaleString()}</span>
            <span>${t('收藏', 'Bookmarks')} ${metrics.bookmarks.toLocaleString()}</span>
            <span>${metrics.windowStage === 'golden' ? t('🎯 黄金期', '🎯 Fresh') : metrics.windowStage === 'expired' ? '💤 >48h' : t(`${formatAge(metrics.ageHours)}前`, `${formatAge(metrics.ageHours)} ago`)}</span>
          </div>
        `;
        badgeWrap.innerHTML = `
          <span class="xvm-velocity-badge ${styleClass} ${tierClass}" tabindex="0">
            <span class="xvm-tier-icon">${metrics.tierIcon}</span>
            <span class="xvm-vph-value">${vphText}</span>
            <span class="xvm-score-tag">${t('指数', 'Score')} ${metrics.viralScore}</span>
          </span>${sopTag}
        `;
      }
    }

    const actionBar = articleEl.querySelector('[role="group"]');
    if (actionBar) {
      const bookmarkBtn = actionBar.querySelector('[data-testid="bookmark"], [data-testid="removeBookmark"]');
      if (bookmarkBtn && settings.showBookmarks) {
        let bmCountEl = bookmarkBtn.querySelector('.xvm-bookmark-count');
        if (!bmCountEl) {
          bmCountEl = document.createElement('span');
          bmCountEl.className = 'xvm-bookmark-count';
          bookmarkBtn.appendChild(bmCountEl);
        }
        const bmText = metrics.bookmarks > 0 ? formatCompact(metrics.bookmarks) : '';
        if (bmCountEl.textContent !== bmText) {
          bmCountEl.textContent = bmText;
        }
      }

      if (!actionBar.querySelector('.xvm-md-copy-btn')) {
        const mdBtn = document.createElement('button');
        mdBtn.type = 'button';
        mdBtn.className = 'xvm-md-copy-btn';
        mdBtn.title = t('复制推文为 Markdown', 'Copy post as Markdown');
        mdBtn.innerHTML = `<span class="xvm-md-label">MD</span>`;
        mdBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          await copyTweetAsMarkdown(metrics, tweetId, mdBtn);
        });
        actionBar.appendChild(mdBtn);
      }
    }
  }

  async function copyTweetAsMarkdown(metrics, tweetId, btnEl) {
    const url = `https://x.com/${metrics.handle || 'i'}/status/${tweetId}`;
    const dateStr = metrics.createdAt ? new Date(metrics.createdAt).toISOString().slice(0, 16).replace('T', ' ') : '';
    const md = [
      `> **${metrics.authorName || 'X User'}** (@${metrics.handle || 'user'}) · ${dateStr}`,
      `>`,
      ...(metrics.text || '').split('\n').map((line) => `> ${line}`),
      ``,
      `- **${t('浏览流速', 'Velocity')}**: ${metrics.viewsPerHour.toLocaleString()}/h (${metrics.tierIcon} ${t('爆帖指数', 'Viral Index')} ${metrics.viralScore}/100)`,
      `- **${t('互动指标', 'Metrics')}**: 👁️ ${metrics.views.toLocaleString()} · ❤️ ${metrics.likes.toLocaleString()} · 🔁 ${metrics.retweets.toLocaleString()} · 🔖 ${metrics.bookmarks.toLocaleString()}`,
      `- **${t('原文链接', 'Link')}**: ${url}`
    ].join('\n');

    try {
      await navigator.clipboard.writeText(md);
      const label = btnEl.querySelector('.xvm-md-label');
      if (label) {
        const old = label.textContent;
        label.textContent = t('已复制✓', 'Copied✓');
        btnEl.classList.add('xvm-md-copied');
        setTimeout(() => {
          label.textContent = old;
          btnEl.classList.remove('xvm-md-copied');
        }, 1600);
      }
    } catch (_) {}
  }

  function renderFilteredRepliesBanner() {
    if (filteredReplyCount <= 0) return;
    let banner = document.querySelector('.xvm-filtered-banner');
    if (!banner) {
      const primaryColumn = document.querySelector('[data-testid="primaryColumn"]');
      if (!primaryColumn) return;
      banner = document.createElement('div');
      banner.className = 'xvm-filtered-banner';
      primaryColumn.prepend(banner);
    }

    const showingHidden = document.body.classList.contains('xvm-show-spam-replies');
    banner.innerHTML = `
      <span>🛡️ ${t(`已自动折叠 <strong>${filteredReplyCount}</strong> 条疑似垃圾/引流回复`, `Auto-folded <strong>${filteredReplyCount}</strong> spam replies`)} — Viral Radar</span>
      <button type="button" class="xvm-banner-toggle">${showingHidden ? t('重新隐藏', 'Hide again') : t('展开查看', 'Show')}</button>
    `;

    banner.querySelector('.xvm-banner-toggle').onclick = () => {
      document.body.classList.toggle('xvm-show-spam-replies');
      renderFilteredRepliesBanner();
    };
  }

  function ensureLeaderboardPanel() {
    let panel = document.getElementById('xvm-leaderboard-panel');
    if (!settings.enabled || !settings.showLeaderboard) {
      if (panel) panel.style.display = 'none';
      return null;
    }

    let savedPanelSize = { width: 340, height: 460 };
    try {
      const rawSize = localStorage.getItem('xvm_lb_size');
      if (rawSize) {
        const parsed = JSON.parse(rawSize);
        if (parsed.width >= 280 && parsed.height >= 160) savedPanelSize = parsed;
      }
    } catch (_) {}

    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'xvm-leaderboard-panel';
      panel.className = leaderboardCollapsed ? 'xvm-leaderboard xvm-lb-collapsed' : 'xvm-leaderboard';
      panel.style.width = leaderboardCollapsed ? 'auto' : `${savedPanelSize.width}px`;
      panel.style.height = leaderboardCollapsed ? 'auto' : `${savedPanelSize.height}px`;

      panel.innerHTML = `
        <div class="xvm-lb-header" id="xvm-lb-drag-handle" title="${t('按住拖拽 · 单击展开/折叠 · 双击复位', 'Drag to move · Click to toggle · Double-click to reset')}">
          <div class="xvm-lb-title">
            <span>🎯 ${t('实时流速榜', 'Viral Radar')}</span>
            <span class="xvm-lb-count" id="xvm-lb-count">0</span>
          </div>
          <div class="xvm-lb-actions">
            <select id="xvm-lb-sort" class="xvm-lb-select" title="${t('排序维度', 'Sort by')}">
              <option value="sniperScore">🎯 ${t('黄金早期(≤1h)', 'Early Momentum')}</option>
              <option value="viewsPerHour">⚡ ${t('按流速 (/h)', 'Velocity (/h)')}</option>
              <option value="viralScore">🔥 ${t('按爆帖指数', 'Viral Index')}</option>
              <option value="views">👁️ ${t('按总浏览量', 'Total Views')}</option>
              <option value="bookmarks">🔖 ${t('按收藏数', 'Bookmarks')}</option>
            </select>
            <button type="button" id="xvm-lb-lang-btn" class="xvm-lb-icon-btn" style="width:auto;padding:0 5px;font-size:10.5px;font-weight:700;" title="${t('切换为 English', 'Switch to 中文')}">${isZh ? 'EN' : '中'}</button>
            <button type="button" id="xvm-lb-collapse-btn" class="xvm-lb-icon-btn">${leaderboardCollapsed ? '+' : '−'}</button>
          </div>
        </div>
        <div class="xvm-lb-body" id="xvm-lb-body">
          <div class="xvm-lb-empty">${t('正在监听当前时间线推文数据...', 'Listening to timeline metrics...')}</div>
        </div>
        <div class="xvm-lb-resize-handle" id="xvm-lb-resize-handle">
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M9 1L1 9M9 5L5 9M9 8L8 9" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </div>
      `;
      if (window.XHubDock) {
        window.XHubDock.mountToDock(panel, 10);
      } else {
        document.body.appendChild(panel);
      }

      const collapseBtn = panel.querySelector('#xvm-lb-collapse-btn');
      const langBtn = panel.querySelector('#xvm-lb-lang-btn');
      const dragHandle = panel.querySelector('#xvm-lb-drag-handle');
      const resizeHandle = panel.querySelector('#xvm-lb-resize-handle');

      if (langBtn) {
        langBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const nextLang = isZh ? 'en' : 'zh_CN';
          settings = { ...settings, uiLanguage: nextLang };
          isZh = computeIsZh(nextLang);
          window.postMessage(
            { source: 'XVM_MAIN', type: 'XVM_UPDATE_SETTINGS', payload: { uiLanguage: nextLang } },
            '*'
          );
          refreshLeaderboardChromeLocale();
          renderFilteredRepliesBanner();
          refreshAllVisibleTweets();
          updateLeaderboardPanel();
        });
      }

      function toggleCollapse(forceState) {
        leaderboardCollapsed = typeof forceState === 'boolean' ? forceState : !leaderboardCollapsed;
        if (leaderboardCollapsed) {
          const rect = panel.getBoundingClientRect();
          if (rect.height > 100) {
            savedPanelSize = { width: Math.round(rect.width), height: Math.round(rect.height) };
            try {
              localStorage.setItem('xvm_lb_size', JSON.stringify(savedPanelSize));
            } catch (_) {}
          }
          panel.classList.add('xvm-lb-collapsed');
          panel.style.width = 'auto';
          panel.style.height = 'auto';
          collapseBtn.textContent = '+';
        } else {
          panel.classList.remove('xvm-lb-collapsed');
          const maxW = Math.max(280, window.innerWidth - 36);
          const maxH = Math.max(200, window.innerHeight - 40);
          panel.style.width = `${Math.min(savedPanelSize.width, maxW)}px`;
          panel.style.height = `${Math.min(savedPanelSize.height, maxH)}px`;
          collapseBtn.textContent = '−';
          updateLeaderboardPanel();
          if (window.XHubDock && typeof window.XHubDock.keepInViewport === 'function') {
            requestAnimationFrame(() => window.XHubDock.keepInViewport());
          }
        }
      }

      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleCollapse();
      });

      const sortSelect = panel.querySelector('#xvm-lb-sort');
      sortSelect.addEventListener('change', (e) => {
        leaderboardSortBy = e.target.value;
        updateLeaderboardPanel();
      });

      if (window.XHubDock) {
        window.XHubDock.bindDockDrag(dragHandle, { onTap: () => toggleCollapse() });
      }
      makePanelResizable(panel, resizeHandle);
    }

    panel.style.display = 'flex';
    return panel;
  }

  function makePanelResizable(panel, handle) {
    if (!handle) return;
    let resizing = false;
    let startX = 0;
    let startY = 0;
    let startW = 0;
    let startH = 0;

    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      resizing = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = panel.getBoundingClientRect();
      startW = rect.width;
      startH = rect.height;
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!resizing) return;
      const maxW = Math.max(280, window.innerWidth - 36);
      const maxH = Math.max(160, window.innerHeight - 80);
      panel.style.width = `${Math.max(280, Math.min(maxW, startW + (e.clientX - startX)))}px`;
      panel.style.height = `${Math.max(160, Math.min(maxH, startH + (e.clientY - startY)))}px`;
    });

    window.addEventListener('mouseup', () => {
      if (!resizing) return;
      resizing = false;
      document.body.style.userSelect = '';
      const rect = panel.getBoundingClientRect();
      try {
        localStorage.setItem('xvm_lb_size', JSON.stringify({ width: Math.round(rect.width), height: Math.round(rect.height) }));
      } catch (_) {}
    });
  }

  function updateLeaderboardPanel() {
    const panel = ensureLeaderboardPanel();
    if (!panel) return;

    const bodyEl = panel.querySelector('#xvm-lb-body');
    const countEl = panel.querySelector('#xvm-lb-count');
    if (!bodyEl || !window.XVMNetHook) return;

    const visibleArticles = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
    const visibleIds = new Set();
    visibleArticles.forEach((art) => {
      const id = art.dataset.xvmTweetId || extractTweetIdFromArticle(art);
      if (id) visibleIds.add(String(id));
    });

    const allTweets = window.XVMNetHook.getAllTweets();
    let pool = allTweets.filter((item) => visibleIds.has(String(item.id)));
    if (pool.length === 0) pool = allTweets;

    pool.sort((a, b) => {
      if (leaderboardSortBy === 'sniperScore') {
        return effectiveSniperScore(b) - effectiveSniperScore(a);
      }
      return (Number(b[leaderboardSortBy]) || 0) - (Number(a[leaderboardSortBy]) || 0);
    });
    const topItems = pool.slice(0, 12);

    if (countEl && countEl.textContent !== String(pool.length)) {
      countEl.textContent = String(pool.length);
    }
    if (leaderboardCollapsed) return;

    if (topItems.length === 0) {
      if (bodyEl.dataset.renderedState !== 'empty') {
        bodyEl.dataset.renderedState = 'empty';
        bodyEl.innerHTML = `<div class="xvm-lb-empty">${t('滑动时间线后自动计算推文流速排名', 'Scroll timeline to rank viral posts')}</div>`;
      }
      return;
    }

    const renderKey = `${isZh}|` + topItems
      .map((item) => `${item.id}:${item.viewsPerHour}:${item.viralScore}:${effectiveSniperScore(item)}:${leaderboardSortBy}`)
      .join('|');
    if (bodyEl.dataset.renderedKey === renderKey) return;

    bodyEl.dataset.renderedKey = renderKey;
    bodyEl.dataset.renderedState = 'items';

    bodyEl.innerHTML = topItems
      .map((item, idx) => {
        const snippet = (item.text || t('(无文字内容)', '(Media post)')).replace(/\s+/g, ' ').slice(0, 52);
        const anchorTag = isAnchorHandle(item.handle) ? '⭐ ' : '';
        const vfTag = item.vfRisk ? ' ⚠️' : '';
        const sniper = effectiveSniperScore(item);
        return `
          <div class="xvm-lb-row" data-tweet-id="${item.id}">
            <div class="xvm-lb-rank">${idx + 1}</div>
            <div class="xvm-lb-main">
              <div class="xvm-lb-author">
                <strong>${anchorTag}@${item.handle || item.authorName}${vfTag}</strong>
                <span class="xvm-lb-age">${formatAge(item.ageHours)}</span>
              </div>
              <div class="xvm-lb-snippet">${snippet.replace(/</g, '&lt;')}</div>
            </div>
            <div class="xvm-lb-metrics">
              <span class="xvm-lb-vph xvm-tier-${item.tier}">${item.tierIcon} ${formatCompact(item.viewsPerHour)}/h</span>
              <span class="xvm-lb-sub">${leaderboardSortBy === 'sniperScore' ? `${t('早期', 'Early')} ${sniper}` : `${t('指数', 'Score')} ${item.viralScore}`} · 🔖 ${formatCompact(item.bookmarks)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    bodyEl.querySelectorAll('.xvm-lb-row').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-tweet-id');
        const targetArt = document.querySelector(`article[data-xvm-tweet-id="${id}"]`);
        if (targetArt) {
          targetArt.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetArt.classList.add('xvm-highlight-pulse');
          setTimeout(() => targetArt.classList.remove('xvm-highlight-pulse'), 1800);
        } else if (id) {
          window.open(`https://x.com/i/status/${id}`, '_blank', 'noopener,noreferrer');
        }
      });
    });
  }

  function refreshAllVisibleTweets() {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    articles.forEach((articleEl) => renderTweetEnhancements(articleEl));

    if (window.XVMImageViewer && settings.enableImageViewer) {
      const modalImgs = document.querySelectorAll(
        '[aria-modal="true"] img[src*="pbs.twimg.com/media"], [role="dialog"] img[src*="pbs.twimg.com/media"]'
      );
      modalImgs.forEach((img) => window.XVMImageViewer.inspectModalImage(img));
    }
  }

  let isPerformingDomUpdate = false;
  let rafSchedulePending = false;
  let lastPath = location.pathname;

  function scheduleRefresh() {
    if (rafSchedulePending) return;
    rafSchedulePending = true;
    requestAnimationFrame(() => {
      rafSchedulePending = false;
      if (isPerformingDomUpdate) return;
      isPerformingDomUpdate = true;
      try {
        if (location.pathname !== lastPath) {
          lastPath = location.pathname;
          filteredReplyCount = 0;
          rateFilteredCount = 0;
          document.querySelectorAll('.xvm-filtered-banner').forEach((el) => el.remove());
        }
        refreshAllVisibleTweets();
        updateLeaderboardPanel();
      } catch (err) {
        console.error('[Viral Radar] render error:', err);
      } finally {
        isPerformingDomUpdate = false;
      }
    });
  }

  if (window.XVMNetHook) {
    window.XVMNetHook.onTweetCaptured(() => scheduleRefresh());
  }

  const observer = new MutationObserver((mutations) => {
    if (isPerformingDomUpdate) return;
    let hasTimelineMutation = false;
    for (let i = 0; i < mutations.length; i++) {
      const target = mutations[i].target;
      if (target && target.nodeType === 1) {
        if (
          target.id === 'xhub-dock' ||
          (target.closest && target.closest('#xhub-dock')) ||
          target.id === 'xvm-floating-hover-card' ||
          (target.closest && target.closest('#xvm-floating-hover-card')) ||
          target.id === 'xvm-leaderboard-panel' ||
          (target.closest && target.closest('#xvm-leaderboard-panel')) ||
          (target.classList && target.classList.contains('xvm-badge-container')) ||
          (target.closest && target.closest('.xvm-badge-container')) ||
          (target.classList && target.classList.contains('xvm-filtered-banner')) ||
          (target.closest && target.closest('.xvm-filtered-banner')) ||
          (target.classList && target.classList.contains('xvm-long-reader-overlay')) ||
          (target.closest && target.closest('.xvm-long-reader-overlay'))
        ) {
          continue;
        }
      }
      hasTimelineMutation = true;
      break;
    }
    if (hasTimelineMutation) scheduleRefresh();
  });

  function startObserver() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', startObserver, { once: true });
      return;
    }
    observer.observe(document.body, { childList: true, subtree: true });
    scheduleRefresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
