/**
 * X Viral Monitor Clone — Velocity Rate Filter (Unlocked Pro Feature)
 * Hides low-velocity tweets on the timeline based on views/min and total views thresholds.
 */
(function () {
  "use strict";

  class RateFilterEngine {
    /**
     * Check if the current page route is enabled for rate filtering.
     */
    isCurrentRouteInScope(settings) {
      if (!settings || !settings.rateFilterEnabled) return false;
      const scopes = settings.rateFilterScopes || { home: true, lists: true, profile: false, detail: false };
      const path = window.location.pathname || "/";

      if (path === "/" || path.startsWith("/home") || path.startsWith("/explore")) {
        return !!scopes.home;
      }
      if (path.includes("/i/lists")) {
        return !!scopes.lists;
      }
      if (path.includes("/status/")) {
        return !!scopes.detail;
      }
      // Profile page heuristic
      return !!scopes.profile;
    }

    /**
     * Evaluate whether a tweet passes the rate filter thresholds.
     * Never hides the primary permalink tweet on a `/status/<id>` page.
     */
    shouldHideTweet(metrics, settings) {
      if (!this.isCurrentRouteInScope(settings)) return { hide: false, reason: null };
      if (!metrics || !metrics.views || metrics.views <= 0) return { hide: false, reason: null };

      // Do not hide the focal permalink tweet itself on detail pages
      const statusMatch = window.location.pathname.match(/\/status\/(\d+)/);
      if (statusMatch && statusMatch[1] === String(metrics.id)) {
        return { hide: false, reason: null };
      }

      const textLength = (metrics.text || "").length;
      const isLongPost = textLength >= 600;
      const minViewsPerMin = isLongPost
        ? Number(settings.minViewsPerMinLong ?? 5)
        : Number(settings.minViewsPerMinShort ?? 10);
      const minTotalViews = Number(settings.minTotalViews ?? 500);

      const viewsPerMin = (metrics.viewsPerHour || 0) / 60;

      if (metrics.views < minTotalViews) {
        return {
          hide: true,
          reason: `总浏览量 (${metrics.views}) < 阈值 (${minTotalViews})`
        };
      }

      if (viewsPerMin < minViewsPerMin) {
        return {
          hide: true,
          reason: `流速 (${viewsPerMin.toFixed(1)}/min) < ${isLongPost ? "长文" : "短推"}阈值 (${minViewsPerMin}/min)`
        };
      }

      return { hide: false, reason: null };
    }
  }

  window.XVMRateFilter = new RateFilterEngine();
})();
