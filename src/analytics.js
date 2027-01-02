(function () {
  var MEASUREMENT_ID = "G-CNM8XWJQTW";
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  function cleanUrl(href) {
    try {
      var url = new URL(href, location.origin);
      return url.origin + url.pathname;
    } catch (error) {
      return "";
    }
  }

  function toolSlug() {
    var tagged = document.body && document.body.dataset ? document.body.dataset.tool : "";
    if (tagged) return tagged;
    var path = location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/") return "paver";
    if (path === "/about" || path === "/about.html") return "about";
    if (path === "/privacy" || path === "/privacy.html") return "privacy";
    return path.replace(/^\//, "").replace(/\/$/, "") || "unknown";
  }

  function currentCleanLocation() {
    return cleanUrl(location.href);
  }

  function currentCleanReferrer() {
    return document.referrer ? cleanUrl(document.referrer) : "";
  }

  function baseParams() {
    return {
      tool_page: toolSlug(),
      site_language: "en",
      page_location: currentCleanLocation(),
      page_referrer: currentCleanReferrer(),
    };
  }

  var started = false;
  var pageViewSent = false;
  var pending = [];

  function sendPageView() {
    if (pageViewSent) return;
    pageViewSent = true;
    var params = baseParams();
    gtag("set", "page_location", params.page_location);
    gtag("set", "page_referrer", params.page_referrer);
    gtag("event", "page_view", params);
  }

  function emit(name, extra) {
    var params = baseParams();
    if (extra && typeof extra === "object") {
      Object.keys(extra).forEach(function (key) {
        params[key] = extra[key];
      });
    }
    gtag("event", name, params);
  }

  function startAnalytics() {
    if (started) return;
    started = true;

    var cleanLocation = currentCleanLocation();
    var cleanReferrer = currentCleanReferrer();
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + MEASUREMENT_ID;
    document.head.appendChild(script);

    gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted",
    });
    gtag("set", "allow_google_signals", false);
    gtag("set", "allow_ad_personalization_signals", false);
    gtag("set", "send_page_view", false);
    gtag("set", "page_location", cleanLocation);
    gtag("set", "page_referrer", cleanReferrer);
    gtag("js", new Date());
    gtag("config", MEASUREMENT_ID, {
      send_page_view: false,
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: cleanLocation,
      page_referrer: cleanReferrer,
      npa: true,
    });
    sendPageView();
    pending.splice(0).forEach(function (item) {
      emit(item[0], item[1]);
    });
  }

  window.diyTrack = function (name, extra) {
    if (!name) return;
    if (!started) {
      pending.push([name, extra]);
      return;
    }
    emit(name, extra);
  };

  function schedule() {
    window.setTimeout(startAnalytics, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", schedule);
  } else {
    schedule();
  }
})();
