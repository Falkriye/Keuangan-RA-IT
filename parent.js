/* parent.js: halaman dan aksi untuk orang tua / wali (tampilan HP) */
const Parent = (() => {
  const { esc, rp, tgl, bulan, chip, toast } = UI;
  const menu = [['beranda', 'Beranda'], ['riwayat', 'Riwayat'], ['profil', 'Profil']];
  const tagNama = t => t.nama + (t.periode ? ' ' + bulan(t.periode) : '');
  const ORDER = { belum_bayar: 0, menunggu: 1, lunas: 2 };

  async function konteks() {
    const d = await Store.snapshot(), w = d.wali.find(x => x.id === App.session.waliId);
    const anak = w ? d.siswa.filter(s => s.waliId === w.id) : [];
    const pilih = anak.find(a => a.id === sessionStorage.getItem('paud_anak')) || anak[0];
    return { d, w, anak, pilih };
  }

  async function beranda() {
    const { d, w, anak, pilih } = await konteks();
    if (!w || !pilih) return { title: 'Beranda', html: UI.empty('Data anak belum ditemukan', 'Hubungi admin sekolah untuk menghubungkan akun ini dengan data siswa.') };
    const tg = d.tagihan.filter(t => t.siswaId === pilih.id).sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.periode || '').localeCompare(a.periode || ''));
    const belum = tg.filter(t => t.status === 'belum_bayar'), total = belum.reduce((s, t) => s + t.nominal, 0);
    const kw = t => (d.pembayaran.find(p => p.status === 'diterima' && p.tagihanIds.includes(t.id)) || {}).noKwitansi;
    const cards = tg.map(t => `<article class="bill">
        <div class="bill-top"><div><strong>${esc(tagNama(t))}</strong><small>${rp(t.nominal)}</small></div>${chip(t.status)}</div>
        ${t.status === 'belum_bayar' ? `${t.catatanTolak ? `<p class="note bad">Bukti sebelumnya ditolak: ${esc(t.catatanTolak)}</p>` : ''}<a class="btn btn-primary btn-block" href="#/wali/bayar/${t.id}">${t.catatanTolak ? 'Unggah ulang bukti' : 'Bayar sekarang'}</a>` : ''}
        ${t.status === 'menunggu' ? '<p class="muted small">Bukti sedang diperiksa bendahara.</p>' : ''}
        ${t.status === 'lunas' && kw(t) ? `<p class="muted small">No. kwitansi ${esc(kw(t))}</p>` : ''}</article>`).join('');
    return {
      title: 'Beranda', hero: true,
      html: `<div class="hero"><p class="hello">Halo, ${esc(w.nama)}</p><p class="hello-s">Pantau tagihan anak Anda</p>
          <div class="chips" role="tablist" aria-label="Pilih anak">${anak.map(a => `<button class="kid${a.id === pilih.id ? ' on' : ''}" role="tab" aria-selected="${a.id === pilih.id}" data-act="anak.pilih" data-id="${a.id}">${esc(a.nama.split(' ')[0])}</button>`).join('')}</div></div>
        <section class="summary"><small>${belum.length ? 'Belum dibayar' : 'Semua tagihan lunas'}</small><strong>${rp(total)}</strong><small>${belum.length ? belum.length + ' tagihan untuk ' + esc(pilih.nama) : 'Tidak ada tagihan yang harus dibayar'}</small></section>
        <h2 class="sec">Tagihan ${esc(pilih.nama.split(' ')[0])}</h2>${cards || UI.empty('Belum ada tagihan', 'Tagihan akan muncul di sini setelah dibuat sekolah.')}`
    };
  }

  async function bayar(params) {
    const { d, anak } = await konteks(), t = d.tagihan.find(x => x.id === params.id);
    if (!t || !anak.some(a => a.id === t.siswaId)) return { title: 'Bayar tagihan', back: '#/wali/beranda', html: UI.empty('Tagihan tidak ditemukan', 'Kembali ke beranda dan pilih tagihan yang ingin dibayar.') };
    if (t.status !== 'belum_bayar') return { title: 'Bayar tagihan', back: '#/wali/beranda', html: UI.empty(t.status === 'lunas' ? 'Tagihan ini sudah lunas' : 'Bukti sedang diperiksa', t.status === 'lunas' ? 'Tidak ada yang perlu dibayar.' : 'Bendahara akan memeriksa bukti Anda. Status akan berubah di beranda.') };
    const s = d.settings, siswa = d.siswa.find(x => x.id === t.siswaId);
    return {
      title: 'Bayar tagihan', back: '#/wali/beranda',
      html: `<section class="bill"><div class="bill-top"><div><strong>${esc(tagNama(t))}</strong><small>${esc(siswa.nama)}</small></div><b class="big">${rp(t.nominal)}</b></div>${t.catatanTolak ? `<p class="note bad">Bukti sebelumnya ditolak: ${esc(t.catatanTolak)}</p>` : ''}</section>
        <h2 class="sec">1. Transfer ke rekening sekolah</h2>
        <section class="rek"><small>${esc(s.bank)}</small><strong>${esc(s.noRek)}</strong><small>a.n. ${esc(s.atasNama)}</small><button class="btn btn-sm btn-primary" data-act="salin" data-v="${esc(s.noRek)}">Salin nomor</button></section>
        <p class="muted small">Transfer sebesar <b>${rp(t.nominal)}</b> agar bukti sesuai tagihan.</p>
        <h2 class="sec">2. Unggah bukti pembayaran</h2>
        <form id="form-bayar" novalidate>
          <label class="drop"><input type="file" accept="image/*" id="foto" data-preview="#prev" required><span>Ketuk untuk memilih foto bukti transfer</span></label><div id="prev" class="preview" hidden></div>
          ${UI.field('Tanggal bayar', 'tanggal', Store.today(), `type="date" max="${Store.today()}" required`)}
          <p class="form-error" role="alert" hidden></p><button class="btn btn-success btn-block" type="submit">Kirim bukti bayar</button></form>`,
      mount: root => {
        const foto = UI.bindPhoto(root, root.querySelector('#foto')), f = root.querySelector('#form-bayar'), err = root.querySelector('.form-error');
        f.addEventListener('submit', async e => {
          e.preventDefault(); err.hidden = true; const btn = f.querySelector('[type=submit]'); btn.disabled = true;
          try { await Store.kirimBukti({ tagihanId: t.id, tanggal: f.tanggal.value, bukti: foto.data }); toast('Bukti terkirim. Bendahara akan memeriksanya.'); App.go('#/wali/beranda'); }
          catch (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; }
        });
      }
    };
  }

  async function riwayat() {
    const { d, anak } = await konteks(), ids = new Set(anak.map(a => a.id)), tg = Object.fromEntries(d.tagihan.map(t => [t.id, t]));
    const list = d.pembayaran.filter(p => ids.has(p.siswaId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const items = list.map(p => {
      const s = d.siswa.find(x => x.id === p.siswaId), t0 = tg[p.tagihanIds[0]], ulang = p.status === 'ditolak' && p.tagihanIds.length === 1 && t0.status === 'belum_bayar';
      return `<article class="bill"><div class="bill-top"><div><strong>${esc(p.tagihanIds.map(i => tagNama(tg[i])).join(', '))}</strong><small>${esc(s.nama.split(' ')[0])} | ${tgl(p.tanggal)} | ${rp(p.nominal)}</small></div>${chip(p.status)}</div>
        ${p.status === 'menunggu' ? '<p class="muted small">Bukti sedang diperiksa bendahara.</p>' : ''}${p.status === 'diterima' ? `<p class="muted small">No. kwitansi ${esc(p.noKwitansi)}${p.metode === 'tunai' ? ' (dibayar tunai)' : ''}</p>` : ''}
        ${p.status === 'ditolak' ? `<p class="note bad">Alasan: ${esc(p.alasan)}</p>${ulang ? `<a class="btn btn-primary btn-block" href="#/wali/bayar/${t0.id}">Unggah ulang bukti</a>` : ''}` : ''}</article>`;
    }).join('');
    return { title: 'Riwayat pembayaran', html: items || UI.empty('Belum ada riwayat', 'Pembayaran yang Anda kirim akan tercatat di sini.') };
  }

  async function profil() {
    const { d, w, anak } = await konteks();
    return {
      title: 'Profil',
      html: `<section class="bill"><strong>${esc(w ? w.nama : '-')}</strong><small>${esc(w && w.hp ? w.hp : 'Nomor HP belum diisi')}</small></section>
        <h2 class="sec">Anak</h2>${anak.map(a => { const k = d.kelas.find(x => x.id === a.kelasId); return `<article class="bill"><div class="bill-top"><div><strong>${esc(a.nama)}</strong><small>${esc(k ? k.nama : '')}</small></div></div></article>`; }).join('') || UI.empty('Belum ada data anak', 'Hubungi admin sekolah.')}
        <button class="btn btn-danger-o btn-block" data-act="logout">Keluar</button>`
    };
  }

  const acts = {
    'anak.pilih': el => { sessionStorage.setItem('paud_anak', el.dataset.id); App.refresh(); },
    'salin': async el => { try { await navigator.clipboard.writeText(el.dataset.v); toast('Nomor rekening disalin.'); } catch (e) { toast('Tidak bisa menyalin. Salin nomor secara manual.', 'bad'); } }
  };
  return { menu, views: { beranda, bayar, riwayat, profil }, acts };
})();
