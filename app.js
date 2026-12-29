'use strict';
/* LONTARA V2 (nama kerja lama: Wassele). Isi: alat bantu, simpan otomatis, lalu satu fungsi per menu. */
const K = window.KONFIG;
let D = null;              // data semester yang sedang dibuka
let IX = {};               // indeks cepat
let token = baca('wsl_token');
let semesterPilih = null;

/* ---------- alat bantu ---------- */
function baca(k){ try { return localStorage.getItem(k); } catch (e){ return null; } }
function tulis(k, v){ try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e){} }
function h(tag, p){
  const el = document.createElement(tag);
  Object.keys(p || {}).forEach(k => {
    const v = p[k];
    if (v == null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = true;
    else el.setAttribute(k, v === true ? '' : v);
  });
  for (let i = 2; i < arguments.length; i++) tambah(el, arguments[i]);
  return el;
}
function tambah(el, x){
  if (x == null || x === false) return;
  if (Array.isArray(x)) x.forEach(y => tambah(el, y));
  else el.append(x instanceof Node ? x : String(x));
}
const $ = s => document.querySelector(s);
const kosongkan = el => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
const rapi = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
let tKabar;
function kabar(teks, galat){
  const el = $('#kabar'); el.textContent = teks; el.className = 'muncul' + (galat ? ' galat' : '');
  clearTimeout(tKabar); tKabar = setTimeout(() => { el.className = ''; }, galat ? 8000 : 3500);
}
async function rpc(nama, arg){
  let r, t;
  try {
    r = await fetch(K.SUPABASE_URL + '/rest/v1/rpc/' + nama, {
      method: 'POST', headers: { apikey: K.SUPABASE_KUNCI, 'Content-Type': 'application/json' }, body: JSON.stringify(arg || {})
    });
    t = await r.text();
  } catch (e){ const g = new Error('Internet terputus. Coba lagi setelah tersambung.'); g.putus = true; throw g; }
  let j = null; try { j = t ? JSON.parse(t) : null; } catch (e){}
  if (!r.ok){
    const pesan = (j && j.message) || ('Server menjawab ' + r.status);
    if (pesan === 'SESI_HABIS'){ token = null; tulis('wsl_token', null); layarMasuk('Waktu masuk sudah habis. Silakan masuk lagi. Isian yang belum tersimpan tetap aman di perangkat ini.'); }
    if (j && j.code === 'PGRST202') throw new Error('Database belum dipasang. Jalankan 1_pasang_database.sql di Supabase.');
    const g = new Error(pesan); g.putus = r.status >= 500; throw g;
  }
  return j;
}
const panggil = (nama, arg) => rpc(nama, Object.assign({ p_token: token }, arg));
async function sibuk(tombol, fn){
  if (tombol) tombol.disabled = true;
  try { return await fn(); }
  catch (e){ if (e.message !== 'SESI_HABIS') kabar(e.message, true); console.warn(e); }
  finally { if (tombol) tombol.disabled = false; }
}
function dialog(judul, isi, tombol, lebar){
  return new Promise(k => {
    const d = h('dialog', { class: lebar ? 'lebar' : null },
      h('h2', {}, judul), h('div', { class: 'isi' }, isi),
      h('div', { class: 'kaki' }, tombol.map(t => h('button', { type: 'button', class: t.utama ? 'utama' : (t.bahaya ? 'bahaya' : null), onclick: () => { const v = t.nilai ? t.nilai() : true; if (v === undefined) return; hasil = v; d.close(); } }, t.teks))));
    let hasil = null;
    d.addEventListener('close', () => { d.remove(); k(hasil); });
    document.body.append(d); d.showModal();
  });
}
const tanya = (judul, isi, ya, bahaya) => dialog(judul, typeof isi === 'string' ? h('p', {}, isi) : isi, [{ teks: 'Batal', nilai: () => false }, { teks: ya, utama: !bahaya, bahaya }]);

const SMT = s => ({ smt: +String(s).slice(4), ta: String(s).slice(0, 4) + '/' + (+String(s).slice(0, 4) + 1), nama: String(s).slice(4) === '1' ? 'Ganjil' : 'Genap' });
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function tglPanjang(s){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? (+m[3]) + ' ' + BULAN[m[2] - 1] + ' ' + m[1] : ''; }
function namaKelas(r){ return /^kelas/i.test(r.nama) ? r.nama : 'Kelas ' + r.nama; }

/* ---------- indeks ---------- */
function susunIndeks(){
  D.nilai.forEach(n => { if (bukanDeskripsi(n.teks)) n.teks = null; });
  const by = (a, f) => { const m = {}; a.forEach(x => { m[f(x)] = x; }); return m; };
  IX = { siswa: by(D.siswa, x => x.pd_id), rombel: by(D.rombel, x => x.rombel_id), mapel: by(D.mapel, x => x.kunci), guru: by(D.guru, x => x.ptk_id),
    pemb: by(D.pembelajaran, x => x.pemb_id), tp: by(D.tp, x => x.id), nilai: by(D.nilai, x => x.pemb_id + '|' + x.pd_id),
    walas: by(D.walas, x => x.rombel_id + '|' + x.pd_id), ekskul: by(D.ekskul, x => x.rombel_id + '|' + x.pd_id), isi: {}, ang: {} }; IX.koku = IX.walas;
  D.anggota.forEach(a => { IX.ang[a.rombel_id + '|' + a.pd_id] = a.anggota_id; const s = IX.siswa[a.pd_id]; if (s) (IX.isi[a.rombel_id] = IX.isi[a.rombel_id] || []).push(Object.assign({ anggota_id: a.anggota_id }, s)); });
  Object.keys(IX.isi).forEach(k => IX.isi[k].sort((a, b) => a.nama.localeCompare(b.nama)));
}
const operator = () => D.akun.peran === 'operator';
const kelas = () => D.rombel.filter(r => r.jenis === '1');
const kelasWali = () => kelas().filter(r => operator() || r.ptk_id === D.akun.ptk_id);
const siswaDi = id => IX.isi[id] || [];
const infoMapel = p => IX.mapel[p.mapel_kunci] || { nama_rapor: p.nama, urut: 99, tampil: true };
/* Kelompok mapel mengikuti rapor resmi: Wajib dan Pilihan. */
const kelompokMapel = m => ((D.sekolah.kelompok || {})[m.kunci]) || (/koding|artifisial/i.test(m.nama_rapor || m.nama) ? 'Pilihan' : 'Wajib');
const ISIAN = ['kepsek', 'kepsek_nip', 'kota', 'nama_cetak', 'kelompok', 'website', 'email', 'mapel_rapi'];
async function simpanIsian(ubah, tgl, kunci){
  const x = {}; ISIAN.forEach(k => { if (D.sekolah[k] != null) x[k] = D.sekolah[k]; }); Object.assign(x, ubah);
  const t = tgl === undefined ? D.semester.tanggal_rapor : tgl;
  await panggil('rpr_atur_simpan', { p_semester: D.semester.semester_id, p_isian: x, p_tanggal: t || null, p_terkunci: kunci === undefined ? null : kunci });
  Object.assign(D.sekolah, x);
}
/* Menyamakan nama, urutan, dan tampil-tidaknya mapel dengan rapor resmi. Hanya sekali untuk tiap mapel;
   setelah itu perubahan operator di Pengaturan tidak ditimpa. */
async function rapikanMapel(){
  const sudah = D.sekolah.mapel_rapi || [], baru = D.mapel.filter(m => sudah.indexOf(m.kunci) < 0); if (!baru.length || !D.semester) return;
  baru.forEach(m => { const u = URUT.find(x => x[0].test(m.nama_rapor)); m.urut = u ? u[1] : 40; m.nama_rapor = m.nama_rapor.replace(/\s*\(umum\)$/i, ''); if (/berbasis projek/i.test(m.nama_rapor)) m.tampil = false; });
  await panggil('rpr_mapel_simpan', { p_rows: baru }); await simpanIsian({ mapel_rapi: D.mapel.map(m => m.kunci) });
}
/* Mapel pilihan (misalnya Koding) di Dapodik punya kelas sendiri, terpisah dari kelas reguler. */
const kelasPilihan = r => !!r && r.jenis !== '1' && r.jenis !== '51';
const ikut = (p, pd) => !!IX.ang[p.rombel_id + '|' + pd];
const pembDi = id => { const a = siswaDi(id); return D.pembelajaran.filter(p => infoMapel(p).tampil && (p.rombel_id === id || (kelasPilihan(IX.rombel[p.rombel_id]) && a.some(s => ikut(p, s.pd_id))))).sort((x, y) => infoMapel(x).urut - infoMapel(y).urut || x.nama.localeCompare(y.nama)); };
const pembSaya = () => D.pembelajaran.filter(p => (operator() || p.ptk_id === D.akun.ptk_id) && infoMapel(p).tampil && IX.rombel[p.rombel_id])
  .sort((a, b) => IX.rombel[a.rombel_id].tingkat - IX.rombel[b.rombel_id].tingkat || IX.rombel[a.rombel_id].nama.localeCompare(IX.rombel[b.rombel_id].nama) || infoMapel(a).urut - infoMapel(b).urut);
const tpUntuk = p => { const r = IX.rombel[p.rombel_id]; return D.tp.filter(t => t.mapel_kunci === p.mapel_kunci && t.tingkat === r.tingkat); };
const namaGuru = id => ((D.sekolah.nama_cetak || {})[id]) || (IX.guru[id] || {}).nama || '';
function rekam(jenis, induk, pd){
  if (jenis === 'koku') return rekam('walas', induk, pd);   // baris yang sama, tetapi disimpan lewat jalur koordinator
  const k = induk + '|' + pd;
  if (!IX[jenis][k]){
    IX[jenis][k] = jenis === 'nilai' ? { pemb_id: induk, pd_id: pd, nilai: null, tp_t: [], tp_r: [], teks: null, oleh: '' }
      : jenis === 'walas' ? { rombel_id: induk, pd_id: pd, sakit: 0, izin: 0, alpa: 0, catatan: '', keputusan: '', koku: {} }
      : { rombel_id: induk, pd_id: pd, predikat: '', ket: '' };
    D[jenis].push(IX[jenis][k]);
  }
  return IX[jenis][k];
}

/* ---------- deskripsi capaian ----------
   Deskripsi hanya untuk rapor cetak. e-Rapor resmi mengirim angka saja ke Dapodik dan mengisi
   kolom deskripsinya dengan tulisan TANDA di bawah ini; aplikasi ini mengikuti cara yang sama. */
const BATAS = 600;
const TANDA = 'Pada Aplikasi e-Rapor';
const bukanDeskripsi = t => /^pada aplikasi e-?rapor\.?$/i.test(rapi(t));
function potongTP(t){
  t = rapi(t).replace(/[.;,\s]+$/, '').replace(/^(peserta didik|siswa|murid)\s+(mampu|dapat|bisa)\s+/i, '');
  return /^[A-Z][^A-Z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
const gabung = a => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' dan ') : a.slice(0, -1).join(', ') + ', dan ' + a[a.length - 1];
function susunKalimat(t, r){
  return [t.length ? 'Mencapai Kompetensi dengan sangat baik dalam hal ' + gabung(t) + '.' : '', r.length ? 'Perlu peningkatan dalam hal ' + gabung(r) + '.' : ''].filter(Boolean).join(' ');
}
function deskripsi(n){
  if (!n) return '';
  if (n.teks) return rapi(n.teks);
  const ambil = ids => D.tp.filter(t => (ids || []).indexOf(t.id) >= 0).map(t => potongTP(t.teks));
  const t = ambil(n.tp_t), r = ambil(n.tp_r), pt = t.slice(0, 1), pr = r.slice(0, 1);
  t.slice(1).forEach(x => { if (susunKalimat(pt.concat(x), pr).length <= BATAS) pt.push(x); });
  r.slice(1).forEach(x => { if (susunKalimat(pt, pr.concat(x)).length <= BATAS) pr.push(x); });
  return susunKalimat(pt, pr);
}
const adaNilai = n => !!n && n.nilai != null;
const lengkap = n => adaNilai(n) && !!deskripsi(n) && deskripsi(n).length <= BATAS;

/* ---------- simpan otomatis ----------
   Setiap perubahan dicatat di perangkat dulu, baru dikirim. Kalau internet putus,
   isian tetap ada dan dikirim ulang sendiri. */
const S = { kotor: {}, versi: 0, jalan: false, t: null, ditolak: '', putus: false };
const kunciDraf = () => 'wsl_draf_' + D.akun.id + '_' + D.semester.semester_id;
function simpanDraf(){
  const o = {}; Object.keys(S.kotor).forEach(k => { const a = k.split('|'); o[k] = IX[a[0]][a[1] + '|' + a[2]]; });
  tulis(kunciDraf(), Object.keys(o).length ? JSON.stringify(o) : null);
}
function ubah(jenis, induk, pd){
  S.kotor[jenis + '|' + induk + '|' + pd] = ++S.versi; S.ditolak = '';
  simpanDraf(); tandaSimpan(); clearTimeout(S.t); S.t = setTimeout(kirimSimpanan, 700);
}
const FN = { nilai: ['rpr_simpan_nilai', 'p_pemb'], walas: ['rpr_simpan_walas', 'p_rombel'], koku: ['rpr_simpan_koku_siswa', 'p_rombel'], ekskul: ['rpr_simpan_ekskul', 'p_rombel'] };
async function kirimSimpanan(){
  if (S.jalan || !D || !token) return;
  const semua = Object.keys(S.kotor); if (!semua.length) return tandaSimpan();
  S.jalan = true; tandaSimpan();
  const grup = {}; semua.forEach(k => { const a = k.split('|'); (grup[a[0] + '|' + a[1]] = grup[a[0] + '|' + a[1]] || []).push(k); });
  let putus = false; S.ditolak = '';
  for (const g of Object.keys(grup)){
    const a = g.split('|'), f = FN[a[0]], cap = grup[g].map(k => [k, S.kotor[k]]);
    try {
      const arg = { p_rows: cap.map(c => { const b = c[0].split('|'); return IX[b[0]][b[1] + '|' + b[2]]; }) }; arg[f[1]] = a[1];
      await panggil(f[0], arg);
      cap.forEach(c => { if (S.kotor[c[0]] === c[1]) delete S.kotor[c[0]]; });
    } catch (e){ if (e.putus) putus = true; else { S.ditolak = e.message; if (e.message !== 'SESI_HABIS') kabar('Belum tersimpan: ' + e.message, true); } }
  }
  S.jalan = false; S.putus = putus; simpanDraf(); tandaSimpan();
  if (Object.keys(S.kotor).length && !S.ditolak){ clearTimeout(S.t); S.t = setTimeout(kirimSimpanan, putus ? 5000 : 300); }
}
function tandaSimpan(){
  const el = $('#simpan'); if (!el) return;
  const n = Object.keys(S.kotor).length;
  el.className = S.ditolak ? 'simpan tolak' : n ? 'simpan tunggu' : 'simpan';
  el.textContent = S.ditolak ? n + ' isian ditolak server' : S.jalan ? 'Menyimpan…' : n ? S.putus ? n + ' isian menunggu internet' : 'Menyimpan…' : 'Semua tersimpan';
}
window.addEventListener('online', () => kirimSimpanan());
window.addEventListener('beforeunload', e => { if (Object.keys(S.kotor).length || document.querySelector('.tabel-tp [data-kotor], .tabel-tp .salah')){ e.preventDefault(); e.returnValue = ''; } });
function pasangDraf(){
  S.kotor = {}; let o = null; try { o = JSON.parse(baca(kunciDraf()) || 'null'); } catch (e){}
  if (!o) return;
  Object.keys(o).forEach(k => {
    const a = k.split('|'); if (!o[k] || !FN[a[0]]) return;
    if (a[0] === 'nilai' && !IX.pemb[a[1]]) return;
    Object.assign(rekam(a[0], a[1], a[2]), o[k]); S.kotor[k] = ++S.versi;
  });
  if (Object.keys(S.kotor).length){ kabar(Object.keys(S.kotor).length + ' isian yang belum terkirim dipulihkan.'); setTimeout(kirimSimpanan, 300); }
}

/* ---------- masuk ---------- */
function logo(kelasCss){
  const w = h('span', { class: kelasCss }), i = h('img', { src: K.LOGO, alt: 'Logo sekolah' });
  i.onerror = () => i.remove(); w.append(i); return w;
}
function kolom(label, input, ket){ return h('label', { class: 'kolom' }, h('span', {}, label), input, ket ? h('small', {}, ket) : null); }
/* Kotak sandi dengan tombol Lihat. Selalu kembali tertutup saat formulir dikirim. */
function kotakSandi(s){
  const b = h('button', { type: 'button', class: 'lihat', 'aria-pressed': 'false', 'aria-label': 'Lihat kata sandi', onclick: () => atur(s.type === 'password') }, 'Lihat');
  const atur = buka => { s.type = buka ? 'text' : 'password'; b.textContent = buka ? 'Sembunyikan' : 'Lihat'; b.setAttribute('aria-pressed', buka ? 'true' : 'false'); b.setAttribute('aria-label', buka ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'); };
  s.setAttribute('autocapitalize', 'none'); s.setAttribute('spellcheck', 'false'); s.tutup = () => atur(false); return h('span', { class: 'kotak-sandi' }, s, b);
}
async function layarMasuk(pesan){
  D = null; document.title = K.NAMA + ' — ' + K.KEPANJANGAN;
  const app = kosongkan($('#app')); document.body.classList.remove('dalam');
  const kotak = h('main', { class: 'buku' }); app.append(kotak);
  const sampul = nama => h('header', { class: 'sampul' }, logo('logo'), h('p', { class: 'jenis' }, 'Rapor peserta didik'), h('h1', {}, K.NAMA), h('p', { class: 'panjang' }, K.KEPANJANGAN), h('p', { class: 'sek' }, nama || 'UPT SMP Negeri Satap 5 Rumbia'));
  let st; const isi = h('section', { class: 'dalamnya' }, h('p', {}, 'Menghubungi server…'));
  tambah(kotak, [sampul(''), isi]);
  try { st = await rpc('rpr_status'); }
  catch (e){ tambah(kosongkan(isi), [h('p', { class: 'catatan merah' }, e.message), h('button', { class: 'utama', onclick: () => layarMasuk() }, 'Coba lagi')]); return; }
  kosongkan(isi);
  const u = h('input', { autocomplete: 'username', autocapitalize: 'none', required: true }), s = h('input', { type: 'password', autocomplete: st.siap ? 'current-password' : 'new-password', required: true });
  const btn = h('button', { class: 'utama penuh' }, st.siap ? 'Masuk' : 'Buat akun operator');
  if (st.siap){
    isi.append(h('form', { onsubmit: e => { e.preventDefault(); s.tutup(); sibuk(btn, async () => {
      const r = await rpc('rpr_masuk', { p_username: u.value, p_sandi: s.value });
      if (!r.ok) throw new Error(r.pesan);
      token = r.token; tulis('wsl_token', token); await muat();
    }); } }, h('h2', {}, 'Masuk'), pesan ? h('p', { class: 'catatan' }, pesan) : null, kolom('Nama pengguna', u), kolom('Kata sandi', kotakSandi(s)), btn,
      h('p', { class: 'kecil' }, 'Lupa kata sandi? Minta operator menggantinya.')));
  } else {
    const kode = h('input', { required: true, autocapitalize: 'characters' }), nama = h('input', { required: true, autocomplete: 'name' });
    isi.append(h('form', { onsubmit: e => { e.preventDefault(); s.tutup(); sibuk(btn, async () => {
      const r = await rpc('rpr_pasang', { p_kode: kode.value, p_username: u.value, p_nama: nama.value, p_sandi: s.value });
      token = r.token; tulis('wsl_token', token); await muat();
    }); } }, h('h2', {}, 'Pemasangan pertama'), kolom('Kode pemasangan', kode, 'Muncul di Supabase setelah SQL dijalankan'), kolom('Nama Anda', nama),
      kolom('Nama pengguna', u, 'Huruf kecil dan angka, tanpa spasi'), kolom('Kata sandi', kotakSandi(s), 'Minimal 8 karakter'), btn));
  }
}
async function muat(){
  D = await panggil('rpr_muat', { p_semester: semesterPilih });
  ['rombel','anggota','pembelajaran','siswa','tp','nilai','walas','ekskul','guru','mapel'].forEach(k => { D[k] = D[k] || []; });
  D.sekolah = D.sekolah || {}; susunIndeks(); if (D.semester) pasangDraf(); if (operator()) await rapikanMapel().catch(e => console.warn(e)); rangka(); gambar();
}

/* ---------- rangka ---------- */
const IKON = {
  beranda: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/><path d="M6.5 9h2M15.500 9h2M6.500 12h2M15.500 12h2"/>',
  nilai: '<path d="M4 4h16v16H4zM4 9h16M4 14.500h16M14 4v16"/>',
  kosong: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/><path d="M15 16h2" stroke-width="3"/>',
  tp: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  wali: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3.500 3.500 0 010 6.500M18 14.500c2 .8 3 2.500 3 5.500"/>',
  gembok: '<path d="M5 11h14v9H5zM8 11V8a4 4 0 018 0v3"/><path d="M12 14.500v2" stroke-width="2.400"/>',
  pratinjau: '<path d="M5 3h9l5 5v13H5zM14 3v5h5"/><path d="M8.500 12.500h7M8.500 16h5"/>',
  leger: '<path d="M4 4h16v16H4zM9 4v16M4 9h16M14 9v11"/>',
  cetak: '<path d="M7 9V4h10v5M7 17H4v-8h16v8h-3M7 14h10v6H7z"/>',
  dapodik: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  erapor: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/><path d="M12 10v7M9 14l3 3 3-3"/>',
  progres: '<path d="M4 20h16M7 16v-4M12 16V7M17 16v-7" stroke-width="2.400"/>',
  koku: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  ekskul: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M3.500 12h17M6 6c3 3.500 3 8.500 0 12M18 6c-3 3.500-3 8.500 0 12"/>',
  kirim: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
  atur: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
};
const ikon = n => { const s = h('span', { class: 'ikon', 'aria-hidden': 'true' }); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round">' + IKON[n] + '</svg>'; return s; };
/* Urutan menu mengikuti tahap kerja. Kelompok yang kosong untuk suatu peran tidak ditampilkan. */
const eksSaya = () => D.rombel.filter(r => r.jenis === '51' && (operator() || r.ptk_id === D.akun.ptk_id || kelasWali().length));
const korKoku = r => r.koordinator || '';   // dari Dapodik (pengampu Pembelajaran Berbasis Projek), kecuali diganti operator
const isiKoku = r => operator() || (korKoku(r) || r.ptk_id) === D.akun.ptk_id;
const kelasKoku = () => kelas().filter(r => isiKoku(r) || r.ptk_id === D.akun.ptk_id);
const MENU = [
  ['beranda', 'Beranda', () => true, ''],
  ['dapodik', 'Tarik data Dapodik', () => operator(), 'Persiapan'], ['atur', 'Pengaturan', () => operator(), 'Persiapan'],
  ['tp', 'Tujuan belajar', () => pembSaya().length, 'Pengisian'], ['nilai', 'Nilai', () => pembSaya().length, 'Pengisian'],
  ['koku', 'Kokurikuler', () => kelasKoku().length, 'Pengisian'], ['ekskul', 'Ekstrakurikuler', () => eksSaya().length, 'Pengisian'], ['wali', 'Kehadiran dan catatan', () => kelasWali().length, 'Pengisian'],
  ['progres', 'Progres pengisian', () => pembSaya().length || kelasKoku().length, 'Pemeriksaan'], ['kosong', 'Nilai kosong', () => pembSaya().length, 'Pemeriksaan'], ['pratinjau', 'Pratinjau deskripsi', () => pembSaya().length || kelasWali().length, 'Pemeriksaan'], ['leger', 'Leger', () => kelasWali().length, 'Pemeriksaan'],
  ['kirim', 'Kirim ke Dapodik', () => operator(), 'Penyelesaian'], ['erapor', 'Ke e-Rapor', () => operator(), 'Penyelesaian'], ['cetak', 'Cetak rapor', () => kelasWali().length, 'Penyelesaian']
];
function isiMenu(){
  const out = []; let babak = '', n = 0;
  MENU.filter(m => m[2]()).forEach(m => { if (m[3] && m[3] !== babak){ babak = m[3]; out.push(h('p', { class: 'babak' }, ++n + '. ' + babak)); } out.push(h('a', { href: '#' + m[0], 'data-m': m[0], 'data-b': m[3] }, ikon(m[0]), h('span', {}, m[1]))); });
  return out;
}
function rangka(){
  document.body.classList.add('dalam');
  const app = kosongkan($('#app')), s = D.semester ? SMT(D.semester.semester_id) : null;
  const pilih = h('select', { 'aria-label': 'Semester', onchange: async e => { if (Object.keys(S.kotor).length){ kabar('Tunggu sampai semua isian tersimpan dulu.', true); e.target.value = D.semester.semester_id; return; } semesterPilih = e.target.value; await sibuk(null, muat); } },
    D.daftar_semester.map(x => h('option', { value: x, selected: D.semester && x === D.semester.semester_id }, SMT(x).nama + ' ' + SMT(x).ta)));
  tambah(app, [
    h('header', { class: 'atas' }, logo('logo'), h('div', { class: 'nama' }, h('b', {}, K.NAMA), h('span', {}, D.sekolah.nama || 'e-Rapor')),
      s ? pilih : null, D.semester && D.semester.terkunci ? h('span', { class: 'cap' }, ikon('gembok'), 'Terkunci') : null, h('span', { id: 'simpan', class: 'simpan' }, 'Semua tersimpan'),
      h('button', { class: 'orang', title: 'Akun saya', onclick: menuAkun }, D.akun.nama), h('button', { class: 'keluar', onclick: () => keluarAkun() }, 'Keluar')),
    h('nav', { class: 'tab', 'aria-label': 'Menu' }, isiMenu()),
    h('main', { class: 'lembar', id: 'lembar', tabindex: '-1' })
  ]);
  tandaSimpan();
}
async function keluarAkun(){
  if (Object.keys(S.kotor).length) await kirimSimpanan();
  const sisa = Object.keys(S.kotor).length;
  if (!await tanya(sisa ? 'Masih ada isian yang belum terkirim' : 'Keluar dari ' + K.NAMA + '?', sisa ? 'Isian itu tetap disimpan di perangkat ini dan terkirim setelah Anda masuk lagi di perangkat yang sama.' : 'Semua isian sudah tersimpan. Untuk masuk lagi, pakai nama pengguna dan kata sandi Anda.', sisa ? 'Tetap keluar' : 'Keluar')) return;
  rpc('rpr_keluar', { p_token: token }).catch(() => {}); token = null; tulis('wsl_token', null); semesterPilih = null; layarMasuk();
}
async function menuAkun(){
  const p = await dialog('Akun saya', [h('p', {}, h('b', {}, D.akun.nama)), h('p', {}, operator() ? 'Operator' : 'Guru', ', nama pengguna ', h('b', {}, D.akun.username))], [{ teks: 'Tutup' }, { teks: 'Ganti nama pengguna atau sandi', utama: true, nilai: () => 'sandi' }]);
  if (p === 'sandi'){
    const u = h('input', { autocomplete: 'username', autocapitalize: 'none', value: D.akun.username }), a = h('input', { type: 'password', autocomplete: 'current-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' }), c = h('input', { type: 'password', autocomplete: 'new-password' }), galat = h('p', { class: 'merah', role: 'alert' });
    const lihat = h('input', { type: 'checkbox', onchange: () => { [a, b, c].forEach(x => { x.type = lihat.checked ? 'text' : 'password'; }); } });
    const cek = () => { const t = !a.value ? 'Isi dulu kata sandi yang sekarang.' : b.value && b.value.length < 8 ? 'Kata sandi baru minimal 8 karakter.' : b.value !== c.value ? 'Ulangan kata sandi baru belum sama.' : !b.value && u.value.trim().toLowerCase() === D.akun.username ? 'Belum ada yang diubah.' : ''; galat.textContent = t; return t ? undefined : true; };
    if (await dialog('Ganti nama pengguna atau sandi', [kolom('Nama pengguna', u, 'Huruf, angka, titik, atau garis, tanpa spasi'), kolom('Kata sandi sekarang', a), kolom('Kata sandi baru', b, 'Bebas, minimal 8 karakter. Kosongkan kalau tidak diganti'), kolom('Ulangi kata sandi baru', c), h('label', { class: 'baris-cek' }, lihat, ' Tampilkan kata sandi'), galat], [{ teks: 'Batal', nilai: () => false }, { teks: 'Simpan', utama: true, nilai: cek }]))
      await sibuk(null, async () => { const r = await panggil('rpr_akun_saya', { p_lama: a.value, p_username: u.value, p_baru: b.value || null }); D.akun.username = r.username; kabar('Tersimpan. Nama pengguna Anda: ' + r.username + (b.value ? ', dengan kata sandi yang baru.' : '.')); });
  }
}
function gambar(){
  if (!D) return;
  const a = (location.hash.slice(1) || 'beranda').split('/'); if (a[0] === 'wali' && (a[2] === 'koku' || a[2] === 'ekskul')) a[0] = a[2];   // alamat lama
  const m = MENU.find(x => x[0] === a[0] && x[2]()) ? a[0] : 'beranda';
  document.querySelectorAll('.tab a').forEach(x => { if (x.dataset.m === m) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  const tab = $('.tab'), kini = tab && tab.querySelector('[aria-current]'); if (kini && tab.scrollWidth > tab.clientWidth) tab.scrollLeft = kini.offsetLeft - (tab.clientWidth - kini.offsetWidth) / 2;
  if (kini && tab.scrollHeight > tab.clientHeight){ const y = kini.offsetTop; if (y < tab.scrollTop || y + kini.offsetHeight > tab.scrollTop + tab.clientHeight) tab.scrollTop = y - tab.clientHeight / 2; }
  const el = kosongkan($('#lembar'));
  if (!D.semester && m !== 'dapodik' && m !== 'atur'){
    tambah(el, [h('h1', {}, 'Belum ada data'), operator() ? h('p', {}, 'Tarik dulu data siswa, guru, dan pembelajaran dari Dapodik.') : h('p', {}, 'Operator belum menarik data dari Dapodik.'), operator() ? h('a', { class: 'tombol utama', href: '#dapodik' }, 'Buka menu Dapodik') : null]); return;
  }
  LAYAR[m](el, a.slice(1).map(decodeURIComponent)); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', gambar);
const buka = (...a) => { location.hash = a.map(encodeURIComponent).join('/'); };
const pilihan = (opsi, nilai, fn, label) => h('select', { 'aria-label': label, onchange: e => fn(e.target.value) }, opsi.map(o => h('option', { value: o[0], selected: o[0] === nilai }, o[1])));
/* Kunci semester berlaku untuk semua akun. Server ikut menolak, jadi tidak bisa diakali dari layar. */
const terkunci = () => !!D.semester.terkunci;
const tandaKunci = apa => !terkunci() ? null : h('div', { class: 'catatan gembok', role: 'note' }, ikon('gembok'), h('p', {}, h('b', {}, (apa || 'Nilai dan TP') + ' semester ini terkunci'), operator() ? 'Tidak ada yang bisa mengubahnya sampai kuncinya dibuka.' : 'Isinya hanya bisa dilihat. Kalau ada yang perlu diperbaiki, hubungi admin untuk membukanya.'), operator() ? h('button', { type: 'button', onclick: e => sibuk(e.currentTarget, () => aturKunci(false)) }, 'Buka kunci') : null);
async function aturKunci(mau){
  if (Object.keys(S.kotor).length) await kirimSimpanan();
  if (mau && Object.keys(S.kotor).length) throw new Error('Masih ada isian yang belum tersimpan. Tunggu sampai tulisan di atas menjadi Semua tersimpan, lalu kunci lagi.');
  if (mau){
    D = await panggil('rpr_muat', { p_semester: D.semester.semester_id }); D.sekolah = D.sekolah || {}; susunIndeks();
    let kosong = 0, desk = 0; pembSaya().forEach(p => siswaDi(p.rombel_id).forEach(s => { const n = IX.nilai[p.pemb_id + '|' + s.pd_id]; if (!adaNilai(n)) kosong++; else if (!deskripsi(n)) desk++; }));
    const kk = kelas().filter(r => siswaDi(r.rombel_id).some(s => !kokuLengkap(r, IX.walas[r.rombel_id + '|' + s.pd_id]))).map(r => r.nama);
    const kurang = [kosong ? kosong + ' nilai masih kosong' : '', desk ? desk + ' deskripsi belum ada' : '', kk.length ? 'Kokurikuler belum lengkap: ' + kk.join(', ') : ''].filter(Boolean);
    if (!await tanya('Kunci nilai dan TP semester ini?', [h('p', {}, 'Setelah dikunci, nilai, TP, kehadiran, catatan, kokurikuler, dan ekskul tidak bisa diubah siapa pun, termasuk operator. Mencetak dan mengirim ke Dapodik tetap bisa.'),
      kurang.length ? h('div', { class: 'catatan' }, h('b', {}, 'Masih ada yang belum selesai:'), h('ul', {}, kurang.map(x => h('li', {}, x)))) : h('p', { class: 'catatan hijau' }, 'Semua nilai, deskripsi, dan kokurikuler sudah lengkap.')], kurang.length ? 'Tetap kunci' : 'Kunci sekarang')) return;
  } else if (!await tanya('Buka kunci semester ini?', 'Semua guru bisa mengubah nilai dan TP lagi sampai dikunci kembali. Kalau rapor sudah dicetak atau nilai sudah dikirim ke Dapodik, perubahannya perlu dicetak dan dikirim ulang.', 'Buka kunci')) return;
  await simpanIsian({}, undefined, mau); D.semester.terkunci = mau;
  panggil('rpr_catat', { p_aksi: mau ? 'mengunci nilai dan TP' : 'membuka kunci nilai dan TP', p_rinci: { semester: D.semester.semester_id } }).catch(() => {});
  rangka(); gambar(); kabar(mau ? 'Nilai dan TP terkunci.' : 'Kunci dibuka. Guru bisa mengubah lagi.');
}
const LAYAR = {};
const persen = (n, N) => N ? (n === N ? 100 : Math.min(99, Math.round(n / N * 100))) : 0;
const batang = (n, N) => h('span', { class: 'batang' + (N && n === N ? ' utuh' : ''), 'aria-hidden': 'true' }, h('span', { style: 'width:' + persen(n, N) + '%' }));
const panelRingkas = (judul, kalimat, tombol, baris) => h('section', { class: 'ringkas' }, h('div', { class: 'utamanya' }, h('h1', {}, judul), h('p', {}, kalimat), tombol),
  !baris.length ? null : h('ul', { class: 'maju-kelas' }, baris.map(x => h('li', {}, h('b', {}, x[0]), batang(x[1], x[2]), h('span', {}, persen(x[1], x[2]) + '%')))));

/* ---------- beranda ---------- */
LAYAR.beranda = el => {
  const milik = pembSaya(), gembok = terkunci(); tambah(el, tandaKunci());
  const hit = p => { const a = siswaDi(p.rombel_id); return { n: a.filter(s => adaNilai(IX.nilai[p.pemb_id + '|' + s.pd_id])).length, N: a.length }; };
  const tanpaDesk = milik.reduce((t, p) => t + siswaDi(p.rombel_id).filter(s => { const n = IX.nilai[p.pemb_id + '|' + s.pd_id]; return adaNilai(n) && !deskripsi(n); }).length, 0);
  const total = milik.reduce((t, p) => { const x = hit(p); return { n: t.n + x.n, N: t.N + x.N }; }, { n: 0, N: 0 });
  const judul = total.N && total.n === total.N ? 'Semua nilai sudah terisi' : total.n ? (total.N - total.n) + ' nilai masih kosong' : 'Nilai belum diisi';
  const perKelas = {}; milik.forEach(p => { const x = hit(p), k = p.rombel_id, a = perKelas[k] || (perKelas[k] = { n: 0, N: 0 }); a.n += x.n; a.N += x.N; });
  el.append(panelRingkas(judul, total.n + ' dari ' + total.N + ' nilai sudah terisi.' + (tanpaDesk ? ' ' + tanpaDesk + ' di antaranya belum punya deskripsi untuk rapor cetak.' : ''),
    total.N > total.n && !gembok ? h('a', { class: 'tombol emas', href: '#kosong' }, 'Isi yang kosong') : null, kelas().filter(r => perKelas[r.rombel_id] && perKelas[r.rombel_id].N).map(r => [namaKelas(r), perKelas[r.rombel_id].n, perKelas[r.rombel_id].N])));
  if (operator()){
    const ks = kelas(), kol = []; D.mapel.filter(m => m.tampil).forEach(m => { if (D.pembelajaran.some(p => p.mapel_kunci === m.kunci && IX.rombel[p.rombel_id])) kol.push(m); });
    el.append(h('div', { class: 'gulir' }, h('table', { class: 'buku-nilai rekap' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Mata pelajaran'), ks.map(r => h('th', { class: 'ang' }, r.nama)))),
      h('tbody', {}, kol.map(m => h('tr', {}, h('th', {}, m.nama_rapor), ks.map(r => {
        const p = pembDi(r.rombel_id).find(x => x.mapel_kunci === m.kunci); if (!p) return h('td', { class: 'ang' }, '-');
        const x = hit(p); return h('td', { class: 'ang' }, h('a', { href: '#nilai/' + p.pemb_id, class: x.n === x.N ? 'penuh' : x.n ? 'sebagian' : 'nol', title: namaGuru(p.ptk_id) }, x.n + '/' + x.N));
      })))))));
  } else {
    el.append(h('ul', { class: 'daftar' }, milik.map(p => { const x = hit(p); return h('li', {}, h('a', { href: '#nilai/' + p.pemb_id }, h('b', {}, infoMapel(p).nama_rapor), h('span', {}, namaKelas(IX.rombel[p.rombel_id])), h('i', { class: x.n === x.N ? 'penuh' : x.n ? 'sebagian' : 'nol' }, x.n + ' dari ' + x.N))); })));
    if (!milik.length) el.append(h('p', {}, 'Dapodik belum mencatat jam mengajar untuk Anda di semester ini.'));
    kelas().filter(r => korKoku(r) && korKoku(r) === D.akun.ptk_id).forEach(r => el.append(h('p', { class: 'catatan' }, 'Anda koordinator kokurikuler ' + namaKelas(r) + '. ', h('a', { href: '#koku/' + r.rombel_id }, gembok ? 'Lihat capaian kokurikuler' : 'Isi capaian kokurikuler'))));
    kelasWali().forEach(r => el.append(h('p', { class: 'catatan' }, 'Anda wali ' + namaKelas(r) + '. ', h('a', { href: '#wali/' + r.rombel_id }, gembok ? 'Lihat kehadiran dan catatan' : 'Isi kehadiran dan catatan'))));
  }
};

/* ---------- nilai kosong ----------
   Semua nilai yang belum terisi dari seluruh kelas dan mapel, langsung bisa diketik di satu tempat. */
const PK = { cari: '', kelas: '', cara: 'mapel' };
LAYAR.kosong = el => {
  const kunci = terkunci(), jumlah = h('h1', {}), badan = h('div', {}), semua = [];
  pembSaya().forEach(p => siswaDi(p.rombel_id).forEach(s => { if (!adaNilai(IX.nilai[p.pemb_id + '|' + s.pd_id])) semua.push({ p, s, r: IX.rombel[p.rombel_id] }); }));
  const kelasSiswa = s => { const k = kelas().find(r => IX.ang[r.rombel_id + '|' + s.pd_id]); return k ? k.nama : ''; };
  const hitung = () => { const n = semua.filter(x => !adaNilai(IX.nilai[x.p.pemb_id + '|' + x.s.pd_id])).length; jumlah.textContent = n ? n + ' nilai masih kosong' : 'Tidak ada nilai yang kosong'; };
  const cari = h('input', { type: 'search', placeholder: 'Nama siswa atau mapel', 'aria-label': 'Cari siswa atau mapel', value: PK.cari, oninput: () => { PK.cari = cari.value; isi(); } });
  const baris = (x, label) => {
    const ok = h('span', { class: 'ket', 'aria-live': 'polite' }), n0 = IX.nilai[x.p.pemb_id + '|' + x.s.pd_id];
    const inp = h('input', { class: 'angka', inputmode: 'numeric', maxlength: 3, disabled: kunci, value: adaNilai(n0) ? n0.nilai : '', 'aria-label': 'Nilai ' + x.s.nama + ', ' + infoMapel(x.p).nama_rapor,
      oninput: () => { const v = inp.value.trim(), sah = v === '' || (/^\d{1,3}$/.test(v) && +v <= 100); inp.classList.toggle('salah', !sah); if (!sah){ ok.textContent = 'Isi 0 sampai 100'; return; } rekam('nilai', x.p.pemb_id, x.s.pd_id).nilai = v === '' ? null : +v; ubah('nilai', x.p.pemb_id, x.s.pd_id); lanjut(); hitung(); },
      onkeydown: e => { if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); const a = [].slice.call(badan.querySelectorAll('.angka')), t = a[a.indexOf(inp) + (e.key === 'ArrowUp' ? -1 : 1)]; if (t){ t.focus(); t.select(); } } } });
    const lanjut = () => { kosongkan(ok); const n = IX.nilai[x.p.pemb_id + '|' + x.s.pd_id]; if (adaNilai(n) && !deskripsi(n)) ok.append(h('a', { href: '#nilai/' + x.p.pemb_id }, 'Tandai TP')); };
    lanjut(); return h('li', {}, h('b', {}, label), inp, ok);
  };
  function isi(){
    kosongkan(badan); const q = PK.cari.trim().toLowerCase(), per = {}, urut = [];
    semua.filter(x => (!PK.kelas || kelasSiswa(x.s) === PK.kelas) && (!q || (x.s.nama + ' ' + infoMapel(x.p).nama_rapor).toLowerCase().indexOf(q) >= 0)).forEach(x => { const k = PK.cara === 'mapel' ? x.p.pemb_id : x.s.pd_id; if (!per[k]){ per[k] = []; urut.push(k); } per[k].push(x); });
    if (PK.cara === 'siswa') urut.sort((a, b) => kelasSiswa(per[a][0].s).localeCompare(kelasSiswa(per[b][0].s)) || per[b].length - per[a].length || per[a][0].s.nama.localeCompare(per[b][0].s.nama));
    urut.forEach((k, i) => { const a = per[k], x = a[0]; badan.append(h('details', { class: 'grup-kosong', open: urut.length < 8 || i < 3 }, h('summary', {}, h('b', {}, PK.cara === 'mapel' ? infoMapel(x.p).nama_rapor : x.s.nama), h('span', {}, (PK.cara === 'mapel' ? x.r.nama + (namaGuru(x.p.ptk_id) ? ', ' + namaGuru(x.p.ptk_id) : '') : kelasSiswa(x.s))), h('i', {}, a.length + ' kosong')), h('ul', {}, a.map(y => baris(y, PK.cara === 'mapel' ? y.s.nama : infoMapel(y.p).nama_rapor))))); });
    if (!urut.length) badan.append(h('p', { class: 'catatan' + (semua.length ? '' : ' hijau') }, semua.length ? 'Tidak ada yang cocok dengan pencarian ini.' : 'Semua siswa sudah punya nilai di setiap mapelnya.'));
  }
  tambah(el, [jumlah, tandaKunci('Nilai'), h('p', { class: 'ket' }, kunci ? '' : 'Ketik angkanya, lalu tekan Enter untuk pindah ke bawah. Tersimpan sendiri. Hanya isi nilai yang benar-benar dari guru mapelnya.'),
    h('div', { class: 'alat saring' }, cari, pilihan([['', 'Semua kelas']].concat(kelas().map(r => [r.nama, r.nama])), PK.kelas, v => { PK.kelas = v; isi(); }, 'Kelas'), pilihan([['mapel', 'Urut per mapel'], ['siswa', 'Urut per siswa']], PK.cara, v => { PK.cara = v; isi(); }, 'Urutan')), badan]); hitung(); isi();
};

/* ---------- nilai ----------
   Kiri: angka semua siswa. Kanan (di HP: di bawah nama siswa): TP siswa yang dipilih dengan kalimat utuh,
   dan deskripsi yang akan tercetak. Tidak ada kode angka atau ketukan bertingkat yang harus dihafal. */
const alinea = n => deskripsi(n).split(/\s+(?=Perlu (?:peningkatan|penguatan) dalam )/).filter(Boolean);
const kutipan = n => { const a = alinea(n); return h('div', { class: 'kutipan' }, a.length ? a.map(x => h('p', {}, x)) : h('p', { class: 'hampa' }, 'Belum ada deskripsi.')); };
/* TP yang dipilih tetapi tidak muat dalam batas huruf deskripsi, jadi tidak ikut tercetak. */
const tidakMuat = n => { if (!n || n.teks) return []; const d = deskripsi(n); return D.tp.filter(t => (n.tp_t.indexOf(t.id) >= 0 || n.tp_r.indexOf(t.id) >= 0) && d.indexOf(potongTP(t.teks)) < 0); };
const keadaan = (n, adaTP) => {
  if (n && n.teks) return ['Deskripsi ditulis sendiri', 'siap'];
  if (n && (n.tp_t.length || n.tp_r.length)) return [[n.tp_t.length ? n.tp_t.length + ' tercapai' : '', n.tp_r.length ? n.tp_r.length + ' perlu peningkatan' : ''].filter(Boolean).join(', '), 'siap'];
  return [adaTP ? 'TP belum dipilih' : 'Deskripsi belum ada', adaNilai(n) ? 'kurang' : ''];
};
LAYAR.nilai = (el, a) => {
  const milik = pembSaya(), p = milik.find(x => x.pemb_id === a[0]) || milik[0], tps = tpUntuk(p), siswa = siswaDi(p.rombel_id), kunci = terkunci(), lebar = window.matchMedia('(min-width:1101px)');
  const jumlah = h('span', { class: 'ket' }), N = s => rekam('nilai', p.pemb_id, s.pd_id), simpan = s => { ubah('nilai', p.pemb_id, s.pd_id); hitung(); segar(s); };
  const hitung = () => { jumlah.textContent = siswa.filter(s => lengkap(IX.nilai[p.pemb_id + '|' + s.pd_id])).length + ' dari ' + siswa.length + ' siswa lengkap'; };
  const belum = () => siswa.filter(s => { const r = N(s); return adaNilai(r) && !r.teks && !r.tp_t.length && !r.tp_r.length; });
  tambah(el, [h('div', { class: 'judul' }, h('h1', {}, infoMapel(p).nama_rapor), pilihan(milik.map(x => [x.pemb_id, IX.rombel[x.rombel_id].nama + ', ' + infoMapel(x).nama_rapor]), p.pemb_id, v => buka('nilai', v), 'Kelas dan mapel')),
    h('div', { class: 'alat' }, jumlah, kunci ? null : [
      h('button', { onclick: () => tempel() }, 'Tempel dari Excel'),
      tps.length ? h('button', { onclick: async () => {
        const b = belum(); if (!b.length) return kabar('Tidak ada siswa bernilai yang TP-nya belum dipilih.');
        if (!await tanya('Anggap semua TP tercapai?', h('p', {}, b.length + ' siswa sudah punya nilai tetapi TP-nya belum dipilih. Semua TP-nya akan ditandai tercapai. Setelah itu buka siswa yang perlu peningkatan, lalu ubah TP-nya.'), 'Tandai tercapai')) return;
        b.forEach(s => { N(s).tp_t = tps.map(t => t.id); ubah('nilai', p.pemb_id, s.pd_id); }); kabar(b.length + ' siswa ditandai tercapai semua. Ubah yang perlu peningkatan.'); isi();
      } }, 'Isi TP yang belum dipilih') : null],
      h('a', { class: 'tombol', href: '#pratinjau/mapel/' + p.pemb_id }, 'Lihat semua deskripsi')), tandaKunci('Nilai')]);
  if (!tps.length && !kunci) el.append(h('p', { class: 'catatan' }, 'Belum ada tujuan pembelajaran untuk mapel ini, jadi deskripsi belum bisa disusun otomatis. ', h('a', { href: '#tp/' + p.pemb_id }, 'Isi tujuan pembelajaran')));
  el.append(barisFormatNilai(p, gambar));
  const badan = h('ol', { class: 'siswa isi-nilai' }), panel = h('section', { class: 'capaian', 'aria-label': 'Capaian siswa' }), sisi = h('div', { class: 'sisi' }), LI = {};
  el.append(h('div', { class: 'dua-lajur' }, badan, sisi));
  let kini = siswa.find(s => s.pd_id === a[1]) || null;

  const segar = s => { const x = LI[s.pd_id]; if (!x) return; const k = keadaan(N(s), tps.length); x.st.textContent = k[0]; x.st.className = 'st ' + k[1]; if (kini === s && x.pratinjau) x.pratinjau(); };
  /* Di laptop tinggi panel mengikuti sisa layar, supaya deskripsinya selalu terlihat dan yang bergulir hanya daftar TP. */
  const ukur = () => { panel.style.maxHeight = lebar.matches ? Math.max(440, window.innerHeight - Math.max(78, sisi.getBoundingClientRect().top) - 14) + 'px' : ''; };
  const ikutLayar = () => { if (badan.isConnected) ukur(); else { window.removeEventListener('scroll', ikutLayar); window.removeEventListener('resize', ikutLayar); } }; window.addEventListener('scroll', ikutLayar, { passive: true }); window.addEventListener('resize', ikutLayar);
  function tandai(){
    siswa.forEach(s => { const x = LI[s.pd_id], ini = s === kini; x.li.classList.toggle('kini', ini); x.btn.setAttribute('aria-expanded', ini ? 'true' : 'false'); x.btn.textContent = ini && !lebar.matches ? 'Tutup' : 'Capaian'; });
    ukur(); if (lebar.matches) sisi.append(panel); else if (kini) LI[kini.pd_id].li.append(panel); else panel.remove();
  }
  function pilih(s, gulir){ kini = s; if (s) lukis(s); tandai(); if (gulir && s) (lebar.matches ? LI[s.pd_id].li : panel).scrollIntoView({ block: lebar.matches ? 'nearest' : 'start' }); }

  function lukis(s){
    const r = N(s), i = siswa.indexOf(s), hasil = h('div', { class: 'hasil-tp' }), daftar = h('div', { class: 'daftar-tp' });
    const geser = (n, teks) => { const t = siswa[i + n]; return h('button', { type: 'button', disabled: !t, onclick: () => { pilih(t, true); const b = panel.querySelector('.geser button:' + (n < 0 ? 'first' : 'last') + '-child'); if (b && !b.disabled) b.focus({ preventScroll: true }); } }, teks); };
    const gambarHasil = () => {
      const d = deskripsi(r), lewat = tidakMuat(r); kosongkan(hasil);
      tambah(hasil, [h('div', { class: 'tanya' }, h('h3', {}, 'Yang tercetak di rapor'), kunci ? null : h('button', { type: 'button', class: 'taut', onclick: () => tulisSendiri(s) }, r.teks ? 'Ubah tulisan' : 'Tulis sendiri')), kutipan(r),
        d.length > BATAS ? h('p', { class: 'merah' }, 'Kepanjangan ' + (d.length - BATAS) + ' huruf. Pendekkan dulu.') : null,
        lewat.length ? h('p', { class: 'catatan' }, lewat.length + ' TP tidak ikut tercetak karena deskripsi paling panjang ' + BATAS + ' huruf: ' + lewat.map(t => 'nomor ' + (tps.indexOf(t) + 1)).join(', ') + '.') : null]);
    };
    const gambarTP = () => {
      kosongkan(daftar);
      if (r.teks){ tambah(daftar, [h('p', { class: 'catatan' }, (r.oleh === 'Dapodik' ? 'Deskripsi ini dari Dapodik' : 'Deskripsi ini ditulis sendiri') + ', jadi pilihan TP tidak dipakai.', tps.length && !kunci ? [' ', h('button', { type: 'button', class: 'taut', onclick: () => { r.teks = null; simpan(s); gambarTP(); } }, 'Susun dari TP saja')] : null)]); return; }
      if (!tps.length) return;
      const setel = (t, z) => { r.tp_t = r.tp_t.filter(x => x !== t.id); r.tp_r = r.tp_r.filter(x => x !== t.id); if (z) r['tp_' + z].push(t.id); };
      tambah(daftar, [h('div', { class: 'tanya' }, h('h3', {}, 'Tujuan pembelajaran'), kunci ? null : h('button', { type: 'button', class: 'taut', onclick: () => { tps.forEach(t => setel(t, 't')); simpan(s); gambarTP(); } }, 'Semua tercapai')),
        h('p', { class: 'ket' }, 'TP yang tidak dipilih tidak disebut di rapor.'),
        h('ol', { class: 'tp-siswa' }, tps.map((t, n) => {
          const z0 = r.tp_t.indexOf(t.id) >= 0 ? 't' : r.tp_r.indexOf(t.id) >= 0 ? 'r' : '';
          return h('li', {}, h('p', {}, t.teks), h('span', { class: 'ruas', role: 'group', 'aria-label': 'TP ' + (n + 1) }, [['t', 'Tercapai'], ['r', 'Perlu peningkatan']].map((z, k) => h('button', { type: 'button', class: 'z' + z[0], disabled: kunci, 'aria-pressed': z0 === z[0] ? 'true' : 'false', onclick: () => { setel(t, z0 === z[0] ? '' : z[0]); simpan(s); gambarTP(); const b = daftar.querySelectorAll('.tp-siswa li')[n].querySelectorAll('button')[k]; if (b) b.focus({ preventScroll: true }); } }, z[1]))));
        }))]);
    };
    LI[s.pd_id].pratinjau = gambarHasil; kosongkan(panel); gambarTP(); gambarHasil();
    tambah(panel, [h('header', {}, h('h2', {}, s.nama), h('span', { class: 'geser' }, geser(-1, 'Sebelumnya'), geser(1, 'Berikutnya'))), daftar, hasil]);
  }
  async function tulisSendiri(s){
    const r = N(s), sisa = h('small', {}), ta = h('textarea', { rows: 6, maxlength: BATAS, oninput: () => { sisa.textContent = ta.value.length + ' dari ' + BATAS + ' huruf'; } }); ta.value = deskripsi(r).slice(0, BATAS); sisa.textContent = ta.value.length + ' dari ' + BATAS + ' huruf';
    if (await dialog('Deskripsi ' + s.nama, [ta, sisa], [{ teks: 'Batal', nilai: () => false }, { teks: 'Pakai deskripsi ini', utama: true }])){ r.teks = rapi(ta.value) || null; if (r.oleh === 'Dapodik') r.oleh = ''; simpan(s); lukis(s); tandai(); }
  }
  function baris(s, i){
    const r = N(s), st = h('span', { class: 'st' }), btn = h('button', { type: 'button', class: 'buka', 'aria-label': 'Capaian ' + s.nama, onclick: () => pilih(!lebar.matches && kini === s ? null : s) }, 'Capaian');
    const inp = h('input', { class: 'angka', inputmode: 'numeric', maxlength: 3, value: r.nilai == null ? '' : r.nilai, disabled: kunci, 'aria-label': 'Nilai ' + s.nama,
      onfocus: () => { if (lebar.matches && kini !== s) pilih(s); },
      oninput: () => { const v = inp.value.trim(); const ok = v === '' || (/^\d{1,3}$/.test(v) && +v <= 100); inp.classList.toggle('salah', !ok); if (!ok) return; r.nilai = v === '' ? null : +v; simpan(s); },
      onkeydown: e => { if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); const x = [].slice.call(badan.querySelectorAll('.angka')), t = x[x.indexOf(inp) + (e.key === 'ArrowUp' ? -1 : 1)]; if (t){ t.focus(); t.select(); } } } });
    const li = h('li', {}, h('span', { class: 'no' }, i + 1), h('b', { class: 'nm' }, s.nama), inp, st, btn); LI[s.pd_id] = { li, st, btn }; return li;
  }
  const isi = () => { kosongkan(badan); siswa.forEach((s, i) => badan.append(baris(s, i))); siswa.forEach(segar); hitung(); if (!kini && lebar.matches) kini = siswa[0] || null; if (kini) lukis(kini); tandai(); };
  const ganti = () => { if (!badan.isConnected) return lebar.removeListener(ganti); if (!kini && lebar.matches) kini = siswa[0] || null; if (kini) lukis(kini); tandai(); }; lebar.addListener(ganti);
  async function tempel(){
    const ta = h('textarea', { rows: 10, placeholder: '85\n90\n78' });
    const v = await dialog('Tempel nilai dari Excel', [h('p', {}, 'Salin satu kolom nilai dari Excel dengan urutan siswa yang sama seperti di layar (', siswa.length, ' baris). Baris kosong dilewati. Boleh juga dua kolom: nama lalu nilai.'), ta], [{ teks: 'Batal', nilai: () => false }, { teks: 'Masukkan', utama: true, nilai: () => ta.value }]);
    if (!v) return;
    const br = v.replace(/\r/g, '').replace(/\n+$/, '').split('\n'), duaKolom = br.some(x => /\t/.test(x)), norm = x => rapi(x).toLowerCase().replace(/[^a-z0-9]/g, ''), rencana = [], gagal = [];
    br.forEach((x, i) => { const c = x.split('\t'), ang = rapi(c[c.length - 1]).replace(',', '.'); if (!ang) return;
      const cocok = duaKolom ? siswa.filter(q => c.slice(0, -1).some(z => norm(z) === norm(q.nama))) : [siswa[i]].filter(Boolean);
      const n = Math.round(+ang); if (cocok.length !== 1 || isNaN(+ang) || n < 0 || n > 100) gagal.push(x.replace(/\t/g, ' ')); else rencana.push([cocok[0], n]); });
    if (!duaKolom && br.length !== siswa.length){ kabar('Jumlah baris ' + br.length + ', sedangkan siswa ' + siswa.length + '. Supaya tidak tertukar, samakan dulu atau tempel dua kolom: nama dan nilai.', true); return; }
    if (!rencana.length){ kabar('Tidak ada nilai yang bisa dibaca.', true); return; }
    if (!await tanya('Periksa dulu', [h('p', {}, rencana.length + ' nilai akan dimasukkan.' + (gagal.length ? ' ' + gagal.length + ' baris dilewati: ' + gagal.slice(0, 5).join('; ') : '')), h('table', { class: 'buku-nilai' }, rencana.map(x => h('tr', {}, h('td', {}, x[0].nama), h('td', { class: 'ang' }, x[1]))))], 'Masukkan nilai')) return;
    rencana.forEach(x => { rekam('nilai', p.pemb_id, x[0].pd_id).nilai = x[1]; ubah('nilai', p.pemb_id, x[0].pd_id); }); isi();
  }
  isi(); if (a[1] && kini) setTimeout(() => pilih(kini, true), 0);
};

/* ---------- pratinjau deskripsi ----------
   Guru mapel: hanya mapelnya. Wali kelas dan operator: juga semua mapel satu siswa, urutannya seperti di rapor. */
LAYAR.pratinjau = (el, a) => {
  const milik = pembSaya(), ks = kelasWali(), cara = a[0] === 'siswa' && ks.length ? 'siswa' : a[0] === 'mapel' || !ks.length ? 'mapel' : 'siswa', saya = {}; milik.forEach(p => { saya[p.pemb_id] = 1; });
  const catat = n => !adaNilai(n) ? 'Nilai belum diisi' : !deskripsi(n) ? 'Deskripsi belum ada' : deskripsi(n).length > BATAS ? 'Deskripsi kepanjangan' : '';
  const tabel = (kepala, isi) => h('div', { class: 'gulir' }, h('table', { class: 'buku-nilai lihat-desk' }, h('thead', {}, h('tr', {}, h('th', {}, 'No'), h('th', {}, kepala), h('th', { class: 'ang' }, 'Nilai'), h('th', {}, 'Capaian kompetensi'))), h('tbody', {}, isi)));
  const barisnya = (i, nama, ket, n, p, s) => { const k = catat(n), lewat = tidakMuat(n).length; return h('tr', { class: k ? 'kurang' : null }, h('td', {}, i + 1), h('th', {}, nama, ket ? h('small', {}, ket) : null, saya[p.pemb_id] && !terkunci() ? h('a', { href: '#nilai/' + encodeURIComponent(p.pemb_id) + '/' + encodeURIComponent(s.pd_id) }, k ? 'Lengkapi' : 'Ubah') : null), h('td', { class: 'ang' }, adaNilai(n) ? n.nilai : '-'), h('td', {}, k ? h('b', { class: 'tanda' }, k) : null, deskripsi(n) ? kutipan(n) : null, lewat ? h('small', {}, lewat + ' TP tidak ikut tercetak karena sudah ' + BATAS + ' huruf.') : null)); };
  const ringkas = (siap, dari, apa) => h('p', { class: 'catatan' + (siap === dari ? ' hijau' : '') }, siap === dari ? 'Semua ' + apa + ' sudah siap cetak.' : siap + ' dari ' + dari + ' ' + apa + ' siap cetak. Yang belum siap bertanda kuning.');
  const pindah = ks.length ? h('div', { class: 'sub' }, [['siswa', 'Per siswa, semua mapel'], ['mapel', 'Per mapel, semua siswa']].map(x => h('a', { href: '#pratinjau/' + x[0], 'aria-current': x[0] === cara ? 'page' : null }, x[1]))) : null;
  if (cara === 'siswa'){
    const r = ks.find(x => x.rombel_id === a[1]) || ks[0], sis = siswaDi(r.rombel_id), s = sis.find(x => x.pd_id === a[2]) || sis[0], i = sis.indexOf(s);
    tambah(el, [h('div', { class: 'judul' }, h('h1', {}, 'Pratinjau deskripsi'), ks.length > 1 ? pilihan(ks.map(x => [x.rombel_id, x.nama]), r.rombel_id, v => buka('pratinjau', 'siswa', v), 'Kelas') : h('span', { class: 'cap' }, namaKelas(r))), pindah]);
    if (!s) return el.append(h('p', { class: 'catatan' }, 'Kelas ini belum punya siswa.'));
    const ps = pembDi(r.rombel_id).filter(p => ikut(p, s.pd_id)), n = p => IX.nilai[p.pemb_id + '|' + s.pd_id], ke = x => sis[i + x] && buka('pratinjau', 'siswa', r.rombel_id, sis[i + x].pd_id);
    tambah(el, [h('div', { class: 'alat pilih-siswa' }, h('button', { disabled: i < 1, onclick: () => ke(-1) }, 'Sebelumnya'), pilihan(sis.map((x, k) => [x.pd_id, (k + 1) + '. ' + x.nama]), s.pd_id, v => buka('pratinjau', 'siswa', r.rombel_id, v), 'Siswa'), h('button', { disabled: i >= sis.length - 1, onclick: () => ke(1) }, 'Berikutnya')),
      ringkas(ps.filter(p => !catat(n(p))).length, ps.length, 'mapel'), tabel('Mata pelajaran', ps.map((p, k) => barisnya(k, infoMapel(p).nama_rapor, namaGuru(p.ptk_id), n(p), p, s)))]);
  } else {
    const semua = milik.slice(); ks.forEach(r => pembDi(r.rombel_id).forEach(p => { if (!semua.some(x => x.pemb_id === p.pemb_id)) semua.push(p); }));
    const p = semua.find(x => x.pemb_id === a[1]) || semua[0], sis = siswaDi(p.rombel_id), n = s => IX.nilai[p.pemb_id + '|' + s.pd_id];
    tambah(el, [h('div', { class: 'judul' }, h('h1', {}, 'Pratinjau deskripsi'), pilihan(semua.map(x => [x.pemb_id, IX.rombel[x.rombel_id].nama + ', ' + infoMapel(x).nama_rapor]), p.pemb_id, v => buka('pratinjau', 'mapel', v), 'Kelas dan mapel')), pindah,
      ringkas(sis.filter(s => !catat(n(s))).length, sis.length, 'siswa'), tabel('Nama siswa', sis.map((s, k) => barisnya(k, s.nama, '', n(s), p, s)))]);
  }
};

/* ---------- tujuan pembelajaran ---------- */
LAYAR.tp = (el, a) => {
  const pil = [], ada = {}; pembSaya().forEach(p => { if (!ada[p.mapel_kunci]){ ada[p.mapel_kunci] = 1; pil.push(p); } });
  const p = pembSaya().find(x => x.pemb_id === a[0]) || pil[0], kunci = p.mapel_kunci, s = SMT(D.semester.semester_id), tkOf = x => IX.rombel[x.rombel_id].tingkat, gembok = terkunci();
  const tks = pembSaya().filter(x => x.mapel_kunci === kunci).map(tkOf).filter((x, i, y) => y.indexOf(x) === i).sort(), saring = tks.indexOf(+a[1]) >= 0 ? +a[1] : 0, tetap = saring || (tks.length === 1 ? tks[0] : 0);   // tetap = tingkat yang sudah pasti; 0 = guru memilih sendiri per baris
  const wakil = pil.find(x => x.mapel_kunci === kunci).pemb_id;
  tambah(el, [h('div', { class: 'judul' }, h('h1', {}, 'Tujuan pembelajaran'), pilihan(pil.map(x => [x.pemb_id, infoMapel(x).nama_rapor]), wakil, v => buka('tp', v), 'Mata pelajaran'),
    tks.length > 1 ? pilihan([['', 'Semua tingkat']].concat(tks.map(t => [String(t), 'Tingkat ' + t])), saring ? String(saring) : '', v => v ? buka('tp', p.pemb_id, v) : buka('tp', p.pemb_id), 'Saring tingkat') : null),
    gembok ? tandaKunci('TP') : h('p', { class: 'ket' }, (tetap ? '' : 'Pilih tingkatnya di tiap baris. ') + 'Tersimpan sendiri setelah pindah dari kotaknya. Satu TP berlaku untuk semua kelas di tingkat itu.')]);
  const ol = h('ol', { class: 'tp tabel-tp' }), punya = t => D.tp.filter(x => x.mapel_kunci === kunci && x.tingkat === t);
  tambah(el, barisFormatTP(p, () => isi()));
  el.append(h('div', { class: 'kepala-tp', 'aria-hidden': 'true' }, ['No', 'Tingkat', 'Fase', 'Semester', 'Tujuan pembelajaran', ''].map(x => h('span', {}, x)))); el.append(ol);

  let antre = Promise.resolve();   // simpanan berurutan, supaya nomor TP mengikuti urutan mengetik
  const simpan = (ta, fn) => { ta.dataset.kotor = '1'; antre = antre.then(fn).then(() => { delete ta.dataset.kotor; ta.classList.remove('salah'); if ($('#simpan')) tandaSimpan(); }).catch(e => { ta.classList.add('salah'); kabar('TP belum tersimpan: ' + e.message, true); }); return antre; };
  const tambahkan = async (tk, teks) => {
    const lama = {}; punya(tk).forEach(t => { lama[t.id] = 1; });
    const r = await panggil('rpr_tp_tambah', { p_mapel: kunci, p_tingkat: tk, p_smt: s.smt, p_teks: teks });
    D.tp = D.tp.filter(x => !(x.mapel_kunci === kunci && x.tingkat === tk)).concat(r); r.forEach(t => { IX.tp[t.id] = t; }); return r.filter(t => !lama[t.id]);
  };
  const pecah = v => v.split('\n').map(x => rapi(x).replace(/^(\d+[.)]|[-•*])\s*/, '')).filter(Boolean);
  const tinggi = ta => { ta.style.height = 'auto'; ta.style.height = Math.max(46, ta.scrollHeight + 2) + 'px'; };
  const nomori = () => { const n = {}; [].forEach.call(ol.children, li => { const t = li.tp; if (t){ n[t.tingkat] = (n[t.tingkat] || 0) + 1; li.firstChild.textContent = n[t.tingkat]; } else li.firstChild.textContent = ''; }); };
  const dipakai = t => D.nilai.filter(n => (n.tp_t || []).concat(n.tp_r || []).indexOf(t.id) >= 0).length;
  function baris(t){
    const li = h('li', { class: t ? '' : 'baru' }), no = h('span', { class: 'no' }), ta = h('textarea', { rows: 1, maxlength: 400, disabled: gembok, 'aria-label': 'Tujuan pembelajaran', placeholder: 'Ketik tujuan pembelajaran', oninput: () => tinggi(ta) }); li.tp = t || null; if (t) ta.value = t.teks;
    const tk = tks.length > 1 ? pilihan([['', 'Pilih']].concat(tks.map(x => [String(x), String(x)])), String(t ? t.tingkat : tetap || ''), () => pindah(), 'Tingkat') : null, tingkat = () => tk ? +tk.value : tks[0];
    if (tk && t) tk.options[0].remove(); if (tk) tk.disabled = gembok;
    const jadikan = x => { li.tp = x; li.classList.remove('baru'); if (tk && !tk.options[0].value) tk.options[0].remove(); };
    /* Tingkat baris ini saja yang berubah. TP yang sudah ditandai pada siswa tidak dipindah, supaya tandanya tidak hilang. */
    function pindah(){
      tk.classList.remove('salah'); if (!li.tp){ simpanBaris(); return; } const baru = +tk.value; if (baru === li.tp.tingkat) return;
      const n = dipakai(li.tp); if (n){ tk.value = String(li.tp.tingkat); kabar('Tingkatnya tidak bisa diganti, karena TP ini sudah ditandai pada ' + n + ' siswa.', true); return; }
      simpan(ta, async () => { const y = li.tp; try { const x = (await tambahkan(baru, [y.teks]))[0]; if (!x) throw new Error('jawaban server tidak lengkap'); await panggil('rpr_tp_hapus', { p_id: y.id }); D.tp = D.tp.filter(z => z.id !== y.id); jadikan(x); nomori(); } catch (e){ tk.value = String(li.tp.tingkat); throw e; } });
    }
    function simpanBaris(){
      const v = rapi(ta.value);
      if (li.tp){ if (!v){ ta.value = li.tp.teks; tinggi(ta); return; } if (v !== li.tp.teks) simpan(ta, async () => { await panggil('rpr_tp_ubah', { p_id: li.tp.id, p_teks: v }); li.tp.teks = v; const q = D.tp.find(z => z.id === li.tp.id); if (q) q.teks = v; }); return; }
      if (!v || ta.dataset.kotor) return; if (!tingkat()){ tk.classList.add('salah'); return; }
      simpan(ta, async () => { try { const x = (await tambahkan(tingkat(), [v]))[0]; if (!x) throw new Error('jawaban server tidak lengkap'); jadikan(x); nomori(); if (rapi(ta.value) !== x.teks) setTimeout(simpanBaris, 0); if (tk && +tk.value !== x.tingkat) setTimeout(pindah, 0); } catch (e){ delete ta.dataset.kotor; throw e; } });
    }
    const hapus = h('button', { type: 'button', class: 'bahaya kecil-tombol', 'aria-label': 'Hapus baris TP', onclick: async () => {
      await antre; const y = li.tp; if (!y){ if (rapi(ta.value) && !await tanya('Hapus baris ini?', ta.value, 'Hapus', true)) return; li.remove(); nomori(); return; }
      const n = dipakai(y); if (!await tanya('Hapus TP ini?', y.teks + (n ? '. TP ini sudah ditandai pada ' + n + ' siswa, dan tandanya ikut hilang dari deskripsi.' : ''), 'Hapus', true)) return;
      await sibuk(null, async () => { await panggil('rpr_tp_hapus', { p_id: y.id }); D.tp = D.tp.filter(z => z.id !== y.id); li.remove(); nomori(); });
    } }, 'Hapus');
    ta.addEventListener('change', simpanBaris);
    ta.addEventListener('blur', () => { if (ta.classList.contains('salah') && !ta.dataset.kotor) simpanBaris(); });
    ta.addEventListener('paste', e => { const b = pecah((e.clipboardData || window.clipboardData).getData('text')); if (b.length < 2 || li.tp) return; e.preventDefault(); if (!tingkat()){ tk.classList.add('salah'); kabar('Pilih tingkatnya dulu, lalu tempel lagi.', true); return; } sibuk(null, async () => { await antre; await tambahkan(tingkat(), b); isi(); kabar(b.length + ' TP ditambahkan.'); }); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const x = [].slice.call(ol.querySelectorAll('textarea')), n = x[x.indexOf(ta) + 1]; if (n) n.focus(); else if (rapi(ta.value)) tambahSatu(); } });
    li.append(no, h('span', { class: 'kol', 'data-l': 'Tingkat' }, tk || String(tks[0])), h('span', { class: 'kol', 'data-l': 'Fase' }, 'D'), h('span', { class: 'kol', 'data-l': 'Semester' }, String(s.smt)), ta, h('span', {}, gembok ? null : hapus)); return li;
  }
  const tambahSatu = () => { const li = baris(null); ol.append(li); nomori(); const x = li.querySelector('select'); (x && !x.value ? x : li.querySelector('textarea')).focus(); };
  const isi = () => { kosongkan(ol); (saring ? [saring] : tks).forEach(t => punya(t).forEach(x => ol.append(baris(x)))); if (!ol.children.length){ if (gembok){ ol.append(h('li', { class: 'kosong' }, 'Mapel ini belum punya TP.')); return; } ol.append(baris(null)); } nomori(); [].forEach.call(ol.querySelectorAll('textarea'), tinggi); };
  const banyak = async () => {
    const ta = h('textarea', { rows: 8, placeholder: 'Satu baris satu TP. Contoh:\nMenyajikan data dalam bentuk diagram lingkaran\nMenghitung peluang kejadian sederhana' }); let t = tetap || tks[0];
    if (!await dialog('Tempel banyak TP', [tks.length > 1 ? kolom('Tingkat', pilihan(tks.map(x => [String(x), 'Tingkat ' + x]), String(t), v => { t = +v; }, 'Tingkat')) : null, kolom('Daftar TP', ta)], [{ teks: 'Batal', nilai: () => false }, { teks: 'Tambahkan TP', utama: true }])) return;
    const b = pecah(ta.value); if (!b.length){ kabar('Tulis dulu TP-nya.', true); return; }
    await sibuk(null, async () => { await antre; await tambahkan(t, b); isi(); kabar(b.length + ' TP ditambahkan.'); });
  };
  if (!gembok) el.append(h('div', { class: 'alat' }, h('button', { class: 'utama', onclick: tambahSatu }, 'Tambah TP'), h('button', { onclick: banyak }, 'Tempel banyak TP'))); isi();
};

/* ---------- wali kelas ---------- */
const DIMENSI = ['Keimanan dan ketakwaan', 'Kewargaan', 'Penalaran kritis', 'Kreativitas', 'Kolaborasi', 'Kemandirian', 'Kesehatan', 'Komunikasi'];
const SUBDIM = [['Hubungan dengan Tuhan Yang Maha Esa', 'Hubungan dengan sesama manusia', 'Hubungan dengan lingkungan alam'], ['Kewargaan lokal', 'Kewargaan nasional', 'Kewargaan global'], ['Penyampaian argumentasi', 'Pengambilan keputusan', 'Penyelesaian masalah'],
  ['Gagasan baru', 'Fleksibilitas berpikir', 'Karya'], ['Peduli', 'Berbagi', 'Kerja sama'], ['Bertanggung jawab', 'Kepemimpinan', 'Pengembangan diri'], ['Hidup bersih dan sehat', 'Kebugaran, kesehatan fisik, dan kesehatan mental', 'Kesehatan lingkungan'], ['Menyimak', 'Berbicara', 'Membaca', 'Menulis']];
/* Pilihan kegiatan kokurikuler untuk SMP: [tema, [[nama kegiatan, tujuan, subdimensi yang disarankan]]].
   Temanya dari contoh di panduan e-Rapor SMP, ditambah 7 Kebiasaan Anak Indonesia Hebat. Tujuan diawali huruf kecil, sesuai panduan. */
const REF_KOKU = [
  ['Gerakan 7 Kebiasaan Anak Indonesia Hebat', [
    ['Bangun Pagi', 'membiasakan diri bangun pagi agar siap belajar dan mampu mengatur waktu', ['Bertanggung jawab', 'Pengembangan diri']],
    ['Beribadah', 'membiasakan diri beribadah sesuai agama dan kepercayaannya dengan tertib dan penuh kesadaran', ['Hubungan dengan Tuhan Yang Maha Esa']],
    ['Berolahraga', 'membiasakan diri berolahraga secara teratur untuk menjaga kebugaran tubuh', ['Kebugaran, kesehatan fisik, dan kesehatan mental']],
    ['Makan Sehat dan Bergizi', 'memilih dan membiasakan makanan sehat bergizi seimbang dalam kehidupan sehari-hari', ['Hidup bersih dan sehat']],
    ['Gemar Belajar (Literasi)', 'menumbuhkan kebiasaan membaca dan rasa ingin tahu untuk mengembangkan diri', ['Membaca', 'Pengembangan diri']],
    ['Bermasyarakat', 'berperan aktif dan santun dalam kegiatan di lingkungan sekolah dan tempat tinggal', ['Hubungan dengan sesama manusia', 'Kewargaan lokal', 'Peduli']],
    ['Tidur Cepat', 'membiasakan tidur cepat dan cukup untuk menjaga kesehatan dan konsentrasi belajar', ['Hidup bersih dan sehat', 'Bertanggung jawab']]]],
  ['Generasi sehat dan bugar', [
    ['Senam Anak Indonesia Hebat', 'mempraktikkan senam bersama untuk meningkatkan kebugaran dan kekompakan', ['Kebugaran, kesehatan fisik, dan kesehatan mental', 'Kerja sama']],
    ['Bekal Sehat dari Rumah', 'menyusun dan membawa bekal bergizi seimbang dari bahan pangan setempat', ['Hidup bersih dan sehat', 'Bertanggung jawab']],
    ['Sekolah Bersih Bebas Jentik', 'menjaga kebersihan lingkungan sekolah untuk mencegah penyakit', ['Kesehatan lingkungan', 'Kerja sama']],
    ['Remaja Sehat Tanpa Rokok dan Narkoba', 'memahami bahaya rokok dan narkoba serta berani menolaknya', ['Pengambilan keputusan', 'Hidup bersih dan sehat']],
    ['Kenali Emosi, Jaga Kesehatan Mental', 'mengenali dan mengelola emosi serta mencari bantuan yang tepat saat menghadapi masalah', ['Kebugaran, kesehatan fisik, dan kesehatan mental', 'Pengembangan diri']]]],
  ['Peduli dan berbagi', [
    ['Kebun Berbagi', 'menumbuhkan kepedulian pada lingkungan dan semangat berbagi hasil kebun kepada sesama', ['Hubungan dengan lingkungan alam', 'Berbagi', 'Bertanggung jawab']],
    ['Jumat Berbagi', 'membiasakan berbagi dengan ikhlas kepada teman dan warga yang membutuhkan', ['Hubungan dengan sesama manusia', 'Berbagi']],
    ['Bakti Sosial di Lingkungan Sekitar', 'merencanakan dan melaksanakan kegiatan yang bermanfaat bagi warga sekitar', ['Peduli', 'Kerja sama', 'Kewargaan lokal']],
    ['Sekolah Ramah Tanpa Perundungan', 'membangun sikap saling menghargai serta mencegah perundungan di sekolah', ['Hubungan dengan sesama manusia', 'Peduli', 'Berbicara']]]],
  ['Gaya hidup berkelanjutan', [
    ['Bank Sampah Sekolah', 'memilah dan mengelola sampah agar bernilai guna', ['Kesehatan lingkungan', 'Bertanggung jawab', 'Penyelesaian masalah']],
    ['Kompos dari Sampah Organik', 'mengolah sampah organik menjadi kompos untuk tanaman sekolah', ['Hubungan dengan lingkungan alam', 'Karya']],
    ['Penghijauan Sekolah', 'menanam dan merawat tanaman untuk menjaga kelestarian lingkungan sekolah', ['Hubungan dengan lingkungan alam', 'Kerja sama']],
    ['Hemat Air dan Listrik', 'membiasakan penggunaan air dan listrik secara bijak di sekolah dan di rumah', ['Bertanggung jawab', 'Pengambilan keputusan']]]],
  ['Kewirausahaan dan kemandirian', [
    ['Olahan Pangan Lokal', 'mengolah hasil pertanian setempat, seperti jagung, menjadi produk yang bernilai jual', ['Gagasan baru', 'Karya', 'Kerja sama']],
    ['Pasar Karya Siswa', 'merencanakan, memasarkan, dan menghitung hasil penjualan karya sendiri', ['Kepemimpinan', 'Berbicara', 'Penyelesaian masalah']],
    ['Kebun Sayur Sekolah', 'membudidayakan sayuran mulai dari menanam sampai memanen secara mandiri', ['Bertanggung jawab', 'Hubungan dengan lingkungan alam']],
    ['Gemar Menabung', 'mengelola uang saku dan membiasakan menabung sejak dini', ['Pengambilan keputusan', 'Pengembangan diri']]]],
  ['Teknologi dan inovasi', [
    ['Bijak Bermedia Sosial', 'menggunakan media sosial secara aman, santun, dan bertanggung jawab', ['Pengambilan keputusan', 'Bertanggung jawab', 'Kewargaan global']],
    ['Poster dan Video Ajakan Kebaikan', 'membuat karya digital yang berisi pesan positif bagi warga sekolah', ['Karya', 'Penyampaian argumentasi']],
    ['Alat Sederhana Tepat Guna', 'merancang alat sederhana dari bahan sekitar untuk memecahkan masalah sehari-hari', ['Gagasan baru', 'Penyelesaian masalah', 'Kerja sama']],
    ['Cek Fakta, Lawan Hoaks', 'memeriksa kebenaran informasi sebelum memercayai dan membagikannya', ['Pengambilan keputusan', 'Membaca']]]],
  ['Berkarya untuk sesama dan bangsa', [
    ['Pentas Seni dan Budaya Daerah', 'menampilkan seni dan budaya daerah sebagai wujud cinta tanah air', ['Kewargaan nasional', 'Karya', 'Kerja sama']],
    ['Permainan Tradisional', 'mengenal dan memainkan permainan tradisional untuk melestarikan budaya dan mempererat kebersamaan', ['Kewargaan lokal', 'Kerja sama']],
    ['Majalah Dinding Sekolah', 'menyampaikan gagasan melalui tulisan dan gambar yang bermanfaat bagi warga sekolah', ['Menulis', 'Gagasan baru']],
    ['Mengenal Sejarah dan Tokoh Daerah', 'menggali cerita sejarah dan tokoh setempat serta menyajikannya kepada orang lain', ['Kewargaan lokal', 'Menyimak', 'Berbicara']]]]
];
/* Isian lama hanya punya deretan nama. Dibaca sebagai kegiatan tanpa tema dan tujuan. */
const daftarKegiatan = k => k.kegiatan ? k.kegiatan : (k.tema || '').split(',').map(rapi).filter(Boolean).map(n => ({ tema: '', nama: n, tujuan: '' }));
const TINGKAT = { M: 'mahir', C: 'cakap', B: 'berkembang' };
const subKoku = r => { const k = r.koku || {}, p = k.sub || []; return [].concat.apply([], SUBDIM).filter(x => p.indexOf(x) >= 0); };
const kecilkan = t => t.charAt(0).toLowerCase() + t.slice(1);
/* Susunan kalimatnya mengikuti rapor resmi: satu kalimat pembuka, lalu satu kalimat per dimensi. */
function teksKoku(r, w){
  const k = r.koku || {}, x = (w && w.koku) || {}, c = x.s || {}; if (x.teks) return x.teks;
  const sub = subKoku(r), ada = sub.filter(q => TINGKAT[c[q]]); if (!ada.length) return '';
  const rata = ada.reduce((t, q) => t + { B: 1, C: 2, M: 3 }[c[q]], 0) / ada.length;
  return 'Pada semester ini, ananda menunjukkan capaian yang ' + (rata >= 2.5 ? 'sangat baik' : rata >= 1.5 ? 'baik' : 'cukup baik') + ' dalam penguatan profil lulusan' + (k.tema ? ', yang ditunjukkan melalui kegiatan kokurikuler ' + k.tema : '') + '.' +
    DIMENSI.map((d, i) => { const g = ['M', 'C', 'B'].map(t => { const q = SUBDIM[i].filter(z => ada.indexOf(z) >= 0 && c[z] === t).map(kecilkan); return q.length ? TINGKAT[t] + ' dalam subdimensi ' + gabung(q) : ''; }).filter(Boolean); return g.length ? '\nPada dimensi ' + (i ? d.toLowerCase() : 'keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa') + ', ananda ' + g.join(', serta ') + '.' : ''; }).join('');
}
const kokuLengkap = (r, w) => { const x = (w && w.koku) || {}, sub = subKoku(r); return !!x.teks || (sub.length > 0 && sub.every(q => TINGKAT[(x.s || {})[q]])); };
function kepalaKelas(el, menu, judul, ruang, r){
  tambah(el, [h('div', { class: 'judul' }, h('h1', {}, judul), ruang.length > 1 ? pilihan(ruang.map(x => [x.rombel_id, x.nama]), r.rombel_id, v => buka(menu, v), 'Kelas') : null), tandaKunci({ koku: 'Kokurikuler', ekskul: 'Ekstrakurikuler' }[menu] || 'Kehadiran dan catatan')]);
}

LAYAR.wali = (el, a) => {
  const ks = kelasWali(), r = ks.find(x => x.rombel_id === a[0]) || ks[0], kunci = terkunci(), genap = SMT(D.semester.semester_id).smt === 2, ol = h('ol', { class: 'siswa' });
  kepalaKelas(el, 'wali', 'Kehadiran dan catatan, ' + namaKelas(r), ks, r);
  siswaDi(r.rombel_id).forEach((s, i) => { const w = rekam('walas', r.rombel_id, s.pd_id), simpan = () => ubah('walas', r.rombel_id, s.pd_id);
    const ang = (f, l) => { const inp = h('input', { class: 'angka', inputmode: 'numeric', maxlength: 3, disabled: kunci, value: w[f] || '', placeholder: '0', oninput: () => { const v = inp.value.trim(), ok = /^\d{0,3}$/.test(v) && +v <= 200; inp.classList.toggle('salah', !ok); if (ok){ w[f] = +v; simpan(); } } }); return h('label', { class: 'mini' }, l, inp); };
    const cat = h('textarea', { rows: 2, maxlength: 600, disabled: kunci, placeholder: 'Catatan wali kelas', 'aria-label': 'Catatan ' + s.nama, oninput: () => { w.catatan = cat.value; simpan(); } }); cat.value = w.catatan || '';
    const ops = r.tingkat >= 9 ? [['', 'Belum diputuskan'], ['lulus', 'Lulus'], ['tidak_lulus', 'Tidak lulus']] : [['', 'Belum diputuskan'], ['naik', 'Naik ke kelas ' + (r.tingkat + 1)], ['tinggal', 'Tinggal di kelas ' + r.tingkat]];
    ol.append(h('li', { class: 'wali' }, h('span', { class: 'no' }, i + 1), h('b', { class: 'nm' }, s.nama), h('div', { class: 'tiga' }, ang('sakit', 'Sakit'), ang('izin', 'Izin'), ang('alpa', 'Alpa')), cat, genap ? h('fieldset', { disabled: kunci }, pilihan(ops, w.keputusan, v => { w.keputusan = v; simpan(); }, 'Keputusan ' + s.nama)) : null)); });
  if (!ol.children.length) ol.append(h('li', { class: 'kosong' }, 'Belum ada siswa.')); el.append(ol);
};

LAYAR.koku = (el, a) => {
  const ks = kelasKoku(), r = ks.find(x => x.rombel_id === a[0]) || ks[0], kunci = terkunci() || !isiKoku(r), k = r.koku = r.koku || {}, sub = subKoku(r), siswa = siswaDi(r.rombel_id), ol = h('ol', { class: 'siswa atas-rata' });
  kepalaKelas(el, 'koku', 'Kokurikuler ' + namaKelas(r), ks, r);
  if (operator()){
    const dap = D.pembelajaran.find(p => p.rombel_id === r.rombel_id && p.ptk_id && (p.mapel_dapodik === '200040000' || /berbasis projek|kokurikuler/i.test(p.nama)));
    el.append(h('div', { class: 'alat' }, h('label', { class: 'berdampingan' }, 'Koordinator', pilihan([['', dap ? namaGuru(dap.ptk_id) + ' (sesuai Dapodik)' : 'Wali kelas (belum ada di Dapodik)']].concat(D.guru.filter(x => !dap || x.ptk_id !== dap.ptk_id).map(x => [x.ptk_id, x.nama])), r.koku_ptk || '', v => sibuk(null, async () => { await panggil('rpr_koku_koordinator', { p_rombel: r.rombel_id, p_ptk: v }); r.koku_ptk = v || null; r.koordinator = v || (dap ? dap.ptk_id : null); kabar(korKoku(r) ? namaGuru(korKoku(r)) + ' koordinator ' + namaKelas(r) + '.' : 'Kokurikuler ' + namaKelas(r) + ' diisi wali kelasnya.'); }), 'Koordinator kokurikuler'))));
  }
  if (!isiKoku(r)) el.append(h('p', { class: 'catatan' }, 'Diisi oleh koordinator, ' + namaGuru(korKoku(r)) + '. Di sini hanya bisa dilihat.'));
  const cek = {}, wadahKeg = h('ol', { class: 'kegiatan' });
  const barisKeg = x => {
    const li = h('li', {}), baku = REF_KOKU.map(t => t[0]), lain = x.tema && baku.indexOf(x.tema) < 0;
    const tl = h('input', { value: lain ? x.tema : '', maxlength: 100, disabled: kunci, hidden: !lain, placeholder: 'Ketik temanya', 'aria-label': 'Tema lain' });
    const t = pilihan([['', 'Pilih tema']].concat(baku.map(q => [q, q]), [['*', 'Tema lain, ketik sendiri']]), lain ? '*' : x.tema || '', v => { tl.hidden = v !== '*'; if (v === '*') tl.focus(); }, 'Tema'), n = h('input', { value: x.nama || '', maxlength: 100, disabled: kunci, placeholder: 'Contoh: Beribadah' }), tj = h('textarea', { rows: 3, maxlength: 300, disabled: kunci, placeholder: 'Diawali huruf kecil, contoh: membiasakan diri beribadah dengan tertib' }); tj.value = x.tujuan || ''; t.disabled = kunci;
    li.isi = () => ({ tema: t.value === '*' ? rapi(tl.value) : t.value, nama: rapi(n.value), tujuan: rapi(tj.value) });
    li.append(h('div', {}, h('label', { class: 'kolom' }, h('span', {}, 'Tema'), t), tl), kolom('Nama kegiatan', n), kolom('Tujuan', tj), kunci ? '' : h('button', { type: 'button', class: 'bahaya kecil-tombol', onclick: () => li.remove() }, 'Hapus')); return li;
  };
  const isiKeg = () => [].map.call(wadahKeg.children, li => li.isi()).filter(x => x.nama || x.tujuan);
  daftarKegiatan(k).forEach(x => wadahKeg.append(barisKeg(x)));
  const pilihDaftar = async () => {
    const ada = isiKeg().map(x => x.nama.toLowerCase()), c = [];
    const isiDialog = [h('p', { class: 'ket' }, 'Centang kegiatan yang benar-benar dilaksanakan sekolah. Subdimensi yang cocok ikut dicentang, dan semuanya masih bisa diubah.')].concat(REF_KOKU.map((t, i) => h('details', { class: 'ref-koku', open: i === 0 }, h('summary', {}, t[0]), t[1].map(q => { const sudah = ada.indexOf(q[0].toLowerCase()) >= 0, b = h('input', { type: 'checkbox', checked: sudah, disabled: sudah }); if (!sudah) c.push([b, t[0], q]); return h('label', { class: 'baris-cek' }, b, h('span', {}, h('b', {}, q[0]), h('small', {}, q[1]))); }))));
    if (!await dialog('Pilih kegiatan kokurikuler', isiDialog, [{ teks: 'Batal', nilai: () => false }, { teks: 'Masukkan yang dicentang', utama: true }], true)) return;
    const p = c.filter(x => x[0].checked); if (!p.length) return; p.forEach(x => { wadahKeg.append(barisKeg({ tema: x[1], nama: x[2][0], tujuan: x[2][1] })); x[2][2].forEach(q => { if (cek[q]) cek[q].checked = true; }); });
    kabar(p.length + ' kegiatan dimasukkan. Periksa, lalu tekan Simpan kegiatan.');
  };
  const btn = h('button', { class: 'utama', onclick: () => sibuk(btn, async () => {
    const keg = isiKeg(); if (!keg.length) throw new Error('Isi minimal satu kegiatan.'); if (keg.some(x => !x.nama)) throw new Error('Ada kegiatan yang belum diberi nama.');
    const x = Object.assign({}, k, { kegiatan: keg, tema: keg.map(q => q.nama).join(', '), sub: Object.keys(cek).filter(q => cek[q].checked) }); if (!x.sub.length) throw new Error('Pilih minimal satu subdimensi.');
    await kirimSimpanan(); await panggil('rpr_simpan_koku', { p_rombel: r.rombel_id, p_koku: x }); r.koku = x; kabar('Kegiatan kokurikuler tersimpan.'); gambar(); }) }, 'Simpan kegiatan');
  el.append(h('details', { class: 'tambah lebar', open: !sub.length }, h('summary', {}, sub.length ? 'Kegiatan: ' + (k.tema || 'belum diberi nama') + ' (' + sub.length + ' subdimensi)' : 'Tentukan kegiatan dan subdimensinya'),
    h('h3', { class: 'anak' }, 'Kegiatan'), kunci ? null : h('div', { class: 'alat' }, h('button', { type: 'button', class: 'utama', onclick: pilihDaftar }, 'Pilih dari daftar'), h('button', { type: 'button', onclick: () => { const li = barisKeg({}); wadahKeg.append(li); li.querySelector('select').focus(); } }, 'Ketik sendiri')), wadahKeg,
    h('h3', { class: 'anak' }, 'Subdimensi yang dinilai'), h('div', { class: 'dimensi-pilih' }, DIMENSI.map((d, i) => h('fieldset', {}, h('legend', {}, d), SUBDIM[i].map(q => { cek[q] = h('input', { type: 'checkbox', checked: sub.indexOf(q) >= 0, disabled: kunci }); return h('label', { class: 'baris-cek' }, cek[q], ' ' + q); })))), kunci ? null : btn));
  if (!sub.length){ el.append(h('p', { class: 'ket' }, 'Daftar siswa muncul setelah kegiatannya disimpan.')); return; }
  const ruas = (q, nilai, fn, ket) => h('div', {}, h('span', {}, q), h('span', { class: 'ruas', role: 'group', 'aria-label': q + ', ' + ket }, ['B', 'C', 'M'].map(z => h('button', { type: 'button', disabled: kunci, 'aria-pressed': nilai === z ? 'true' : 'false', onclick: () => fn(z) }, TINGKAT[z].charAt(0).toUpperCase() + TINGKAT[z].slice(1)))));
  const semua = [];
  if (!kunci) ol.append(h('li', { class: 'serentak' }, h('b', { class: 'nm' }, 'Terapkan ke semua siswa'), h('div', { class: 'dimensi' }, sub.map(q => ruas(q, '', async z => {
    const beda = siswa.filter(s => { const v = ((rekam('koku', r.rombel_id, s.pd_id).koku || {}).s || {})[q]; return v && v !== z; }).length;
    if (beda && !await tanya('Ganti semua menjadi ' + TINGKAT[z] + '?', beda + ' siswa sudah punya capaian lain untuk ' + q + '.', 'Ganti semua', true)) return;
    siswa.forEach(s => { const w = rekam('koku', r.rombel_id, s.pd_id); w.koku = w.koku || {}; w.koku.s = w.koku.s || {}; w.koku.s[q] = z; ubah('koku', r.rombel_id, s.pd_id); }); semua.forEach(f => f()); kabar(q + ': ' + TINGKAT[z] + ' untuk ' + siswa.length + ' siswa.');
  }, 'semua siswa')))));
  siswa.forEach((s, i) => { const w = rekam('koku', r.rombel_id, s.pd_id), t = h('p', { class: 'desk baris-baru' }), wadah = h('div', { class: 'dimensi' });
    const simpan = () => { ubah('koku', r.rombel_id, s.pd_id); lukis(); };
    const lukis = () => { w.koku = w.koku || {}; const c = w.koku.s = w.koku.s || {}; kosongkan(wadah); if (!w.koku.teks) sub.forEach((q, n) => wadah.append(ruas(q, c[q], z => { c[q] = c[q] === z ? '' : z; simpan(); const b = wadah.children[n] && wadah.children[n].querySelectorAll('button')['BCM'.indexOf(z)]; if (b) b.focus(); }, s.nama)));
      kosongkan(t); tambah(t, [teksKoku(r, w), ' ', kunci ? null : h('button', { class: 'taut', type: 'button', onclick: async () => { const ta = h('textarea', { rows: 8, maxlength: 1500 }); ta.value = teksKoku(r, w); if (await dialog('Kokurikuler ' + s.nama, [ta, h('small', {}, 'Kosongkan untuk kembali memakai kalimat otomatis.')], [{ teks: 'Batal', nilai: () => false }, { teks: 'Simpan', utama: true }])){ w.koku.teks = ta.value.trim(); simpan(); } } }, 'Tulis sendiri')]); };
    semua.push(lukis); lukis(); ol.append(h('li', {}, h('span', { class: 'no' }, i + 1), h('b', { class: 'nm' }, s.nama), wadah, t)); });
  el.append(ol);
};

LAYAR.ekskul = (el, a) => {
  const ks = eksSaya(), r = ks.find(x => x.rombel_id === a[0]) || ks[0], kunci = terkunci(), ol = h('ol', { class: 'siswa' }); let siswa = siswaDi(r.rombel_id);
  kepalaKelas(el, 'ekskul', 'Ekstrakurikuler ' + r.nama, ks, r);
  if (!operator() && r.ptk_id !== D.akun.ptk_id){ const w = {}; kelasWali().forEach(k => siswaDi(k.rombel_id).forEach(s => { w[s.pd_id] = 1; })); siswa = siswa.filter(s => w[s.pd_id]); }
  siswa.forEach((s, i) => { const x = rekam('ekskul', r.rombel_id, s.pd_id), simpan = () => ubah('ekskul', r.rombel_id, s.pd_id);
    const ket = h('input', { value: x.ket, maxlength: 300, disabled: kunci, placeholder: 'Keterangan', 'aria-label': 'Keterangan ' + s.nama, oninput: () => { x.ket = ket.value; simpan(); } });
    ol.append(h('li', { class: 'wali' }, h('span', { class: 'no' }, i + 1), h('b', { class: 'nm' }, s.nama), h('fieldset', { disabled: kunci }, pilihan([['', 'Belum dinilai'], ['Sangat Baik', 'Sangat baik'], ['Baik', 'Baik'], ['Cukup', 'Cukup'], ['Kurang', 'Kurang']], x.predikat, v => { x.predikat = v; if (v && !x.ket){ x.ket = v + ' dalam mengikuti kegiatan ' + r.nama + '.'; ket.value = x.ket; } simpan(); }, 'Predikat ' + s.nama)), ket)); });
  if (!ol.children.length) ol.append(h('li', { class: 'kosong' }, 'Belum ada siswa.')); el.append(ol);
};

/* ---------- progres pengisian ----------
   Guru: mapelnya sendiri. Wali: semua mapel di kelasnya. Operator: semua kelas dan semua guru. */
const hitungNilai = (p, siswa) => { const a = siswa.filter(s => ikut(p, s.pd_id)).map(s => IX.nilai[p.pemb_id + '|' + s.pd_id]); return { N: a.length, n: a.filter(adaNilai).length, d: a.filter(x => adaNilai(x) && deskripsi(x)).length }; };
function barisProgres(x){
  const st = !x.N ? ['', x.kosong || 'Tidak ada siswa'] : x.n === x.N ? ['penuh', 'Selesai'] : x.n ? ['sebagian', 'Kurang ' + (x.N - x.n)] : ['nol', x.kosong || 'Belum mulai'];
  return h('li', {}, h('a', { href: x.href }, h('b', {}, x.judul), h('span', { class: 'ket' }, x.ket || ''), batang(x.n, x.N), h('span', { class: 'jml' }, x.N ? x.n + '/' + x.N : ''), h('i', { class: st[0] }, st[1])));
}
const barisMapel = (p, siswa, judul, ket) => { const x = hitungNilai(p, siswa); return Object.assign(x, { judul, href: '#nilai/' + p.pemb_id, ket: ket + (x.n ? (ket ? ', ' : '') + (x.d === x.n ? 'deskripsi lengkap' : 'deskripsi ' + x.d + ' dari ' + x.n) : '') }); };
const barisKoku = r => { const ss = siswaDi(r.rombel_id); return { judul: 'Kokurikuler', ket: korKoku(r) ? 'Koordinator ' + namaGuru(korKoku(r)) : 'Diisi wali kelas', N: ss.length, n: subKoku(r).length ? ss.filter(s => kokuLengkap(r, IX.walas[r.rombel_id + '|' + s.pd_id])).length : 0, kosong: subKoku(r).length ? 'Belum mulai' : 'Belum diatur', href: '#koku/' + r.rombel_id }; };
function bagianKelas(r){
  const ss = siswaDi(r.rombel_id), id = {}; ss.forEach(s => { id[s.pd_id] = 1; }); const w = s => IX.walas[r.rombel_id + '|' + s.pd_id] || {};
  const lain = [barisKoku(r)], eks = { judul: 'Ekstrakurikuler', ket: '', N: 0, n: 0, kosong: 'Belum mulai', href: '#ekskul' };
  D.rombel.filter(x => x.jenis === '51').forEach(x => siswaDi(x.rombel_id).forEach(s => { if (!id[s.pd_id]) return; eks.N++; const e = IX.ekskul[x.rombel_id + '|' + s.pd_id]; if (e && e.predikat) eks.n++; })); if (eks.N) lain.push(eks);
  lain.push({ judul: 'Catatan wali kelas', ket: r.ptk_id ? namaGuru(r.ptk_id) : '', N: ss.length, n: ss.filter(s => rapi(w(s).catatan || '')).length, href: '#wali/' + r.rombel_id });
  if (SMT(D.semester.semester_id).smt === 2) lain.push({ judul: r.tingkat >= 9 ? 'Keputusan kelulusan' : 'Keputusan kenaikan', N: ss.length, n: ss.filter(s => w(s).keputusan).length, href: '#wali/' + r.rombel_id });
  return { mapel: pembDi(r.rombel_id).map(p => barisMapel(p, ss, infoMapel(p).nama_rapor, p.ptk_id ? namaGuru(p.ptk_id) : 'Belum ada guru')), lain };
}
const jumlahkan = a => a.reduce((t, x) => ({ n: t.n + x.n, N: t.N + x.N }), { n: 0, N: 0 });
LAYAR.progres = (el, a) => {
  const op = operator(), bag = []; if (op) bag.push(['kelas', 'Per kelas'], ['guru', 'Per guru']);
  else { if (pembSaya().length || kelas().some(r => korKoku(r) === D.akun.ptk_id)) bag.push(['saya', 'Tugas saya']); kelasWali().forEach(r => bag.push([r.rombel_id, 'Kelas perwalian: ' + r.nama])); }
  const b = (bag.find(x => x[0] === a[0]) || bag[0])[0], daftar = x => h('ul', { class: 'daftar progres' }, x.map(barisProgres));
  const kepala = (t, ket, baris) => el.append(panelRingkas(!t.N ? 'Belum ada yang perlu diisi' : t.n === t.N ? 'Semua nilai sudah terisi' : persen(t.n, t.N) + '% nilai sudah terisi', ket + t.n + ' dari ' + t.N + ' nilai.' + (t.N > t.n ? ' Kurang ' + (t.N - t.n) + '.' : ''), null, baris));
  const sub = () => { if (bag.length > 1) el.append(h('div', { class: 'sub' }, bag.map(x => h('a', { href: '#progres/' + x[0], 'aria-current': x[0] === b ? 'page' : null }, x[1])))); };
  if (b === 'guru'){
    const per = {}; pembSaya().forEach(p => { const k = p.ptk_id || '', ss = siswaDi(p.rombel_id), x = hitungNilai(p, ss), g = per[k] || (per[k] = { judul: k ? namaGuru(k) : 'Belum ada guru', n: 0, N: 0, kurang: [], href: '#nilai/' + p.pemb_id }); g.n += x.n; g.N += x.N; if (x.n < x.N){ if (!g.kurang.length) g.href = '#nilai/' + p.pemb_id; g.kurang.push(infoMapel(p).nama_rapor + ' ' + IX.rombel[p.rombel_id].nama + ' (' + (x.N - x.n) + ')'); } });
    const g = Object.keys(per).map(k => per[k]).sort((x, y) => (y.N - y.n) - (x.N - x.n) || x.judul.localeCompare(y.judul)); g.forEach(x => { x.ket = x.kurang.length ? 'Kurang: ' + x.kurang.join(', ') : ''; });
    const belum = g.filter(x => x.n < x.N).length; kepala(jumlahkan(g), belum ? belum + ' dari ' + g.length + ' guru belum selesai. ' : 'Semua guru sudah selesai. ', []); sub(); el.append(daftar(g)); return;
  }
  if (b === 'saya'){
    const x = pembSaya().slice().sort((p, q) => IX.rombel[p.rombel_id].tingkat - IX.rombel[q.rombel_id].tingkat || IX.rombel[p.rombel_id].nama.localeCompare(IX.rombel[q.rombel_id].nama)).map(p => barisMapel(p, siswaDi(p.rombel_id), infoMapel(p).nama_rapor + ', ' + IX.rombel[p.rombel_id].nama, tpUntuk(p).length + ' TP'));
    const kk = kelas().filter(r => korKoku(r) && korKoku(r) === D.akun.ptk_id).map(r => Object.assign(barisKoku(r), { judul: 'Kokurikuler, ' + r.nama, ket: 'Anda koordinatornya' }));
    kepala(jumlahkan(x), '', x.slice(0, 6).map(y => [y.judul.split(', ').pop(), y.n, y.N])); sub(); el.append(daftar(x.concat(kk))); return;
  }
  const ks = kelasWali(), data = {}; ks.forEach(r => { data[r.rombel_id] = bagianKelas(r); });
  const r = op ? ks.find(x => x.rombel_id === a[1]) || ks.find(x => { const t = jumlahkan(data[x.rombel_id].mapel); return t.n < t.N; }) || ks[0] : IX.rombel[b], d = data[r.rombel_id];
  if (op) kepala(jumlahkan([].concat.apply([], ks.map(x => data[x.rombel_id].mapel))), 'Semua kelas: ', ks.map(x => { const t = jumlahkan(data[x.rombel_id].mapel); return [namaKelas(x), t.n, t.N]; }));
  else { const t = jumlahkan(d.mapel); kepala(t, namaKelas(r) + ': ', [['Nilai', t.n, t.N]].concat(d.lain.map(x => [x.judul === 'Ekstrakurikuler' ? 'Ekskul' : x.judul.split(' ')[0], x.n, x.N]))); }
  sub(); if (op) el.append(h('div', { class: 'judul' }, h('h2', {}, namaKelas(r)), pilihan(ks.map(x => [x.rombel_id, x.nama]), r.rombel_id, v => buka('progres', 'kelas', v), 'Kelas')));
  const mati = !op && d.mapel.length; tambah(el, [h('h3', { class: 'anak' }, 'Nilai mata pelajaran'), daftar(d.mapel), h('h3', { class: 'anak' }, 'Pelengkap rapor'), daftar(d.lain)]);
  if (mati) el.querySelectorAll('.progres a').forEach(x => { const m = /^#nilai\/(.+)$/.exec(x.getAttribute('href')); if (m && !pembSaya().some(p => p.pemb_id === m[1])) x.removeAttribute('href'); });
};

/* ---------- leger ---------- */
function dataLeger(r){
  const ps = pembDi(r.rombel_id), siswa = siswaDi(r.rombel_id);
  const br = siswa.map(s => { const n = ps.map(p => { const x = IX.nilai[p.pemb_id + '|' + s.pd_id]; return adaNilai(x) ? x.nilai : null; }), ada = n.filter(x => x != null), j = ada.reduce((a, b) => a + b, 0); return { s, n, jumlah: ada.length ? j : null, rata: ada.length ? j / ada.length : null, w: IX.walas[r.rombel_id + '|' + s.pd_id] || {} }; });
  return { ps, br };
}
LAYAR.leger = (el, a) => {
  const ks = kelasWali(), r = ks.find(x => x.rombel_id === a[0]) || ks[0], L = dataLeger(r), s = SMT(D.semester.semester_id);
  tambah(el, [h('div', { class: 'judul' }, h('h1', {}, 'Leger ' + namaKelas(r)), ks.length > 1 ? pilihan(ks.map(x => [x.rombel_id, x.nama]), r.rombel_id, v => buka('leger', v), 'Kelas') : null, h('button', { onclick: () => {
      const kepala = ['No', 'NIS', 'NISN', 'Nama', 'JK'].concat(L.ps.map(p => infoMapel(p).nama_rapor), ['Jumlah', 'Rata-rata', 'Sakit', 'Izin', 'Alpa']);
      const baris = L.br.map((b, i) => [i + 1, b.s.nis, b.s.nisn, b.s.nama, b.s.jk].concat(b.n, [b.jumlah, b.rata == null ? null : Math.round(b.rata * 100) / 100, b.w.sakit || 0, b.w.izin || 0, b.w.alpa || 0]));
      unduh(buatXlsx([['LEGER NILAI RAPOR ' + (D.sekolah.nama || '')], [namaKelas(r) + ', Semester ' + s.nama + ' ' + s.ta], [], kepala].concat(baris), 4), 'Leger ' + r.nama + ' ' + D.semester.semester_id + '.xlsx');
    } }, 'Unduh Excel')),
    h('div', { class: 'gulir' }, h('table', { class: 'buku-nilai leger' }, h('thead', {}, h('tr', {}, h('th', {}, 'Nama'), L.ps.map(p => h('th', { class: 'ang miring' }, h('span', {}, infoMapel(p).nama_rapor))), h('th', { class: 'ang' }, 'Jumlah'), h('th', { class: 'ang' }, 'Rata-rata'), ['S', 'I', 'A'].map(x => h('th', { class: 'ang' }, x)))),
      h('tbody', {}, L.br.map(b => h('tr', {}, h('th', {}, b.s.nama), b.n.map(x => h('td', { class: 'ang' + (x == null ? ' nol' : '') }, x == null ? '-' : x)), h('td', { class: 'ang' }, b.jumlah == null ? '-' : b.jumlah), h('td', { class: 'ang' }, b.rata == null ? '-' : b.rata.toFixed(1).replace('.', ',')), ['sakit', 'izin', 'alpa'].map(f => h('td', { class: 'ang' }, b.w[f] || 0)))))))]);
};
function unduh(blob, nama){ const a = h('a', { href: URL.createObjectURL(blob), download: nama }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
/* Penulis .xlsx kecil (zip tanpa kompresi), supaya tidak perlu pustaka dari luar. */
function buatXlsx(baris, tebal){
  const e = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), kol = i => { let s = ''; i++; while (i){ s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; };
  const sheet = baris.map((b, y) => '<row r="' + (y + 1) + '">' + b.map((v, x) => v == null || v === '' ? '' : typeof v === 'number' ? '<c r="' + kol(x) + (y + 1) + '"><v>' + v + '</v></c>' : '<c r="' + kol(x) + (y + 1) + '" t="inlineStr"' + (y < tebal ? ' s="1"' : '') + '><is><t>' + e(v) + '</t></is></c>').join('') + '</row>').join('');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/', O = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip([
    ['[Content_Types].xml', X + '<Types xmlns="' + M + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + O + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + O + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + O + 'styles+xml"/></Types>'],
    ['_rels/.rels', X + '<Relationships xmlns="' + M + 'package/2006/relationships"><Relationship Id="r1" Type="' + M + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', X + '<workbook xmlns="' + M + 'spreadsheetml/2006/main" xmlns:r="' + M + 'officeDocument/2006/relationships"><sheets><sheet name="Leger" sheetId="1" r:id="r1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="' + M + 'package/2006/relationships"><Relationship Id="r1" Type="' + M + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="' + M + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', X + '<styleSheet xmlns="' + M + 'spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'],
    ['xl/worksheets/sheet1.xml', X + '<worksheet xmlns="' + M + 'spreadsheetml/2006/main"><cols><col min="1" max="1" width="5" customWidth="1"/><col min="2" max="3" width="13" customWidth="1"/><col min="4" max="4" width="34" customWidth="1"/></cols><sheetData>' + sheet + '</sheetData></worksheet>']
  ]);
}
function zip(files, tipe){
  const T = []; for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const te = new TextEncoder(), bag = [], pusat = []; let off = 0;
  const kepala = (sig, f, u, c, extra) => { const b = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const w = (v, n) => { n === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += n; };
    w(sig, 4); if (extra) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x21, 2); w(c, 4); w(u.length, 4); w(u.length, 4); w(f.length, 2); w(0, 2); if (extra){ w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(off, 4); } return new Uint8Array(b.buffer); };
  files.forEach(x => { const f = te.encode(x[0]), u = typeof x[1] === 'string' ? te.encode(x[1]) : x[1], c = crc(u); pusat.push(kepala(0x02014b50, f, u, c, true), f); const k = kepala(0x04034b50, f, u, c, false); bag.push(k, f, u); off += k.length + f.length + u.length; });
  const uk = pusat.reduce((a, b) => a + b.length, 0), ak = new DataView(new ArrayBuffer(22)); ak.setUint32(0, 0x06054b50, true); ak.setUint16(8, files.length, true); ak.setUint16(10, files.length, true); ak.setUint32(12, uk, true); ak.setUint32(16, off, true);
  return new Blob(bag.concat(pusat, [new Uint8Array(ak.buffer)]), { type: tipe || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- cetak rapor ---------- */
LAYAR.cetak = (el, a) => {
  const ks = kelasWali(), r = ks.find(x => x.rombel_id === a[0]) || ks[0], ps = pembDi(r.rombel_id), siswa = siswaDi(r.rombel_id);
  const kurang = siswa.map(s => [s, ps.filter(p => ikut(p, s.pd_id) && !lengkap(IX.nilai[p.pemb_id + '|' + s.pd_id])).map(p => infoMapel(p).nama_rapor)]).filter(x => x[1].length), pengaturan = [];
  if (!D.sekolah.kepsek) pengaturan.push('nama kepala sekolah'); if (!D.sekolah.kota) pengaturan.push('tempat penandatanganan'); if (!D.semester.tanggal_rapor) pengaturan.push('tanggal rapor');
  const BAGIAN = ['Sampul', 'Data sekolah', 'Identitas siswa', 'Keterangan pindah', 'Nilai rapor'];
  const c = BAGIAN.map((x, i) => h('input', { type: 'checkbox', checked: i === 4 })), kertas = pilihan([['A4', 'A4'], ['F4', 'F4 (folio)']], baca('wsl_kertas') || 'A4', v => tulis('wsl_kertas', v), 'Kertas'), awal = h('input', { class: 'angka', inputmode: 'numeric', value: 1 });
  const tata = Object.assign({}, TATA), simpanTata = () => tulis('wsl_tata', JSON.stringify(tata)); try { Object.assign(tata, JSON.parse(baca('wsl_tata') || '{}')); } catch (e){}
  const mg = ['atas', 'bawah', 'kiri'].map(k => h('input', { class: 'angka', inputmode: 'decimal', value: String(tata[k]).replace('.', ','), 'aria-label': 'Margin ' + k + ' (mm)', onchange: e => { const v = parseFloat(e.target.value.replace(',', '.')), b = BATAS_TEPI[k]; tata[k] = isNaN(v) ? TATA[k] : Math.min(b[1], Math.max(b[0], Math.round(v * 2) / 2)); e.target.value = String(tata[k]).replace('.', ','); simpanTata(); } }));
  const satu = h('input', { type: 'checkbox', checked: tata.satukan, onchange: e => { tata.satukan = e.target.checked; simpanTata(); } });
  let pilih = '';
  const lihat = async () => {
    const w = kosongkan($('#cetak')); if (!c.some(x => x.checked)){ kabar('Pilih halaman yang mau dicetak.', true); return; }
    ukuranKertas(kertas.value, tata); document.body.classList.add('pratinjau'); window.scrollTo(0, 0);
    w.append(h('div', { class: 'bilah' }, h('button', { onclick: () => { document.body.classList.remove('pratinjau'); kosongkan(w); } }, 'Kembali'), h('button', { class: 'utama', onclick: () => window.print() }, 'Cetak atau simpan PDF')));
    if (document.fonts && document.fonts.load) await Promise.all([document.fonts.load('10px Rapor'), document.fonts.load('bold 10px Rapor')]).catch(() => {});
    const pisah = []; for (const s of siswa.filter(q => !pilih || q.pd_id === pilih)){ if (c[0].checked) w.append(halSampul(s)); if (c[1].checked) w.append(halSekolah()); if (c[2].checked) w.append(halIdentitas(s)); if (c[3].checked) w.append(halKeluar(), halMasuk()); if (c[4].checked && !halNilai(w, s, r, ps, +awal.value || 1) && tata.satukan) pisah.push(s.nama); }
    if (pisah.length) kabar('Tanda tangan ' + pisah.length + ' siswa tidak muat sehalaman dengan nilai. Kecilkan margin atas atau bawah.', true);
    await Promise.all([].map.call(w.querySelectorAll('img'), i => i.complete ? 0 : new Promise(k => { i.addEventListener('load', k); i.addEventListener('error', k); })));
  };
  tambah(el, [h('div', { class: 'judul' }, h('h1', {}, 'Cetak rapor'), ks.length > 1 ? pilihan(ks.map(x => [x.rombel_id, x.nama]), r.rombel_id, v => buka('cetak', v), 'Kelas') : null),
    pengaturan.length ? h('p', { class: 'catatan' }, 'Belum diisi: ' + gabung(pengaturan) + '. ', operator() ? h('a', { href: '#atur' }, 'Isi di Pengaturan') : 'Minta operator mengisinya.') : null,
    kurang.length ? h('details', { class: 'catatan' }, h('summary', {}, kurang.length + ' siswa belum lengkap nilainya'), h('ul', {}, kurang.map(x => h('li', {}, h('b', {}, x[0].nama), ': ', x[1].join(', '))))) : h('p', { class: 'catatan hijau' }, 'Nilai semua siswa di kelas ini sudah lengkap.'),
    h('div', { class: 'tambah' }, kolom('Siswa', pilihan([['', 'Semua siswa (' + siswa.length + ')']].concat(siswa.map(s => [s.pd_id, s.nama])), '', v => { pilih = v; }, 'Siswa')), h('div', { class: 'ceklis' }, BAGIAN.map((x, i) => h('label', {}, c[i], ' ', x))), h('div', { class: 'alat' }, kolom('Kertas', kertas), kolom('Halaman pertama', awal)), h('div', { class: 'alat' }, kolom('Margin atas (mm)', mg[0]), kolom('Margin bawah (mm)', mg[1]), kolom('Margin kiri (mm)', mg[2]), h('button', { type: 'button', onclick: () => { ['atas', 'bawah', 'kiri'].forEach((k, i) => { tata[k] = TATA[k]; mg[i].value = TATA[k]; }); simpanTata(); } }, 'Kembalikan ke ukuran e-Rapor')), h('div', { class: 'ceklis' }, h('label', {}, satu, ' Tanda tangan harus sehalaman dengan nilai')), h('button', { class: 'utama', onclick: e => sibuk(e.currentTarget, lihat) }, 'Lihat rapor'), h('p', { class: 'ket' }, 'Di jendela cetak browser, samakan ukuran kertasnya, pilih margin Tidak ada, dan matikan Header dan footer. Jarak tepinya sudah diatur di sini.'))]);
};
/* Margin dalam mm. Angka awalnya jarak tepi pada PDF e-Rapor; mengubahnya menggeser semua isi halaman. */
const TATA = { atas: 6, bawah: 7, kiri: 10, satukan: true }, BATAS_TEPI = { atas: [0, 30], bawah: [0, 40], kiri: [3, 15] };
let LEBAR = 210, TINGGI = 297, TEPI = TATA;
function ukuranKertas(k, tata){
  TEPI = tata || TATA;
  LEBAR = k === 'F4' ? 215 : 210; TINGGI = k === 'F4' ? 330 : 297;
  let st = $('#kertas'); if (!st){ st = h('style', { id: 'kertas' }); document.head.append(st); }
  const u = k === 'F4' ? ['215mm', '330mm'] : ['210mm', '297mm']; st.textContent = '@page{size:' + u.join(' ') + ';margin:0}:root{--lebar:' + u[0] + ';--tinggi:' + u[1] + ';--geser-x:' + (TEPI.kiri - TATA.kiri) + 'mm;--geser-y:' + (TEPI.atas - TATA.atas) + 'mm}';
}
const gbr = (src, alt) => { const i = h('img', { src, alt }); i.onerror = () => i.remove(); return i; };
/* Semua angka di bawah ini diukur dari PDF e-Rapor SMP resmi (A4, milimeter dari sudut kiri atas):
   hurufnya DejaVu Sans Condensed, garis 0,2 mm, dan arsiran judul #f8f8ff. y selalu garis dasar huruf.
   Halaman digambar sebagai SVG (1 satuan = 0,1 mm, supaya browser tidak membulatkan ukuran huruf) dan baris dipotong memakai lebar huruf dari font-nya sendiri (LH: huruf 32-255,
   seperseribu ukuran huruf), jadi hasilnya sama di semua browser dan sama dengan cara e-Rapor memotong baris. */
const LH = ['11e16819e2f223c3572be0f715f15f1c22f211e14511e12f23c23c23c23c23c23c23c23c23c23c12f12f2f22f22f21de3842672692742b52382062b92a510910924e1f53082a12c421e2c427123b22529326737a26822526815f12f15f2f21c21c222723b1ef23b22a13c23b23a0fa0fa2090fa36c23a22623b23b1721d516123a2142e02142141d823c12f23c2f200000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000011e16823c23c23c23c12f1c21c23841a82262f21453841c21c22f21681681c223c23c11e1c21681a82263683683681de26726726726726726736c2742382382382381091091091092b92a12c42c42c42c42c42f22c42932932932932252202372272272272272272273731ef22a22a22a22a0fa0fa0fa0fa22623a2262262262262262f222623a23a23a23a21423b214', '13919a1d52f227238531111319b19b1d62f21561761561492722722722722722722722722722721681682f22f22f220a3842b82ae2942eb2672672e22f114e14e2b923d3802f12fd2932fd2b52882662da2b83e12b628b28c19b14919b2f21c21c225f2842152842621872842811341342561343aa28126a2842841bc2181ae28124a33f24424a20b2811492812f200000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000013919a27227223c2721491c21c23841fb2452f21763841c21c22f218a18a1c229623c1561c218a1fb2453a43a43a420a2b82b82b82b82b82b83d029426726726726714e14e14e14e2f22f12fd2fd2fd2fd2fd2f22fd2da2da2da2da28b29828725f25f25f25f25f25f3af21526226226226213413413413426a28126a26a26a26a26a2f226a28128128128124a28424a'], LHX = { '–': [450, 450], '—': [900, 900], '‘': [286, 342], '’': [286, 342], '‚': [286, 342], '‛': [286, 342], '“': [466, 591], '”': [466, 591], '•': [531, 575], '…': [900, 900] };
function lebarTeks(t, pt, b){ let n = 0; for (const c of String(t)){ const k = c.charCodeAt(0) - 32; n += k >= 0 && k < 224 ? parseInt(LH[b ? 1 : 0].substr(k * 3, 3), 16) || 600 : (LHX[c] || [600, 700])[b ? 1 : 0]; } return n / 1000 * pt * 0.352778; }
const sv = (tag, a, isi) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(a).forEach(k => { if (a[k] != null) e.setAttribute(k, typeof a[k] === 'number' ? Math.round(a[k] * 1000) / 1000 : a[k]); }); if (isi != null) e.textContent = isi; return e; };
/* o: b tebal, u garis bawah, c rata tengah, r rata kanan, k huruf kaki halaman, ws tambahan spasi antarkata (rata kiri-kanan) */
function tl(x, y, pt, teks, o){
  o = o || {}; teks = teks == null ? '' : String(teks); const l = o.k ? teks.length * 0.6 * pt * 0.352778 : lebarTeks(teks, pt, o.b), x0 = o.c ? x - l / 2 : o.r ? x - l : x;
  const e = sv('text', { x: x0 * 10, y: y * 10, 'font-size': pt * 3.52778, class: (o.b ? 'b' : '') + (o.k ? ' kaki' : '') || null }, o.ws ? null : teks);
  if (o.ws){ let xx = x0; teks.split(' ').forEach((k, i, z) => { const kt2 = k + (i < z.length - 1 ? ' ' : ''); e.append(sv('tspan', { x: xx * 10 }, kt2)); xx += lebarTeks(kt2, pt, o.b) + o.ws; }); }
  return o.u ? [e, sv('rect', { x: x0 * 10, y: y * 10 + 0.221 * pt, width: l * 10, height: 0.157 * pt })] : e;
}
const kt = (x, y, w, t, isi) => sv('rect', { x: x * 10, y: y * 10, width: w * 10, height: t * 10, class: isi ? 'kt arsir' : 'kt' });
const grs = (x0, x1, y) => sv('line', { x1: x0 * 10, x2: x1 * 10, y1: y * 10, y2: y * 10, class: 'kt' });
/* Memotong teks menjadi baris selebar w. Tiap unsur isi adalah satu alinea. */
function potongBaris(isi, w, pt, b){
  const out = [];
  isi.forEach(al => {
    let br = ''; const kata = String(al || '').split(' ');
    kata.forEach((k, i) => {
      const coba = i ? br + ' ' + k : k; if (!i || lebarTeks(coba, pt, b) <= w){ br = coba; } else { out.push({ t: br, penuh: true }); br = k; }
      while (lebarTeks(br, pt, b) > w && br.indexOf(' ') < 0){ let n = br.length - 1; while (n > 1 && lebarTeks(br.slice(0, n), pt, b) > w) n--; out.push({ t: br.slice(0, n), penuh: false }); br = br.slice(n); }
    });
    out.push({ t: br, penuh: false });
  });
  return out;
}
/* Menggambar baris-baris itu mulai garis dasar y. rata = rata kiri-kanan kecuali baris terakhir alinea. */
const tulisBaris = (br, x, y, w, pt, jarak, rata) => br.map((b, i) => { if (!b.t) return null; const n = b.t.split(' ').length - 1; return tl(x, y + i * jarak, pt, b.t, { ws: rata && b.penuh && n ? (w - lebarTeks(b.t, pt)) / n : 0 }); });
const kertasBaru = (...isi) => { const g = sv('svg', { viewBox: ((210 - LEBAR) * 5 - (TEPI.kiri - TATA.kiri) * 10) + ' ' + (TATA.atas - TEPI.atas) * 10 + ' ' + LEBAR * 10 + ' ' + TINGGI * 10 }); tambah(g, isi); return h('section', { class: 'hal' }, g); };
const tgl2 = t => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t || ''); return m ? m[3] + ' ' + BULAN[m[2] - 1] + ' ' + m[1] : ''; };
const tempatTanggal = t => (D.sekolah.kota || '....................') + ', ' + (tgl2(t) || '....................');
const titik = n => new Array(n + 1).join('.');

/* Isian yang lebih panjang dari barisnya dikecilkan hurufnya supaya tidak keluar kertas. */
const muatHuruf = (teks, pt, w, b) => Math.min(pt, pt * w / (lebarTeks(teks == null ? '' : teks, pt, b) || 1));
function halSampul(s){
  const lk = Math.min(196, Math.max(120, s.nama.length * 4.5));
  const g = (src, alt, y) => h('div', { class: 'lambang', style: 'top:' + y + 'mm' }, gbr(src, alt)), t = (y, pt, teks) => tl(105, y, pt, teks, { b: 1, c: 1 });
  const hal = kertasBaru(t(85.12, 20, 'SEKOLAH MENENGAH PERTAMA'), t(95.12, 20, '( SMP )'),
    t(178.69, 16, 'Nama Peserta Didik'), kt(105 - lk / 2, 182, lk, 10), t(188.69, muatHuruf(s.nama, 16, 190, 1), s.nama), t(208.69, 16, 'NISN / NIS'), kt(45, 212, 120, 12), t(219.69, 16, (s.nisn || '-') + ' / ' + (s.nis || '-')),
    t(245.41, 18, 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'), t(256.9, 18, 'REPUBLIK INDONESIA'));
  hal.append(g('logo-pemda.png', 'Logo pemerintah daerah', 20), g(K.LOGO, 'Logo sekolah', 110)); return hal;
}
function halSekolah(){
  const q = D.sekolah, br = [[50.38, 'Nama Sekolah', q.nama], [59.38, 'NPSN', q.npsn], [69.38, 'NIS/NSS/NDS', '-'], [79.38, 'Alamat Sekolah', q.alamat], [88.38, 'Kelurahan / Desa', q.desa], [98.38, 'Kecamatan', q.kecamatan], [108.38, 'Kota/Kabupaten', q.kabupaten], [118.38, 'Provinsi', q.provinsi], [128.38, 'Website', q.website], [138.38, 'E-mail', q.email]];
  return kertasBaru(tl(105, 25.69, 16, 'SEKOLAH MENENGAH PERTAMA', { b: 1, c: 1 }), tl(105, 33.69, 16, '( SMP )', { b: 1, c: 1 }), ...br.map(x => [tl(31, x[0], 13, x[1]), tl(71, x[0], 13, ':'), tl(76, x[0], muatHuruf(x[2], 13, 124), x[2] || '-')]));
}
function halIdentitas(s){
  const b = s.biodata || {}, jk = s.jk === 'L' ? 'Laki-Laki' : s.jk === 'P' ? 'Perempuan' : '';
  const br = [[40.66, '1.', 'Nama Lengkap Peserta Didik', s.nama], [47.66, '2.', 'Nomor Induk/NISN', (s.nis || '-') + ' / ' + (s.nisn || '-')], [54.66, '3.', 'Tempat ,Tanggal Lahir', [b.tempat_lahir, tgl2(b.tanggal_lahir)].filter(Boolean).join(', ')], [61.66, '4.', 'Jenis Kelamin', jk], [68.66, '5.', 'Agama', b.agama], [75.66, '6.', 'Status dalam Keluarga', b.status_keluarga], [82.66, '7.', 'Anak ke', b.anak_ke], [89.16, '8.', 'Alamat Peserta Didik', b.alamat], [96.66, '9.', 'Nomor Telepon Rumah', b.telepon], [103.66, '10.', 'Sekolah Asal', b.sekolah_asal],
    [110.66, '11.', 'Diterima di sekolah ini', ''], [117.66, '', 'Di kelas', b.kelas_masuk], [124.66, '', 'Pada tanggal', tgl2(b.tanggal_masuk)], [131.66, '12.', 'Nama Orang Tua', null], [138.66, '', 'a. Ayah', b.ayah], [145.66, '', 'b. Ibu', b.ibu], [152.16, '13.', 'Alamat Orang Tua', b.alamat], [159.66, '', 'Nomor Telepon Rumah', ''], [166.66, '14.', 'Pekerjaan Orang Tua :', null], [173.66, '', 'a. Ayah', b.kerja_ayah], [180.66, '', 'b. Ibu', b.kerja_ibu], [187.66, '15.', 'Nama Wali Siswa', b.wali], [194.16, '16.', 'Alamat Wali Peserta Didik', ''], [207.66, '', 'Nomor Telepon Rumah', ''], [214.66, '17.', 'Pekerjaan Wali Peserta Didik', b.kerja_wali]];
  const foto = sv('g', { fill: '#a6a6a6', transform: 'scale(10) translate(66.5 226)' }); foto.append(sv('ellipse', { cx: 15, cy: 11.5, rx: 5.5, ry: 7.2 }), sv('path', { d: 'M11.500 15h7v5.500c1.500 2.500 7 3.500 11.500 5V40H0V25.500c4.500-1.500 10-2.500 11.500-5z' }));
  return kertasBaru(tl(105, 25.38, 13, 'IDENTITAS PESERTA DIDIK', { b: 1, c: 1 }), ...br.map(x => [x[1] ? tl(21, x[0], 11, x[1]) : null, tl(31, x[0], 11, x[2]), x[3] === null ? null : tl(86, x[0], 11, ':'), x[3] ? isian(91, x[0], x[3]) : null]),
    foto, tl(115, 231.16, 11, tempatTanggal(b.tanggal_masuk || D.semester.tanggal_rapor)), tl(115, 235.16, 11, 'Kepala Sekolah'), tl(115, 258.06, 10, D.sekolah.kepsek || titik(38), { b: 1, u: 1 }), tl(115, 262.06, 10, 'NIP. ' + (D.sekolah.kepsek_nip || '-'), { b: 1 }));
}
/* Isian identitas: satu baris, atau dua baris huruf 8 kalau terlalu panjang (biasanya alamat). */
function isian(x, y, teks){
  const pt = muatHuruf(teks, 11, 109); if (pt >= 8.5) return tl(x, y, pt, teks);
  const br = potongBaris([teks], 109, 8), dua = br.length > 2 ? [br[0].t, br.slice(1).map(b => b.t).join(' ')] : br.map(b => b.t);
  return dua.map((t, i) => tl(x, y - 1.4 + i * 3.2, muatHuruf(t, 8, 109), t));
}
const namaKosong = y => [tl(21, y, 11, 'Nama Peserta Didik'), tl(61, y, 11, ':'), tl(66, y, 11, titik(51))];
function halKeluar(){
  const J = (x, ys, a) => a.map((t, i) => tl(x, ys + i * 6, 11, t, { b: 1, c: 1 })), kolom = [[20, 25], [45, 30], [75, 50], [125, 65]];
  return kertasBaru(tl(105, 25.38, 13, 'KETERANGAN PINDAH SEKOLAH', { b: 1, c: 1 }), namaKosong(38.16), kt(20, 46, 170, 8, 1), tl(105, 51.16, 11, 'KELUAR', { b: 1, c: 1 }), ...kolom.map(k => kt(k[0], 54, k[1], 21, 1)),
    J(32.5, 65.66, ['Tanggal']), J(60, 61.16, ['Kelas yang', 'ditinggalkan']), J(100, 58.16, ['Sebab-sebab Keluar', 'atau Atas Permintaan', '(Tertulis)']), J(157.5, 58.16, ['Tanda Tangan Kepala Sekolah,', 'Stempel Sekolah, dan Tanda', 'Tangan Orang Tua/Wali']),
    ...[75, 138, 201].map((y, i) => [kolom.map(k => kt(k[0], y, k[1], 63)), tl(i ? 131 : 130, y + 6.16, 11, titik(29) + ',' + titik(11)), tl(130, y + 12.16, 11, 'Kepala Sekolah,'), tl(130, y + 30.16, 11, titik(54), { u: 1 }), tl(130, y + 36.16, 11, 'NIP.'), tl(130, y + 44.16, 11, 'Orang Tua/Wali,'), tl(130, y + 59.16, 11, titik(54), { u: 1 })]));
}
function halMasuk(){
  const it = [[9.16, '1.', 'Nama Siswa', 1], [17.66, '2.', 'Nomor Induk', 1], [25.16, '3.', 'Nama Sekolah', 1], [32.66, '4.', 'Masuk di Sekolah ini:', 0], [39.66, '', 'a. Tanggal', 1], [46.66, '', 'b. Di Kelas', 1], [54.16, '5.', 'Tahun Ajaran', 1]], kolom = [[20, 10], [30, 53], [83, 53], [136, 54]];
  return kertasBaru(tl(105, 25.38, 13, 'KETERANGAN PINDAH SEKOLAH', { b: 1, c: 1 }), namaKosong(40.66), kt(20, 50, 10, 8), kt(30, 50, 160, 8, 1), tl(25, 55.27, 12, 'NO', { b: 1, c: 1 }), tl(110, 55.27, 12, 'MASUK', { b: 1, c: 1 }),
    ...[58, 123, 188].map(y => [kolom.map(k => kt(k[0], y, k[1], 65)), it.map(x => [x[1] ? tl(23.34, y + x[0], 11, x[1]) : null, tl(32.11, y + x[0], 11, x[2]), x[3] ? tl(85.11, y + x[0], 11, '______________________') : null]), tl(138.11, y + 9.16, 11, titik(28) + ',' + titik(11)), tl(138.11, y + 17.66, 11, 'Kepala Sekolah,'), tl(138.11, y + 46.66, 11, titik(28) + ',' + titik(11), { u: 1 }), tl(138.11, y + 53.16, 11, 'NIP.')]));
}
/* Halaman nilai disusun dan dibagi sendiri per lembar, dengan aturan pindah halaman yang sama dengan e-Rapor. */
function halNilai(w, s, r, ps, awal){
  let a = susunNilai(s, r, ps, awal, false);
  if (TEPI.satukan && !a.sehalaman){ const b = susunNilai(s, r, ps, awal, true); if (b.sehalaman) a = b; }   // baris nilai terakhir ikut pindah ke lembar tanda tangan
  tambah(w, a.lembar); return a.sehalaman;
}
function susunNilai(s, r, ps, awal, paksa){
  const semua = []; let barisDi = null;
  const t = SMT(D.semester.semester_id), wl = IX.walas[r.rombel_id + '|' + s.pd_id] || {}, fase = r.tingkat >= 7 && r.tingkat <= 9 ? 'D' : '-', kaki = TINGGI - 13 - (TEPI.atas - TATA.atas) - (TEPI.bawah - TATA.bawah); let no = awal, hal, y;
  const taruh = (...a) => tambah(hal, a), judul = (x, l, yy, teks) => [kt(x, yy, l, 8, 1), tl(x + l / 2, yy + 5.06, 10, teks, { b: 1, c: 1 })];
  const lembar = () => {
    const sec = kertasBaru(); semua.push(sec); hal = sec.firstChild;
    [['Nama Murid', s.nama, 'Kelas', r.nama], ['NIS/NISN', (s.nis || '-') + ' / ' + (s.nisn || '-'), 'Fase', fase], ['Sekolah', D.sekolah.nama, 'Semester', t.smt], ['Alamat', D.sekolah.alamat || '-', 'Tahun Ajaran', t.ta]].forEach((x, i) => { const b = 8.56 + i * 5; taruh(tl(11, b, 10, x[0]), tl(47, b, 10, ':'), tl(50, b, 10, x[1]), tl(148, b, 10, x[2]), tl(178, b, 10, ':'), tl(181, b, 10, x[3])); });
    taruh(grs(10, 200, 27), grs(10, 205, kaki), tl(11, kaki + 5.79, 7.5, r.nama + '  | ' + s.nama + ' | ' + (s.nis || s.nisn || ''), { k: 1 }), tl(204, kaki + 5.79, 7.5, 'Halaman   : ' + no++, { r: 1, k: 1 }));
  };
  const kepalaTabel = yy => { taruh([[10, 10], [20, 40], [60, 20], [80, 120]].map(k => kt(k[0], yy, k[1], 8, 1)), tl(11, yy + 5.06, 10, 'No', { b: 1 }), tl(40, yy + 5.06, 10, 'Mata Pelajaran', { b: 1, c: 1 }), tl(70, yy + 5.06, 10, 'Nilai Akhir', { b: 1, c: 1 }), tl(140, yy + 5.06, 10, 'Capaian Kompetensi', { b: 1, c: 1 })); y = yy + 8; };
  lembar(); taruh(tl(105, 36.27, 12, 'LAPORAN HASIL BELAJAR ', { b: 1, c: 1 })); kepalaTabel(42);
  const grup = ['Wajib', 'Pilihan'].map(k => [k, ps.filter(p => ikut(p, s.pd_id) && kelompokMapel(Object.assign({ kunci: p.mapel_kunci }, infoMapel(p))) === k)]).filter(x => x[1].length);
  grup.forEach(([k, g], gi) => {
    const akhir = i => paksa && gi === grup.length - 1 && i === g.length - 1;
    if (y > kaki - 12 || akhir(0)){ lembar(); kepalaTabel(31); }
    taruh(kt(10, y, 190, 6), tl(11, y + 3.95, 9, 'Mata Pelajaran ' + k, { b: 1 })); y += 6;
    g.forEach((p, i) => {
      const n = IX.nilai[p.pemb_id + '|' + s.pd_id], ket = deskripsi(n).split(/\s+(?=Perlu (?:peningkatan|penguatan) dalam )/).filter(Boolean);
      if (ket.length === 1 && /^Perlu (peningkatan|penguatan) dalam /.test(ket[0])) ket.unshift('');   // e-Rapor menyisakan baris kosong di atasnya
      const cp = potongBaris(ket, 118, 9), nm = potongBaris([infoMapel(p).nama_rapor], 38, 9), nb = nm.length, t2 = Math.max(ket.length ? cp.length * 4 + 4 : 0, nb * 4 + 4);
      if (y + t2 > kaki + 0.5 || akhir(i) && i){ lembar(); kepalaTabel(31); }
      barisDi = hal;
      taruh(kt(10, y, 10, t2), kt(20, y, 40, t2), kt(60, y, 20, t2), kt(80, y, 120, t2), tl(15, y + t2 / 2 + 0.95, 9, i + 1, { c: 1 }), tulisBaris(nm, 21, y + (t2 - 4 * nb) / 2 + 1.95, 38, 9, 4), adaNilai(n) ? tl(70, y + t2 / 2 + 0.95, 9, n.nilai, { c: 1 }) : null, tulisBaris(cp, 81, y + 3.7, 118, 9, 3.5, true)); y += t2;
    });
  });
  /* Blok pindah utuh ke lembar berikutnya kalau tidak muat. */
  const muat = (jarak, tinggi, atas) => { if (y + jarak + tinggi > kaki + 0.5){ lembar(); y = atas; } else y += jarak; };
  const tk = teksKoku(r, wl), kb = tk ? potongBaris(tk.split('\n'), 184, 9) : [], tkoku = Math.max(25, kb.length * 4 + 5);
  muat(5, 8 + tkoku, 33); taruh(judul(10, 190, y, 'Kokurikuler'), kt(10, y + 8, 190, tkoku), tulisBaris(kb, 13, y + 14.2, 184, 9, 3.5)); y += 8 + tkoku;

  const eks = D.rombel.filter(x => x.jenis === '51' && siswaDi(x.rombel_id).some(q => q.pd_id === s.pd_id)).map(x => { const e = IX.ekskul[x.rombel_id + '|' + s.pd_id] || {}; return [x.nama, e.ket || e.predikat || '']; }); while (eks.length < 2) eks.push(['', '']);
  const be = eks.map(x => { const a = potongBaris([x[0]], 48, 10), b = potongBaris([x[1]], 130, 9); return { a, b, t: Math.max(a.length, b.length) * 4 + 2 }; });
  muat(5, 7 + be.reduce((a, x) => a + x.t, 0), 33);
  taruh([[10, 8, 'No'], [18, 50, 'Ekstrakurikuler'], [68, 132, 'Keterangan ']].map(k => [kt(k[0], y, k[1], 7, 1), tl(k[0] + k[1] / 2, y + 4.56, 10, k[2], { b: 1, c: 1 })])); y += 7;
  be.forEach((x, i) => { taruh(kt(10, y, 8, x.t), kt(18, y, 50, x.t), kt(68, y, 132, x.t), tl(14, y + x.t / 2 + 1.06, 10, i + 1, { c: 1 }), tulisBaris(x.a, 19, y + 4.06, 48, 10, 4), tulisBaris(x.b, 69, y + 4.06, 130, 9, 4)); y += x.t; });

  muat(4, 29, 35); taruh(judul(10, 53, y, 'Ketidakhadiran'), judul(68, 132, y, 'Catatan Wali Kelas'), kt(68, y + 8, 132, 21));
  [['Sakit', wl.sakit], ['Izin', wl.izin], ['Tanpa Keterangan', wl.alpa]].forEach((x, i) => { const a = y + 8 + i * 7; taruh(kt(10, a, 32, 7), kt(42, a, 21, 7), tl(13.72, a + 4.45, 9, x[0]), tl(44.82, a + 4.45, 9, ':'), tl(48.5, a + 4.45, 9, x[1] || 0), tl(53.04, a + 4.45, 9, 'hari')); });
  if (rapi(wl.catatan)){ const c = potongBaris([rapi(wl.catatan)], 130, 9), j = c.length > 4 ? 3.5 : 4.5; taruh(tulisBaris(c, 69, y + 11.2 + Math.max(0.3, (21 - j * c.length) / 2 - (j === 4.5 ? 1.25 : 0)), 130, 9, j, true)); }
  y += 29;

  if (t.smt === 2){ const kep = { naik: 'Naik ke kelas ' + (r.tingkat + 1), tinggal: 'Tinggal di kelas ' + r.tingkat, lulus: 'Lulus', tidak_lulus: 'Tidak lulus' }[wl.keputusan]; muat(4, 8, 31); const jk = 'Keterangan ' + (r.tingkat >= 9 ? 'Kelulusan' : 'Kenaikan Kelas') + ' : '; taruh(kt(10, y, 190, 8), tl(11, y + 5.06, 10, jk), tl(11 + lebarTeks(jk, 10), y + 5.06, 10, kep || titik(38), { b: !!kep })); y += 8; }

  muat(4, 30 + 37, 31); taruh(judul(10, 190, y, 'Tanggapan Orang Tua/Wali Murid'), kt(10, y + 8, 190, 22)); y += 30;
  const ttd = (x, jabatan, nama, nip) => [tl(x, y + 11.06, 10, jabatan, { c: 1 }), tl(x, y + 32.06, 10, nama || titik(38), { b: !!nama, u: 1, c: 1 }), nip == null ? null : tl(x, y + 36.06, 10, 'NIP  ' + (nip || '-'), { c: 1 })];
  taruh(tl(167.5, y + 7.06, 10, tempatTanggal(D.semester.tanggal_rapor), { c: 1 }), ttd(31, 'Orang Tua Murid', '', null), ttd(95.5, 'Kepala Sekolah', D.sekolah.kepsek, D.sekolah.kepsek_nip || ''), ttd(167.5, 'Wali Kelas', namaGuru(r.ptk_id), (IX.guru[r.ptk_id] || {}).nip || ''));
  return { lembar: semua, sehalaman: barisDi === hal };
}

/* ---------- pengaturan ---------- */
LAYAR.atur = (el, a) => {
  const b = a[0] || 'rapor', bag = [['rapor', 'Rapor'], ['mapel', 'Mata pelajaran'], ['guru', 'Guru dan mapel'], ['akun', 'Akun dan sandi']];
  tambah(el, [h('h1', {}, 'Pengaturan'), h('div', { class: 'sub' }, bag.map(x => h('a', { href: '#atur/' + x[0], 'aria-current': x[0] === b ? 'page' : null }, x[1])))]);
  if (!D.semester){ el.append(h('p', {}, 'Tarik data dari Dapodik dulu.')); return; }
  if (b === 'rapor'){
    const i = f => h('input', { value: D.sekolah[f] || '' }), kep = i('kepsek'), nip = i('kepsek_nip'), kota = i('kota'), web = i('website'), surel = i('email'), tgl = h('input', { type: 'date', value: D.semester.tanggal_rapor || '' }), kun = h('button', { class: D.semester.terkunci ? '' : 'utama', onclick: () => sibuk(kun, () => aturKunci(!D.semester.terkunci)) }, D.semester.terkunci ? 'Buka kunci' : 'Kunci nilai dan TP');
    const cetak = Object.assign({}, D.sekolah.nama_cetak || {}), wali = kelas().map(r => r.ptk_id).filter((x, n, z) => x && z.indexOf(x) === n);
    const nm = wali.map(id => h('input', { value: namaGuru(id) }));
    const btn = h('button', { class: 'utama', onclick: () => sibuk(btn, async () => {
      wali.forEach((id, n) => { cetak[id] = rapi(nm[n].value); });
      await simpanIsian({ kepsek: rapi(kep.value), kepsek_nip: rapi(nip.value), kota: rapi(kota.value), website: rapi(web.value), email: rapi(surel.value), nama_cetak: cetak }, tgl.value || null);
      D.semester.tanggal_rapor = tgl.value || null; rangka(); gambar(); kabar('Pengaturan tersimpan.');
    }) }, 'Simpan pengaturan');
    el.append(h('section', { class: 'tambah kunci-semester' + (D.semester.terkunci ? ' tutup' : '') }, h('div', {}, h('h2', {}, D.semester.terkunci ? 'Nilai dan TP terkunci' : 'Nilai dan TP masih bisa diubah'), h('p', {}, D.semester.terkunci ? 'Tidak ada yang bisa mengubah isian semester ini sampai kuncinya dibuka.' : 'Kunci setelah semua guru selesai mengisi, sebelum mengirim ke Dapodik dan mencetak rapor.')), kun));
    el.append(h('div', { class: 'tambah' }, kolom('Nama kepala sekolah dan gelar', kep), kolom('NIP kepala sekolah', nip), kolom('Tempat penandatanganan', kota, 'Contoh: Bontomanai'), kolom('Tanggal rapor semester ini', tgl), kolom('Website sekolah', web), kolom('E-mail sekolah', surel), wali.length ? h('h2', {}, 'Nama wali kelas di rapor') : null, wali.map((id, n) => kolom((IX.guru[id] || {}).nama || 'Guru', nm[n], 'Tambahkan gelar kalau di Dapodik belum ada')), btn));
  }
  if (b === 'mapel'){
    const br = D.mapel.map(m => ({ m, n: h('input', { value: m.nama_rapor }), u: h('input', { class: 'angka', inputmode: 'numeric', value: m.urut }), t: h('input', { type: 'checkbox', checked: m.tampil, 'aria-label': 'Tampilkan ' + m.nama_rapor }), k: pilihan([['Wajib', 'Wajib'], ['Pilihan', 'Pilihan']], kelompokMapel(m), () => {}, 'Kelompok ' + m.nama_rapor) }));
    const btn = h('button', { class: 'utama', onclick: () => sibuk(btn, async () => { const rows = br.map(x => ({ kunci: x.m.kunci, nama_rapor: rapi(x.n.value) || x.m.nama_rapor, urut: +x.u.value || 50, tampil: x.t.checked })); await panggil('rpr_mapel_simpan', { p_rows: rows }); const kl = {}; br.forEach(x => { kl[x.m.kunci] = x.k.value; }); await simpanIsian({ kelompok: kl }); await muat(); kabar('Mata pelajaran tersimpan.'); }) }, 'Simpan urutan');
    tambah(el, [h('p', { class: 'ket' }, 'Nama dan urutan ini dipakai di rapor cetak. Mapel yang tidak dicentang tidak ikut dicetak dan tidak ikut dikirim.'), h('div', { class: 'gulir' }, h('table', { class: 'buku-nilai isian' }, h('thead', {}, h('tr', {}, h('th', {}, 'Urut'), h('th', {}, 'Nama di rapor'), h('th', {}, 'Kelompok'), h('th', {}, 'Tampil'))), h('tbody', {}, br.map(x => h('tr', {}, h('td', {}, x.u), h('td', {}, x.n), h('td', {}, x.k), h('td', {}, x.t)))))), btn]);
  }
  if (b === 'guru') aturGuru(el);
  if (b === 'akun'){
    const w = h('div', {}, h('p', {}, 'Memuat akun…')); el.append(w);
    const acak = () => { const H = 'abcdefghjkmnpqrstuvwxyz', A = '23456789', r = new Uint32Array(8); crypto.getRandomValues(r); return [].map.call(r, (x, i) => i < 4 ? H[x % H.length] : A[x % A.length]).join(''); };
    const kartu = async rows => { const isi = h('div', { class: 'kartu-akun' }, rows.map(r => h('div', {}, h('b', {}, r.nama), h('span', {}, 'Nama pengguna: ', h('code', {}, r.username)), h('span', {}, 'Kata sandi: ', h('code', {}, r.sandi)))));
      await dialog('Kartu masuk guru', [h('p', {}, 'Kata sandi hanya tampil sekali ini. Cetak atau catat sekarang, lalu bagikan ke guru masing-masing.'), isi], [{ teks: 'Cetak kartu', nilai: () => { kosongkan($('#cetak')).append(h('section', { class: 'hal bebas' }, h('h2', {}, 'Kartu masuk ' + K.NAMA), isi.cloneNode(true))); ukuranKertas('A4'); document.body.classList.add('mencetak'); window.print(); document.body.classList.remove('mencetak'); } }, { teks: 'Sudah dicatat', utama: true }], true); kosongkan($('#cetak')); };
    sibuk(null, async () => {
      const ak = await panggil('rpr_akun_daftar'), punya = {}; ak.forEach(x => { if (x.ptk_id) punya[x.ptk_id] = x; });
      const ngajar = {}; D.pembelajaran.forEach(p => { if (p.ptk_id) ngajar[p.ptk_id] = 1; }); D.rombel.forEach(r => { if (r.ptk_id) ngajar[r.ptk_id] = 1; });
      const belum = D.guru.filter(g => ngajar[g.ptk_id] && !punya[g.ptk_id]);
      const btn = h('button', { class: 'utama', onclick: () => sibuk(btn, async () => {
        const pakai = {}; ak.forEach(x => { pakai[x.username] = 1; });
        const rows = belum.map(g => { const k = g.nama.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(x => x.length > 2 && ['muh', 'drs', 'dra', 'haji'].indexOf(x) < 0); let u = (k[0] || 'guru'), n = 1; const d = u; while (pakai[u] || u.length < 3) u = (k[1] && n === 1 ? d + '.' + k[1] : d + n), n++; pakai[u] = 1; return { username: u, nama: g.nama, peran: 'guru', ptk_id: g.ptk_id, sandi: acak() }; });
        await panggil('rpr_akun_simpan', { p_rows: rows }); await kartu(rows); gambar();
      }) }, 'Buatkan akun untuk ' + belum.length + ' guru');
      tambah(kosongkan(w), [belum.length ? h('div', { class: 'tambah' }, h('p', {}, 'Belum punya akun: ' + belum.map(g => g.nama).join(', ') + '.'), btn) : h('p', { class: 'catatan hijau' }, 'Semua guru yang mengajar sudah punya akun.'),
        ak.some(x => x.peran === 'guru' && x.aktif) ? h('div', { class: 'alat' }, h('button', { onclick: async e => { const bt = e.currentTarget, g = ak.filter(x => x.peran === 'guru' && x.aktif); if (!await tanya('Buat ulang sandi semua guru?', 'Sandi lama ' + g.length + ' guru langsung tidak berlaku. Kartu sandi yang baru muncul setelah ini, dan hanya sekali.', 'Buat ulang semua', true)) return; await sibuk(bt, async () => { const rows = g.map(x => ({ id: x.id, nama: x.nama, username: x.username, sandi: acak() })); await panggil('rpr_akun_simpan', { p_rows: rows.map(x => ({ id: x.id, sandi: x.sandi })) }); await kartu(rows); }); } }, 'Buat ulang sandi semua guru')) : null,
        h('ul', { class: 'daftar' }, ak.map(x => h('li', { class: x.aktif ? '' : 'mati' }, h('div', {}, h('b', {}, x.nama), h('span', {}, x.username + (x.peran === 'operator' ? ', operator' : '') + (x.aktif ? '' : ', nonaktif'))), x.id === D.akun.id ? null : [
          h('button', { onclick: async () => {
            const u = h('input', { value: x.username, autocapitalize: 'none' }), p = h('input', { placeholder: 'Kosongkan untuk dibuatkan acak', autocomplete: 'off' }), gl = h('p', { class: 'merah', role: 'alert' });
            if (!await dialog('Akun ' + x.nama, [kolom('Nama pengguna', u), kolom('Kata sandi baru', p, 'Minimal 8 karakter. Sandi lamanya langsung tidak berlaku'), gl], [{ teks: 'Batal', nilai: () => false }, { teks: 'Simpan', utama: true, nilai: () => { if (p.value && p.value.length < 8){ gl.textContent = 'Minimal 8 karakter.'; return undefined; } return true; } }])) return;
            await sibuk(null, async () => { const s = p.value || acak(), un = u.value.trim().toLowerCase(); await panggil('rpr_akun_simpan', { p_rows: [{ id: x.id, username: un, sandi: s }] }); await kartu([{ nama: x.nama, username: un, sandi: s }]); gambar(); }); } }, 'Ganti nama pengguna atau sandi'),
          h('button', { onclick: () => sibuk(null, async () => { await panggil('rpr_akun_simpan', { p_rows: [{ id: x.id, aktif: !x.aktif }] }); gambar(); }) }, x.aktif ? 'Nonaktifkan' : 'Aktifkan')])))]);
    });
  }
};

/* Guru yang belum ada di Dapodik, dan siapa mengampu mapel apa. */
const guruLokal = g => /^lokal-/.test(g.ptk_id);
function aturGuru(el){
  const lokal = D.guru.filter(guruLokal), form = async (g) => {
    const n = h('input', { value: g ? g.nama : '' }), nip = h('input', { value: g ? g.nip : '' });
    if (!await dialog(g ? 'Ubah guru tambahan' : 'Tambah guru', [kolom('Nama lengkap dan gelar', n), kolom('NIP', nip, 'Boleh dikosongkan')], [{ teks: 'Batal', nilai: () => false }, { teks: 'Simpan', utama: true }])) return;
    await sibuk(null, async () => { await panggil('rpr_guru_simpan', { p_id: g ? g.ptk_id : null, p_nama: n.value, p_nip: nip.value }); await muat(); kabar(g ? 'Perubahan tersimpan.' : 'Guru ditambahkan. Atur mapelnya di bawah, lalu buatkan akunnya.'); });
  };
  const gabungkan = async g => {
    const calon = D.guru.filter(x => !guruLokal(x)), p = pilihan(calon.map(x => [x.ptk_id, x.nama]), '', () => {}, 'Guru di Dapodik');
    if (await dialog(g.nama + ' sudah masuk Dapodik?', [h('p', {}, 'Pilih namanya dari Dapodik. Akun dan mapelnya dipindahkan ke data itu, sandinya tetap sama.'), kolom('Nama di Dapodik', p)], [{ teks: 'Batal', nilai: () => false }, { teks: 'Gabungkan', utama: true }])) await sibuk(null, async () => { await panggil('rpr_guru_gabung', { p_lokal: g.ptk_id, p_dapodik: p.value }); await muat(); kabar('Data guru sudah digabung.'); });
  };
  tambah(el, [h('h2', {}, 'Guru tambahan'), h('p', { class: 'ket' }, 'Untuk guru yang belum terdaftar di Dapodik, supaya tidak perlu memakai akun guru lain.'),
    h('ul', { class: 'daftar' }, lokal.map(g => h('li', {}, h('div', {}, h('b', {}, g.nama), h('span', {}, g.nip ? 'NIP ' + g.nip : 'Belum ada di Dapodik')), h('button', { onclick: () => form(g) }, 'Ubah'), h('button', { onclick: () => gabungkan(g) }, 'Sudah masuk Dapodik'), h('button', { class: 'bahaya', onclick: async () => { if (await tanya('Hapus ' + g.nama + '?', 'Akunnya ikut dihapus dan mapelnya kembali ke guru di Dapodik. Nilai yang sudah diisi tetap ada.', 'Hapus', true)) await sibuk(null, async () => { await panggil('rpr_guru_hapus', { p_id: g.ptk_id }); await muat(); }); } }, 'Hapus')))),
    h('button', { class: 'utama', onclick: () => form(null) }, 'Tambah guru'), h('h2', { class: 'jarak' }, 'Mapel yang diampu'), h('p', { class: 'ket' }, 'Guru yang dipilih di sini yang bisa mengisi TP dan nilainya. Data di Dapodik tidak berubah, dan pilihan ini tetap berlaku setelah Tarik data.')]);
  const semua = D.pembelajaran.filter(p => infoMapel(p).tampil && IX.rombel[p.rombel_id]), rb = D.rombel.filter(r => semua.some(p => p.rombel_id === r.rombel_id)), ubahan = {};
  const wadah = h('div', { class: 'gulir' }), btn = h('button', { class: 'utama', onclick: () => sibuk(btn, async () => { const rows = Object.keys(ubahan).map(k => ({ pemb_id: k, ptk_id: ubahan[k] || null })); if (!rows.length) throw new Error('Belum ada yang diubah.'); await panggil('rpr_pengampu_simpan', { p_rows: rows }); await muat(); kabar('Pengampu mapel tersimpan.'); }) }, 'Simpan pengampu');
  const isi = id => { kosongkan(wadah).append(h('table', { class: 'buku-nilai' }, h('thead', {}, h('tr', {}, ['Kelas', 'Mata pelajaran', 'Guru di Dapodik', 'Pengampu di aplikasi ini'].map(x => h('th', {}, x)))), h('tbody', {}, semua.filter(p => !id || p.rombel_id === id).sort((x, y) => IX.rombel[x.rombel_id].tingkat - IX.rombel[y.rombel_id].tingkat || IX.rombel[x.rombel_id].nama.localeCompare(IX.rombel[y.rombel_id].nama) || infoMapel(x).urut - infoMapel(y).urut).map(p => {
    const asal = p.ptk_dapodik === undefined ? p.ptk_id : p.ptk_dapodik, kini = p.pemb_id in ubahan ? ubahan[p.pemb_id] : (p.ptk_id || ''), beda = h('small', { class: 'merah' }, kini !== (asal || '') ? 'diganti' : '');
    return h('tr', {}, h('td', {}, IX.rombel[p.rombel_id].nama), h('th', {}, infoMapel(p).nama_rapor), h('td', {}, (IX.guru[asal] || {}).nama || '-'), h('td', {}, pilihan([['', 'Belum ada']].concat(D.guru.map(g => [g.ptk_id, g.nama + (guruLokal(g) ? ' (tambahan)' : '')])), kini, v => { ubahan[p.pemb_id] = v; beda.textContent = v !== (asal || '') ? 'diganti' : ''; }, 'Pengampu ' + infoMapel(p).nama_rapor), ' ', beda)); })))); };
  tambah(el, [pilihan([['', 'Semua kelas']].concat(rb.map(r => [r.rombel_id, r.nama])), '', isi, 'Kelas'), wadah, btn]); isi('');
}

window.addEventListener('DOMContentLoaded', () => { if (token) muat().catch(e => { if (e.message !== 'SESI_HABIS') layarMasuk(e.message); }); else layarMasuk(); });
