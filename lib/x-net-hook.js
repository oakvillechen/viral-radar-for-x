/**
 * Viral Radar for X — Passive Metrics Observer (`lib/x-net-hook.js`, MAIN World)
 * Passively reads post impression counts, engagement metrics, and timestamps from X's
 * timeline responses to compute local real-time velocity and viral scores.
 */
(function () {
  'use strict';

  if (window.__XVM_NET_HOOK_INSTALLED__) return;
  window.__XVM_NET_HOOK_INSTALLED__ = true;

  const tweetStore = new Map();
  const listeners = new Set();

  const HOUR_MS = 3600 * 1000;
  const MIN_AGE_H = 1 / 6; // 10-minute floor prevents tiny-sample spikes
  const RECENT_MIN_GAP_MS = 2 * 60 * 1000;
  const RECENT_WINDOW_MS = 30 * 60 * 1000;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const smooth = (num, den, prior, weight) => (num + prior * weight) / (den + weight);

  function upsertTweet(raw) {
    const id = String(raw.id);
    const now = Date.now();
    const prev = tweetStore.get(id);
    const views = Number(raw.views || 0);
    let history = prev ? prev.history : [];
    if (views > 0 && (!history.length || views > history[history.length - 1].v)) {
      history = history
        .concat({ t: now, v: views })
        .filter((s) => now - s.t <= RECENT_WINDOW_MS * 2)
        .slice(-12);
    }
    const merged =
      prev && prev.views > views
        ? { ...raw, views: prev.views, capturedAt: prev.capturedAt }
        : { ...raw, capturedAt: now };
    const entry = {
      ...(prev || {}),
      ...merged,
      hasLimitedActions: Boolean((prev && prev.hasLimitedActions) || raw.hasLimitedActions),
      isSensitive: Boolean((prev && prev.isSensitive) || raw.isSensitive),
      history
    };
    tweetStore.set(id, entry);
    return computeDerivedMetrics(entry);
  }

  function recentVelocity(history, now) {
    if (!history || history.length < 2) return null;
    const last = history[history.length - 1];
    const base = history.find((s) => now - s.t <= RECENT_WINDOW_MS && last.t - s.t >= RECENT_MIN_GAP_MS);
    if (!base) return null;
    return ((last.v - base.v) / (last.t - base.t)) * HOUR_MS;
  }

  function computeDerivedMetrics(raw) {
    const now = Date.now();
    const createdMs = raw.createdAt ? new Date(raw.createdAt).getTime() : NaN;
    const hasCreated = Number.isFinite(createdMs);
    const capturedAt = raw.capturedAt || now;
    const views = Number(raw.views || 0);
    const likes = Number(raw.likes || 0);
    const retweets = Number(raw.retweets || 0);
    const replies = Number(raw.replies || 0);
    const bookmarks = Number(raw.bookmarks || 0);

    const ageHours = hasCreated ? Math.max(0, (now - createdMs) / HOUR_MS) : 0;
    const ageAtCaptureH = hasCreated ? Math.max(MIN_AGE_H, (capturedAt - createdMs) / HOUR_MS) : null;

    const avgViewsPerHour = views > 0 && ageAtCaptureH ? Math.round(views / ageAtCaptureH) : 0;
    const recent = recentVelocity(raw.history, now);
    const recentViewsPerHour = recent == null ? null : Math.max(0, Math.round(recent));
    const viewsPerHour = recentViewsPerHour ?? avgViewsPerHour;
    const viewsPerMin = viewsPerHour / 60;

    let tier = 'normal';
    let tierIcon = '🌱';
    if (viewsPerHour >= 10000 && views >= 5000) {
      tier = 'viral';
      tierIcon = '🔥';
    } else if (viewsPerHour >= 1000 && views >= 1000) {
      tier = 'hot';
      tierIcon = '🚀';
    }

    const velocityNorm = viewsPerHour > 100 ? clamp01(Math.log10(viewsPerHour / 100) / Math.log10(500)) : 0;
    const totalInteractions = likes + retweets + replies + bookmarks;
    const engagementRate = views > 0 ? smooth(totalInteractions, views, 0.01, 500) : 0;
    const engagementNorm = clamp01(engagementRate / 0.06);
    const retweetRatio = smooth(retweets, likes, 0.1, 20);
    const retweetNorm = clamp01(retweetRatio / 0.4);
    const bookmarkRatio = smooth(bookmarks, likes, 0.1, 20);
    const bookmarkNorm = clamp01(bookmarkRatio / 0.3);

    const viralScore = Math.round(velocityNorm * 40 + engagementNorm * 25 + retweetNorm * 20 + bookmarkNorm * 15);

    const vfRisk = Boolean(raw.isSensitive || raw.hasLimitedActions);
    let windowStage = 'active';
    if (hasCreated) {
      if (ageHours <= 0.5) windowStage = 'golden';
      else if (ageHours <= 1) windowStage = 'window';
      else if (ageHours > 48) windowStage = 'expired';
    }

    let sniperScore = 0;
    if (windowStage !== 'expired' && !raw.isReply) {
      const freshnessScore =
        ageHours <= 0.5 ? 45 : ageHours <= 1 ? 35 : ageHours <= 3 ? 20 : ageHours <= 12 ? 8 : 0;
      const momentumScore = Math.round(velocityNorm * 35 + engagementNorm * 20);
      sniperScore = Math.max(0, Math.min(100, freshnessScore + momentumScore - (vfRisk ? 50 : 0)));
    }

    return {
      ...raw,
      views,
      likes,
      retweets,
      replies,
      bookmarks,
      ageHours,
      avgViewsPerHour,
      recentViewsPerHour,
      viewsPerHour,
      viewsPerMin,
      tier,
      tierIcon,
      engagementRate,
      retweetRatio,
      bookmarkRatio,
      viralScore,
      vfRisk,
      windowStage,
      sniperScore,
      updatedAt: now
    };
  }

  function extractTweetsFromGraphQL(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 28) return;

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        extractTweetsFromGraphQL(node[i], depth + 1);
      }
      return;
    }

    const target = node.__typename === 'TweetWithVisibilityResults' && node.tweet ? node.tweet : node;
    const legacyObj = target.legacy;
    const isTweet =
      target.__typename !== 'User' &&
      (target.__typename === 'Tweet' || target.rest_id) &&
      legacyObj &&
      typeof legacyObj === 'object' &&
      (typeof legacyObj.full_text === 'string' || legacyObj.conversation_id_str) &&
      !legacyObj.screen_name;

    if (isTweet) {
      const id = String(target.rest_id || target.legacy.id_str || '');
      if (id) {
        const legacy = target.legacy;
        const viewCountStr =
          target.views && target.views.count !== undefined
            ? target.views.count
            : legacy.ext_views && legacy.ext_views.count !== undefined
            ? legacy.ext_views.count
            : 0;

        const userCore = target.core && target.core.user_results && target.core.user_results.result;
        const uc = (userCore && userCore.core) || {};
        const ul = (userCore && userCore.legacy) || {};
        const handle = uc.screen_name || ul.screen_name || '';
        const authorName = uc.name || ul.name || handle || 'X User';

        const noteText =
          target.note_tweet &&
          target.note_tweet.note_tweet_results &&
          target.note_tweet.note_tweet_results.result &&
          target.note_tweet.note_tweet_results.result.text;
        const text = noteText || legacy.full_text || '';

        const hasLimitedActions = Boolean(
          node.__typename === 'TweetWithVisibilityResults' &&
            (node.limitedActionResults || node.tweetInterstitial || node.softInterventionPivot)
        );
        const enriched = upsertTweet({
          id,
          handle,
          authorName,
          text,
          createdAt: legacy.created_at || null,
          views: Number(viewCountStr || 0),
          likes: Number(legacy.favorite_count || 0),
          retweets: Number(legacy.retweet_count || 0) + Number(legacy.quote_count || 0),
          replies: Number(legacy.reply_count || 0),
          bookmarks: Number(legacy.bookmark_count || 0),
          isReply: Boolean(legacy.in_reply_to_status_id_str),
          isSensitive: Boolean(legacy.possibly_sensitive),
          hasLimitedActions
        });
        notifyListeners(enriched);
      }
    }

    for (const key of Object.keys(node)) {
      const child = node[key];
      if (child && typeof child === 'object') {
        extractTweetsFromGraphQL(child, depth + 1);
      }
    }
  }

  function notifyListeners(tweetData) {
    listeners.forEach((fn) => {
      try {
        fn(tweetData);
      } catch (_) {}
    });
  }

  function isTargetGraphQLUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return (
      url.includes('/i/api/graphql/') ||
      url.includes('/graphql/') ||
      url.includes('HomeTimeline') ||
      url.includes('HomeLatestTimeline') ||
      url.includes('TweetDetail') ||
      url.includes('UserTweets') ||
      url.includes('SearchTimeline') ||
      url.includes('ListLatestTweetsTimeline') ||
      url.includes('Bookmarks')
    );
  }

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    let fetchPromise;
    try {
      fetchPromise = originalFetch.apply(window, args);
    } catch (err) {
      return Promise.reject(err);
    }

    (async () => {
      try {
        const response = await fetchPromise;
        if (!response || typeof response.clone !== 'function') return;
        const req = args[0];
        let reqUrl = '';
        if (typeof req === 'string') reqUrl = req;
        else if (req && typeof req.url === 'string') reqUrl = req.url;
        else if (req instanceof URL) reqUrl = req.href;

        if (isTargetGraphQLUrl(reqUrl)) {
          const data = await response.clone().json();
          extractTweetsFromGraphQL(data);
        }
      } catch (_) {}
    })();

    return fetchPromise;
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    try {
      this.__xvmUrl = typeof url === 'string' ? url : url instanceof URL ? url.href : String(url || '');
    } catch (_) {}
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    try {
      if (this.__xvmUrl && isTargetGraphQLUrl(this.__xvmUrl)) {
        this.addEventListener('load', function () {
          try {
            if (this.responseType === '' || this.responseType === 'text') {
              if (this.responseText) {
                extractTweetsFromGraphQL(JSON.parse(this.responseText));
              }
            } else if (this.responseType === 'json' && this.response) {
              extractTweetsFromGraphQL(this.response);
            }
          } catch (_) {}
        });
      }
    } catch (_) {}
    return originalSend.apply(this, arguments);
  };

  function parseCompactNumber(str) {
    if (!str) return 0;
    const clean = String(str).replace(/,/g, '').trim().toUpperCase();
    const match = clean.match(/^([0-9]+(?:\.[0-9]+)?)\s*([KMB万亿])?/);
    if (!match) return 0;
    const num = parseFloat(match[1]);
    const unit = match[2];
    if (unit === 'K') return Math.round(num * 1e3);
    if (unit === 'M') return Math.round(num * 1e6);
    if (unit === 'B') return Math.round(num * 1e9);
    if (unit === '万') return Math.round(num * 1e4);
    if (unit === '亿') return Math.round(num * 1e8);
    return Math.round(num);
  }

  function extractFromArticleDOM(articleEl, tweetId) {
    if (!articleEl || !tweetId) return null;

    const timeEl = articleEl.querySelector('time[datetime]');
    const createdAt = timeEl ? timeEl.getAttribute('datetime') : null;
    const textEl = articleEl.querySelector('[data-testid="tweetText"]');
    const text = textEl ? textEl.innerText : '';

    const userNameEl = articleEl.querySelector('[data-testid="User-Name"]');
    let authorName = 'X User';
    let handle = '';
    if (userNameEl) {
      const parts = userNameEl.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
      if (parts[0]) authorName = parts[0];
      const handlePart = parts.find((p) => p.startsWith('@'));
      if (handlePart) handle = handlePart.slice(1);
    }

    const getGroupMetric = (testId) => {
      const el = articleEl.querySelector(`[data-testid="${testId}"]`);
      if (!el) return 0;
      const aria = el.getAttribute('aria-label') || '';
      const numMatch = aria.match(/([0-9.,]+\s*[KMB万亿]?)/i);
      if (numMatch) return parseCompactNumber(numMatch[1]);
      return parseCompactNumber(el.innerText);
    };

    let views = 0;
    const analyticsLink = articleEl.querySelector(`a[href*="/status/${tweetId}/analytics"]`);
    if (analyticsLink) {
      views = parseCompactNumber(analyticsLink.innerText);
    } else {
      const groupEl = articleEl.querySelector('[role="group"]');
      if (groupEl) {
        const groupAria = groupEl.getAttribute('aria-label') || '';
        const viewMatch = groupAria.match(/([0-9.,]+\s*[KMB万亿]?)\s*(?:views|浏览|次观看)/i);
        if (viewMatch) views = parseCompactNumber(viewMatch[1]);
      }
    }

    const replies = getGroupMetric('reply');
    const retweets = getGroupMetric('retweet');
    const likes = getGroupMetric('like') || getGroupMetric('unlike');
    const bookmarks = getGroupMetric('bookmark') || getGroupMetric('removeBookmark');

    if (!createdAt && views === 0 && likes === 0) return null;

    return upsertTweet({
      id: String(tweetId),
      handle,
      authorName,
      text,
      createdAt,
      views,
      likes,
      retweets,
      replies,
      bookmarks,
      isReply: false,
      fromDomFallback: true
    });
  }

  window.XVMNetHook = {
    getTweet(id) {
      const cached = tweetStore.get(String(id));
      return cached ? computeDerivedMetrics(cached) : null;
    },
    getOrExtractTweet(id, articleEl) {
      const existing = this.getTweet(id);
      if (existing && existing.views > 0) return existing;
      return extractFromArticleDOM(articleEl, id) || existing;
    },
    getAllTweets() {
      const list = [];
      for (const [, val] of tweetStore.entries()) {
        list.push(computeDerivedMetrics(val));
      }
      return list;
    },
    onTweetCaptured(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    parseCompactNumber
  };
})();
