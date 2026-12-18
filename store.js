/*
  store.js: lapisan data aplikasi keuangan PAUD (Tahap 1)

  Sekarang data disimpan di localStorage browser dan diisi DATA CONTOH,
  karena data siswa dari sekolah belum tersedia.

  Semua fungsi dibuat async dan semua perubahan lewat mutate() (semua berhasil
  atau tidak sama sekali). Saat pindah ke Firebase, cukup ganti isi file ini:
    - mutate()    -> transaksi / batch write Firestore
    - snapshot()  -> query Firestore
    - logika yang butuh server (buat tagihan bulanan, terima/tolak pembayaran)
                  -> Cloud Functions
  Tampilan (admin.js, parent.js) tidak perlu diubah.
*/
const Store = (() => {
  const KEY = 'paud_keuangan_v1';
  const CFG = { JUMLAH_SISWA: 45 }; // ubah ke 166 untuk menguji skala sekolah klien

  const KATEGORI = {
    masuk: ['SPP', 'Biaya lain', 'Donasi', 'Bantuan / hibah', 'Penjualan', 'Lain-lain'],
    keluar: ['Gaji guru', 'Listrik dan air', 'Alat tulis', 'Perlengkapan belajar', 'Kegiatan', 'Perawatan', 'Lain-lain']
  };

  let db = null;

  /* ---------- util ---------- */
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9);
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const periodeNow = () => today().slice(0, 7);
  const addMonths = (p, n) => { const [y, m] = p.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const rng = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  function sampleBukti(nominal, tgl) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 360 480"><rect width="360" height="480" fill="#fff"/><rect width="360" height="64" fill="#3B5BDB"/><text x="24" y="40" font-family="sans-serif" font-size="18" font-weight="700" fill="#fff">Transfer berhasil</text><text x="24" y="104" font-family="sans-serif" font-size="12" fill="#6B7280">Contoh bukti transfer (data contoh)</text><text x="24" y="150" font-family="sans-serif" font-size="12" fill="#6B7280">Nominal</text><text x="24" y="178" font-family="sans-serif" font-size="24" font-weight="700" fill="#1F2433">Rp ${Number(nominal).toLocaleString('id-ID')}</text><text x="24" y="224" font-family="sans-serif" font-size="12" fill="#6B7280">Tanggal</text><text x="24" y="246" font-family="sans-serif" font-size="15" fill="#1F2433">${tgl}</text><rect x="24" y="280" width="312" height="1" fill="#E1E5F0"/><rect x="24" y="304" width="200" height="8" rx="4" fill="#E1E5F0"/><rect x="24" y="328" width="260" height="8" rx="4" fill="#E1E5F0"/><rect x="24" y="352" width="140" height="8" rx="4" fill="#E1E5F0"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ---------- data contoh ---------- */
  function seed() {
    const R = rng(2026), pick = a => a[Math.floor(R() * a.length)];
    const now = periodeNow(), dayNow = +today().slice(8);
    const periods = [addMonths(now, -2), addMonths(now, -1), now];
    const dayIn = (p, lo = 1, hi = 27) => { let d = lo + Math.floor(R() * (hi - lo + 1)); if (p === now) d = Math.min(d, dayNow); return `${p}-${pad(Math.max(1, d))}`; };
    const depan = ['Aisyah', 'Rafa', 'Kayla', 'Bima', 'Nadia', 'Fajar', 'Salsa', 'Dimas', 'Alya', 'Raka', 'Zahra', 'Arka', 'Nayla', 'Fikri', 'Citra', 'Gilang', 'Hana', 'Ivan', 'Jihan', 'Kenzo', 'Laila', 'Maulana', 'Nabila', 'Oscar', 'Putri', 'Qori', 'Rizky', 'Syifa', 'Tegar', 'Umar', 'Vina', 'Wahyu', 'Yusuf', 'Zidan', 'Aldo', 'Bunga', 'Cahya', 'Dafa', 'Elsa', 'Farel'];
    const belakang = ['Pratama', 'Saputra', 'Ramadhan', 'Safira', 'Nugraha', 'Aulia', 'Wijaya', 'Kusuma', 'Hidayat', 'Lestari', 'Permana', 'Anggraini', 'Setiawan', 'Maharani'];

    const d = {
      meta: { sample: true, kwitansi: 0 },
      settings: { namaSekolah: 'Nama Sekolah PAUD', bank: 'Nama Bank', noRek: '0000 0000 00', atasNama: 'Nama Sekolah PAUD' },
      kelas: [{ id: 'kls_a', nama: 'Kelas A' }, { id: 'kls_b', nama: 'Kelas B' }, { id: 'kls_c', nama: 'Kelas C' }],
      wali: [], siswa: [],
      jenisBiaya: [
        { id: 'jb_spp', nama: 'SPP', nominal: 150000, tipe: 'bulanan', aktif: true },
        { id: 'jb_seragam', nama: 'Seragam', nominal: 275000, tipe: 'sekali', aktif: true },
        { id: 'jb_buku', nama: 'Buku tema', nominal: 120000, tipe: 'sekali', aktif: true },
        { id: 'jb_kegiatan', nama: 'Kegiatan', nominal: 50000, tipe: 'sekali', aktif: true }
      ],
      tagihan: [], pembayaran: [], kas: []
    };

    for (let i = 0; i < CFG.JUMLAH_SISWA; i++) {
      const sib = i % 9 === 4 && i > 0;
      const bel = sib ? d.siswa[i - 1].nama.split(' ').slice(1).join(' ') : pick(belakang);
      let waliId;
      if (sib) waliId = d.siswa[i - 1].waliId;
      else { waliId = 'wali_' + (d.wali.length + 1); d.wali.push({ id: waliId, nama: `${pick(['Ibu', 'Bapak'])} ${pick(depan)} ${bel}`, hp: '0812-0000-' + pad(d.wali.length + 1, 4) }); }
      d.siswa.push({ id: 'sis_' + (i + 1), nama: `${pick(depan)} ${bel}`, kelasId: d.kelas[i % 3].id, waliId, aktif: i % 23 !== 22 });
    }

    const noKw = tgl => { d.meta.kwitansi++; return `KW-${tgl.slice(0, 4)}-${pad(d.meta.kwitansi, 4)}`; };
    const addT = (s, jb, periode, status) => { const t = { id: uid('tg'), siswaId: s.id, jenisId: jb.id, nama: jb.nama, periode, nominal: jb.nominal, status, catatanTolak: null }; d.tagihan.push(t); return t; };
    const lunas = (t, tgl) => {
      const metode = R() < 0.75 ? 'transfer' : 'tunai';
      const p = { id: uid('pay'), siswaId: t.siswaId, tagihanIds: [t.id], nominal: t.nominal, tanggal: tgl, metode, bukti: metode === 'transfer' ? sampleBukti(t.nominal, tgl) : null, status: 'diterima', alasan: null, catatan: metode === 'tunai' ? 'Dibayar langsung ke bendahara' : '', oleh: 'Bendahara', noKwitansi: noKw(tgl), createdAt: tgl + 'T08:00:00' };
      d.pembayaran.push(p); t.status = 'lunas';
      d.kas.push({ id: uid('kas'), tanggal: tgl, tipe: 'masuk', kategori: t.jenisId === 'jb_spp' ? 'SPP' : 'Biaya lain', keterangan: `${t.nama} ${t.periode ? periodeLabel(t.periode) + ' ' : ''}- ${d.siswa.find(s => s.id === t.siswaId).nama}`, nominal: t.nominal, pihak: '', bukti: null, ref: { pembayaranId: p.id, tagihanId: t.id }, oleh: 'Bendahara' });
    };
    const spp = d.jenisBiaya[0];
    d.siswa.filter(s => s.aktif).forEach((s, i) => {
      periods.forEach(p => {
        const r = R();
        if (p !== now) { const t = addT(s, spp, p, 'belum_bayar'); if (r < 0.92) lunas(t, dayIn(p, 1, 20)); return; }
        const t = addT(s, spp, p, 'belum_bayar'), paksa = i % 13 === 5 ? 'menunggu' : i % 17 === 3 ? 'ditolak' : '';
        if (!paksa && r < 0.6) lunas(t, dayIn(p, 1, 20));
        else if (paksa === 'menunggu' || (!paksa && r < 0.66)) {
          const tgl = dayIn(p, 1, 20); t.status = 'menunggu';
          d.pembayaran.push({ id: uid('pay'), siswaId: s.id, tagihanIds: [t.id], nominal: t.nominal, tanggal: tgl, metode: 'transfer', bukti: sampleBukti(t.nominal, tgl), status: 'menunggu', alasan: null, catatan: '', oleh: null, noKwitansi: null, createdAt: tgl + 'T' + pad(8 + Math.floor(R() * 9)) + ':15:00' });
        } else if (paksa === 'ditolak') {
          const tgl = dayIn(p, 1, 10); t.catatanTolak = 'Nominal tidak sesuai tagihan.';
          d.pembayaran.push({ id: uid('pay'), siswaId: s.id, tagihanIds: [t.id], nominal: t.nominal, tanggal: tgl, metode: 'transfer', bukti: sampleBukti(t.nominal - 50000, tgl), status: 'ditolak', alasan: t.catatanTolak, catatan: '', oleh: 'Bendahara', noKwitansi: null, createdAt: tgl + 'T09:00:00' });
        }
      });
    });
    d.siswa.filter(s => s.aktif).slice(0, 8).forEach((s, i) => { const t = addT(s, d.jenisBiaya[1], null, 'belum_bayar'); if (i < 4) lunas(t, dayIn(periods[0], 1, 25)); });

    const keluar = [['Gaji guru', 'Honor guru', 6000000, 'Guru'], ['Listrik dan air', 'Listrik dan air', 640000, 'PLN / PDAM'], ['Alat tulis', 'Kertas HVS dan spidol', 185000, 'Toko Sumber Rejeki'], ['Perlengkapan belajar', 'Mainan edukasi', 350000, 'Toko Mainan'], ['Perawatan', 'Perawatan gedung', 275000, 'Tukang']];
    periods.forEach(p => keluar.forEach(([kategori, ket, nominal, pihak]) => {
      const tgl = dayIn(p, 3, 26);
      d.kas.push({ id: uid('kas'), tanggal: tgl, tipe: 'keluar', kategori, keterangan: ket, nominal, pihak, bukti: kategori === 'Gaji guru' ? null : sampleBukti(nominal, tgl), ref: null, oleh: 'Bendahara' });
    }));
    d.kas.push({ id: uid('kas'), tanggal: dayIn(periods[1], 5, 15), tipe: 'masuk', kategori: 'Donasi', keterangan: 'Donasi wali murid', nominal: 500000, pihak: 'Wali murid', bukti: null, ref: null, oleh: 'Bendahara' });
    d.kas.push({ id: uid('kas'), tanggal: dayIn(now, 1, 15), tipe: 'masuk', kategori: 'Penjualan', keterangan: 'Penjualan buku tema', nominal: 320000, pihak: '', bukti: null, ref: null, oleh: 'Bendahara' });
    return d;
  }
  const periodeLabel = p => ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][+p.slice(5) - 1] + ' ' + p.slice(0, 4);

  /* ---------- penyimpanan ---------- */
  function load() {
    try { const raw = localStorage.getItem(KEY); db = raw ? JSON.parse(raw) : null; } catch (e) { db = null; }
    if (!db) { db = seed(); persist(); }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error('Penyimpanan browser penuh. Reset data contoh atau gunakan foto yang lebih kecil.'); }
  }
  const ready = () => { if (!db) load(); };
  async function mutate(fn) {
    ready(); const backup = JSON.stringify(db);
    try { const r = fn(db); persist(); return r; }
    catch (e) { db = JSON.parse(backup); throw e; }
  }
  async function snapshot() { ready(); return db; } // hanya untuk dibaca

  /* ---------- master data ---------- */
  const simpanSiswa = f => mutate(d => {
    const nama = (f.nama || '').trim(), waliNama = (f.waliNama || '').trim(), hp = (f.waliHp || '').trim();
    if (!nama) throw new Error('Nama siswa wajib diisi.');
    if (!waliNama) throw new Error('Nama wali wajib diisi.');
    if (!d.kelas.some(k => k.id === f.kelasId)) throw new Error('Pilih kelas.');
    let w = d.wali.find(x => x.nama.toLowerCase() === waliNama.toLowerCase() && x.hp === hp);
    if (!w) { w = { id: uid('wali'), nama: waliNama, hp }; d.wali.push(w); }
    if (f.id) { const s = d.siswa.find(x => x.id === f.id); Object.assign(s, { nama, kelasId: f.kelasId, waliId: w.id, aktif: !!f.aktif }); return s; }
    const s = { id: uid('sis'), nama, kelasId: f.kelasId, waliId: w.id, aktif: f.aktif !== false }; d.siswa.push(s); return s;
  });

  const simpanKelas = f => mutate(d => {
    const nama = (f.nama || '').trim(); if (!nama) throw new Error('Nama kelas wajib diisi.');
    if (d.kelas.some(k => k.nama.toLowerCase() === nama.toLowerCase() && k.id !== f.id)) throw new Error('Nama kelas sudah ada.');
    if (f.id) { d.kelas.find(k => k.id === f.id).nama = nama; return; }
    d.kelas.push({ id: uid('kls'), nama });
  });

  const simpanBiaya = f => mutate(d => {
    const nama = (f.nama || '').trim(), nominal = Math.round(Number(f.nominal));
    if (!nama) throw new Error('Nama biaya wajib diisi.');
    if (!(nominal > 0)) throw new Error('Nominal harus lebih dari 0.');
    if (!['bulanan', 'sekali'].includes(f.tipe)) throw new Error('Pilih jenis biaya.');
    if (f.id) { Object.assign(d.jenisBiaya.find(j => j.id === f.id), { nama, nominal, tipe: f.tipe, aktif: !!f.aktif }); return; }
    d.jenisBiaya.push({ id: uid('jb'), nama, nominal, tipe: f.tipe, aktif: f.aktif !== false });
  });

  const simpanPengaturan = f => mutate(d => { Object.assign(d.settings, { namaSekolah: f.namaSekolah.trim() || d.settings.namaSekolah, bank: f.bank.trim(), noRek: f.noRek.trim(), atasNama: f.atasNama.trim() }); });

  // rows: [{nama, kelas, wali, hp}]
  const imporSiswa = rows => mutate(d => {
    let tambah = 0, lewati = 0;
    rows.forEach(r => {
      const nama = (r.nama || '').trim(), kls = (r.kelas || '').trim(), wl = (r.wali || '').trim(), hp = (r.hp || '').trim();
      if (!nama || !kls || !wl) { lewati++; return; }
      let k = d.kelas.find(x => x.nama.toLowerCase() === kls.toLowerCase());
      if (!k) { k = { id: uid('kls'), nama: kls }; d.kelas.push(k); }
      let w = d.wali.find(x => x.nama.toLowerCase() === wl.toLowerCase() && x.hp === hp);
      if (!w) { w = { id: uid('wali'), nama: wl, hp }; d.wali.push(w); }
      if (d.siswa.some(s => s.nama.toLowerCase() === nama.toLowerCase() && s.kelasId === k.id && s.waliId === w.id)) { lewati++; return; }
      d.siswa.push({ id: uid('sis'), nama, kelasId: k.id, waliId: w.id, aktif: true }); tambah++;
    });
    return { tambah, lewati };
  });

  /* ---------- tagihan ---------- */
  const buatTagihanBulanan = periode => mutate(d => {
    if (!/^\d{4}-\d{2}$/.test(periode || '')) throw new Error('Pilih bulan tagihan.');
    let n = 0;
    d.siswa.filter(s => s.aktif).forEach(s => d.jenisBiaya.filter(j => j.aktif && j.tipe === 'bulanan').forEach(j => {
      if (d.tagihan.some(t => t.siswaId === s.id && t.jenisId === j.id && t.periode === periode)) return;
      d.tagihan.push({ id: uid('tg'), siswaId: s.id, jenisId: j.id, nama: j.nama, periode, nominal: j.nominal, status: 'belum_bayar', catatanTolak: null }); n++;
    }));
    return n;
  });

  // target: 'semua' | 'kelas' | 'siswa'
  const buatTagihanSekali = f => mutate(d => {
    const j = d.jenisBiaya.find(x => x.id === f.jenisId); if (!j) throw new Error('Pilih jenis biaya.');
    let list = d.siswa.filter(s => s.aktif);
    if (f.target === 'kelas') list = list.filter(s => s.kelasId === f.kelasId);
    if (f.target === 'siswa') list = list.filter(s => s.id === f.siswaId);
    let n = 0;
    list.forEach(s => {
      if (d.tagihan.some(t => t.siswaId === s.id && t.jenisId === j.id && t.periode === null)) return;
      d.tagihan.push({ id: uid('tg'), siswaId: s.id, jenisId: j.id, nama: j.nama, periode: null, nominal: j.nominal, status: 'belum_bayar', catatanTolak: null }); n++;
    });
    if (!n) throw new Error('Tidak ada tagihan baru. Siswa terpilih sudah punya tagihan ini.');
    return n;
  });

  /* ---------- pembayaran ---------- */
  function finalisasi(d, pay, oleh) {
    d.meta.kwitansi++; pay.noKwitansi = `KW-${pay.tanggal.slice(0, 4)}-${pad(d.meta.kwitansi, 4)}`;
    pay.status = 'diterima'; pay.oleh = oleh; pay.alasan = null;
    pay.tagihanIds.forEach(id => {
      const t = d.tagihan.find(x => x.id === id), s = d.siswa.find(x => x.id === t.siswaId);
      t.status = 'lunas'; t.catatanTolak = null;
      d.kas.push({ id: uid('kas'), tanggal: pay.tanggal, tipe: 'masuk', kategori: t.jenisId === 'jb_spp' ? 'SPP' : 'Biaya lain', keterangan: `${t.nama}${t.periode ? ' ' + periodeLabel(t.periode) : ''} - ${s.nama}${pay.metode === 'tunai' ? ' (tunai)' : ''}`, nominal: t.nominal, pihak: '', bukti: null, ref: { pembayaranId: pay.id, tagihanId: t.id }, oleh });
    });
  }

  // dipakai orang tua: unggah bukti untuk satu tagihan
  const kirimBukti = f => mutate(d => {
    const t = d.tagihan.find(x => x.id === f.tagihanId);
    if (!t) throw new Error('Tagihan tidak ditemukan.');
    if (t.status !== 'belum_bayar') throw new Error('Tagihan ini sudah dibayar atau sedang diperiksa.');
    if (!f.bukti) throw new Error('Unggah foto bukti pembayaran dulu.');
    if (!f.tanggal) throw new Error('Isi tanggal bayar.');
    d.pembayaran.push({ id: uid('pay'), siswaId: t.siswaId, tagihanIds: [t.id], nominal: t.nominal, tanggal: f.tanggal, metode: 'transfer', bukti: f.bukti, status: 'menunggu', alasan: null, catatan: '', oleh: null, noKwitansi: null, createdAt: new Date().toISOString() });
    t.status = 'menunggu';
  });

  const terima = (id, oleh) => mutate(d => {
    const p = d.pembayaran.find(x => x.id === id);
    if (!p || p.status !== 'menunggu') throw new Error('Pembayaran ini sudah diproses.');
    finalisasi(d, p, oleh);
  });

  const tolak = (id, alasan, oleh) => mutate(d => {
    const p = d.pembayaran.find(x => x.id === id);
    if (!p || p.status !== 'menunggu') throw new Error('Pembayaran ini sudah diproses.');
    if (!(alasan || '').trim()) throw new Error('Alasan penolakan wajib diisi.');
    p.status = 'ditolak'; p.alasan = alasan.trim(); p.oleh = oleh;
    p.tagihanIds.forEach(tid => { const t = d.tagihan.find(x => x.id === tid); t.status = 'belum_bayar'; t.catatanTolak = p.alasan; });
  });

  // admin mencatat pembayaran tunai (tanpa bukti unggahan)
  const catatTunai = f => mutate(d => {
    const ids = f.tagihanIds || [];
    if (!ids.length) throw new Error('Pilih tagihan yang dibayar.');
    if (!f.tanggal) throw new Error('Isi tanggal diterima.');
    const ts = ids.map(id => d.tagihan.find(x => x.id === id));
    if (ts.some(t => !t || t.status !== 'belum_bayar' || t.siswaId !== f.siswaId)) throw new Error('Ada tagihan yang sudah dibayar atau bukan milik siswa ini.');
    const p = { id: uid('pay'), siswaId: f.siswaId, tagihanIds: ids, nominal: sum(ts, t => t.nominal), tanggal: f.tanggal, metode: 'tunai', bukti: null, status: 'menunggu', alasan: null, catatan: (f.catatan || '').trim(), oleh: null, noKwitansi: null, createdAt: new Date().toISOString() };
    d.pembayaran.push(p); finalisasi(d, p, f.oleh);
    return p;
  });

  /* ---------- kas ---------- */
  const catatKas = f => mutate(d => {
    const nominal = Math.round(Number(f.nominal));
    if (!['masuk', 'keluar'].includes(f.tipe)) throw new Error('Jenis transaksi tidak valid.');
    if (!f.tanggal) throw new Error('Isi tanggal.');
    if (!KATEGORI[f.tipe].includes(f.kategori)) throw new Error('Pilih kategori.');
    if (!(nominal > 0)) throw new Error('Nominal harus lebih dari 0.');
    if (!(f.keterangan || '').trim()) throw new Error('Isi keterangan.');
    d.kas.push({ id: uid('kas'), tanggal: f.tanggal, tipe: f.tipe, kategori: f.kategori, keterangan: f.keterangan.trim(), nominal, pihak: (f.pihak || '').trim(), bukti: f.bukti || null, ref: null, oleh: f.oleh });
  });

  const hapusKas = id => mutate(d => {
    const k = d.kas.find(x => x.id === id);
    if (!k) return;
    if (k.ref) throw new Error('Transaksi dari pembayaran siswa tidak bisa dihapus di sini.');
    d.kas = d.kas.filter(x => x.id !== id);
  });

  /* ---------- hitungan ---------- */
  async function hitung(p = periodeNow()) {
    ready();
    const masuk = db.kas.filter(k => k.tipe === 'masuk'), keluar = db.kas.filter(k => k.tipe === 'keluar');
    const inP = k => k.tanggal.slice(0, 7) === p;
    const belum = db.tagihan.filter(t => t.status === 'belum_bayar');
    const seri = [-5, -4, -3, -2, -1, 0].map(n => {
      const q = addMonths(p, n), f = k => k.tanggal.slice(0, 7) === q;
      return { p: q, masuk: sum(masuk.filter(f), k => k.nominal), keluar: sum(keluar.filter(f), k => k.nominal) };
    });
    return {
      saldo: sum(masuk, k => k.nominal) - sum(keluar, k => k.nominal),
      masukBulan: sum(masuk.filter(inP), k => k.nominal), keluarBulan: sum(keluar.filter(inP), k => k.nominal),
      jumlahMasukBulan: masuk.filter(inP).length, jumlahKeluarBulan: keluar.filter(inP).length,
      belumJumlah: belum.length, belumTotal: sum(belum, t => t.nominal),
      perluVerifikasi: db.pembayaran.filter(x => x.status === 'menunggu').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      tunggakanKelas: db.kelas.map(k => ({ kelas: k, siswa: new Set(belum.filter(t => (db.siswa.find(s => s.id === t.siswaId) || {}).kelasId === k.id).map(t => t.siswaId)).size })),
      seri
    };
  }

  async function laporan(p) {
    ready();
    const awal = p + '-01', inP = k => k.tanggal.slice(0, 7) === p;
    const net = list => sum(list.filter(k => k.tanggal < awal), k => (k.tipe === 'masuk' ? 1 : -1) * k.nominal);
    const per = (tipe, ks) => ks.map(kat => ({ kategori: kat, total: sum(db.kas.filter(k => inP(k) && k.tipe === tipe && k.kategori === kat), k => k.nominal) })).filter(x => x.total > 0);
    const masuk = per('masuk', KATEGORI.masuk), keluar = per('keluar', KATEGORI.keluar);
    const tm = sum(masuk, x => x.total), tk = sum(keluar, x => x.total), awalSaldo = net(db.kas);
    const tunggakan = db.tagihan.filter(t => t.status === 'belum_bayar' && (t.periode === null || t.periode <= p));
    const bulan = db.tagihan.filter(t => t.periode === p);
    return { saldoAwal: awalSaldo, masuk, keluar, totalMasuk: tm, totalKeluar: tk, saldoAkhir: awalSaldo + tm - tk, tunggakan,
      persenLunas: bulan.length ? Math.round(bulan.filter(t => t.status === 'lunas').length / bulan.length * 100) : 0, jumlahTagihanBulan: bulan.length };
  }

  /* ---------- data contoh ---------- */
  const resetContoh = async () => { db = seed(); persist(); };
  const kosongkan = () => mutate(d => { Object.assign(d, { meta: { sample: false, kwitansi: 0 }, wali: [], siswa: [], tagihan: [], pembayaran: [], kas: [] }); });

  return { KATEGORI, init: ready, snapshot, simpanSiswa, simpanKelas, simpanBiaya, simpanPengaturan, imporSiswa,
    buatTagihanBulanan, buatTagihanSekali, kirimBukti, terima, tolak, catatTunai, catatKas, hapusKas, hitung, laporan,
    resetContoh, kosongkan, today, periodeNow, addMonths, periodeLabel };
})();
