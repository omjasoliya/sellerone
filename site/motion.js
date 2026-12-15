/* SellerOne · gentle motion for the marketing pages only: smooth scrolling (Lenis) and scroll animations (GSAP).
   Tools and the assistant do not load this. It does nothing for visitors who ask their device for reduced motion,
   and the page stays fully readable if any of it fails to load. */
(function () {
  var root = document.documentElement;
  function showAll() {
    document.querySelectorAll('.reveal').forEach(function (e) {
      e.classList.add('in');
    });
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // the page's own simple reveal takes over
  if (!window.gsap || !window.ScrollTrigger) return showAll();
  var gsap = window.gsap,
    ST = window.ScrollTrigger;
  gsap.registerPlugin(ST);
  window.S1Motion = true;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---- smooth scrolling: mouse and trackpad only, touch keeps the phone's own scrolling ---- */
  var lenis = null;
  if (window.Lenis && fine) {
    try {
      lenis = new window.Lenis({ duration: 1.05, smoothWheel: true, syncTouch: false, anchors: false });
      lenis.on('scroll', ST.update);
      gsap.ticker.add(function (t) {
        lenis.raf(t * 1000);
      });
      gsap.ticker.lagSmoothing(0);
      // links to a place on the same page glide there
      document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href*="#"]');
        if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
        var u = new URL(a.href, location.href);
        var norm = function (x) {
          return x
            .replace(/index\.html$/, '')
            .replace(/\.html$/, '')
            .replace(/\/$/, '');
        };
        if (norm(u.pathname) !== norm(location.pathname) || !u.hash || u.hash === '#') return;
        var t = document.getElementById(decodeURIComponent(u.hash.slice(1)));
        if (!t) return;
        e.preventDefault();
        lenis.scrollTo(t, { offset: -90 });
        history.pushState(null, '', u.hash);
      });
      // the open phone menu must not scroll the page behind it
      new MutationObserver(function () {
        root.classList.contains('menu-open') ? lenis.stop() : lenis.start();
      }).observe(root, { attributes: true, attributeFilter: ['class'] });
    } catch (e) {
      lenis = null;
    }
  }

  /* ---- first screen: the headline, text and buttons arrive one after another ---- */
  var intro = gsap.utils.toArray(
    '.hh-copy > *, .page-hero > .tag, .page-hero > h1, .page-hero > p, .page-hero > .btn, .page-hero > .ameta'
  );
  if (intro.length)
    gsap.from(intro, {
      opacity: 0,
      y: 26,
      duration: 0.8,
      ease: 'power3.out',
      stagger: 0.09,
      delay: 0.05,
      clearProps: 'all',
    });
  var art = document.querySelector('.hh-art');
  if (art) gsap.from(art, { opacity: 0, scale: 0.96, duration: 1, ease: 'power2.out', delay: 0.1, clearProps: 'all' });

  /* ---- sections rise into view, neighbours in a short wave ---- */
  gsap.set('.reveal', { opacity: 0, y: 30 });
  ST.batch('.reveal', {
    start: 'top 90%',
    once: true,
    onEnter: function (els) {
      gsap.to(els, {
        opacity: 1,
        y: 0,
        duration: 0.85,
        ease: 'power3.out',
        stagger: 0.08,
        overwrite: true,
        onComplete: function () {
          els.forEach(function (e) {
            e.classList.add('in');
            gsap.set(e, { clearProps: 'opacity,transform,visibility' });
          });
        },
      });
    },
  });

  /* ---- the home picture drifts a little as you scroll (desktop only, it is only decoration) ---- */
  if (fine && art) {
    var blob = art.querySelector('.hh-blob'),
      cuts = art.querySelectorAll('.hh-cut');
    if (blob)
      gsap.to(blob, {
        yPercent: -8,
        ease: 'none',
        scrollTrigger: { trigger: art, start: 'top 70%', end: 'bottom top', scrub: 0.6 },
      });
    cuts.forEach(function (c, i) {
      gsap.to(c, {
        y: -14 - i * 8,
        ease: 'none',
        scrollTrigger: { trigger: art, start: 'top 70%', end: 'bottom top', scrub: 0.6 },
      });
    });
  }

  /* ---- a thin reading-progress line under the very top of the page ---- */
  var bar = document.createElement('div');
  bar.className = 's1-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  gsap.to(bar, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.2 },
  });

  window.addEventListener('load', function () {
    ST.refresh();
  });
})();
