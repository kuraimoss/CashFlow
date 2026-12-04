/* ==========================================================================
   CashFlow — animations.js  (ANIMASI INTERAKTIF)
   Gerakan looping (bunga, hati, maskot, koin) ditulis di css/animations.css.
   File ini mengurus bagian yang butuh JavaScript:
   - menyalakan/mematikan animasi dekoratif dan menghormati prefers-reduced-motion
   - menaburkan ornamen background dengan ukuran, kecepatan, dan jeda yang berbeda
   - menggandakan maskot celengan dan mengatur ekspresinya
   - angka yang menghitung naik/turun (count-up)
   - efek ripple tombol, confetti, tanda centang sukses, dan splash screen
   ========================================================================== */
const CashFlowAnimations = (function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const rootEl = document.documentElement;
  const reduceQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  let decorOn = true;   // animasi dekoratif menyala?
  let instant = false;  // true = semua gerakan dibuat instan (reduced motion)
  let mascotTemplate = null;

  /* ------------------------------------------------------------------------
     Pengaturan gerak
     setting: "auto" (ikuti perangkat) | "on" | "off"
     ------------------------------------------------------------------------ */
  function applyMotionSetting(setting) {
    const deviceReduced = Boolean(reduceQuery.matches);
    decorOn = setting === 'on' || (setting !== 'off' && !deviceReduced);
    instant = deviceReduced && setting !== 'on';
    rootEl.classList.toggle('motion-on', decorOn);
    rootEl.setAttribute('data-motion', decorOn ? 'on' : 'off');
    if (deviceReduced && setting === 'on') rootEl.setAttribute('data-motion-override', 'on');
    else rootEl.removeAttribute('data-motion-override');
    return decorOn;
  }

  function isDecorOn() { return decorOn; }
  function isInstant() { return instant; }
  function isDeviceReduced() { return Boolean(reduceQuery.matches); }

  function onDevicePreferenceChange(callback) {
    if (typeof reduceQuery.addEventListener === 'function') reduceQuery.addEventListener('change', callback);
    else if (typeof reduceQuery.addListener === 'function') reduceQuery.addListener(callback);
  }

  // Jeda animasi saat tab tidak terlihat supaya tidak membuang daya.
  function watchVisibility() {
    document.addEventListener('visibilitychange', function () {
      rootEl.classList.toggle('is-tab-hidden', document.hidden);
    });
  }

  /* ------------------------------------------------------------------------
     Background dekoratif
     ------------------------------------------------------------------------ */

  // Angka acak yang selalu sama urutannya, supaya tata letak ornamen konsisten.
  function seededRandom(seed) {
    let state = seed;
    return function () {
      state = (state + 0x6D2B79F5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function decoSvg(symbolId) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'deco');
    svg.setAttribute('viewBox', '0 0 24 24');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + symbolId);
    svg.appendChild(use);
    return svg;
  }

  // Kupu-kupu: sayap kiri, sayap kanan, dan badan adalah tiga lapisan SVG yang ditumpuk,
  // supaya kepakan sayap dianimasikan sebagai elemen HTML (ringan, dikerjakan GPU).
  function appendButterfly(item, color) {
    item.style.setProperty('--wing', color);
    const parts = [
      ['butterfly__wing butterfly__wing--l', 'path', { d: 'M19 16C14 4 4 2 3 9c-1 6 6 8 10 8-5 1-8 5-5 9 3 3 9-2 11-10z' }],
      ['butterfly__wing butterfly__wing--r', 'path', { d: 'M21 16c5-12 15-14 16-7 1 6-6 8-10 8 5 1 8 5 5 9-3 3-9-2-11-10z' }],
      ['butterfly__body', 'rect', { x: '19', y: '9', width: '2', height: '15', rx: '1', fill: '#8E7A91' }]
    ];
    parts.forEach(function (part) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', part[0]);
      svg.setAttribute('viewBox', '0 0 40 32');
      const shape = document.createElementNS(SVG_NS, part[1]);
      Object.keys(part[2]).forEach(function (name) { shape.setAttribute(name, part[2][name]); });
      svg.appendChild(shape);
      item.appendChild(svg);
    });
  }

  // Resep tiap jenis ornamen: ukuran (px), durasi gerak (detik), transparansi, warna.
  const DECOR = {
    flower: { size: [22, 46], dur: [14, 24], opacity: [0.5, 0.8], colors: ['#FFC1D8', '#E3CCF4', '#FFD9C2', '#FFFFFF'], symbol: 'd-flower' },
    heart: { size: [14, 28], dur: [5, 9], opacity: [0.45, 0.75], colors: ['#F9A8C4', '#F78FB3', '#DDBFEA', '#FFB9A3'], symbol: 'd-heart' },
    sparkle: { size: [10, 22], dur: [2.2, 4.6], opacity: [0.9, 1], colors: ['#FFFFFF', '#FFE29A', '#F9C6DA'], symbol: 'd-sparkle' },
    star: { size: [14, 24], dur: [7, 11], opacity: [0.6, 0.9], colors: ['#FFE29A', '#FFD0E2'], symbol: 'd-star' },
    bubble: { size: [18, 54], dur: [15, 28], opacity: [1, 1], colors: [] },
    particle: { size: [14, 26], dur: [9, 16], opacity: [0.8, 1], colors: [] },
    butterfly: { size: [30, 40], dur: [26, 38], opacity: [0.8, 0.9], colors: ['#F9A8C4', '#C9A8EA'] },
    cloud: { size: [96, 150], dur: [70, 110], opacity: [0.6, 0.8], colors: ['#FFFFFF'], symbol: 'd-cloud' },
    bow: { size: [26, 38], dur: [4, 7], opacity: [0.5, 0.7], colors: ['#F9A8C4', '#CDB4DB'], symbol: 'd-bow' }
  };
  const PLAN_DESKTOP = { flower: 6, heart: 7, sparkle: 10, star: 4, bubble: 7, particle: 8, butterfly: 2, cloud: 3, bow: 2 };
  const PLAN_MOBILE = { flower: 3, heart: 4, sparkle: 6, star: 2, bubble: 4, particle: 4, butterfly: 1, cloud: 2, bow: 1 };

  function between(range, random) { return range[0] + (range[1] - range[0]) * random(); }

  /** Mengisi background dengan ornamen. Di layar kecil jumlahnya dikurangi demi performa. */
  function buildBackground(container) {
    if (!container) return;
    container.textContent = '';
    const small = window.innerWidth < 700;
    const plan = small ? PLAN_MOBILE : PLAN_DESKTOP;
    const random = seededRandom(20261204);

    Object.keys(plan).forEach(function (type) {
      const recipe = DECOR[type];
      const total = plan[type];
      for (let i = 0; i < total; i++) {
        const item = document.createElement('span');
        item.className = 'bg-item bg-item--' + type;
        const size = Math.round(between(recipe.size, random));
        const duration = between(recipe.dur, random);
        item.style.width = size + 'px';
        item.style.height = size + 'px';
        // Sebar merata secara horizontal, acak secara vertikal.
        item.style.left = (((i + random()) / total) * 96).toFixed(2) + '%';
        if (type === 'cloud') {
          item.style.left = '';
          item.style.top = (4 + random() * 34).toFixed(2) + '%';
        } else if (type !== 'bubble') {
          item.style.top = (random() * 92).toFixed(2) + '%';
        }
        item.style.opacity = between(recipe.opacity, random).toFixed(2);
        item.style.setProperty('--dur', duration.toFixed(2) + 's');
        item.style.setProperty('--delay', (-random() * duration).toFixed(2) + 's');
        item.style.setProperty('--spin', (20 + random() * 18).toFixed(1) + 's');

        const color = recipe.colors.length ? recipe.colors[Math.floor(random() * recipe.colors.length)] : '';
        if (type === 'bubble' || type === 'particle') {
          item.appendChild(document.createElement('span'));
        } else if (type === 'butterfly') {
          appendButterfly(item, color);
        } else {
          item.style.color = color;
          item.appendChild(decoSvg(recipe.symbol));
        }
        container.appendChild(item);
      }
    });
    container.setAttribute('data-density', small ? 'mobile' : 'desktop');
  }

  /* ------------------------------------------------------------------------
     Maskot celengan
     ------------------------------------------------------------------------ */
  function initMascot() {
    const source = document.getElementById('mascotSource');
    if (!source) return;
    mascotTemplate = source.cloneNode(true);
    mascotTemplate.removeAttribute('id');
  }

  /** Membuat salinan maskot. options: { live: ikut berubah ekspresi mengikuti saldo } */
  function createMascot(options) {
    if (!mascotTemplate) return document.createElement('span');
    const opts = options || {};
    const mascot = mascotTemplate.cloneNode(true);
    mascot.setAttribute('data-mood', 'happy');
    mascot.setAttribute('aria-hidden', 'true');
    mascot.removeAttribute('role');
    mascot.removeAttribute('aria-label');
    if (opts.live) mascot.setAttribute('data-live-mood', '');
    return mascot;
  }

  /** Saldo negatif -> maskot khawatir ("sad"); selain itu tersenyum ("happy"). */
  function setMascotMood(mood) {
    document.querySelectorAll('.mascot[data-live-mood]').forEach(function (mascot) {
      mascot.setAttribute('data-mood', mood === 'sad' ? 'sad' : 'happy');
    });
  }

  function cheerMascots() {
    if (instant) return;
    document.querySelectorAll('.mascot[data-live-mood]').forEach(function (mascot) {
      mascot.classList.remove('is-cheering');
      void mascot.getBoundingClientRect();
      mascot.classList.add('is-cheering');
      setTimeout(function () { mascot.classList.remove('is-cheering'); }, 1000);
    });
  }

  /* ------------------------------------------------------------------------
     Count-up: angka bergerak halus dari nilai lama ke nilai baru.
     Hanya berjalan saat pertama tampil atau ketika nilainya berubah.
     ------------------------------------------------------------------------ */
  const numberStates = new WeakMap();

  function animateNumber(element, target, format, duration) {
    if (!element) return;
    const formatter = typeof format === 'function' ? format : String;
    let state = numberStates.get(element);
    if (!state) {
      state = { target: null, current: 0, frame: 0 };
      numberStates.set(element, state);
    }
    if (state.target === target) return; // tidak ada perubahan, tidak perlu animasi
    cancelAnimationFrame(state.frame);
    const from = state.current;
    state.target = target;

    if (instant || document.hidden || from === target) {
      state.current = target;
      element.textContent = formatter(target);
      return;
    }

    const total = duration || 950;
    const startTime = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - startTime) / total);
      const eased = 1 - Math.pow(1 - progress, 3);
      state.current = Math.round(from + (target - from) * eased);
      element.textContent = formatter(state.current);
      if (progress < 1) {
        state.frame = requestAnimationFrame(step);
      } else {
        state.current = target;
        element.textContent = formatter(target);
      }
    }
    state.frame = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------------
     Ripple saat tombol ditekan
     ------------------------------------------------------------------------ */
  function initRipple() {
    document.addEventListener('pointerdown', function (event) {
      if (instant || !event.target || typeof event.target.closest !== 'function') return;
      const button = event.target.closest('.btn, .icon-btn');
      if (!button || button.disabled) return;

      let ink = null;
      for (let i = 0; i < button.children.length; i++) {
        if (button.children[i].classList.contains('btn__ink')) ink = button.children[i];
      }
      if (!ink) {
        ink = document.createElement('span');
        ink.className = 'btn__ink';
        ink.setAttribute('aria-hidden', 'true');
        button.appendChild(ink);
      }

      const bounds = button.getBoundingClientRect();
      const size = Math.max(bounds.width, bounds.height) * 2.2;
      const dot = document.createElement('span');
      dot.className = 'ripple';
      dot.style.width = size + 'px';
      dot.style.height = size + 'px';
      dot.style.left = (event.clientX - bounds.left - size / 2) + 'px';
      dot.style.top = (event.clientY - bounds.top - size / 2) + 'px';
      ink.appendChild(dot);
      setTimeout(function () { dot.remove(); }, 750);
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     Perayaan saat transaksi berhasil disimpan
     ------------------------------------------------------------------------ */
  const PARTY_COLORS = ['#F78FB3', '#FFD6E7', '#CDB4DB', '#E9D5FF', '#FFD8BE', '#B8E8D1', '#FFE29A'];

  function launchConfetti(layer) {
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const originX = viewportW / 2;
    const originY = viewportH * 0.42;
    const total = viewportW < 700 ? 30 : 48;
    const spread = Math.min(viewportW, 900) * 0.34;

    for (let i = 0; i < total; i++) {
      const piece = document.createElement('span');
      const color = PARTY_COLORS[i % PARTY_COLORS.length];
      const isHeart = i % 6 === 0;
      piece.className = 'confetti' + (isHeart ? ' confetti--heart' : (i % 3 === 0 ? ' confetti--round' : ''));
      if (isHeart) {
        piece.style.color = color;
        piece.appendChild(decoSvg('d-heart'));
      } else {
        piece.style.background = color;
      }
      const angle = Math.random() * Math.PI * 2;
      const distance = 80 + Math.random() * spread;
      const midX = originX + Math.cos(angle) * distance;
      const midY = originY + Math.sin(angle) * distance * 0.7 - 70;
      const duration = 1.3 + Math.random() * 0.9;
      const delay = Math.random() * 0.18;
      piece.style.setProperty('--x0', originX.toFixed(1) + 'px');
      piece.style.setProperty('--y0', originY.toFixed(1) + 'px');
      piece.style.setProperty('--xm', midX.toFixed(1) + 'px');
      piece.style.setProperty('--ym', midY.toFixed(1) + 'px');
      piece.style.setProperty('--x1', (midX + (Math.random() - 0.5) * 140).toFixed(1) + 'px');
      piece.style.setProperty('--y1', (midY + 200 + Math.random() * 280).toFixed(1) + 'px');
      piece.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 1080) + 'deg');
      piece.style.setProperty('--dur', duration.toFixed(2) + 's');
      piece.style.setProperty('--delay', delay.toFixed(2) + 's');
      layer.appendChild(piece);
      setTimeout(function () { piece.remove(); }, (duration + delay) * 1000 + 120);
    }
  }

  /** Tanda centang beranimasi + bintang dan hati kecil + confetti pastel. */
  function celebrate() {
    const layer = document.getElementById('fxLayer');
    if (!layer || instant) return;

    const pop = document.createElement('div');
    pop.className = 'success-pop';

    const circle = document.createElement('div');
    circle.className = 'success-pop__circle';
    const check = document.createElementNS(SVG_NS, 'svg');
    check.setAttribute('class', 'success-pop__check');
    check.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    path.setAttribute('pathLength', '1');
    check.appendChild(path);
    circle.appendChild(check);
    pop.appendChild(circle);

    const bits = ['d-sparkle', 'd-heart', 'd-star', 'd-heart', 'd-sparkle', 'd-heart', 'd-star', 'd-heart'];
    bits.forEach(function (symbol, index) {
      const bit = document.createElement('span');
      bit.className = 'success-pop__bit';
      const angle = (Math.PI * 2 * index) / bits.length - Math.PI / 2;
      bit.style.setProperty('--tx', Math.round(Math.cos(angle) * 96) + 'px');
      bit.style.setProperty('--ty', Math.round(Math.sin(angle) * 96) + 'px');
      bit.style.setProperty('--rot', (index % 2 ? 50 : -40) + 'deg');
      bit.style.color = PARTY_COLORS[(index * 2) % PARTY_COLORS.length];
      bit.appendChild(decoSvg(symbol));
      pop.appendChild(bit);
    });

    layer.appendChild(pop);
    setTimeout(function () { pop.remove(); }, 1900);
    if (decorOn) launchConfetti(layer);
    cheerMascots();
  }

  /* ------------------------------------------------------------------------
     Splash screen: tampil sekitar 1,5 detik saat aplikasi dibuka
     ------------------------------------------------------------------------ */
  function runSplash(onReveal) {
    const splash = document.getElementById('splash');
    if (!splash) {
      onReveal();
      return;
    }
    const minimum = instant ? 400 : 1500;
    const wait = Math.max(200, minimum - performance.now());
    setTimeout(function () {
      onReveal();
      splash.classList.add('splash--hide');
      setTimeout(function () { splash.remove(); }, 700);
    }, wait);
  }

  /* ------------------------------------------------------------------------
     Lain-lain
     ------------------------------------------------------------------------ */

  /** Kalimat motivasi berganti otomatis dengan efek fade. */
  function startQuoteRotator(element, quotes, intervalMs) {
    if (!element || !quotes || quotes.length < 2) return;
    let index = 0;
    setInterval(function () {
      if (document.hidden || element.offsetParent === null) return;
      element.classList.add('is-changing');
      setTimeout(function () {
        index = (index + 1) % quotes.length;
        element.textContent = quotes[index];
        element.classList.remove('is-changing');
      }, instant ? 0 : 600);
    }, intervalMs || 5200);
  }

  /** Memberi nomor urut (--i) supaya kartu muncul bergantian (staggered entrance). */
  function assignStagger() {
    const groups = document.querySelectorAll(
      '.page, .summary-grid, .dash-grid, .stat-grid, .report-grid, .about-stack, .quick-actions, .tech-grid, .steps-grid'
    );
    groups.forEach(function (group) {
      Array.prototype.forEach.call(group.children, function (child, index) {
        child.style.setProperty('--i', String(Math.min(index, 8)));
      });
    });
  }

  return {
    applyMotionSetting: applyMotionSetting,
    isDecorOn: isDecorOn,
    isInstant: isInstant,
    isDeviceReduced: isDeviceReduced,
    onDevicePreferenceChange: onDevicePreferenceChange,
    watchVisibility: watchVisibility,
    buildBackground: buildBackground,
    initMascot: initMascot,
    createMascot: createMascot,
    setMascotMood: setMascotMood,
    animateNumber: animateNumber,
    initRipple: initRipple,
    celebrate: celebrate,
    runSplash: runSplash,
    startQuoteRotator: startQuoteRotator,
    assignStagger: assignStagger
  };
})();
