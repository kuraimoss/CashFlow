/* ==========================================================================
   CashFlow — app.js  (TAMPILAN DAN INTERAKSI)
   Menghubungkan data (storage.js), logika (logic.js), grafik (charts.js),
   dan animasi (animations.js) dengan halaman HTML.

   Alur umum:
   pengguna mengisi form -> validateTransaction() -> addTransaction()
   -> saveTransactions() ke LocalStorage -> calculateSummary()
   -> renderDashboard() / renderTransactions() / renderReports()

   Keamanan: teks dari pengguna SELALU ditampilkan lewat textContent
   (tidak pernah innerHTML), jadi HTML/JavaScript yang diketik pengguna
   tidak akan pernah dijalankan.
   ========================================================================== */
(function () {
  'use strict';

  const Logic = CashFlowLogic;
  const Store = CashFlowStorage;
  const Charts = CashFlowCharts;
  const Anim = CashFlowAnimations;

  const formatCurrency = Logic.formatCurrency;
  const formatDate = Logic.formatDate;
  const validateTransaction = Logic.validateTransaction;
  const calculateSummary = Logic.calculateSummary;
  const calculateBalance = Logic.calculateBalance;
  const filterTransactions = Logic.filterTransactions;
  const loadTransactions = Store.loadTransactions;
  const addTransaction = Store.addTransaction;
  const editTransaction = Store.editTransaction;
  const deleteTransaction = Store.deleteTransaction;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PAGES = {
    dashboard: 'Dashboard',
    tambah: 'Tambah Transaksi',
    riwayat: 'Riwayat Transaksi',
    laporan: 'Laporan Keuangan',
    tentang: 'Tentang Aplikasi'
  };
  const QUOTES = [
    'Sedikit demi sedikit, keuanganmu jadi lebih baik!',
    'Every little saving counts.',
    'Belanja boleh, jangan lupa menabung ya!',
    'Small steps, better finances.',
    'Catat hari ini, tenang di akhir bulan.'
  ];
  const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

  // Seluruh keadaan aplikasi ada di sini.
  const state = {
    transactions: [],
    page: null,
    settings: { motion: 'auto', csvSeparator: 'auto', nickname: '' },
    history: { search: '', type: 'all', category: 'all', month: 'all', sort: 'newest' },
    reportPeriod: 'this-month',
    flashId: null,     // id transaksi yang baru disimpan (diberi kilau sesaat)
    addForm: null
  };

  /* ------------------------------------------------------------------------
     Alat bantu DOM
     ------------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  /** Membuat elemen. props.text selalu masuk sebagai textContent (aman dari HTML berbahaya). */
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        const value = props[key];
        if (value === null || value === undefined || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'dataset') Object.keys(value).forEach(function (name) { node.dataset[name] = value[name]; });
        else if (key.slice(0, 2) === 'on' && typeof value === 'function') node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? '' : String(value));
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function icon(symbolId, extraClass) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function replaceChildren(node, children) {
    node.textContent = '';
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
  }

  function categoryIcon(category) {
    const box = el('span', { 'class': 'cat-icon', 'aria-hidden': 'true' }, [icon(category.icon)]);
    box.style.setProperty('--cat-bg', category.soft);
    box.style.setProperty('--cat-ink', category.ink);
    return box;
  }

  function fallbackCategory() {
    return { id: 'lainnya', label: 'Lainnya', icon: 'i-cat-other', soft: '#EFE6EA', ink: '#7A6072', chart: '#D9C7CF' };
  }

  function debounce(fn, wait) {
    let timer = 0;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(null, args); }, wait);
    };
  }

  function refreshData() {
    state.transactions = Store.getTransactions();
  }

  /* ------------------------------------------------------------------------
     Toast notification
     ------------------------------------------------------------------------ */
  function showToast(message, type, duration) {
    const kind = type || 'success';
    const life = duration || 3400;
    const region = $('toastRegion');
    const icons = { success: 'i-check', info: 'i-sparkle', warn: 'i-warning', error: 'i-warning' };
    const toast = el('div', { 'class': 'toast toast--' + kind, role: kind === 'error' ? 'alert' : 'status' });
    toast.style.setProperty('--toast-duration', life + 'ms');

    function dismiss() {
      clearTimeout(timer);
      if (!toast.isConnected || toast.classList.contains('is-leaving')) return;
      toast.classList.add('is-leaving');
      setTimeout(function () { toast.remove(); }, 320);
    }

    toast.appendChild(el('span', { 'class': 'toast__icon' }, [icon(icons[kind] || 'i-check')]));
    toast.appendChild(el('p', { 'class': 'toast__text', text: message }));
    toast.appendChild(el('button', { type: 'button', 'class': 'toast__close', 'aria-label': 'Tutup notifikasi', onclick: dismiss }, [icon('i-close')]));
    toast.appendChild(el('span', { 'class': 'toast__bar', 'aria-hidden': 'true' }));
    region.appendChild(toast);
    while (region.children.length > 3) region.removeChild(region.firstElementChild);
    const timer = setTimeout(dismiss, life);
    return toast;
  }

  /* ------------------------------------------------------------------------
     Tooltip (dipakai grafik dan tombol icon)
     ------------------------------------------------------------------------ */
  const tooltip = {
    timer: 0,
    show: function (content, x, y, options) {
      const box = $('tooltip');
      clearTimeout(tooltip.timer);
      box.textContent = '';
      if (typeof content === 'string') {
        box.appendChild(document.createTextNode(content));
      } else if (content) {
        if (content.title) box.appendChild(el('p', { 'class': 'tooltip__title', text: content.title }));
        (content.rows || []).forEach(function (row) {
          const dot = el('span', { 'class': 'tooltip__dot' });
          dot.style.background = row.color;
          box.appendChild(el('p', { 'class': 'tooltip__row' }, [dot, row.label + ': ' + row.value]));
        });
      }
      const wasHidden = box.hidden;
      box.hidden = false;
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      let left = Math.max(8, Math.min(x - width / 2, window.innerWidth - width - 8));
      let top = y - height - 14;
      let placement = 'above';
      if (top < 8) {
        top = y + 18;
        placement = 'below';
      }
      box.style.left = Math.round(left) + 'px';
      box.style.top = Math.round(top) + 'px';
      box.setAttribute('data-placement', placement);
      if (wasHidden) {
        box.classList.remove('is-visible');
        void box.offsetWidth;
        box.classList.add('is-visible');
      }
      if (options && options.autoHide) tooltip.timer = setTimeout(tooltip.hide, options.autoHide);
    },
    hide: function () {
      clearTimeout(tooltip.timer);
      const box = $('tooltip');
      box.hidden = true;
      box.classList.remove('is-visible');
    }
  };

  function initTooltips() {
    const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    function showFor(target) {
      const bounds = target.getBoundingClientRect();
      tooltip.show(target.getAttribute('data-tooltip'), bounds.left + bounds.width / 2, bounds.top);
    }
    document.addEventListener('mouseover', function (event) {
      if (!canHover) return;
      const target = event.target.closest ? event.target.closest('[data-tooltip]') : null;
      if (target) showFor(target);
    });
    document.addEventListener('mouseout', function (event) {
      const target = event.target.closest ? event.target.closest('[data-tooltip]') : null;
      if (target) tooltip.hide();
    });
    document.addEventListener('focusin', function (event) {
      const target = event.target.closest ? event.target.closest('[data-tooltip]') : null;
      if (target && target.matches(':focus-visible')) showFor(target);
    });
    document.addEventListener('focusout', function (event) {
      if (event.target.closest && event.target.closest('[data-tooltip]')) tooltip.hide();
    });
    window.addEventListener('scroll', tooltip.hide, { passive: true });
  }

  /* ------------------------------------------------------------------------
     Modal (pengganti alert/confirm bawaan browser)
     ------------------------------------------------------------------------ */
  let activeModal = null;
  let modalSeq = 0;
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function focusableIn(node) {
    return Array.prototype.filter.call(node.querySelectorAll(FOCUSABLE), function (item) {
      return item.offsetWidth > 0 || item.offsetHeight > 0 || item === document.activeElement;
    });
  }

  /**
   * config: { title, text | body, actions: [{ label, variant, onClick, autofocus }],
   *           confirm, danger, art, wide, onClose }
   */
  function openModal(config) {
    closeModal(true);
    tooltip.hide();
    const opener = document.activeElement;
    const titleId = 'modalTitle' + (++modalSeq);
    const backdrop = el('div', { 'class': 'modal-backdrop' });
    const dialog = el('div', {
      'class': 'modal' + (config.wide ? ' modal--wide' : '') + (config.confirm ? ' modal--confirm' : ''),
      role: config.confirm ? 'alertdialog' : 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      tabindex: '-1'
    });

    if (config.art) {
      dialog.appendChild(el('div', { 'class': 'modal__art' + (config.danger ? ' modal__art--danger' : ''), 'aria-hidden': 'true' }, [icon(config.art)]));
    }
    const head = el('div', { 'class': 'modal__head' }, [el('h2', { 'class': 'modal__title', id: titleId, text: config.title })]);
    if (!config.confirm) {
      head.appendChild(el('button', { type: 'button', 'class': 'icon-btn', 'aria-label': 'Tutup', onclick: function () { closeModal(); } }, [icon('i-close')]));
    }
    dialog.appendChild(head);

    const body = el('div', { 'class': 'modal__body' });
    if (config.text) {
      const textId = titleId + 'Text';
      body.appendChild(el('p', { 'class': 'modal__text', id: textId, text: config.text }));
      dialog.setAttribute('aria-describedby', textId);
    }
    if (config.body) body.appendChild(config.body);
    dialog.appendChild(body);

    let autofocusButton = null;
    if (config.actions && config.actions.length) {
      const actions = el('div', { 'class': 'modal__actions' });
      config.actions.forEach(function (action) {
        const button = el('button', { type: 'button', 'class': 'btn btn--' + (action.variant || 'ghost'), text: action.label, onclick: action.onClick });
        if (action.autofocus) autofocusButton = button;
        actions.appendChild(button);
      });
      dialog.appendChild(actions);
    }

    backdrop.appendChild(dialog);
    backdrop.addEventListener('pointerdown', function (event) {
      if (event.target === backdrop) closeModal();
    });
    dialog.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      const items = focusableIn(dialog);
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    $('modalRoot').appendChild(backdrop);
    $('app').inert = true;
    document.body.style.overflow = 'hidden';
    activeModal = { backdrop: backdrop, dialog: dialog, opener: opener, onClose: config.onClose };

    const firstField = dialog.querySelector('.modal__body input:not([type="radio"]):not([tabindex="-1"]), .modal__body textarea');
    const target = autofocusButton || (config.focusFirstField ? firstField : null) || dialog;
    target.focus({ preventScroll: true });
    return activeModal;
  }

  function closeModal(immediate) {
    const modal = activeModal;
    if (!modal) return;
    activeModal = null;
    $('app').inert = false;
    document.body.style.overflow = '';
    if (typeof modal.onClose === 'function') modal.onClose();
    if (modal.opener && modal.opener.isConnected && typeof modal.opener.focus === 'function') {
      modal.opener.focus({ preventScroll: true });
    }
    if (immediate || Anim.isInstant()) {
      modal.backdrop.remove();
      return;
    }
    modal.backdrop.classList.add('is-closing');
    setTimeout(function () { modal.backdrop.remove(); }, 230);
  }

  function confirmDialog(options) {
    openModal({
      confirm: true,
      danger: Boolean(options.danger),
      art: options.art || 'i-heart',
      title: options.title,
      text: options.text,
      actions: [
        { label: options.cancelLabel || 'Batal', variant: 'ghost', autofocus: true, onClick: function () { closeModal(); } },
        { label: options.confirmLabel, variant: options.danger ? 'danger' : 'primary', onClick: function () { closeModal(); options.onConfirm(); } }
      ]
    });
  }

  /* ------------------------------------------------------------------------
     Form transaksi (dipakai di halaman Tambah dan di modal Edit)
     ------------------------------------------------------------------------ */
  let formSeq = 0;

  function createTransactionForm(options) {
    const form = $('tpl-transaction-form').content.firstElementChild.cloneNode(true);
    const uid = 'txForm' + (++formSeq);
    const typeGroup = form.querySelector('[data-ref="typeGroup"]');
    const categoryGrid = form.querySelector('[data-ref="categoryGrid"]');
    const amountHint = form.querySelector('[data-ref="amountHint"]');
    const dateHint = form.querySelector('[data-ref="dateHint"]');
    const noteCount = form.querySelector('[data-ref="noteCount"]');
    const submitButton = form.querySelector('[data-action="submit"]');
    const submitLabel = form.querySelector('[data-ref="submitLabel"]');
    const fields = form.elements;
    const defaultLabel = options.submitLabel || 'Simpan Transaksi';
    let busy = false;

    // Hubungkan label dengan input, dan pesan error dengan input (untuk pembaca layar).
    form.querySelectorAll('[data-for]').forEach(function (label) {
      const name = label.getAttribute('data-for');
      fields[name].id = uid + '-' + name;
      label.setAttribute('for', fields[name].id);
    });
    form.querySelectorAll('[data-error]').forEach(function (box) {
      const name = box.getAttribute('data-error');
      box.id = uid + '-' + name + '-error';
      box.setAttribute('role', 'alert');
      const input = fields[name];
      if (input && input.tagName) input.setAttribute('aria-describedby', box.id);
    });
    typeGroup.setAttribute('role', 'radiogroup');
    typeGroup.setAttribute('aria-label', 'Jenis transaksi');
    categoryGrid.setAttribute('role', 'radiogroup');
    categoryGrid.setAttribute('aria-label', 'Kategori');
    submitLabel.textContent = defaultLabel;

    function currentType() { return fields.type.value === 'expense' ? 'expense' : 'income'; }

    function renderCategories(selectedId) {
      categoryGrid.textContent = '';
      Logic.CATEGORIES[currentType()].forEach(function (category, index) {
        const radio = el('input', { type: 'radio', name: 'category', value: category.id });
        radio.checked = category.id === selectedId;
        const chip = el('label', { 'class': 'cat-chip' }, [
          radio,
          el('span', { 'class': 'cat-chip__body' }, [categoryIcon(category), el('span', { text: category.label })])
        ]);
        chip.style.setProperty('--i', String(index));
        chip.style.setProperty('--cat-bg', category.soft);
        chip.style.setProperty('--cat-ink', category.ink);
        categoryGrid.appendChild(chip);
      });
    }

    function setType(type, selectedCategory) {
      const value = type === 'expense' ? 'expense' : 'income';
      Array.prototype.forEach.call(fields.type, function (radio) { radio.checked = radio.value === value; });
      typeGroup.setAttribute('data-index', value === 'expense' ? '1' : '0');
      renderCategories(selectedCategory);
    }

    function setError(name, message) {
      const box = form.querySelector('[data-error="' + name + '"]');
      if (box) {
        box.textContent = message || '';
        box.hidden = !message;
      }
      const input = fields[name];
      if (input && input.tagName) {
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      }
    }

    function showErrors(errors) {
      ['type', 'title', 'amount', 'date', 'category', 'note'].forEach(function (name) { setError(name, errors[name]); });
    }

    function focusFirstError(errors) {
      const order = ['type', 'title', 'amount', 'date', 'category', 'note'];
      for (let i = 0; i < order.length; i++) {
        if (!errors[order[i]]) continue;
        const field = fields[order[i]];
        const target = field && field.tagName ? field : form.querySelector('input[name="' + order[i] + '"]');
        if (target) target.focus();
        return;
      }
    }

    function collect() {
      return {
        type: fields.type.value,
        title: fields.title.value,
        amount: Logic.parseAmountInput(fields.amount.value).amount,
        category: fields.category ? fields.category.value : '',
        date: fields.date.value,
        note: fields.note.value
      };
    }

    function fill(data) {
      const source = data || {};
      setType(source.type || 'income', source.category);
      fields.title.value = source.title || '';
      fields.amount.value = source.amount ? Logic.formatNumber(source.amount) : '';
      fields.date.value = source.date || Logic.todayISO();
      fields.note.value = source.note || '';
      noteCount.textContent = String(fields.note.value.length);
      amountHint.hidden = true;
      updateDateHint();
      showErrors({});
    }

    // Tanggal juga ditulis dalam bahasa Indonesia, apa pun format tampilan browser.
    function updateDateHint() {
      dateHint.textContent = Logic.isValidDate(fields.date.value) ? formatDate(fields.date.value, 'long') : '';
    }

    function setBusy(value) {
      busy = Boolean(value);
      submitButton.disabled = busy;
      submitLabel.textContent = busy ? 'Menyimpan…' : defaultLabel;
    }

    // Jenis transaksi berganti -> daftar kategori ikut berganti.
    typeGroup.addEventListener('change', function () {
      setType(fields.type.value);
      setError('type', '');
      setError('category', '');
    });
    categoryGrid.addEventListener('change', function () { setError('category', ''); });
    fields.title.addEventListener('input', function () { setError('title', ''); });
    fields.date.addEventListener('input', function () {
      setError('date', '');
      updateDateHint();
    });

    // Nominal: hanya angka, otomatis diberi titik ribuan (25000 -> 25.000).
    // Kalau pengguna mengetik koma (desimal), angkanya tetap terlihat apa adanya
    // dan akan ditolak saat disimpan, supaya tidak diam-diam berubah jadi nominal lain.
    fields.amount.addEventListener('input', function () {
      const parsed = Logic.parseAmountInput(fields.amount.value);
      const integerText = parsed.value === null ? '' : Logic.formatNumber(parsed.value);
      fields.amount.value = parsed.hadDecimal ? (integerText || '0') + ',' + parsed.decimalDigits : integerText;
      amountHint.hidden = !parsed.hadDecimal;
      if (parsed.hadDecimal) amountHint.textContent = 'Nominal memakai Rupiah bulat. Hapus koma dan angka di belakangnya, ya.';
      setError('amount', '');
    });
    fields.note.addEventListener('input', function () {
      noteCount.textContent = String(fields.note.value.length);
    });

    form.querySelector('[data-action="cancel"]').addEventListener('click', function () {
      if (typeof options.onCancel === 'function') options.onCancel(api);
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (busy) return; // cegah tersimpan dua kali kalau tombol ditekan berulang
      const check = validateTransaction(collect());
      showErrors(check.errors);
      if (!check.valid) {
        focusFirstError(check.errors);
        return;
      }
      options.onSubmit(check.value, api);
    });

    const api = {
      el: form,
      fill: fill,
      reset: function () { fill(null); },
      setType: setType,
      setBusy: setBusy,
      showErrors: showErrors,
      currentType: currentType
    };
    fill(options.initial);
    return api;
  }

  /* ------------------------------------------------------------------------
     Aksi transaksi: tambah, edit, hapus
     ------------------------------------------------------------------------ */
  function explainSaveFailure(result) {
    if (result.reason === 'quota') {
      showToast('Penyimpanan browser penuh. Export backup lalu hapus sebagian data, ya.', 'error', 5200);
    } else if (result.reason === 'not-found') {
      showToast('Transaksi tidak ditemukan. Mungkin sudah dihapus.', 'error');
    } else {
      showToast('Data gagal disimpan. Coba lagi, ya.', 'error');
    }
  }

  function warnIfNotPersistent(result) {
    if (result.ok && result.persistent === false && !warnIfNotPersistent.done) {
      warnIfNotPersistent.done = true;
      showToast('Catatan hanya tersimpan sementara karena LocalStorage tidak tersedia.', 'warn', 5200);
    }
  }

  function handleAddSubmit(value, formApi) {
    formApi.setBusy(true);
    const result = addTransaction(value);
    if (!result.ok) {
      formApi.setBusy(false);
      if (result.errors) formApi.showErrors(result.errors);
      else explainSaveFailure(result);
      return;
    }
    refreshData();
    state.flashId = result.transaction.id;
    Anim.celebrate();
    showToast(value.type === 'income' ? 'Yeay! Pemasukan berhasil dicatat ♡' : 'Pengeluaran berhasil disimpan!');
    warnIfNotPersistent(result);
    renderShared();

    // Beri waktu animasi sukses tampil, lalu buka dashboard supaya saldo terlihat berubah.
    setTimeout(function () {
      formApi.reset();
      formApi.setBusy(false);
      navigatePage('dashboard');
      if (calculateBalance(state.transactions) < 0) {
        showToast('Pengeluaranmu lebih besar dari pemasukan. Yuk, periksa kembali catatanmu!', 'warn', 4600);
      }
    }, Anim.isInstant() ? 0 : 950);
  }

  function openEditModal(id) {
    const transaction = state.transactions.find(function (tx) { return tx.id === id; });
    if (!transaction) return;
    const formApi = createTransactionForm({
      initial: transaction,
      submitLabel: 'Simpan Perubahan',
      onCancel: function () { closeModal(); },
      onSubmit: function (value, api) {
        api.setBusy(true);
        const result = editTransaction(id, value);
        if (!result.ok) {
          api.setBusy(false);
          if (result.errors) api.showErrors(result.errors);
          else explainSaveFailure(result);
          return;
        }
        refreshData();
        state.flashId = id;
        closeModal();
        renderCurrentPage();
        showToast('Catatan keuanganmu sudah diperbarui.');
        warnIfNotPersistent(result);
      }
    });
    openModal({ title: 'Edit Transaksi', wide: true, body: formApi.el, focusFirstField: true });
  }

  function confirmDelete(id) {
    const transaction = state.transactions.find(function (tx) { return tx.id === id; });
    if (!transaction) return;
    confirmDialog({
      danger: true,
      art: 'i-trash',
      title: 'Hapus transaksi ini?',
      text: 'Transaksi yang dihapus tidak akan muncul lagi dalam catatan keuanganmu.',
      confirmLabel: 'Ya, Hapus',
      onConfirm: function () { removeTransaction(id); }
    });
  }

  function removeTransaction(id) {
    const row = document.querySelector('.tx-item[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    function finish() {
      const result = deleteTransaction(id);
      if (!result.ok) {
        explainSaveFailure(result);
        renderCurrentPage();
        return;
      }
      refreshData();
      renderCurrentPage();
      showToast('Transaksi berhasil dihapus.');
    }
    if (row && !Anim.isInstant()) {
      row.classList.add('is-removing');
      setTimeout(finish, 320);
    } else {
      finish();
    }
  }

  /* ------------------------------------------------------------------------
     Komponen tampilan: baris transaksi, empty state, legenda
     ------------------------------------------------------------------------ */
  function createTransactionItem(transaction, index, full) {
    const category = Logic.getCategory(transaction.category) || fallbackCategory();
    const typeLabel = Logic.TYPE_LABELS[transaction.type];
    const item = el('li', { 'class': 'tx-item', dataset: { id: transaction.id, type: transaction.type } });
    item.style.setProperty('--i', String(Math.min(index, 12)));

    const title = el('p', { 'class': 'tx-item__title' }, [
      el('span', { 'class': 'tx-item__title-text', text: transaction.title, title: transaction.title }),
      transaction.isDemo ? el('span', { 'class': 'badge badge--demo', text: 'Demo' }) : null
    ]);
    const amount = el('span', {
      'class': 'tx-item__amount',
      text: (transaction.type === 'income' ? '+' : '−') + formatCurrency(transaction.amount)
    });

    item.appendChild(categoryIcon(category));

    if (!full) {
      item.appendChild(el('div', { 'class': 'tx-item__main' }, [
        title,
        el('p', { 'class': 'tx-item__meta', text: formatDate(transaction.date) + ' · ' + typeLabel })
      ]));
      item.appendChild(amount);
      return item;
    }

    item.appendChild(el('div', { 'class': 'tx-item__main' }, [
      title,
      transaction.note ? el('p', { 'class': 'tx-item__note', text: transaction.note, title: transaction.note }) : null
    ]));

    const categoryBadge = el('span', { 'class': 'badge badge--cat', text: category.label });
    categoryBadge.style.setProperty('--cat-bg', category.soft);
    categoryBadge.style.setProperty('--cat-ink', category.ink);
    item.appendChild(el('div', { 'class': 'tx-item__info' }, [
      el('span', { 'class': 'tx-item__date', text: formatDate(transaction.date) }),
      el('span', { 'class': 'tx-item__cell' }, [categoryBadge]),
      el('span', { 'class': 'tx-item__cell' }, [el('span', { 'class': 'badge badge--' + transaction.type, text: typeLabel })])
    ]));
    item.appendChild(amount);
    item.appendChild(el('div', { 'class': 'tx-item__actions' }, [
      el('button', {
        type: 'button', 'class': 'icon-btn icon-btn--edit', dataset: { action: 'edit' },
        'aria-label': 'Edit transaksi ' + transaction.title, 'data-tooltip': 'Edit'
      }, [icon('i-edit')]),
      el('button', {
        type: 'button', 'class': 'icon-btn icon-btn--delete', dataset: { action: 'delete' },
        'aria-label': 'Hapus transaksi ' + transaction.title, 'data-tooltip': 'Hapus'
      }, [icon('i-trash')])
    ]));
    return item;
  }

  function buildEmptyState(options) {
    const art = el('div', { 'class': 'empty-state__art' + (options.art === 'mascot' ? ' empty-state__art--mascot' : ''), 'aria-hidden': 'true' });
    if (options.art === 'mascot') art.appendChild(Anim.createMascot());
    else art.appendChild($('tpl-empty-wallet').content.firstElementChild.cloneNode(true));
    return el('div', { 'class': 'empty-state' + (options.mini ? ' empty-state--mini' : '') }, [
      art,
      el('p', { 'class': 'empty-state__title', text: options.title }),
      el('p', { 'class': 'empty-state__text', text: options.text }),
      options.actions && options.actions.length ? el('div', { 'class': 'empty-state__actions' }, options.actions) : null
    ]);
  }

  function linkButton(label, href, variant, iconId) {
    return el('a', { 'class': 'btn btn--' + variant, href: href }, [iconId ? icon(iconId) : null, label]);
  }

  function actionButton(label, variant, iconId, onClick) {
    return el('button', { type: 'button', 'class': 'btn btn--' + variant, onclick: onClick }, [iconId ? icon(iconId) : null, label]);
  }

  function renderLegend(listNode, breakdown, limit) {
    const rows = typeof limit === 'number' ? breakdown.slice(0, limit) : breakdown;
    replaceChildren(listNode, rows.map(function (entry, index) {
      const dot = el('span', { 'class': 'legend__dot' });
      dot.style.setProperty('--dot', entry.color);
      const row = el('li', null, [
        dot,
        el('span', { 'class': 'legend__name', text: entry.label }),
        el('span', { 'class': 'legend__percent', text: Math.round(entry.percent) + '%' }),
        el('span', { 'class': 'legend__value', text: formatCurrency(entry.total) })
      ]);
      row.style.setProperty('--i', String(index));
      return row;
    }));
    if (typeof limit === 'number' && breakdown.length > limit) {
      const rest = breakdown.slice(limit).reduce(function (sum, entry) { return sum + entry.total; }, 0);
      const more = el('li', null, [
        el('span', { 'class': 'legend__dot' }),
        el('span', { 'class': 'legend__name', text: (breakdown.length - limit) + ' kategori lainnya' }),
        el('span', { 'class': 'legend__percent', text: '' }),
        el('span', { 'class': 'legend__value', text: formatCurrency(rest) })
      ]);
      more.firstChild.style.setProperty('--dot', '#E7D6E4');
      more.style.setProperty('--i', String(limit));
      listNode.appendChild(more);
    }
  }

  function describeSeries(series) {
    return series.map(function (item) {
      return (item.fullLabel || item.label) + ': pemasukan ' + formatCurrency(item.income) + ', pengeluaran ' + formatCurrency(item.expense);
    }).join('. ');
  }

  function setProgress(fill, percent) {
    const value = Math.max(0, Math.min(100, percent));
    fill.style.transform = 'translateX(-100%)';
    void fill.offsetWidth; // paksa browser mencatat posisi awal supaya transisi berjalan
    fill.style.transform = 'translateX(-' + (100 - value) + '%)';
  }

  /* ------------------------------------------------------------------------
     Render: bagian yang selalu terlihat
     ------------------------------------------------------------------------ */
  function renderShared() {
    const balance = calculateBalance(state.transactions);
    $('sidebarBalance').textContent = formatCurrency(balance);
    $('addBalance').textContent = formatCurrency(balance);
    Anim.setMascotMood(balance < 0 ? 'sad' : 'happy');
  }

  function renderStorageNotice() {
    const status = Store.getStatus();
    const notice = $('storageNotice');
    if (!status.available) {
      $('storageNoticeText').textContent = 'LocalStorage tidak tersedia di browser ini (misalnya mode privat). Catatan hanya tersimpan sementara dan hilang saat halaman ditutup.';
      notice.hidden = false;
    } else if (status.corruptRecovered) {
      $('storageNoticeText').textContent = 'Data lama di browser ini rusak dan tidak bisa dibaca. Salinannya sudah diamankan, dan CashFlow memulai catatan baru.';
      notice.hidden = false;
    } else if (status.droppedInvalid > 0) {
      $('storageNoticeText').textContent = status.droppedInvalid + ' data transaksi tidak valid dilewati saat memuat catatan.';
      notice.hidden = false;
    } else {
      notice.hidden = true;
    }
  }

  /* ------------------------------------------------------------------------
     Sapaan dan nama panggilan
     Aplikasi ini bisa dibuka siapa saja, jadi sapaan bawaannya netral
     (mengikuti jam). Pengunjung boleh mengisi nama panggilannya sendiri;
     nama itu hanya tersimpan di browser miliknya.
     ------------------------------------------------------------------------ */
  function renderGreeting() {
    const nickname = state.settings.nickname;
    $('greetingText').textContent = nickname
      ? 'Halo, ' + nickname + '!'
      : 'Halo, ' + Logic.getGreeting(new Date()) + '!';
    $('nicknameButtonText').textContent = nickname ? 'Ubah nama panggilan' : 'Atur nama panggilan';
  }

  function saveNickname(rawValue) {
    const nickname = Logic.cleanNickname(rawValue);
    const changed = nickname !== state.settings.nickname;
    state.settings.nickname = nickname;
    const stored = Store.saveSettings(state.settings);
    closeModal();
    renderGreeting();
    if (!changed) return;
    if (nickname) showToast('Hai, ' + nickname + '! Nama panggilanmu tersimpan ♡');
    else showToast('Nama panggilan dihapus. Sapaan kembali seperti biasa.', 'info');
    if (!stored) showToast('LocalStorage tidak tersedia, jadi nama panggilan hanya berlaku sampai halaman ditutup.', 'warn', 5200);
  }

  function openNicknameModal() {
    const input = el('input', {
      'class': 'input', type: 'text', id: 'nicknameInput',
      maxlength: String(Logic.LIMITS.nicknameMax),
      placeholder: 'Contoh: Kei', autocomplete: 'off',
      'aria-describedby': 'nicknameHint'
    });
    input.value = state.settings.nickname || '';
    const form = el('form', { 'class': 'nickname-form', novalidate: true }, [
      el('label', { 'class': 'field__label', 'for': 'nicknameInput', text: 'Nama panggilan' }),
      input,
      el('p', {
        'class': 'field__hint', id: 'nicknameHint',
        text: 'Maksimal ' + Logic.LIMITS.nicknameMax + ' karakter. Kosongkan untuk kembali ke sapaan biasa. Nama hanya tersimpan di browser ini.'
      }),
      el('div', { 'class': 'form-actions' }, [
        el('button', { type: 'button', 'class': 'btn btn--ghost', text: 'Batal', onclick: function () { closeModal(); } }),
        el('button', { type: 'submit', 'class': 'btn btn--primary' }, [icon('i-check'), 'Simpan'])
      ])
    ]);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      saveNickname(input.value);
    });
    openModal({ title: 'Mau disapa siapa?', body: form, focusFirstField: true });
  }

  /* ------------------------------------------------------------------------
     Render: Dashboard
     ------------------------------------------------------------------------ */
  function renderDashboard() {
    const all = state.transactions;
    const summary = calculateSummary(all);
    const today = new Date();

    $('todayDate').textContent = formatDate(today, 'long');
    renderGreeting();

    // Kartu ringkasan dengan angka yang menghitung naik/turun.
    Anim.animateNumber($('sumBalance'), summary.balance, formatCurrency);
    Anim.animateNumber($('sumIncome'), summary.income, formatCurrency);
    Anim.animateNumber($('sumExpense'), summary.expense, formatCurrency);
    $('sumIncomeCaption').textContent = summary.incomeCount + ' transaksi';
    $('sumExpenseCaption').textContent = summary.expenseCount + ' transaksi';
    $('sumBalanceCaption').textContent = summary.balance < 0
      ? 'Saldo minus, yuk atur lagi pelan-pelan'
      : 'Pemasukan dikurangi pengeluaran';
    $('sumBalance').parentElement.setAttribute('data-negative', summary.balance < 0 ? 'true' : 'false');

    // Saldo negatif diizinkan; cukup tampilkan peringatan yang ramah.
    $('balanceWarning').hidden = !(summary.balance < 0);
    $('demoBanner').hidden = !Store.hasDemoTransactions();
    renderStorageNotice();

    const isEmpty = all.length === 0;
    $('dashEmpty').hidden = !isEmpty;
    $('dashContent').hidden = isEmpty;
    if (isEmpty) {
      replaceChildren($('dashEmpty'), [buildEmptyState({
        title: 'Belum ada transaksi nih!',
        text: 'Yuk, mulai catat keuanganmu hari ini.',
        actions: [
          linkButton('Catat Transaksi Pertama', '#/tambah', 'primary', 'i-plus'),
          actionButton('Coba Data Demo', 'ghost', 'i-wand', confirmLoadDemo)
        ]
      })]);
      return;
    }

    // Ringkasan bulan berjalan.
    const range = Logic.getPeriodRange('this-month', today);
    const monthList = Logic.filterByPeriod(all, 'this-month', today);
    const month = calculateSummary(monthList);
    $('monthLabel').textContent = range.label;
    $('monthIncome').textContent = formatCurrency(month.income);
    $('monthExpense').textContent = formatCurrency(month.expense);
    $('monthNet').textContent = formatCurrency(month.balance);
    $('monthNet').className = month.balance < 0 ? 'text-expense' : '';
    $('monthCount').textContent = String(month.count);
    let used = 0;
    let progressText = 'Belum ada transaksi bulan ini.';
    if (month.income > 0) {
      used = Math.round((month.expense / month.income) * 100);
      progressText = used + '% pemasukan bulan ini sudah terpakai.';
    } else if (month.expense > 0) {
      used = 100;
      progressText = 'Ada pengeluaran, tetapi belum ada pemasukan bulan ini.';
    }
    $('monthProgressLabel').textContent = progressText;
    setProgress($('monthProgressFill'), used);
    const monthCondition = Logic.describeCondition(month);
    $('monthStatus').setAttribute('data-tone', monthCondition.tone);
    $('monthStatusText').textContent = monthCondition.title + ' ' + monthCondition.message;

    renderDashboardCharts(true);

    // Transaksi terbaru (maksimal lima).
    const recent = filterTransactions(all, { sort: 'newest' }).slice(0, 5);
    replaceChildren($('recentList'), recent.map(function (tx, index) {
      const item = createTransactionItem(tx, index, false);
      if (tx.id === state.flashId) item.classList.add('is-flash');
      return item;
    }));
    state.flashId = null;
  }

  function renderDashboardCharts(animate) {
    if (!state.transactions.length) return;
    const today = new Date();
    const series = Logic.buildMonthlySeries(state.transactions, 6, today);
    Charts.renderBarChart($('dashBarChart'), series, {
      animate: animate,
      height: window.innerWidth > 1240 ? 300 : 240,
      ariaLabel: 'Grafik batang pemasukan dan pengeluaran enam bulan terakhir. ' + describeSeries(series)
    });

    const monthList = Logic.filterByPeriod(state.transactions, 'this-month', today);
    const breakdown = Logic.calculateCategoryBreakdown(monthList);
    const donut = $('dashDonutChart');
    const legend = $('dashDonutLegend');
    if (!breakdown.length) {
      // Total pengeluaran nol: jangan menghitung persentase, tampilkan empty state.
      donut.hidden = true;
      replaceChildren(legend, [el('li', { 'class': 'legend__empty' }, [buildEmptyState({
        mini: true,
        title: 'Belum ada pengeluaran',
        text: 'Pengeluaran bulan ini akan muncul di sini.'
      })])]);
      legend.firstChild.style.display = 'block';
      return;
    }
    donut.hidden = false;
    Charts.renderDonutChart(donut, breakdown.map(function (entry) {
      return { label: entry.label, value: entry.total, color: entry.color };
    }), {
      animate: animate,
      centerLabel: 'Pengeluaran',
      ariaLabel: 'Grafik donat pengeluaran bulan ini per kategori. ' + breakdown.map(function (entry) {
        return entry.label + ' ' + Math.round(entry.percent) + '%';
      }).join(', ')
    });
    if (animate !== false) renderLegend(legend, breakdown, 4);
  }

  /* ------------------------------------------------------------------------
     Render: Riwayat transaksi
     ------------------------------------------------------------------------ */
  function fillHistoryFilters() {
    const categorySelect = $('historyCategory');
    if (!categorySelect.options.length) {
      categorySelect.appendChild(el('option', { value: 'all', text: 'Semua kategori' }));
      [['income', 'Pemasukan'], ['expense', 'Pengeluaran']].forEach(function (group) {
        const optgroup = el('optgroup', { label: group[1] });
        Logic.CATEGORIES[group[0]].forEach(function (category) {
          optgroup.appendChild(el('option', { value: category.id, text: category.label }));
        });
        categorySelect.appendChild(optgroup);
      });
    }
    categorySelect.value = state.history.category;

    // Pilihan bulan mengikuti data yang ada.
    const monthSelect = $('historyMonth');
    const months = Logic.listMonths(state.transactions);
    if (state.history.month !== 'all' && months.indexOf(state.history.month) === -1) state.history.month = 'all';
    replaceChildren(monthSelect, [el('option', { value: 'all', text: 'Semua bulan' })].concat(months.map(function (key) {
      return el('option', { value: key, text: Logic.formatMonth(key) });
    })));
    monthSelect.value = state.history.month;
    $('historySort').value = state.history.sort;
  }

  function renderTransactions() {
    fillHistoryFilters();
    const all = state.transactions;
    const filtered = filterTransactions(all, state.history);
    const list = $('historyList');
    const emptyBox = $('historyEmpty');
    const table = list.parentElement;

    replaceChildren(list, filtered.map(function (tx, index) {
      return createTransactionItem(tx, index, true);
    }));

    if (!all.length) {
      $('historySummary').textContent = '';
      table.hidden = true;
      emptyBox.hidden = false;
      replaceChildren(emptyBox, [buildEmptyState({
        title: 'Belum ada transaksi nih!',
        text: 'Yuk, mulai catat keuanganmu hari ini.',
        actions: [
          linkButton('Catat Transaksi Pertama', '#/tambah', 'primary', 'i-plus'),
          actionButton('Coba Data Demo', 'ghost', 'i-wand', confirmLoadDemo)
        ]
      })]);
      return;
    }

    const summary = calculateSummary(filtered);
    $('historySummary').textContent = 'Menampilkan ' + filtered.length + ' dari ' + all.length + ' transaksi · Pemasukan ' +
      formatCurrency(summary.income) + ' · Pengeluaran ' + formatCurrency(summary.expense);

    if (!filtered.length) {
      table.hidden = true;
      emptyBox.hidden = false;
      replaceChildren(emptyBox, [buildEmptyState({
        title: 'Tidak ada transaksi yang cocok',
        text: 'Coba ubah kata kunci atau filter yang kamu pakai.',
        actions: [actionButton('Reset Filter', 'ghost', 'i-refresh', resetHistoryFilters)]
      })]);
      return;
    }

    table.hidden = false;
    emptyBox.hidden = true;
    if (state.flashId) {
      const row = list.querySelector('.tx-item[data-id="' + state.flashId + '"]');
      if (row) {
        row.classList.add('is-flash');
        row.scrollIntoView({ block: 'nearest', behavior: Anim.isInstant() ? 'auto' : 'smooth' });
      }
      state.flashId = null;
    }
  }

  function setSegmented(groupId, value) {
    const group = $(groupId);
    Array.prototype.forEach.call(group.querySelectorAll('input[type="radio"]'), function (radio, index) {
      radio.checked = radio.value === value;
      if (radio.checked) group.setAttribute('data-index', String(index));
    });
  }

  function resetHistoryFilters() {
    state.history = { search: '', type: 'all', category: 'all', month: 'all', sort: 'newest' };
    $('historySearch').value = '';
    setSegmented('historyType', 'all');
    renderTransactions();
  }

  function initHistoryControls() {
    $('historySearch').addEventListener('input', debounce(function () {
      state.history.search = $('historySearch').value;
      renderTransactions();
    }, 160));
    $('historyType').addEventListener('change', function (event) {
      state.history.type = event.target.value;
      setSegmented('historyType', state.history.type);
      // Kategori yang tidak sesuai jenisnya dikembalikan ke "Semua kategori".
      if (state.history.type !== 'all' && state.history.category !== 'all' &&
          !Logic.isCategoryOfType(state.history.category, state.history.type)) {
        state.history.category = 'all';
      }
      renderTransactions();
    });
    $('historyCategory').addEventListener('change', function (event) {
      state.history.category = event.target.value;
      renderTransactions();
    });
    $('historyMonth').addEventListener('change', function (event) {
      state.history.month = event.target.value;
      renderTransactions();
    });
    $('historySort').addEventListener('change', function (event) {
      state.history.sort = event.target.value;
      renderTransactions();
    });
    $('historyReset').addEventListener('click', resetHistoryFilters);
    $('historyList').addEventListener('click', function (event) {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = button.closest('.tx-item');
      if (!row) return;
      tooltip.hide();
      if (button.dataset.action === 'edit') openEditModal(row.dataset.id);
      if (button.dataset.action === 'delete') confirmDelete(row.dataset.id);
    });
  }

  /* ------------------------------------------------------------------------
     Render: Laporan keuangan
     ------------------------------------------------------------------------ */
  function renderReports() {
    const today = new Date();
    const period = state.reportPeriod;
    const range = Logic.getPeriodRange(period, today);
    const list = Logic.filterByPeriod(state.transactions, period, today);
    const summary = calculateSummary(list);

    $('reportPeriodLabel').textContent = 'Periode laporan: ' + range.label + '.';

    const isEmpty = list.length === 0;
    $('reportEmpty').hidden = !isEmpty;
    $('reportContent').hidden = isEmpty;
    if (isEmpty) {
      replaceChildren($('reportEmpty'), [buildEmptyState({
        art: 'mascot',
        title: state.transactions.length ? 'Belum ada transaksi di periode ini' : 'Belum ada transaksi nih!',
        text: state.transactions.length
          ? 'Celengan masih menunggu koin. Pilih periode lain atau catat transaksi baru.'
          : 'Yuk, mulai catat keuanganmu hari ini.',
        actions: [linkButton('Tambah Transaksi', '#/tambah', 'primary', 'i-plus')]
      })]);
      return;
    }

    $('repIncome').textContent = formatCurrency(summary.income);
    $('repExpense').textContent = formatCurrency(summary.expense);
    $('repNet').textContent = formatCurrency(summary.balance);
    $('repNet').setAttribute('data-negative', summary.balance < 0 ? 'true' : 'false');
    $('repCount').textContent = String(summary.count);

    const breakdown = Logic.calculateCategoryBreakdown(list);
    const top = breakdown[0];
    const topIcon = $('repTopIcon');
    if (top) {
      $('repTopCategory').textContent = top.label;
      $('repTopCategoryMeta').textContent = formatCurrency(top.total) + ' · ' + Math.round(top.percent) + '% dari pengeluaran';
      replaceChildren(topIcon, [icon(top.icon)]);
      topIcon.style.background = top.soft;
      topIcon.style.color = top.ink;
    } else {
      $('repTopCategory').textContent = 'Belum ada';
      $('repTopCategoryMeta').textContent = 'Tidak ada pengeluaran pada periode ini.';
      replaceChildren(topIcon, [icon('i-cat-other')]);
      topIcon.style.background = '';
      topIcon.style.color = '';
    }

    const condition = Logic.describeCondition(summary);
    $('repConditionCard').setAttribute('data-tone', condition.tone);
    $('repCondition').textContent = condition.title;
    $('repConditionText').textContent = condition.message;

    renderReportCharts(true);
  }

  function renderReportCharts(animate) {
    const today = new Date();
    const period = state.reportPeriod;
    const range = Logic.getPeriodRange(period, today);
    const list = Logic.filterByPeriod(state.transactions, period, today);
    if (!list.length) return;

    // Grafik 1: Income vs Expense.
    const bars = range.monthKey
      ? Logic.buildWeeklySeries(list, range.year, range.month)
      : Logic.buildAllTimeSeries(list);
    $('repBarSubtitle').textContent = range.monthKey ? 'Per minggu, ' + range.label : 'Per bulan (maksimal 12 bulan terakhir)';
    Charts.renderBarChart($('repBarChart'), bars, {
      animate: animate,
      ariaLabel: 'Grafik batang pemasukan dan pengeluaran. ' + describeSeries(bars)
    });

    // Grafik 2: Spending Categories.
    const breakdown = Logic.calculateCategoryBreakdown(list);
    const donut = $('repDonutChart');
    const legend = $('repDonutLegend');
    if (!breakdown.length) {
      donut.hidden = true;
      replaceChildren(legend, [el('li', null, [buildEmptyState({
        mini: true,
        title: 'Belum ada pengeluaran',
        text: 'Tidak ada pengeluaran pada periode ini, jadi persentase belum bisa dihitung.'
      })])]);
      legend.firstChild.style.display = 'block';
    } else {
      donut.hidden = false;
      Charts.renderDonutChart(donut, breakdown.map(function (entry) {
        return { label: entry.label, value: entry.total, color: entry.color };
      }), {
        animate: animate,
        centerLabel: 'Pengeluaran',
        ariaLabel: 'Grafik donat pengeluaran per kategori. ' + breakdown.map(function (entry) {
          return entry.label + ' ' + Math.round(entry.percent) + '% (' + formatCurrency(entry.total) + ')';
        }).join(', ')
      });
      if (animate !== false) renderLegend(legend, breakdown);
    }

    // Grafik 3: CashFlow Trend.
    const trend = Logic.buildTrendSeries(state.transactions, period, today);
    const isDaily = trend.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(trend[0].key);
    $('repLineSubtitle').textContent = isDaily
      ? 'Tren pemasukan dan pengeluaran per tanggal'
      : 'Tren pemasukan dan pengeluaran per bulan';
    Charts.renderLineChart($('repLineChart'), trend, {
      animate: animate,
      ariaLabel: 'Grafik garis tren pemasukan dan pengeluaran. Total pemasukan ' +
        formatCurrency(calculateSummary(list).income) + ', total pengeluaran ' + formatCurrency(calculateSummary(list).expense) + '.'
    });
  }

  function initReportControls() {
    $('reportPeriod').addEventListener('change', function (event) {
      state.reportPeriod = event.target.value;
      setSegmented('reportPeriod', state.reportPeriod);
      renderReports();
    });
    $('btnExportCsv').addEventListener('click', exportCSV);
  }

  /* ------------------------------------------------------------------------
     Export dan import
     ------------------------------------------------------------------------ */
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: filename, 'class': 'sr-only', tabindex: '-1' });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /** Export seluruh riwayat transaksi ke CSV (UTF-8 dengan BOM, bisa dibuka di Microsoft Excel). */
  function exportCSV() {
    if (!state.transactions.length) {
      showToast('Belum ada transaksi untuk diekspor.', 'info');
      return;
    }
    const separator = state.settings.csvSeparator === 'auto' ? Logic.detectCsvSeparator() : state.settings.csvSeparator;
    downloadFile('cashflow-transaksi-' + Logic.todayISO() + '.csv', Logic.buildCSV(state.transactions, separator), 'text/csv;charset=utf-8');
    showToast(state.transactions.length + ' transaksi diekspor ke CSV.');
  }

  function exportBackup() {
    if (!state.transactions.length) {
      showToast('Belum ada transaksi untuk dicadangkan.', 'info');
      return;
    }
    downloadFile('cashflow-backup-' + Logic.todayISO() + '.json', Store.createBackup(), 'application/json');
    showToast('Backup JSON berhasil dibuat.');
  }

  function handleImportFile(file) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      showToast('File terlalu besar. Ukuran maksimal backup adalah 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onerror = function () { showToast('File tidak bisa dibaca.', 'error'); };
    reader.onload = function () {
      const parsed = Store.parseBackup(String(reader.result || ''));
      if (!parsed.ok) {
        showToast(parsed.error, 'error', 4600);
        return;
      }
      confirmImport(parsed);
    };
    reader.readAsText(file);
  }

  function confirmImport(parsed) {
    const existing = state.transactions.length;
    let text = 'File berisi ' + parsed.transactions.length + ' transaksi valid.';
    if (parsed.skipped) text += ' ' + parsed.skipped + ' data tidak valid dilewati.';

    function runImport(mode) {
      closeModal();
      const result = Store.importTransactions(parsed.transactions, mode);
      if (!result.ok) {
        explainSaveFailure(result);
        return;
      }
      refreshData();
      renderShared();
      renderCurrentPage();
      let message = result.added + ' transaksi berhasil diimpor.';
      if (result.duplicates) message += ' ' + result.duplicates + ' sudah ada dan dilewati.';
      showToast(message);
      warnIfNotPersistent(result);
    }

    const actions = [{ label: 'Batal', variant: 'ghost', autofocus: true, onClick: function () { closeModal(); } }];
    if (existing) {
      text += ' Pilih “Gabungkan” untuk menambahkannya ke catatan sekarang, atau “Ganti Semua” untuk menghapus ' +
        existing + ' transaksi yang ada lalu memakai isi backup.';
      actions.push({ label: 'Ganti Semua', variant: 'danger', onClick: function () { runImport('replace'); } });
      actions.push({ label: 'Gabungkan', variant: 'primary', onClick: function () { runImport('merge'); } });
    } else {
      actions.push({ label: 'Import', variant: 'primary', onClick: function () { runImport('merge'); } });
    }
    openModal({ confirm: true, art: 'i-upload', title: 'Import backup?', text: text, actions: actions });
  }

  /* ------------------------------------------------------------------------
     Data demo dan hapus data
     ------------------------------------------------------------------------ */
  function confirmLoadDemo() {
    if (Store.hasDemoTransactions()) {
      showToast('Data demo sudah ada di catatanmu.', 'info');
      return;
    }
    const total = Logic.buildDemoTransactions(new Date()).length;
    confirmDialog({
      art: 'i-wand',
      title: 'Coba data demo?',
      text: 'CashFlow akan menambahkan ' + total + ' contoh transaksi bertanda “Demo”. Catatan aslimu tidak diubah, dan data demo bisa dihapus kapan saja.',
      confirmLabel: 'Ya, Isi Data Demo',
      onConfirm: function () {
        const result = Store.addDemoTransactions();
        if (!result.ok) {
          explainSaveFailure(result);
          return;
        }
        refreshData();
        renderShared();
        renderCurrentPage();
        showToast(result.count + ' transaksi demo ditambahkan.');
        warnIfNotPersistent(result);
      }
    });
  }

  function confirmClearDemo() {
    if (!Store.hasDemoTransactions()) {
      showToast('Tidak ada data demo untuk dihapus.', 'info');
      return;
    }
    confirmDialog({
      danger: true,
      art: 'i-trash',
      title: 'Hapus data demo?',
      text: 'Semua transaksi bertanda “Demo” akan dihapus. Catatan aslimu tetap aman.',
      confirmLabel: 'Ya, Hapus Demo',
      onConfirm: function () {
        const result = Store.removeDemoTransactions();
        if (!result.ok) {
          explainSaveFailure(result);
          return;
        }
        refreshData();
        renderShared();
        renderCurrentPage();
        showToast(result.count + ' transaksi demo dihapus.');
      }
    });
  }

  function confirmClearAll() {
    if (!state.transactions.length) {
      showToast('Belum ada transaksi yang bisa dihapus.', 'info');
      return;
    }
    confirmDialog({
      danger: true,
      art: 'i-trash',
      title: 'Hapus semua transaksi?',
      text: state.transactions.length + ' transaksi akan dihapus dari browser ini dan tidak bisa dikembalikan. Sebaiknya export backup dulu.',
      confirmLabel: 'Ya, Hapus Semua',
      onConfirm: function () {
        const result = Store.clearAllTransactions();
        if (!result.ok) {
          explainSaveFailure(result);
          return;
        }
        refreshData();
        renderShared();
        renderCurrentPage();
        showToast('Semua transaksi sudah dihapus.');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Pengaturan
     ------------------------------------------------------------------------ */
  function syncMotionToggles() {
    const isOn = Anim.isDecorOn();
    document.querySelectorAll('[data-motion-toggle]').forEach(function (button) {
      button.setAttribute('aria-checked', isOn ? 'true' : 'false');
    });
    document.querySelectorAll('[data-ref="motionHint"]').forEach(function (hint) {
      const reduced = Anim.isDeviceReduced();
      hint.hidden = !reduced;
      hint.textContent = reduced
        ? 'Perangkatmu meminta gerakan dikurangi (reduced motion), jadi animasi mati secara bawaan. Kamu tetap bisa menyalakannya di sini.'
        : '';
    });
  }

  function setMotion(enabled) {
    state.settings.motion = enabled ? 'on' : 'off';
    Store.saveSettings(state.settings);
    Anim.applyMotionSetting(state.settings.motion);
    syncMotionToggles();
    showToast(enabled ? 'Animasi dekoratif dinyalakan ♡' : 'Animasi dekoratif dimatikan.', 'info', 2400);
  }

  function openSettings() {
    const panel = $('tpl-settings').content.firstElementChild.cloneNode(true);
    const fileInput = panel.querySelector('[data-ref="importFile"]');
    const separatorSelect = panel.querySelector('[data-ref="csvSeparator"]');
    const status = Store.getStatus();
    const motionLabel = panel.querySelector('[data-ref="motionLabel"]');
    motionLabel.id = 'settingsMotionLabel';
    panel.querySelector('[data-motion-toggle]').setAttribute('aria-labelledby', motionLabel.id);

    panel.querySelector('[data-ref="storageStatus"]').textContent = status.available
      ? 'Saat ini ada ' + state.transactions.length + ' transaksi tersimpan di perangkat ini.'
      : 'LocalStorage tidak tersedia, jadi catatan hanya bertahan sampai halaman ditutup.';

    panel.querySelector('[data-ref="nicknameValue"]').textContent = state.settings.nickname
      ? 'Kamu disapa sebagai “' + state.settings.nickname + '”.'
      : 'Belum diatur. Sapaan mengikuti jam.';

    separatorSelect.value = state.settings.csvSeparator;
    separatorSelect.addEventListener('change', function () {
      state.settings.csvSeparator = separatorSelect.value;
      Store.saveSettings(state.settings);
    });
    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      handleImportFile(file);
    });
    panel.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const action = button.dataset.action;
      if (action === 'load-demo') confirmLoadDemo();
      else if (action === 'clear-demo') confirmClearDemo();
      else if (action === 'export-json') exportBackup();
      else if (action === 'export-csv') exportCSV();
      else if (action === 'import-json') fileInput.click();
      else if (action === 'clear-all') confirmClearAll();
    });

    openModal({ title: 'Pengaturan & Data', wide: true, body: panel });
    syncMotionToggles();
  }

  /* ------------------------------------------------------------------------
     Navigasi satu halaman (hash): #/dashboard, #/tambah, #/riwayat, #/laporan, #/tentang
     Memakai hash supaya refresh di GitHub Pages tidak menghasilkan error 404.
     ------------------------------------------------------------------------ */
  function parseHash() {
    const parts = (window.location.hash || '').replace(/^#\/?/, '').split('/');
    const page = Object.prototype.hasOwnProperty.call(PAGES, parts[0]) ? parts[0] : 'dashboard';
    return { page: page, param: parts[1] || '' };
  }

  /** Pindah halaman tanpa reload. Contoh: navigatePage('tambah', 'pemasukan'). */
  function navigatePage(page, param) {
    const target = Object.prototype.hasOwnProperty.call(PAGES, page) ? page : 'dashboard';
    const hash = '#/' + target + (param ? '/' + param : '');
    if (window.location.hash === hash) showPage(target, param || '');
    else window.location.hash = hash; // memicu event hashchange -> showPage()
  }

  function showPage(page, param, isInitial) {
    state.page = page;
    document.querySelectorAll('.page').forEach(function (section) {
      section.hidden = section.dataset.page !== page;
    });
    document.querySelectorAll('[data-nav]').forEach(function (link) {
      if (link.dataset.nav === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.title = PAGES[page] + ' · CashFlow';
    tooltip.hide();

    if (page === 'tambah' && state.addForm) {
      if (param === 'pemasukan') state.addForm.setType('income');
      else if (param === 'pengeluaran') state.addForm.setType('expense');
    }

    renderShared();
    renderCurrentPage();

    if (!isInitial) {
      window.scrollTo(0, 0);
      $('main').focus({ preventScroll: true });
    }
  }

  function renderCurrentPage() {
    if (state.page === 'dashboard') renderDashboard();
    else if (state.page === 'riwayat') renderTransactions();
    else if (state.page === 'laporan') renderReports();
    renderShared();
  }

  /* ------------------------------------------------------------------------
     Mulai aplikasi
     ------------------------------------------------------------------------ */
  function initGlobalEvents() {
    window.addEventListener('hashchange', function () {
      closeModal(true);
      const route = parseHash();
      showPage(route.page, route.param);
    });

    document.addEventListener('click', function (event) {
      if (!event.target.closest) return;
      const toggle = event.target.closest('[data-motion-toggle]');
      if (toggle) {
        setMotion(toggle.getAttribute('aria-checked') !== 'true');
        return;
      }
      if (event.target.closest('[data-open-settings]')) {
        openSettings();
        return;
      }
      if (event.target.closest('[data-open-nickname]')) {
        openNicknameModal();
        return;
      }
      // Tombol "Hapus Data Demo" pada banner dashboard.
      const demoButton = event.target.closest('#demoBanner [data-action="clear-demo"]');
      if (demoButton) confirmClearDemo();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && activeModal) {
        event.preventDefault();
        closeModal();
      }
    });

    // Data berubah di tab lain -> tampilan di tab ini ikut diperbarui.
    window.addEventListener('storage', function (event) {
      if (event.key !== null && event.key !== Store.STORAGE_KEY) return;
      state.transactions = loadTransactions();
      renderCurrentPage();
    });

    // Lebar layar berubah -> gambar ulang grafik (tanpa animasi) dan sesuaikan jumlah ornamen.
    let lastWidth = window.innerWidth;
    window.addEventListener('resize', debounce(function () {
      if (window.innerWidth === lastWidth) return;
      const crossed = (lastWidth < 700) !== (window.innerWidth < 700);
      lastWidth = window.innerWidth;
      if (crossed) Anim.buildBackground($('bgItems'));
      if (state.page === 'dashboard') renderDashboardCharts(false);
      else if (state.page === 'laporan') renderReportCharts(false);
    }, 180));

    Anim.onDevicePreferenceChange(function () {
      Anim.applyMotionSetting(state.settings.motion);
      syncMotionToggles();
    });
  }

  function init() {
    state.settings = Store.loadSettings();
    Anim.applyMotionSetting(state.settings.motion);
    Anim.initMascot();
    Anim.buildBackground($('bgItems'));
    Anim.initRipple();
    Anim.assignStagger();
    Anim.watchVisibility();
    Charts.setTooltip(tooltip);

    $('heroMascot').appendChild(Anim.createMascot({ live: true }));
    $('tipsMascot').appendChild(Anim.createMascot({ live: true }));

    state.transactions = loadTransactions();

    state.addForm = createTransactionForm({
      onSubmit: handleAddSubmit,
      onCancel: function (formApi) {
        formApi.reset();
        navigatePage('dashboard');
      }
    });
    $('addFormMount').appendChild(state.addForm.el);

    initHistoryControls();
    initReportControls();
    initTooltips();
    initGlobalEvents();
    syncMotionToggles();
    Anim.startQuoteRotator($('quoteText'), QUOTES, 5200);

    // Halaman pertama ditampilkan tepat saat splash mulai menghilang,
    // supaya animasi masuk dan count-up saldo terlihat oleh pengguna.
    Anim.runSplash(function () {
      const route = parseHash();
      showPage(route.page, route.param, true);
      const status = Store.getStatus();
      if (status.corruptRecovered) {
        showToast('Data lama rusak. Salinannya diamankan dan catatan dimulai dari kosong.', 'warn', 5600);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
