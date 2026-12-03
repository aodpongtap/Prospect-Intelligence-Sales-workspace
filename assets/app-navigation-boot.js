(function () {
  'use strict';
  var tries = 0;
  function boot() {
    tries++;
    if (typeof window.goTo !== 'function' || typeof window.render !== 'function') {
      if (tries < 40) setTimeout(boot, 100);
      return;
    }

    var sidebar = document.getElementById('sidebar');
    if (sidebar && !sidebar.__piNavBound) {
      sidebar.__piNavBound = true;
      sidebar.addEventListener('click', function (e) {
        var item = e.target && e.target.closest ? e.target.closest('.nav-item[data-page]') : null;
        if (!item) return;
        var page = item.getAttribute('data-page');
        if (page) window.goTo(page, true);
      });
    }

    var page = new URLSearchParams(location.search).get('page');
    if (page) window.goTo(page, false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
