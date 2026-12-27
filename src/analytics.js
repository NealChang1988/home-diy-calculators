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

  var cleanLocation = cleanUrl(location.href);
  var cleanReferrer = document.referrer ? cleanUrl(document.referrer) : "";

  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  gtag("set", "allow_google_signals", false);
  gtag("set", "allow_ad_personalization_signals", false);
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
  });

  function toolSlug() {
    var tagged = document.body && document.body.dataset ? document.body.dataset.tool : "";
    if (tagged) return tagged;
    var path = location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/") return "paver";
    if (path === "/about" || path === "/about.html") return "about";
    if (path === "/privacy" || path === "/privacy.html") return "privacy";
    return path.replace(/^\//, "").replace(/\/$/, "") || "unknown";
  }

  function baseParams() {
    return {
      tool_page: toolSlug(),
      site_language: "en",
      page_location: cleanLocation,
      page_referrer: cleanReferrer,
    };
  }

  var pageViewSent = false;
  function sendPageView() {
    if (pageViewSent) return;
    pageViewSent = true;
    gtag("set", "page_location", cleanLocation);
    gtag("set", "page_referrer", cleanReferrer);
    gtag("event", "page_view", baseParams());
  }

  window.diyTrack = function (name, extra) {
    if (!name) return;
    var params = baseParams();
    if (extra && typeof extra === "object") {
      Object.keys(extra).forEach(function (key) {
        params[key] = extra[key];
      });
    }
    gtag("event", name, params);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", sendPageView);
  } else {
    sendPageView();
  }
})();
