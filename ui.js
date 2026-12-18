/* ui.js: fungsi bantu tampilan (format angka/tanggal, toast, modal, form, kompres foto) */
const UI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = s => { if (!s) return '-'; const [y, m, d] = s.slice(0, 10).split('-'); return `${+d} ${BLN3[+m - 1]} ${y}`; };
  const bulan = p => { if (!p) return 'Biaya sekali'; const [y, m] = p.split('-'); return `${BLN[+m - 1]} ${y}`; };
  const bulan3 = p => BLN3[+p.slice(5) - 1];

  const STATUS = { lunas: ['ok', 'Lunas'], diterima: ['ok', 'Diterima'], menunggu: ['wait', 'Menunggu verifikasi'], belum_bayar: ['bad', 'Belum bayar'], ditolak: ['bad', 'Ditolak'] };
  const chip = s => { const [k, l] = STATUS[s] || ['', s]; return `<span class="chip chip-${k}">${l}</span>`; };

  function toast(msg, type = 'ok') {
    const t = document.createElement('div');
    t.className = 'toast toast-' + type; t.textContent = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
  }

  /* ---------- modal ---------- */
  let lastFocus = null;
  function closeModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = ''; document.body.classList.remove('modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function openModal(html, { wide = false, onMount } = {}) {
    lastFocus = document.activeElement;
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="backdrop" data-close="1"><div class="modal${wide ? ' modal-wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
    document.body.classList.add('modal-open');
    const m = root.querySelector('.modal');
    root.querySelector('.backdrop').addEventListener('mousedown', e => { if (e.target.dataset.close) closeModal(); });
    m.querySelectorAll('[data-dismiss]').forEach(b => b.addEventListener('click', closeModal));
    const first = m.querySelector('input:not([type=hidden]),select,textarea,button');
    if (first) first.focus();
    if (onMount) onMount(m);
    return m;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#modal-root .modal')) closeModal(); });

  // Form dalam modal. onSubmit(data, form) boleh melempar Error: pesan tampil di form.
  function form({ title, body, submit = 'Simpan', wide = false, onMount, onSubmit }) {
    const html = `<form novalidate><header class="modal-h"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-dismiss aria-label="Tutup">&times;</button></header>
      <div class="modal-b">${body}<p class="form-error" role="alert" hidden></p></div>
      <footer class="modal-f"><button type="button" class="btn btn-ghost" data-dismiss>Batal</button><button class="btn btn-primary" type="submit">${esc(submit)}</button></footer></form>`;
    return openModal(html, {
      wide,
      onMount: m => {
        const f = m.querySelector('form'), err = m.querySelector('.form-error'), btn = f.querySelector('[type=submit]');
        if (onMount) onMount(m, f);
        f.addEventListener('submit', async e => {
          e.preventDefault(); err.hidden = true; btn.disabled = true;
          try {
            const data = {};
            new FormData(f).forEach((v, k) => { data[k] = k in data ? [].concat(data[k], v) : v; });
            f.querySelectorAll('input[type=checkbox]').forEach(c => { if (!c.name || c.name.endsWith('[]')) return; data[c.name] = c.checked; });
            if (await onSubmit(data, f) !== false) closeModal();
          } catch (ex) { err.textContent = ex.message || 'Terjadi kesalahan.'; err.hidden = false; }
          finally { btn.disabled = false; }
        });
      }
    });
  }

  function confirmBox(message, okLabel = 'Ya, lanjutkan', danger = false) {
    return new Promise(res => {
      let done = false; const onKey = e => { if (e.key === 'Escape') end(false); };
      const end = v => { if (!done) { done = true; document.removeEventListener('keydown', onKey); closeModal(); res(v); } };
      document.addEventListener('keydown', onKey);
      const m = openModal(`<header class="modal-h"><h2>Konfirmasi</h2></header><div class="modal-b"><p>${esc(message)}</p></div>
        <footer class="modal-f"><button class="btn btn-ghost" data-no>Batal</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(okLabel)}</button></footer>`);
      m.querySelector('[data-no]').onclick = () => end(false); m.querySelector('[data-yes]').onclick = () => end(true);
      document.getElementById('modal-root').querySelector('.backdrop').addEventListener('mousedown', e => { if (e.target.dataset.close) end(false); });
    });
  }

  function showImage(src, title = 'Foto') {
    openModal(`<header class="modal-h"><h2>${esc(title)}</h2><button class="icon-btn" data-dismiss aria-label="Tutup">&times;</button></header><div class="modal-b img-view"><img src="${esc(src)}" alt="${esc(title)}"></div>`, { wide: true });
  }

  /* ---------- foto ---------- */
  // Perkecil foto di sisi pengguna supaya hemat penyimpanan (maks 1280 px, JPEG kualitas 75%)
  function compressImage(file, max = 1280, q = 0.75) {
    return new Promise((res, rej) => {
      if (!file) return res(null);
      if (!/^image\//.test(file.type)) return rej(new Error('File harus berupa gambar (JPG atau PNG).'));
      if (file.size > 15 * 1024 * 1024) return rej(new Error('Ukuran foto terlalu besar (maksimal 15 MB).'));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Foto tidak bisa dibaca. Coba foto lain.')); };
      img.src = url;
    });
  }

  // Pasang pratinjau pada input file: <input type=file data-preview="#id">
  function bindPhoto(root, input) {
    const prev = root.querySelector(input.dataset.preview), state = { data: null };
    input.addEventListener('change', async () => {
      try { state.data = await compressImage(input.files[0]); prev.innerHTML = state.data ? `<img src="${state.data}" alt="Pratinjau foto">` : ''; prev.hidden = !state.data; }
      catch (e) { state.data = null; input.value = ''; prev.hidden = true; toast(e.message, 'bad'); }
    });
    return state;
  }

  function download(name, text, mime = 'text/csv;charset=utf-8') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // CSV sederhana (pemisah koma atau titik koma, mendukung tanda kutip)
  function parseCSV(text) {
    const first = text.split(/\r?\n/)[0] || '', delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(c => c.trim())) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some(c => c.trim())) rows.push(row);
    return rows;
  }

  const field = (label, name, val = '', attrs = '') => `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(val)}" ${attrs}></label>`;
  const select = (label, name, opts, val, attrs = '') => `<label class="field"><span>${esc(label)}</span><select name="${name}" ${attrs}>${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

  const empty = (title, text) => `<div class="empty"><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`;

  return { esc, rp, tgl, bulan, bulan3, chip, toast, openModal, closeModal, form, confirmBox, showImage, compressImage, bindPhoto, download, parseCSV, empty, field, select };
})();
