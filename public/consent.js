(function () {
  var KEY = 'analytics';
  var BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
  var TOKEN = '29aa361a3730478cb7a28d10045ec780';

  function loadBeacon() {
    var s = document.createElement('script');
    s.type = 'module';
    s.src = BEACON;
    s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
    document.body.appendChild(s);
  }

  function dismiss(banner) {
    banner.style.transform = 'translateY(100%)';
    banner.style.opacity = '0';
    setTimeout(function () { banner.remove(); }, 300);
  }

  var decision = localStorage.getItem(KEY);
  if (decision === 'accepted') { loadBeacon(); return; }
  if (decision === 'declined') { return; }

  document.addEventListener('DOMContentLoaded', function () {
    var banner = document.getElementById('consent-banner');
    if (!banner) return;
    banner.removeAttribute('hidden');

    document.getElementById('consent-accept').addEventListener('click', function () {
      localStorage.setItem(KEY, 'accepted');
      loadBeacon();
      dismiss(banner);
    });

    document.getElementById('consent-decline').addEventListener('click', function () {
      localStorage.setItem(KEY, 'declined');
      dismiss(banner);
    });
  });
})();
