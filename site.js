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
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  check();
})();
