(function () {
  'use strict';
  var tries = 0;

  function recoverMainScript() {
    if (typeof window.goTo === 'function' && typeof window.render === 'function') return true;

    var scripts = document.querySelectorAll('script:not([src])');
    for (var i = 0; i < scripts.length; i++) {
      var text = scripts[i].textContent || '';
      if (text.indexOf('const pageTitles=') >= 0 && text.indexOf('function goTo(') >= 0 && text.indexOf('function render(') >= 0) {
        try {
          window.eval(text + '\n; window.goTo=goTo; window.render=render; window.currentPage=currentPage;');
          return typeof window.goTo === 'function' && typeof window.render === 'function';
        } catch (e) {
          return false;
        }
      }
    }
    return false;
  }

  function boot() {
    tries++;
    recoverMainScript();

    if (typeof window.goTo !== 'function' || typeof window.render !== 'function') {
      if (tries < 50) setTimeout(boot, 100);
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
