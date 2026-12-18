/* app.js: login demo, rute berbasis hash, dan kerangka halaman */
const App = (() => {
  const { esc } = UI;
  const SKEY = 'paud_session';
  let session = null, token = 0;
  const root = () => document.getElementById('app');
  const initial = n => esc((n || '?')[0].toUpperCase());

  const ACTS = { ...Admin.acts, ...Parent.acts, 'nav.toggle': () => document.body.classList.toggle('nav-open'), logout: () => logout() };

  function parse() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?'), seg = path.split('/').filter(Boolean);
    return { area: seg[0], page: seg[1], id: seg[2], q: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  const go = h => { if (location.hash === h) refresh(); else location.hash = h; };
  const refresh = () => render();

  /* ---------- login ---------- */
  async function login() {
    const d = await Store.snapshot();
    const walis = d.wali.map(w => ({ w, anak: d.siswa.filter(s => s.waliId === w.id) })).filter(x => x.anak.length).slice(0, 80);
    document.title = 'Masuk | Keuangan PAUD';
    root().innerHTML = `<div class="login"><section class="login-card">
      <span class="logo lg">P</span><h1>Keuangan PAUD</h1><p class="muted">${esc(d.settings.namaSekolah)}</p>
      ${d.meta.sample ? '<p class="note">Mode demo dengan data contoh. Pilih peran untuk mencoba aplikasi.</p>' : ''}
      <h2>Pengurus sekolah</h2><div class="stack-s"><button class="btn btn-primary btn-block" data-login="bendahara">Masuk sebagai bendahara</button><button class="btn btn-ghost btn-block" data-login="admin">Masuk sebagai admin</button></div>
      <h2>Orang tua atau wali</h2>
      ${walis.length ? `<label class="field"><span>Pilih akun wali</span><select id="pilih-wali">${walis.map(x => `<option value="${x.w.id}">${esc(x.w.nama)} (anak: ${esc(x.anak.map(a => a.nama.split(' ')[0]).join(', '))})</option>`).join('')}</select></label><button class="btn btn-success btn-block" data-login="wali">Masuk sebagai orang tua</button>` : '<p class="muted small">Belum ada data wali. Tambahkan siswa lewat akun admin.</p>'}
      <p class="muted small">Versi berikutnya memakai login email dan kata sandi (Firebase Authentication).</p></section></div>`;
  }

  function doLogin(role) {
    if (role === 'wali') {
      const id = document.getElementById('pilih-wali').value;
      Store.snapshot().then(db => { const w = db.wali.find(x => x.id === id); start({ role: 'wali', nama: w.nama, waliId: w.id }); });
    } else start({ role, nama: role === 'admin' ? 'Admin sekolah' : 'Bendahara' });
  }
  function start(s) { session = s; sessionStorage.setItem(SKEY, JSON.stringify(s)); sessionStorage.removeItem('paud_anak'); location.hash = s.role === 'wali' ? '#/wali/beranda' : '#/admin/beranda'; if (location.hash.length) render(); }
  function logout() { session = null; sessionStorage.removeItem(SKEY); UI.closeModal(); location.hash = ''; render(); }

  /* ---------- kerangka ---------- */
  async function adminShell(page, v) {
    const d = await Store.snapshot(), n = d.pembayaran.filter(p => p.status === 'menunggu').length;
    root().innerHTML = `<div class="admin"><div class="scrim" data-act="nav.toggle"></div>
      <aside class="side"><div class="brand"><span class="logo">P</span><div><strong>${esc(d.settings.namaSekolah)}</strong><small>Keuangan PAUD</small></div></div>
        <nav aria-label="Menu utama">${Admin.menu.map(([k, l]) => `<a href="#/admin/${k}"${k === page ? ' class="on" aria-current="page"' : ''}>${l}${k === 'pembayaran' && n ? `<b class="badge">${n}</b>` : ''}</a>`).join('')}</nav></aside>
      <div class="main"><header class="top"><button class="btn btn-ghost btn-sm menu-btn" data-act="nav.toggle" aria-label="Buka menu">Menu</button><h1>${esc(v.title)}</h1><span class="grow"></span><span class="who-top"><span class="avatar">${initial(session.nama)}</span>${esc(session.nama)}</span><button class="btn btn-ghost btn-sm" data-act="logout">Keluar</button></header>
        ${d.meta.sample ? '<div class="sample-banner">Mode data contoh: semua nama dan angka di sini rekaan untuk uji coba. Atur di menu Pengaturan.</div>' : ''}
        <main id="view" class="page">${v.html}</main></div></div>`;
  }

  async function parentShell(page, v) {
    const d = await Store.snapshot();
    root().innerHTML = `<div class="phone">${v.hero ? '' : `<header class="p-top">${v.back ? `<a class="back" href="${v.back}">Kembali</a>` : ''}<h1>${esc(v.title)}</h1></header>`}
      ${d.meta.sample ? '<div class="sample-banner">Mode data contoh</div>' : ''}<main id="view" class="p-page${v.hero ? ' has-hero' : ''}">${v.html}</main>
      ${v.back ? '' : `<nav class="bnav" aria-label="Menu utama">${Parent.menu.map(([k, l]) => `<a href="#/wali/${k}"${k === page ? ' class="on" aria-current="page"' : ''}><i></i>${l}</a>`).join('')}</nav>`}</div>`;
  }

  /* ---------- rute ---------- */
  async function render() {
    const my = ++token, r = parse();
    document.body.classList.remove('nav-open');
    if (!session) return login();
    const area = session.role === 'wali' ? 'wali' : 'admin', mod = area === 'wali' ? Parent : Admin;
    const page = r.area === area && r.page && mod.views[r.page] ? r.page : 'beranda';
    if (r.area !== area || r.page !== page) { location.hash = `#/${area}/${page}`; return; }
    UI.closeModal();
    let v;
    try { v = await mod.views[page]({ id: r.id, q: r.q }); }
    catch (e) { console.error(e); v = { title: 'Terjadi kesalahan', html: UI.empty('Halaman tidak bisa dimuat', e.message || 'Coba muat ulang halaman.') }; }
    if (my !== token) return;
    await (area === 'admin' ? adminShell(page, v) : parentShell(page, v));
    if (my !== token) return;
    document.title = v.title + ' | Keuangan PAUD';
    if (v.mount) v.mount(document.getElementById('view'));
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', e => {
    const l = e.target.closest('[data-login]'); if (l) return doLogin(l.dataset.login);
    const a = e.target.closest('[data-act]'); if (!a || !ACTS[a.dataset.act]) return;
    e.preventDefault();
    const r = ACTS[a.dataset.act](a); if (r && r.catch) r.catch(x => UI.toast(x.message || 'Terjadi kesalahan.', 'bad'));
  });
  window.addEventListener('hashchange', render);

  Store.init();
  try { session = JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) { session = null; }
  render();

  return { get session() { return session; }, go, refresh, logout };
})();
