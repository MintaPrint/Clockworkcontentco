// Sets the nav's colours to suit the section under it: clear over the home
// page hero, dark over dark sections, white over light ones.
(() => {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const sections = Array.from(document.querySelectorAll('[data-tone]'));
  let queued = false;
  const check = () => {
    queued = false;
    const y = nav.offsetHeight / 2;
    let tone = 'light';
    for (const s of sections) {
      const r = s.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) { tone = s.dataset.tone; break; }
    }
    if (document.body.dataset.nav !== tone) document.body.dataset.nav = tone;
  };
  // the logo's hands turn as you scroll
  const root = document.documentElement;
  const spin = () => { const a = scrollY * 0.12; root.style.setProperty('--bm-min', a.toFixed(1) + 'deg'); root.style.setProperty('--bm-hour', (a / 12).toFixed(2) + 'deg'); };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { check(); spin(); }); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  check(); spin();
})();

// Cookie choice. Google Analytics loads only after the visitor clicks Accept
// (see the Google tag in each page's head). The choice is kept in this browser,
// and Cookie settings at the foot of every page shows the bar again.
(() => {
  const KEY = 'cw-cookies';
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  const bar = document.createElement('div');
  bar.className = 'cookie-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Cookie choice');
  bar.hidden = true;
  bar.innerHTML = '<p>We would like to use Google Analytics cookies to see how people use this site. They stay off unless you click Accept. <a href="privacy.html#cookies">Privacy notice</a></p>' +
    '<div class="cookie-actions"><button type="button" class="btn btn-sm" data-choice="accepted">Accept</button><button type="button" class="btn btn-sm" data-choice="rejected">Reject</button></div>';
  document.body.prepend(bar);
  // removes Google Analytics cookies left from an earlier visit
  const clearAnalyticsCookies = () => {
    const host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').map(c => c.trim().split('=')[0]).filter(n => /^_ga/.test(n)).forEach(n => {
      document.cookie = n + '=; Max-Age=0; path=/';
      document.cookie = n + '=; Max-Age=0; path=/; domain=' + host;
      document.cookie = n + '=; Max-Age=0; path=/; domain=.' + host;
    });
  };
  const choose = (value) => {
    try { localStorage.setItem(KEY, value); } catch (e) {}
    bar.hidden = true;
    if (value === 'accepted') {
      if (window.cwLoadAnalytics) window.cwLoadAnalytics();
    } else {
      if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });
      clearAnalyticsCookies();
    }
  };
  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-choice]');
    if (button) choose(button.dataset.choice);
  });
  document.querySelectorAll('[data-cookie-settings]').forEach((button) => {
    button.addEventListener('click', () => { bar.hidden = false; bar.querySelector('button').focus(); });
  });
  if (saved !== 'accepted' && saved !== 'rejected') bar.hidden = false;
  if (saved === 'rejected') clearAnalyticsCookies();
})();
