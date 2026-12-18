/* admin.js: halaman dan aksi untuk admin / bendahara */
const Admin = (() => {
  const { esc, rp, tgl, bulan, chip, toast, field, select } = UI;
  const by = a => Object.fromEntries(a.map(x => [x.id, x]));
  const oleh = () => App.session.nama;
  const ini = n => esc((n || '?')[0].toUpperCase());
  const stat = (label, value, sub, color) => `<div class="stat" style="--c:var(${color})"><span class="stat-l">${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
  const tagNama = (t) => t ? t.nama + (t.periode ? ' ' + bulan(t.periode) : '') : '-';
  const monthOpts = (periods, cur, extra = []) => [...extra, ...periods.map(p => [p, bulan(p)])].map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const periodList = (arr, now) => [...new Set(arr.concat(now))].filter(Boolean).sort().reverse();

  const menu = [['beranda', 'Beranda'], ['siswa', 'Siswa'], ['kelas', 'Kelas'], ['biaya', 'Jenis biaya'], ['tagihan', 'Tagihan'], ['pembayaran', 'Pembayaran'], ['kas', 'Kas'], ['laporan', 'Laporan'], ['pengaturan', 'Pengaturan']];

  /* ================= BERANDA ================= */
  async function beranda() {
    const d = await Store.snapshot(), h = await Store.hitung(), sis = by(d.siswa), kel = by(d.kelas);
    const max = Math.max(1, ...h.seri.flatMap(s => [s.masuk, s.keluar])), W = 560, H = 210, bw = 22, g = W / 6;
    const bars = h.seri.map((s, i) => {
      const x = i * g + g / 2, hm = s.masuk / max * (H - 36), hk = s.keluar / max * (H - 36);
      return `<rect x="${x - bw - 2}" y="${H - 24 - hm}" width="${bw}" height="${hm}" rx="4" fill="var(--primary)"/><rect x="${x + 2}" y="${H - 24 - hk}" width="${bw}" height="${hk}" rx="4" fill="var(--amber)"/><text x="${x}" y="${H - 6}" text-anchor="middle" class="axis">${UI.bulan3(s.p)}</text>`;
    }).join('');
    const aktifKelas = k => d.siswa.filter(s => s.aktif && s.kelasId === k).length;
    const verif = h.perluVerifikasi.slice(0, 5).map(p => { const s = sis[p.siswaId]; return `<li class="row-item"><span class="avatar">${ini(s.nama)}</span><div><strong>${esc(s.nama)}</strong><small>${esc(kel[s.kelasId].nama)} | ${esc(tagNama(d.tagihan.find(t => t.id === p.tagihanIds[0])))}</small></div><a class="btn btn-sm btn-primary" href="#/admin/pembayaran/${p.id}">Periksa</a></li>`; }).join('');
    return {
      title: 'Beranda',
      html: `<div class="stats">
        ${stat('Saldo kas', rp(h.saldo), 'Semua pemasukan dikurangi pengeluaran', '--primary')}
        ${stat('Pemasukan bulan ini', rp(h.masukBulan), h.jumlahMasukBulan + ' transaksi', '--green')}
        ${stat('Pengeluaran bulan ini', rp(h.keluarBulan), h.jumlahKeluarBulan + ' transaksi', '--red')}
        ${stat('Menunggu pembayaran', h.belumJumlah + ' tagihan', rp(h.belumTotal) + ', semua periode', '--amber')}</div>
      <div class="split">
        <div class="stack">
          <section class="card"><header class="card-h"><h2>Pemasukan dan pengeluaran</h2><span class="legend"><i style="background:var(--primary)"></i>Pemasukan <i style="background:var(--amber)"></i>Pengeluaran</span></header>
            <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Grafik pemasukan dan pengeluaran 6 bulan terakhir"><line x1="0" x2="${W}" y1="${H - 24}" y2="${H - 24}" class="axisline"/>${bars}</svg></section>
          <section class="card"><header class="card-h"><h2>Siswa dengan tagihan belum dibayar</h2></header>
            ${h.tunggakanKelas.map(t => `<div class="bar-row"><span>${esc(t.kelas.nama)}</span><div class="bar"><i style="width:${aktifKelas(t.kelas.id) ? t.siswa / aktifKelas(t.kelas.id) * 100 : 0}%"></i></div><b>${t.siswa} dari ${aktifKelas(t.kelas.id)}</b></div>`).join('')}</section>
        </div>
        <section class="card"><header class="card-h"><h2>Perlu verifikasi</h2>${h.perluVerifikasi.length ? `<span class="chip chip-wait">${h.perluVerifikasi.length} bukti</span>` : ''}</header>
          ${verif ? `<ul class="list">${verif}</ul>${h.perluVerifikasi.length > 5 ? '<a class="link" href="#/admin/pembayaran?s=menunggu">Lihat semua</a>' : ''}` : UI.empty('Tidak ada bukti yang menunggu', 'Bukti bayar dari orang tua akan muncul di sini.')}</section>
      </div>`
    };
  }

  /* ================= SISWA ================= */
  async function siswa() {
    const d = await Store.snapshot(), kel = by(d.kelas), wali = by(d.wali);
    const rows = d.siswa.slice().sort((a, b) => a.nama.localeCompare(b.nama)).map(s => { const w = wali[s.waliId]; return `<tr data-q="${esc((s.nama + ' ' + w.nama).toLowerCase())}" data-kelas="${s.kelasId}"><td><div class="cell-user"><span class="avatar">${ini(s.nama)}</span><strong>${esc(s.nama)}</strong></div></td><td>${esc(kel[s.kelasId].nama)}</td><td>${esc(w.nama)}<small class="muted block">${esc(w.hp || '-')}</small></td><td>${s.aktif ? '<span class="chip chip-ok">Aktif</span>' : '<span class="chip">Tidak aktif</span>'}</td><td class="right"><button class="btn btn-sm btn-ghost" data-act="siswa.ubah" data-id="${s.id}">Ubah</button></td></tr>`; }).join('');
    return {
      title: 'Siswa',
      html: `<div class="toolbar"><input type="search" id="cari" placeholder="Cari nama siswa atau wali" aria-label="Cari siswa"><select id="f-kelas" aria-label="Filter kelas"><option value="">Semua kelas</option>${d.kelas.map(k => `<option value="${k.id}">${esc(k.nama)}</option>`).join('')}</select><span class="grow"></span>
        <button class="btn btn-ghost" data-act="siswa.template">Unduh template CSV</button><button class="btn btn-ghost" data-act="siswa.impor">Impor dari CSV</button><button class="btn btn-primary" data-act="siswa.baru">+ Tambah siswa</button></div>
        <section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Siswa</th><th>Kelas</th><th>Wali</th><th>Status</th><th></th></tr></thead><tbody id="rows">${rows || ''}</tbody></table>
        ${d.siswa.length ? '' : UI.empty('Belum ada data siswa', 'Tambah siswa satu per satu atau impor dari file CSV.')}<p class="empty-filter" hidden>Tidak ada siswa yang cocok dengan pencarian.</p></div></section>
        <p class="muted small" id="count">${d.siswa.length} siswa</p>`,
      mount: root => {
        const rowsEl = [...root.querySelectorAll('#rows tr')], q = root.querySelector('#cari'), k = root.querySelector('#f-kelas');
        const run = () => { let n = 0; rowsEl.forEach(r => { const ok = r.dataset.q.includes(q.value.trim().toLowerCase()) && (!k.value || r.dataset.kelas === k.value); r.hidden = !ok; if (ok) n++; }); root.querySelector('.empty-filter').hidden = n > 0 || !rowsEl.length; root.querySelector('#count').textContent = n + ' siswa'; };
        q.addEventListener('input', run); k.addEventListener('change', run);
      }
    };
  }

  async function formSiswa(s) {
    const d = await Store.snapshot(), w = s ? d.wali.find(x => x.id === s.waliId) : {};
    UI.form({
      title: s ? 'Ubah data siswa' : 'Tambah siswa',
      body: `${field('Nama siswa', 'nama', s?.nama, 'required autocomplete="off"')}${select('Kelas', 'kelasId', d.kelas.map(k => [k.id, k.nama]), s?.kelasId)}${field('Nama wali', 'waliNama', w?.nama, 'required autocomplete="off"')}${field('No. HP wali', 'waliHp', w?.hp, 'inputmode="tel" autocomplete="off"')}
        <label class="check"><input type="checkbox" name="aktif"${!s || s.aktif ? ' checked' : ''}> Siswa aktif (mendapat tagihan baru)</label>`,
      onSubmit: async data => { await Store.simpanSiswa({ ...data, id: s?.id }); toast(s ? 'Data siswa diperbarui.' : 'Siswa ditambahkan.'); App.refresh(); }
    });
  }

  function formImpor() {
    UI.form({
      title: 'Impor siswa dari CSV', submit: 'Impor',
      body: `<p class="muted small">Kolom yang dibaca: <b>nama_siswa, kelas, nama_wali, hp_wali</b>. Dari Excel, simpan sebagai CSV. Siswa yang sudah ada dilewati. Kelas yang belum ada dibuat otomatis.</p><label class="field"><span>File CSV</span><input type="file" name="berkas" accept=".csv,text/csv" required></label>`,
      onSubmit: async (_, f) => {
        const file = f.querySelector('[type=file]').files[0]; if (!file) throw new Error('Pilih file CSV dulu.');
        const rows = UI.parseCSV(await file.text()); if (rows.length < 2) throw new Error('File kosong atau hanya berisi judul kolom.');
        const norm = h => h.toLowerCase().replace(/[^a-z]/g, ''), head = rows[0].map(norm);
        const idx = { nama: head.findIndex(h => h.includes('nama') && !h.includes('wali')), kelas: head.findIndex(h => h.includes('kelas')), wali: head.findIndex(h => h.includes('wali') && !h.includes('hp') && !h.includes('telp')), hp: head.findIndex(h => h.includes('hp') || h.includes('telp') || h.includes('phone')) };
        if (idx.nama < 0 || idx.kelas < 0 || idx.wali < 0) throw new Error('Judul kolom tidak dikenali. Pakai: nama_siswa, kelas, nama_wali, hp_wali.');
        const r = await Store.imporSiswa(rows.slice(1).map(c => ({ nama: c[idx.nama], kelas: c[idx.kelas], wali: c[idx.wali], hp: idx.hp >= 0 ? c[idx.hp] : '' })));
        toast(`${r.tambah} siswa ditambahkan, ${r.lewati} dilewati.`); App.refresh();
      }
    });
  }

  /* ================= KELAS & BIAYA ================= */
  async function kelas() {
    const d = await Store.snapshot();
    return {
      title: 'Kelas',
      html: `<div class="toolbar"><span class="grow"></span><button class="btn btn-primary" data-act="kelas.baru">+ Tambah kelas</button></div>
        <section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Kelas</th><th>Siswa aktif</th><th></th></tr></thead><tbody>${d.kelas.map(k => `<tr><td><strong>${esc(k.nama)}</strong></td><td>${d.siswa.filter(s => s.aktif && s.kelasId === k.id).length}</td><td class="right"><button class="btn btn-sm btn-ghost" data-act="kelas.ubah" data-id="${k.id}">Ubah nama</button></td></tr>`).join('')}</tbody></table></div></section>`
    };
  }
  async function formKelas(k) {
    UI.form({ title: k ? 'Ubah nama kelas' : 'Tambah kelas', body: field('Nama kelas', 'nama', k?.nama, 'required autocomplete="off"'), onSubmit: async data => { await Store.simpanKelas({ ...data, id: k?.id }); toast('Kelas disimpan.'); App.refresh(); } });
  }

  async function biaya() {
    const d = await Store.snapshot();
    return {
      title: 'Jenis biaya',
      html: `<div class="toolbar"><p class="muted small grow">Biaya bulanan (misalnya SPP) dibuatkan tagihan tiap bulan. Biaya sekali (misalnya seragam) ditagihkan ke siswa yang dipilih. Nominal di bawah adalah contoh, sesuaikan dengan sekolah.</p><button class="btn btn-primary" data-act="biaya.baru">+ Tambah jenis biaya</button></div>
        <section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Nominal</th><th>Jenis</th><th>Status</th><th></th></tr></thead><tbody>${d.jenisBiaya.map(j => `<tr><td><strong>${esc(j.nama)}</strong></td><td>${rp(j.nominal)}</td><td>${j.tipe === 'bulanan' ? 'Tiap bulan' : 'Sekali bayar'}</td><td>${j.aktif ? '<span class="chip chip-ok">Aktif</span>' : '<span class="chip">Tidak aktif</span>'}</td><td class="right"><button class="btn btn-sm btn-ghost" data-act="biaya.ubah" data-id="${j.id}">Ubah</button></td></tr>`).join('')}</tbody></table></div></section>`
    };
  }
  function formBiaya(j) {
    UI.form({
      title: j ? 'Ubah jenis biaya' : 'Tambah jenis biaya',
      body: `${field('Nama biaya', 'nama', j?.nama, 'required autocomplete="off"')}${field('Nominal (Rp)', 'nominal', j?.nominal, 'type="number" min="1" step="1" inputmode="numeric" required')}${select('Jenis', 'tipe', [['bulanan', 'Tiap bulan'], ['sekali', 'Sekali bayar']], j?.tipe || 'bulanan')}<label class="check"><input type="checkbox" name="aktif"${!j || j.aktif ? ' checked' : ''}> Aktif</label>`,
      onSubmit: async data => { await Store.simpanBiaya({ ...data, id: j?.id }); toast('Jenis biaya disimpan.'); App.refresh(); }
    });
  }

  /* ================= TAGIHAN ================= */
  async function tagihan(params) {
    const d = await Store.snapshot(), now = Store.periodeNow(), p = params.q.p || now, sis = by(d.siswa), kel = by(d.kelas);
    const list = d.tagihan.filter(t => p === 'semua' || (p === 'sekali' ? t.periode === null : t.periode === p)).sort((a, b) => sis[a.siswaId].nama.localeCompare(sis[b.siswaId].nama));
    const tot = list.reduce((s, t) => s + t.nominal, 0), lunas = list.filter(t => t.status === 'lunas').reduce((s, t) => s + t.nominal, 0);
    const periods = periodList(d.tagihan.map(t => t.periode), now);
    const rows = list.slice(0, 400).map(t => { const s = sis[t.siswaId]; return `<tr data-status="${t.status}" data-kelas="${s.kelasId}" data-q="${esc(s.nama.toLowerCase())}"><td><strong>${esc(s.nama)}</strong></td><td>${esc(kel[s.kelasId].nama)}</td><td>${esc(tagNama(t))}</td><td>${rp(t.nominal)}</td><td>${chip(t.status)}${t.catatanTolak && t.status === 'belum_bayar' ? `<small class="muted block">Ditolak: ${esc(t.catatanTolak)}</small>` : ''}</td></tr>`; }).join('');
    return {
      title: 'Tagihan',
      html: `<div class="toolbar"><label class="inline">Periode <select id="f-periode">${monthOpts(periods, p, [['sekali', 'Biaya sekali bayar'], ['semua', 'Semua periode']])}</select></label><span class="grow"></span>
        <button class="btn btn-ghost" data-act="tagihan.sekali">Tagihkan biaya sekali bayar</button><button class="btn btn-primary" data-act="tagihan.bulanan" data-p="${/^\d{4}-\d{2}$/.test(p) ? p : now}">Buat tagihan ${esc(bulan(/^\d{4}-\d{2}$/.test(p) ? p : now))}</button></div>
        <div class="mini-stats"><div><small>Total tagihan</small><strong>${rp(tot)}</strong></div><div><small>Sudah lunas</small><strong class="ok">${rp(lunas)}</strong></div><div><small>Belum lunas</small><strong class="bad">${rp(tot - lunas)}</strong></div></div>
        <div class="toolbar"><input type="search" id="cari" placeholder="Cari nama siswa" aria-label="Cari siswa"><select id="f-kelas" aria-label="Filter kelas"><option value="">Semua kelas</option>${d.kelas.map(k => `<option value="${k.id}">${esc(k.nama)}</option>`).join('')}</select>
          <div class="pills" id="f-status">${[['', 'Semua'], ['belum_bayar', 'Belum bayar'], ['menunggu', 'Menunggu'], ['lunas', 'Lunas']].map(([v, l], i) => `<button type="button" class="pill${i ? '' : ' on'}" data-v="${v}">${l}</button>`).join('')}</div></div>
        <section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Siswa</th><th>Kelas</th><th>Tagihan</th><th>Nominal</th><th>Status</th></tr></thead><tbody id="rows">${rows}</tbody></table>${list.length ? '' : UI.empty('Belum ada tagihan untuk periode ini', 'Klik "Buat tagihan" untuk membuatnya dari daftar siswa aktif.')}<p class="empty-filter" hidden>Tidak ada tagihan yang cocok.</p></div></section>${list.length > 400 ? '<p class="muted small">Menampilkan 400 tagihan pertama. Persempit dengan filter.</p>' : ''}`,
      mount: root => {
        root.querySelector('#f-periode').addEventListener('change', e => App.go('#/admin/tagihan?p=' + e.target.value));
        const rowsEl = [...root.querySelectorAll('#rows tr')], q = root.querySelector('#cari'), k = root.querySelector('#f-kelas'), pills = root.querySelector('#f-status'); let st = '';
        const run = () => { let n = 0; rowsEl.forEach(r => { const ok = r.dataset.q.includes(q.value.trim().toLowerCase()) && (!k.value || r.dataset.kelas === k.value) && (!st || r.dataset.status === st); r.hidden = !ok; if (ok) n++; }); root.querySelector('.empty-filter').hidden = n > 0 || !rowsEl.length; };
        q.addEventListener('input', run); k.addEventListener('change', run);
        pills.addEventListener('click', e => { const b = e.target.closest('.pill'); if (!b) return; st = b.dataset.v; pills.querySelectorAll('.pill').forEach(x => x.classList.toggle('on', x === b)); run(); });
      }
    };
  }

  async function formTagihanSekali() {
    const d = await Store.snapshot(), js = d.jenisBiaya.filter(j => j.aktif && j.tipe === 'sekali');
    if (!js.length) return toast('Belum ada jenis biaya "sekali bayar" yang aktif. Tambahkan di menu Jenis biaya.', 'bad');
    UI.form({
      title: 'Tagihkan biaya sekali bayar',
      body: `${select('Jenis biaya', 'jenisId', js.map(j => [j.id, `${j.nama} (${rp(j.nominal)})`]))}${select('Ditagihkan ke', 'target', [['semua', 'Semua siswa aktif'], ['kelas', 'Satu kelas'], ['siswa', 'Satu siswa']], 'semua')}
        <div data-target="kelas" hidden>${select('Kelas', 'kelasId', d.kelas.map(k => [k.id, k.nama]))}</div>
        <div data-target="siswa" hidden>${select('Siswa', 'siswaId', d.siswa.filter(s => s.aktif).sort((a, b) => a.nama.localeCompare(b.nama)).map(s => [s.id, s.nama]))}</div>`,
      onMount: (m, f) => { const t = f.querySelector('[name=target]'); const up = () => m.querySelectorAll('[data-target]').forEach(x => x.hidden = x.dataset.target !== t.value); t.addEventListener('change', up); },
      onSubmit: async data => { const n = await Store.buatTagihanSekali(data); toast(n + ' tagihan dibuat.'); App.refresh(); }
    });
  }

  /* ================= PEMBAYARAN ================= */
  async function pembayaran(params) {
    const d = await Store.snapshot(), sis = by(d.siswa), kel = by(d.kelas), tg = by(d.tagihan), f = params.q.s || 'semua';
    const all = d.pembayaran.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const list = all.filter(p => f === 'semua' || p.status === f), sel = (params.id && d.pembayaran.find(p => p.id === params.id)) || list[0];
    const cnt = s => all.filter(p => p.status === s).length;
    const items = list.slice(0, 150).map(p => { const s = sis[p.siswaId]; return `<a class="pay-item${sel && sel.id === p.id ? ' sel' : ''}" href="#/admin/pembayaran/${p.id}?s=${f}"><span class="avatar">${ini(s.nama)}</span><div><strong>${esc(s.nama)}</strong><small>${esc(kel[s.kelasId].nama)} | ${esc(p.tagihanIds.map(i => tagNama(tg[i])).join(', '))}</small></div><div class="right"><b>${rp(p.nominal)}</b>${chip(p.status)}</div></a>`; }).join('');
    let detail = UI.empty('Pilih pembayaran', 'Detail dan bukti bayar tampil di sini.');
    if (sel) {
      const s = sis[sel.siswaId], w = d.wali.find(x => x.id === s.waliId);
      detail = `<header class="card-h"><h2>Detail pembayaran</h2>${chip(sel.status)}</header>
        <div class="who"><span class="avatar lg">${ini(s.nama)}</span><div><strong>${esc(s.nama)}</strong><small>${esc(kel[s.kelasId].nama)} | Wali: ${esc(w.nama)}</small></div></div>
        <dl class="kv"><dt>Tagihan</dt><dd>${esc(sel.tagihanIds.map(i => tagNama(tg[i])).join(', '))}</dd><dt>Nominal</dt><dd>${rp(sel.nominal)}</dd><dt>Tanggal bayar</dt><dd>${tgl(sel.tanggal)}</dd><dt>Metode</dt><dd>${sel.metode === 'tunai' ? 'Tunai (dicatat admin)' : 'Transfer bank'}</dd>${sel.noKwitansi ? `<dt>No. kwitansi</dt><dd>${esc(sel.noKwitansi)}</dd>` : ''}${sel.oleh ? `<dt>Diproses oleh</dt><dd>${esc(sel.oleh)}</dd>` : ''}${sel.catatan ? `<dt>Catatan</dt><dd>${esc(sel.catatan)}</dd>` : ''}</dl>
        ${sel.bukti ? `<p class="label">Foto bukti transfer</p><button class="photo" data-act="pay.foto" data-id="${sel.id}" aria-label="Perbesar foto bukti"><img src="${esc(sel.bukti)}" alt="Foto bukti transfer"></button>` : '<p class="muted small">Tidak ada foto bukti (pembayaran tunai).</p>'}
        ${sel.status === 'ditolak' ? `<p class="note bad"><b>Alasan penolakan:</b> ${esc(sel.alasan)}</p>` : ''}
        ${sel.status === 'menunggu' ? `<label class="field"><span>Alasan penolakan (wajib jika ditolak)</span><textarea id="alasan" rows="2" placeholder="Contoh: nominal tidak sesuai tagihan"></textarea></label>
          <div class="actions"><button class="btn btn-danger-o" data-act="pay.tolak" data-id="${sel.id}">Tolak</button><button class="btn btn-success" data-act="pay.terima" data-id="${sel.id}">Terima</button></div><p class="muted small center">Setelah diterima: tagihan lunas, masuk kas, nomor kwitansi terbit.</p>` : ''}`;
    }
    return {
      title: 'Pembayaran',
      html: `<div class="toolbar"><div class="pills">${[['semua', 'Semua', all.length], ['menunggu', 'Menunggu', cnt('menunggu')], ['diterima', 'Diterima', cnt('diterima')], ['ditolak', 'Ditolak', cnt('ditolak')]].map(([v, l, n]) => `<a class="pill${f === v ? ' on' : ''}" href="#/admin/pembayaran?s=${v}">${l} <b>${n}</b></a>`).join('')}</div><span class="grow"></span><button class="btn btn-primary" data-act="pay.tunai">+ Catat pembayaran tunai</button></div>
        <div class="split pay"><section class="card flush"><div class="pay-list">${items || UI.empty('Belum ada pembayaran', 'Bukti bayar dari orang tua dan pembayaran tunai muncul di sini.')}</div></section><section class="card sticky">${detail}</section></div>`
    };
  }

  async function formTunai() {
    const d = await Store.snapshot();
    const grup = d.kelas.map(k => `<optgroup label="${esc(k.nama)}">${d.siswa.filter(s => s.aktif && s.kelasId === k.id).sort((a, b) => a.nama.localeCompare(b.nama)).map(s => `<option value="${s.id}">${esc(s.nama)}</option>`).join('')}</optgroup>`).join('');
    UI.form({
      title: 'Catat pembayaran tunai', submit: 'Simpan dan terbitkan kwitansi',
      body: `<p class="note">Untuk pembayaran yang diterima langsung di sekolah, tanpa unggahan bukti dari orang tua.</p>
        <label class="field"><span>Siswa</span><select name="siswaId" required><option value="">Pilih siswa</option>${grup}</select></label>
        <fieldset class="field"><legend>Tagihan yang dibayar</legend><div id="tg-list" class="checks"><p class="muted small">Pilih siswa dulu.</p></div></fieldset>
        <div class="two">${field('Tanggal diterima', 'tanggal', Store.today(), `type="date" max="${Store.today()}" required`)}<label class="field"><span>Total diterima</span><output id="total" class="out">Rp 0</output></label></div>
        ${field('Catatan (opsional)', 'catatan', '', 'autocomplete="off" placeholder="Contoh: dibayar langsung oleh ibu ke bendahara"')}`,
      onMount: (m, f) => {
        const s = f.querySelector('[name=siswaId]'), box = m.querySelector('#tg-list'), out = m.querySelector('#total');
        const total = () => { const sum = [...box.querySelectorAll('input:checked')].reduce((t, c) => t + Number(c.dataset.n), 0); out.textContent = rp(sum); };
        s.addEventListener('change', () => {
          const ts = d.tagihan.filter(t => t.siswaId === s.value && t.status === 'belum_bayar').sort((a, b) => (a.periode || '').localeCompare(b.periode || ''));
          box.innerHTML = !s.value ? '<p class="muted small">Pilih siswa dulu.</p>' : ts.length ? ts.map(t => `<label class="check"><input type="checkbox" name="tagihanIds[]" value="${t.id}" data-n="${t.nominal}"> ${esc(tagNama(t))} <b>${rp(t.nominal)}</b></label>`).join('') : '<p class="muted small">Siswa ini tidak punya tagihan yang belum dibayar.</p>';
          total();
        });
        box.addEventListener('change', total);
      },
      onSubmit: async data => {
        const p = await Store.catatTunai({ siswaId: data.siswaId, tagihanIds: [].concat(data['tagihanIds[]'] || []), tanggal: data.tanggal, catatan: data.catatan, oleh: oleh() });
        toast('Pembayaran tunai dicatat. No. kwitansi ' + p.noKwitansi + '.'); App.go('#/admin/pembayaran/' + p.id);
      }
    });
  }

  /* ================= KAS ================= */
  async function kas(params) {
    const d = await Store.snapshot(), h = await Store.hitung(), now = Store.periodeNow(), p = params.q.p || now, t = params.q.t || 'semua';
    const list = d.kas.filter(k => (p === 'semua' || k.tanggal.slice(0, 7) === p) && (t === 'semua' || k.tipe === t)).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id.localeCompare(a.id));
    const periods = periodList(d.kas.map(k => k.tanggal.slice(0, 7)), now);
    const masuk = list.filter(k => k.tipe === 'masuk').reduce((s, k) => s + k.nominal, 0), keluar = list.filter(k => k.tipe === 'keluar').reduce((s, k) => s + k.nominal, 0);
    const rows = list.slice(0, 300).map(k => `<tr><td class="nowrap">${tgl(k.tanggal)}</td><td><strong>${esc(k.keterangan)}</strong>${k.pihak ? `<small class="muted block">${esc(k.pihak)}</small>` : ''}</td><td><span class="chip chip-tag">${esc(k.kategori)}</span></td><td class="num ok">${k.tipe === 'masuk' ? '+ ' + rp(k.nominal) : ''}</td><td class="num bad">${k.tipe === 'keluar' ? '- ' + rp(k.nominal) : ''}</td><td class="right nowrap">${k.bukti ? `<button class="btn btn-sm btn-ghost" data-act="kas.foto" data-id="${k.id}">Lihat nota</button>` : ''}${k.ref ? '' : `<button class="btn btn-sm btn-ghost" data-act="kas.hapus" data-id="${k.id}" aria-label="Hapus transaksi">Hapus</button>`}</td></tr>`).join('');
    return {
      title: 'Kas',
      html: `<div class="mini-stats"><div><small>Saldo kas</small><strong>${rp(h.saldo)}</strong></div><div><small>Pemasukan (tampilan ini)</small><strong class="ok">${rp(masuk)}</strong></div><div><small>Pengeluaran (tampilan ini)</small><strong class="bad">${rp(keluar)}</strong></div></div>
        <div class="toolbar"><label class="inline">Periode <select id="f-p">${monthOpts(periods, p, [['semua', 'Semua periode']])}</select></label><label class="inline">Jenis <select id="f-t"><option value="semua"${t === 'semua' ? ' selected' : ''}>Semua</option><option value="masuk"${t === 'masuk' ? ' selected' : ''}>Pemasukan</option><option value="keluar"${t === 'keluar' ? ' selected' : ''}>Pengeluaran</option></select></label><span class="grow"></span>
          <button class="btn btn-ghost" data-act="kas.baru" data-tipe="masuk">+ Pemasukan lain</button><button class="btn btn-primary" data-act="kas.baru" data-tipe="keluar">+ Pengeluaran</button></div>
        <section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th class="num">Masuk</th><th class="num">Keluar</th><th></th></tr></thead><tbody>${rows}</tbody></table>${list.length ? '' : UI.empty('Belum ada transaksi', 'Pembayaran SPP yang diterima masuk otomatis. Catat pemasukan lain dan pengeluaran dengan tombol di atas.')}</div></section>${list.length > 300 ? '<p class="muted small">Menampilkan 300 transaksi terbaru.</p>' : ''}`,
      mount: root => { const go = () => App.go(`#/admin/kas?p=${root.querySelector('#f-p').value}&t=${root.querySelector('#f-t').value}`); root.querySelector('#f-p').addEventListener('change', go); root.querySelector('#f-t').addEventListener('change', go); }
    };
  }

  function formKas(tipe) {
    const masuk = tipe === 'masuk', kat = Store.KATEGORI[tipe].filter(k => !(masuk && ['SPP', 'Biaya lain'].includes(k)));
    let foto;
    UI.form({
      title: masuk ? 'Catat pemasukan lain' : 'Catat pengeluaran',
      body: `${masuk ? '<p class="note">Untuk pemasukan di luar SPP dan biaya siswa, misalnya donasi atau bantuan. Pembayaran siswa masuk otomatis ke kas.</p>' : ''}<div class="two">${field('Tanggal', 'tanggal', Store.today(), `type="date" max="${Store.today()}" required`)}${select('Kategori', 'kategori', kat.map(k => [k, k]))}</div>
        ${field('Nominal (Rp)', 'nominal', '', 'type="number" min="1" step="1" inputmode="numeric" required')}${field(masuk ? 'Sumber' : 'Penerima atau toko', 'pihak', '', 'autocomplete="off"')}${field('Keterangan', 'keterangan', '', 'required autocomplete="off"')}
        <label class="field"><span>${masuk ? 'Foto bukti (opsional)' : 'Foto nota atau bukti pembelian'}</span><input type="file" accept="image/*" data-preview="#prev"></label><div id="prev" class="preview" hidden></div>`,
      onMount: m => { foto = UI.bindPhoto(m, m.querySelector('[type=file]')); },
      onSubmit: async data => { await Store.catatKas({ ...data, tipe, bukti: foto.data, oleh: oleh() }); toast(masuk ? 'Pemasukan dicatat.' : 'Pengeluaran dicatat.'); App.refresh(); }
    });
  }

  /* ================= LAPORAN ================= */
  async function laporan(params) {
    const d = await Store.snapshot(), now = Store.periodeNow(), p = params.q.p || now, r = await Store.laporan(p), sis = by(d.siswa), kel = by(d.kelas), ss = d.settings;
    const periods = periodList(d.kas.map(k => k.tanggal.slice(0, 7)).concat(d.tagihan.map(t => t.periode)), now);
    const tbl = (rows, empty) => rows.length ? `<table class="table tight"><tbody>${rows.map(x => `<tr><td>${esc(x.kategori)}</td><td class="num">${rp(x.total)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted small">${empty}</p>`;
    const tung = r.tunggakan.slice().sort((a, b) => sis[a.siswaId].nama.localeCompare(sis[b.siswaId].nama));
    return {
      title: 'Laporan',
      html: `<div class="toolbar no-print"><label class="inline">Periode <select id="f-p">${monthOpts(periods, p)}</select></label><span class="grow"></span><button class="btn btn-ghost" disabled title="Tersedia di Tahap 2">Unduh PDF (Tahap 2)</button><button class="btn btn-ghost" disabled title="Tersedia di Tahap 2">Unduh Excel (Tahap 2)</button><button class="btn btn-primary" data-act="laporan.cetak">Cetak atau simpan PDF</button></div>
        <section class="card report"><header class="report-h"><h2>${esc(ss.namaSekolah)}</h2><p>Laporan keuangan ${esc(bulan(p))}</p></header>
          <div class="mini-stats"><div><small>Saldo awal</small><strong>${rp(r.saldoAwal)}</strong></div><div><small>Pemasukan</small><strong class="ok">${rp(r.totalMasuk)}</strong></div><div><small>Pengeluaran</small><strong class="bad">${rp(r.totalKeluar)}</strong></div><div><small>Saldo akhir</small><strong>${rp(r.saldoAkhir)}</strong></div></div>
          <div class="two top"><div><h3>Pemasukan per kategori</h3>${tbl(r.masuk, 'Tidak ada pemasukan.')}</div><div><h3>Pengeluaran per kategori</h3>${tbl(r.keluar, 'Tidak ada pengeluaran.')}</div></div>
          <h3>Pembayaran tagihan bulan ini</h3><p>${r.jumlahTagihanBulan ? `${r.persenLunas}% dari ${r.jumlahTagihanBulan} tagihan sudah lunas.` : 'Belum ada tagihan bulan ini.'}</p>
          <h3>Tunggakan sampai akhir ${esc(bulan(p))} (${tung.length})</h3>
          ${tung.length ? `<div class="table-wrap"><table class="table tight"><thead><tr><th>Siswa</th><th>Kelas</th><th>Tagihan</th><th class="num">Nominal</th></tr></thead><tbody>${tung.slice(0, 200).map(t => `<tr><td>${esc(sis[t.siswaId].nama)}</td><td>${esc(kel[sis[t.siswaId].kelasId].nama)}</td><td>${esc(tagNama(t))}</td><td class="num">${rp(t.nominal)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Tidak ada tunggakan.</p>'}
          <div class="sign"><div><p>Bendahara</p></div><div><p>Kepala sekolah</p></div></div></section>`,
      mount: root => root.querySelector('#f-p').addEventListener('change', e => App.go('#/admin/laporan?p=' + e.target.value))
    };
  }

  /* ================= PENGATURAN ================= */
  async function pengaturan() {
    const d = await Store.snapshot(), s = d.settings;
    return {
      title: 'Pengaturan',
      html: `<section class="card"><header class="card-h"><h2>Data sekolah dan rekening</h2></header><p class="muted small">Rekening ini tampil ke orang tua saat mereka membayar.</p>
          <form id="form-set" class="form-grid">${field('Nama sekolah', 'namaSekolah', s.namaSekolah, 'required')}${field('Nama bank', 'bank', s.bank)}${field('Nomor rekening', 'noRek', s.noRek, 'inputmode="numeric"')}${field('Atas nama', 'atasNama', s.atasNama)}<div class="full"><button class="btn btn-primary" type="submit">Simpan pengaturan</button></div></form></section>
        <section class="card"><header class="card-h"><h2>Data contoh</h2></header>
          <p>${d.meta.sample ? 'Aplikasi sedang berisi <b>data contoh</b> (nama siswa, tagihan, dan transaksi rekaan) untuk uji coba.' : 'Aplikasi berisi data sekolah. Master kelas dan jenis biaya dipertahankan.'}</p>
          <div class="actions left"><button class="btn btn-ghost" data-act="data.reset">Muat ulang data contoh</button><button class="btn btn-danger-o" data-act="data.kosong">Mulai dari data kosong</button></div>
          <p class="muted small">Data tersimpan di browser ini saja. Setelah dihubungkan ke Firebase, data tersimpan di server dan bisa dibuka dari perangkat lain.</p></section>`,
      mount: root => root.querySelector('#form-set').addEventListener('submit', async e => { e.preventDefault(); try { await Store.simpanPengaturan(Object.fromEntries(new FormData(e.target))); toast('Pengaturan disimpan.'); App.refresh(); } catch (x) { toast(x.message, 'bad'); } })
    };
  }

  /* ================= AKSI ================= */
  const run = async fn => { try { await fn(); } catch (e) { toast(e.message || 'Terjadi kesalahan.', 'bad'); } };
  const acts = {
    'siswa.baru': () => formSiswa(), 'siswa.impor': () => formImpor(),
    'siswa.ubah': async el => { const d = await Store.snapshot(); formSiswa(d.siswa.find(s => s.id === el.dataset.id)); },
    'siswa.template': () => UI.download('template-siswa.csv', 'nama_siswa,kelas,nama_wali,hp_wali\nContoh Anak,Kelas A,Contoh Wali,081200000000\n'),
    'kelas.baru': () => formKelas(), 'kelas.ubah': async el => { const d = await Store.snapshot(); formKelas(d.kelas.find(k => k.id === el.dataset.id)); },
    'biaya.baru': () => formBiaya(), 'biaya.ubah': async el => { const d = await Store.snapshot(); formBiaya(d.jenisBiaya.find(j => j.id === el.dataset.id)); },
    'tagihan.bulanan': el => run(async () => { const p = el.dataset.p; if (!await UI.confirmBox(`Buat tagihan bulanan ${bulan(p)} untuk semua siswa aktif? Siswa yang sudah punya tagihannya dilewati.`, 'Buat tagihan')) return; const n = await Store.buatTagihanBulanan(p); toast(n ? n + ' tagihan dibuat.' : 'Semua tagihan bulan ini sudah ada.', n ? 'ok' : 'info'); App.go('#/admin/tagihan?p=' + p); }),
    'tagihan.sekali': () => formTagihanSekali(),
    'pay.tunai': () => formTunai(),
    'pay.foto': async el => { const d = await Store.snapshot(); UI.showImage(d.pembayaran.find(p => p.id === el.dataset.id).bukti, 'Foto bukti transfer'); },
    'pay.terima': el => run(async () => { if (!await UI.confirmBox('Terima pembayaran ini? Tagihan jadi lunas dan masuk ke kas.', 'Terima')) return; await Store.terima(el.dataset.id, oleh()); toast('Pembayaran diterima. Kwitansi terbit.'); App.refresh(); }),
    'pay.tolak': el => run(async () => { await Store.tolak(el.dataset.id, document.getElementById('alasan').value, oleh()); toast('Pembayaran ditolak. Orang tua bisa mengunggah ulang.'); App.refresh(); }),
    'kas.baru': el => formKas(el.dataset.tipe),
    'kas.foto': async el => { const d = await Store.snapshot(); UI.showImage(d.kas.find(k => k.id === el.dataset.id).bukti, 'Foto nota'); },
    'kas.hapus': el => run(async () => { if (!await UI.confirmBox('Hapus transaksi ini dari kas?', 'Hapus', true)) return; await Store.hapusKas(el.dataset.id); toast('Transaksi dihapus.'); App.refresh(); }),
    'laporan.cetak': () => window.print(),
    'data.reset': el => run(async () => { if (!await UI.confirmBox('Ganti semua data dengan data contoh baru? Data yang ada sekarang akan hilang.', 'Muat data contoh', true)) return; await Store.resetContoh(); toast('Data contoh dimuat ulang.'); App.refresh(); }),
    'data.kosong': el => run(async () => { if (!await UI.confirmBox('Hapus semua siswa, tagihan, pembayaran, dan transaksi kas? Kelas, jenis biaya, dan pengaturan dipertahankan.', 'Hapus semua', true)) return; await Store.kosongkan(); toast('Data dikosongkan.'); App.go('#/admin/beranda'); })
  };

  return { menu, views: { beranda, siswa, kelas, biaya, tagihan, pembayaran, kas, laporan, pengaturan }, acts };
})();
