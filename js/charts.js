/* ==========================================================================
   CashFlow — charts.js  (GRAFIK)
   Tiga grafik SVG yang digambar sendiri tanpa library:
   - renderBarChart   : pemasukan vs pengeluaran (batang)
   - renderDonutChart : persentase pengeluaran per kategori (donat)
   - renderLineChart  : tren pemasukan dan pengeluaran (garis melengkung)
   Semua angka berasal dari data transaksi yang dikirim app.js.
   Gerakan (batang tumbuh, donat terisi, garis tergambar) diatur di animations.css.
   ========================================================================== */
const CashFlowCharts = (function (Logic) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let uniqueId = 0;
  // Tooltip disediakan app.js lewat setTooltip(); bawaan: tidak melakukan apa-apa.
  let tooltip = { show: function () {}, hide: function () {} };

  function setTooltip(handler) {
    if (handler && typeof handler.show === 'function' && typeof handler.hide === 'function') tooltip = handler;
  }

  function svg(name, attrs, parent) {
    const node = document.createElementNS(SVG_NS, name);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] !== null && attrs[key] !== undefined) node.setAttribute(key, attrs[key]);
      });
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function clear(container) {
    while (container.firstChild) container.removeChild(container.firstChild);
  }

  function round(value) { return Math.round(value * 100) / 100; }

  // Membulatkan nilai tertinggi ke angka "enak" untuk sumbu (1, 2, 2.5, 5, 10 x 10^n).
  function niceMax(value) {
    if (!(value > 0)) return 1;
    const power = Math.pow(10, Math.floor(Math.log10(value)));
    const scaled = value / power;
    const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10;
    return nice * power;
  }

  function seriesRows(item) {
    return [
      { color: '#8FD8B4', label: 'Pemasukan', value: Logic.formatCurrency(item.income) },
      { color: '#F78FB3', label: 'Pengeluaran', value: Logic.formatCurrency(item.expense) }
    ];
  }

  // Mouse: tooltip mengikuti kursor. Sentuhan: tooltip muncul saat diketuk lalu hilang sendiri.
  function bindTooltip(node, getContent) {
    node.addEventListener('pointerenter', function (event) {
      if (event.pointerType !== 'touch') tooltip.show(getContent(event), event.clientX, event.clientY);
    });
    node.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'touch') tooltip.show(getContent(event), event.clientX, event.clientY);
    });
    node.addEventListener('pointerleave', function (event) {
      if (event.pointerType !== 'touch') tooltip.hide();
    });
    node.addEventListener('click', function (event) {
      tooltip.show(getContent(event), event.clientX, event.clientY, { autoHide: 2600 });
    });
  }

  function drawGrid(root, box, maxValue) {
    for (let step = 0; step <= 4; step++) {
      const y = round(box.top + box.height - (box.height * step) / 4);
      svg('line', { 'class': step === 0 ? 'chart__axis' : 'chart__grid', x1: box.left, x2: box.left + box.width, y1: y, y2: y }, root);
      const label = svg('text', { x: box.left - 8, y: y + 4, 'text-anchor': 'end' }, root);
      label.textContent = Logic.formatCompact((maxValue * step) / 4);
    }
  }

  function prepare(container, options, minHeight) {
    clear(container);
    container.classList.toggle('chart--static', options.animate === false);
    const width = Math.max(Math.floor(container.clientWidth) || 0, 260);
    const height = options.height || minHeight;
    const root = svg('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      width: width,
      height: height,
      role: 'img',
      'aria-label': options.ariaLabel || 'Grafik'
    });
    return { root: root, width: width, height: height };
  }

  /* ------------------------------------------------------------------------
     Grafik batang: groups = [{ label, fullLabel, income, expense }]
     ------------------------------------------------------------------------ */
  function renderBarChart(container, groups, options) {
    const opts = options || {};
    const stage = prepare(container, opts, 240);
    const root = stage.root;
    const box = { top: 14, left: 52, width: stage.width - 52 - 8, height: stage.height - 14 - 30 };
    const highest = groups.reduce(function (max, g) { return Math.max(max, g.income, g.expense); }, 0);
    const maxValue = niceMax(highest);

    drawGrid(root, box, maxValue);

    const band = box.width / Math.max(groups.length, 1);
    const barWidth = Math.max(6, Math.min(24, band * 0.28));
    const gap = Math.min(6, barWidth * 0.3);
    const labelStep = band < 36 ? 2 : 1;

    groups.forEach(function (group, index) {
      const center = box.left + band * index + band / 2;
      const bars = [
        { kind: 'income', value: group.income, x: center - gap / 2 - barWidth },
        { kind: 'expense', value: group.expense, x: center + gap / 2 }
      ];
      bars.forEach(function (bar, k) {
        if (!(bar.value > 0)) return;
        const barHeight = Math.max(4, (box.height * bar.value) / maxValue);
        const rect = svg('rect', {
          'class': 'chart__bar chart__bar--' + bar.kind,
          x: round(bar.x),
          y: round(box.top + box.height - barHeight),
          width: round(barWidth),
          height: round(barHeight),
          rx: round(Math.min(barWidth / 2, 8, barHeight / 2))
        }, root);
        rect.style.setProperty('--i', String(index * 2 + k));
      });

      if (index % labelStep === 0) {
        const text = svg('text', { x: round(center), y: stage.height - 8, 'text-anchor': 'middle' }, root);
        text.textContent = group.label;
      }

      const hit = svg('rect', {
        'class': 'chart__hit',
        x: round(box.left + band * index + 2),
        y: box.top,
        width: round(Math.max(band - 4, 4)),
        height: box.height,
        rx: 12
      }, root);
      bindTooltip(hit, function () {
        return { title: group.fullLabel || group.label, rows: seriesRows(group) };
      });
    });

    container.appendChild(root);
    return true;
  }

  /* ------------------------------------------------------------------------
     Grafik donat: segments = [{ label, value, color, percent }]
     Mengembalikan false kalau totalnya nol (pemanggil menampilkan empty state).
     ------------------------------------------------------------------------ */
  function renderDonutChart(container, segments, options) {
    const opts = options || {};
    clear(container);
    container.classList.toggle('chart--static', opts.animate === false);
    const total = segments.reduce(function (sum, s) { return sum + s.value; }, 0);
    if (!(total > 0)) return false;

    const center = 100;
    const radius = 74;
    const thickness = 26;
    const circumference = 2 * Math.PI * radius;
    const maskId = 'cashflowDonutMask' + (++uniqueId);
    const turn = 'rotate(-90 ' + center + ' ' + center + ')';

    const root = svg('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': opts.ariaLabel || 'Grafik donat' });

    // Mask berbentuk cincin yang "terbuka" searah jarum jam: inilah animasi pengisian donat.
    const defs = svg('defs', null, root);
    const mask = svg('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 200, height: 200 }, defs);
    const reveal = svg('circle', {
      'class': 'chart__reveal',
      cx: center, cy: center, r: radius,
      fill: 'none', stroke: '#fff',
      'stroke-width': thickness + 14,
      'stroke-dasharray': round(circumference) + ' ' + round(circumference),
      transform: turn
    }, mask);
    reveal.style.setProperty('--c', String(round(circumference)));

    svg('circle', { cx: center, cy: center, r: radius, fill: 'none', stroke: '#FBEAF1', 'stroke-width': thickness }, root);

    const ring = svg('g', { mask: 'url(#' + maskId + ')' }, root);
    let offset = 0;
    segments.forEach(function (segment) {
      const length = (circumference * segment.value) / total;
      const spacing = segments.length > 1 ? Math.min(3, length * 0.3) : 0;
      const arc = svg('circle', {
        'class': 'chart__segment',
        cx: center, cy: center, r: radius,
        stroke: segment.color,
        'stroke-width': thickness,
        'stroke-dasharray': round(Math.max(length - spacing, 0.5)) + ' ' + round(circumference),
        'stroke-dashoffset': round(-offset),
        transform: turn
      }, ring);
      bindTooltip(arc, function () {
        return {
          title: segment.label,
          rows: [{ color: segment.color, label: Math.round((segment.value / total) * 100) + '%', value: Logic.formatCurrency(segment.value) }]
        };
      });
      offset += length;
    });

    const centerGroup = svg('g', { 'class': 'chart__center' }, root);
    const caption = svg('text', { 'class': 'chart__donut-label', x: center, y: center - 6, 'text-anchor': 'middle' }, centerGroup);
    caption.textContent = opts.centerLabel || 'Total';
    const amount = svg('text', { 'class': 'chart__donut-value', x: center, y: center + 14, 'text-anchor': 'middle' }, centerGroup);
    amount.textContent = 'Rp ' + Logic.formatCompact(total);

    container.appendChild(root);
    return true;
  }

  /* ------------------------------------------------------------------------
     Grafik garis: points = [{ label, fullLabel, income, expense }]
     ------------------------------------------------------------------------ */

  // Kurva halus yang tidak "melenceng" melewati titik data (monotone cubic interpolation).
  function smoothPath(points) {
    const n = points.length;
    if (n === 0) return '';
    if (n === 1) return 'M' + round(points[0].x) + ',' + round(points[0].y);
    if (n === 2) {
      return 'M' + round(points[0].x) + ',' + round(points[0].y) + 'L' + round(points[1].x) + ',' + round(points[1].y);
    }
    const dx = [];
    const slope = [];
    const tangent = [];
    for (let i = 0; i < n - 1; i++) {
      dx[i] = points[i + 1].x - points[i].x;
      slope[i] = (points[i + 1].y - points[i].y) / dx[i];
    }
    tangent[0] = slope[0];
    tangent[n - 1] = slope[n - 2];
    for (let i = 1; i < n - 1; i++) {
      tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
      if (slope[i] === 0) {
        tangent[i] = 0;
        tangent[i + 1] = 0;
        continue;
      }
      const a = tangent[i] / slope[i];
      const b = tangent[i + 1] / slope[i];
      const size = a * a + b * b;
      if (size > 9) {
        const k = 3 / Math.sqrt(size);
        tangent[i] = k * a * slope[i];
        tangent[i + 1] = k * b * slope[i];
      }
    }
    let d = 'M' + round(points[0].x) + ',' + round(points[0].y);
    for (let i = 0; i < n - 1; i++) {
      d += 'C' + round(points[i].x + dx[i] / 3) + ',' + round(points[i].y + (tangent[i] * dx[i]) / 3) +
        ',' + round(points[i + 1].x - dx[i] / 3) + ',' + round(points[i + 1].y - (tangent[i + 1] * dx[i]) / 3) +
        ',' + round(points[i + 1].x) + ',' + round(points[i + 1].y);
    }
    return d;
  }

  function renderLineChart(container, points, options) {
    const opts = options || {};
    const stage = prepare(container, opts, 270);
    const root = stage.root;
    const box = { top: 16, left: 52, width: stage.width - 52 - 14, height: stage.height - 16 - 30 };
    const count = points.length;
    const highest = points.reduce(function (max, p) { return Math.max(max, p.income, p.expense); }, 0);
    const maxValue = niceMax(highest);
    const baseY = box.top + box.height;

    function xAt(index) {
      return count <= 1 ? box.left + box.width / 2 : box.left + (box.width * index) / (count - 1);
    }
    function yAt(value) { return baseY - (box.height * value) / maxValue; }

    const defs = svg('defs', null, root);
    const gradients = {};
    [['income', '#8FD8B4'], ['expense', '#F78FB3']].forEach(function (entry) {
      const id = 'cashflowArea' + entry[0] + (++uniqueId);
      const gradient = svg('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      svg('stop', { offset: '0', 'stop-color': entry[1], 'stop-opacity': '0.42' }, gradient);
      svg('stop', { offset: '1', 'stop-color': entry[1], 'stop-opacity': '0' }, gradient);
      gradients[entry[0]] = id;
    });

    drawGrid(root, box, maxValue);

    // Label sumbu X: tampilkan secukupnya supaya tidak bertumpuk.
    const maxLabels = Math.max(2, Math.floor(box.width / 46));
    const labelStep = Math.max(1, Math.ceil(count / maxLabels));
    points.forEach(function (point, index) {
      const isLast = index === count - 1;
      const onStep = index % labelStep === 0;
      const lastHasRoom = isLast && (count - 1) % labelStep > labelStep * 0.5;
      if (!onStep && !lastHasRoom) return;
      const text = svg('text', { x: round(xAt(index)), y: stage.height - 8, 'text-anchor': 'middle' }, root);
      text.textContent = point.label;
    });

    const guide = svg('line', { 'class': 'chart__guide', x1: 0, x2: 0, y1: box.top, y2: baseY }, root);

    ['expense', 'income'].forEach(function (kind) {
      const coords = points.map(function (point, index) { return { x: xAt(index), y: yAt(point[kind]) }; });
      const line = smoothPath(coords);
      if (count > 1) {
        const area = line + 'L' + round(coords[count - 1].x) + ',' + round(baseY) + 'L' + round(coords[0].x) + ',' + round(baseY) + 'Z';
        svg('path', { 'class': 'chart__area', d: area, fill: 'url(#' + gradients[kind] + ')' }, root);
        svg('path', { 'class': 'chart__line chart__line--' + kind, d: line, pathLength: 1 }, root);
      }
      if (count <= 31) {
        points.forEach(function (point, index) {
          if (!(point[kind] > 0) && count > 1) return;
          const dot = svg('circle', {
            'class': 'chart__dot chart__dot--' + kind,
            cx: round(coords[index].x), cy: round(coords[index].y), r: 4
          }, root);
          dot.style.setProperty('--i', String(index));
        });
      }
    });

    // Area sentuh: cari titik terdekat dari posisi kursor.
    const overlay = svg('rect', {
      'class': 'chart__hit chart__hit--line',
      x: box.left - 8, y: box.top, width: box.width + 16, height: box.height, rx: 12
    }, root);
    overlay.style.fill = 'transparent';
    function nearestIndex(event) {
      const bounds = root.getBoundingClientRect();
      const scale = stage.width / (bounds.width || stage.width);
      const x = (event.clientX - bounds.left) * scale;
      if (count <= 1) return 0;
      const ratio = (x - box.left) / box.width;
      return Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
    }
    bindTooltip(overlay, function (event) {
      const index = nearestIndex(event);
      const x = round(xAt(index));
      guide.setAttribute('x1', x);
      guide.setAttribute('x2', x);
      guide.classList.add('is-visible');
      return { title: points[index].fullLabel || points[index].label, rows: seriesRows(points[index]) };
    });
    overlay.addEventListener('pointerleave', function () { guide.classList.remove('is-visible'); });

    container.appendChild(root);
    return true;
  }

  return {
    setTooltip: setTooltip,
    renderBarChart: renderBarChart,
    renderDonutChart: renderDonutChart,
    renderLineChart: renderLineChart
  };
})(CashFlowLogic);
