'use strict';
/* Menu Dapodik: tarik data, bandingkan nilai, ambil nilai, dan kirim nilai.
   Semua permintaan lewat jembatan lokal (Buka-Wassele.bat), jadi hanya jalan di komputer Dapodik.
   Aturan yang dijaga:
   - Dapodik selalu dibaca dulu. Nilai yang sudah ada diperbarui di baris yang sama, tidak dibuat dobel.
   - Isi Dapodik dicadangkan ke file sebelum ada satu nilai pun yang dikirim.
   - Nilai dikirim satu per satu, lalu dibaca ulang untuk memastikan benar-benar tersimpan. */
async function jembatan(ep, opsi){
  let r, t;
  try { r = await fetch('/api/' + ep, Object.assign({ cache: 'no-store' }, opsi, { headers: { 'X-Wassele': '1' } })); t = await r.text(); }
  catch (e){ throw new Error('Jembatan terputus. Pastikan jendela hitam Buka-Wassele masih terbuka.'); }
  let j = null; try { j = JSON.parse(t); } catch (e){}
  if (!r.ok || !j || j.success === false){
    const g = new Error((j && (j.error || j.message)) || (r.status === 404 ? 'Dapodik ini tidak punya layanan ' + ep.split('?')[0] : 'Dapodik menjawab tidak jelas (' + r.status + ')'));
    g.sementara = !j || r.status >= 500; throw g;
  }
  return j;
}
async function dapo(ep, sem, q){
  const j = await jembatan(ep + '?semester_id=' + sem + (q || ''));
  const rows = Array.isArray(j) ? j : Array.isArray(j.rows) ? j.rows : j.rows && typeof j.rows === 'object' ? [j.rows] : [];
  if (j.results != null && Array.isArray(j.rows) && rows.length < +j.results) throw new Error('Data ' + ep + ' dari Dapodik terpotong. Coba lagi.');
  return rows;
}
const bersih = v => { const t = rapi(v); return /^(null|-)$/i.test(t) ? '' : t; };
const URUT = [[/agama/i, 1], [/pancasila/i, 2], [/bahasa indonesia/i, 3], [/matematika/i, 4], [/alam|\bipa\b/i, 5], [/sosial|\bips\b/i, 6], [/bahasa inggris/i, 7], [/jasmani|pjok/i, 8], [/koding|artifisial/i, 30], [/muatan lokal|daerah|makassar/i, 11], [/seni|prakarya|musik|tari|rupa|teater/i, 9], [/informatika/i, 10]];

function ubahBentuk(sek, gtk, pd, rombel, sem){
  const idGuru = {}, guru = gtk.map(g => { if (g.ptk_terdaftar_id) idGuru[g.ptk_terdaftar_id] = g.ptk_id; return { ptk_id: g.ptk_id, nama: bersih(g.nama), nip: bersih(g.nip), jenis: bersih(g.jenis_ptk_id_str) }; }).filter(g => g.ptk_id && g.nama);
  const ada = {}; guru.forEach(g => { ada[g.ptk_id] = 1; });
  const gid = (a, b) => { const x = idGuru[a] || a || idGuru[b] || b || null; return x; };
  const out = { guru, rombel: [], anggota: [], pembelajaran: [], siswa: [] }, dipakai = {}, namaPer = {}, dobel = {};
  rombel = rombel.filter(r => !r.semester_id || String(r.semester_id) === sem);
  rombel.forEach(r => { const di = {}; (r.pembelajaran || []).forEach(p => { const m = String(p.mata_pelajaran_id); if (di[m]) dobel[m] = 1; di[m] = 1; }); });
  rombel.forEach(r => {
    const jenis = String(r.jenis_rombel); if (jenis !== '1' && jenis !== '51' && !(r.pembelajaran || []).length) return;
    const w = gid(r.ptk_id); if (w && !ada[w] && bersih(r.ptk_id_str)){ ada[w] = 1; guru.push({ ptk_id: w, nama: bersih(r.ptk_id_str), nip: '', jenis: '' }); }
    out.rombel.push({ rombel_id: r.rombongan_belajar_id, nama: bersih(r.nama), tingkat: parseInt(r.tingkat_pendidikan_id, 10) || 0, jenis, ptk_id: w });
    (r.anggota_rombel || []).forEach(a => { if (!a.anggota_rombel_id || !a.peserta_didik_id) return; dipakai[a.peserta_didik_id] = 1; out.anggota.push({ anggota_id: a.anggota_rombel_id, rombel_id: r.rombongan_belajar_id, pd_id: a.peserta_didik_id }); });
    if (jenis !== '51') (r.pembelajaran || []).forEach(p => {
      const nama = bersih(p.nama_mata_pelajaran || p.mata_pelajaran_id_str), m = String(p.mata_pelajaran_id), u = URUT.find(x => x[0].test(nama));
      out.pembelajaran.push({ pemb_id: p.pembelajaran_id, rombel_id: r.rombongan_belajar_id, mapel_kunci: dobel[m] ? m + '#' + nama.toLowerCase().replace(/[^a-z0-9]+/g, '-') : m, mapel_dapodik: m, nama, ptk_id: gid(p.ptk_id, p.ptk_terdaftar_id), urut: u ? u[1] : 30 });
    });
  });
  out.siswa = pd.filter(s => dipakai[s.peserta_didik_id]).map(s => ({ pd_id: s.peserta_didik_id, nama: bersih(s.nama), nis: bersih(s.nipd), nisn: bersih(s.nisn), jk: bersih(s.jenis_kelamin).charAt(0).toUpperCase(),
    biodata: { tempat_lahir: bersih(s.tempat_lahir), tanggal_lahir: bersih(s.tanggal_lahir).slice(0, 10), agama: bersih(s.agama_id_str), anak_ke: bersih(s.anak_keberapa), alamat: [bersih(s.alamat_jalan), bersih(s.desa_kelurahan), bersih(s.kecamatan)].filter(Boolean).join(', '), telepon: bersih(s.nomor_telepon_seluler || s.nomor_telepon_rumah), sekolah_asal: bersih(s.sekolah_asal), tanggal_masuk: bersih(s.tanggal_masuk_sekolah).slice(0, 10),
      ayah: bersih(s.nama_ayah), kerja_ayah: bersih(s.pekerjaan_ayah_id_str), ibu: bersih(s.nama_ibu), kerja_ibu: bersih(s.pekerjaan_ibu_id_str), wali: bersih(s.nama_wali), kerja_wali: bersih(s.pekerjaan_wali_id_str) } }));
  const punya = {}; out.siswa.forEach(s => { punya[s.pd_id] = 1; }); out.hilang = out.anggota.filter(a => !punya[a.pd_id]).length; out.anggota = out.anggota.filter(a => punya[a.pd_id]);
  out.sekolah = { nama: bersih(sek.nama), npsn: bersih(sek.npsn), alamat: bersih(sek.alamat_jalan), desa: bersih(sek.desa_kelurahan), website: bersih(sek.website), email: bersih(sek.email), kecamatan: bersih(sek.kecamatan), kabupaten: bersih(sek.kabupaten_kota), provinsi: bersih(sek.provinsi) };
  return out;
}

/* ---------- buku induk (SILIMA) ----------
   Tarikan yang sama juga memperbarui tabel buku induk, guru (dibaca SILIMA), dan pembelajaran
   (dibaca MAPPATABE'). Data lengkap siswa hanya masuk ke tabel buku induk, tidak ke tabel rapor.
   Perbandingannya dikerjakan database; isian yang dilengkapi sekolah tidak pernah ditimpa. */
const kelasBI = t => rapi(t).toUpperCase();
function tingkatBI(nama){ const s = kelasBI(nama); return /\b(IX|9)\b/.test(s) ? 9 : /\b(VIII|8)\b/.test(s) ? 8 : 7; }
function bahanBukuInduk(sek, gtk, pd, rombel){
  const kls = {}, nama = {}, out = { siswa: pd, kelas: kls, pembelajaran: [] };
  gtk.forEach(g => { const n = bersih(g.nama || g.nama_ptk); if (n){ if (g.ptk_id) nama[g.ptk_id] = n; if (g.ptk_terdaftar_id) nama[g.ptk_terdaftar_id] = n; } });
  rombel.forEach(r => { if (r.ptk_id && !nama[r.ptk_id] && bersih(r.ptk_id_str)) nama[r.ptk_id] = bersih(r.ptk_id_str); });
  rombel.forEach(r => {
    const k = kelasBI(r.nama), t = parseInt(r.tingkat_pendidikan_id, 10) || tingkatBI(k);
    if (String(r.jenis_rombel) === '1') (r.anggota_rombel || []).forEach(a => { kls[a.peserta_didik_id] = { kelas: k, tingkat: t, wali: bersih(r.ptk_id_str) || nama[r.ptk_id] || '' }; });
    (r.pembelajaran || []).forEach(p => out.pembelajaran.push({ mapel: rapi(p.nama_mata_pelajaran || p.mata_pelajaran_id_str), tingkat: t, kelas: k, guru: nama[p.ptk_id] || nama[p.ptk_terdaftar_id] || '' }));
  });
  pd.forEach(s => { if (!kls[s.peserta_didik_id] && bersih(s.nama_rombel)) kls[s.peserta_didik_id] = { kelas: kelasBI(s.nama_rombel), tingkat: parseInt(s.tingkat_pendidikan_id, 10) || tingkatBI(s.nama_rombel), wali: '' }; });
  out.guru = gtk.map(g => ({ ptk_id: bersih(g.ptk_id || g.ptk_terdaftar_id), nama: bersih(g.nama || g.nama_ptk), nip: bersih(g.nip), nuptk: bersih(g.nuptk), jk: /^l/i.test(bersih(g.jenis_kelamin)) ? 'L' : /^p/i.test(bersih(g.jenis_kelamin)) ? 'P' : '', tempat_lahir: bersih(g.tempat_lahir), tanggal_lahir: bersih(g.tanggal_lahir).slice(0, 10),
    status_kepegawaian: bersih(g.status_kepegawaian_id_str || g.status_kepegawaian), jenis_ptk: bersih(g.jenis_ptk_id_str || g.jenis_ptk), pangkat_golongan: bersih(g.pangkat_golongan_terakhir || g.pangkat_golongan) }));
  const kab = bersih(sek.kabupaten_kota), nk = kab.replace(/^(kab\.?|kabupaten|kota)\s+/i, '');
  out.kop = { baris1: nk ? ('PEMERINTAH ' + (/^kota/i.test(kab) ? 'KOTA ' : 'KABUPATEN ') + nk).toUpperCase() : '', nama_sekolah: bersih(sek.nama), npsn: bersih(sek.npsn), nss: bersih(sek.nss), alamat: [sek.alamat_jalan, sek.desa_kelurahan, sek.kecamatan].map(bersih).filter(Boolean).join(', '),
    kabupaten: kab, provinsi: bersih(sek.provinsi), kode_pos: bersih(sek.kode_pos), telepon: bersih(sek.nomor_telepon), email: bersih(sek.email), website: bersih(sek.website).replace(/^https?:\/\//i, '') };
  return out;
}
/* Hasilnya selalu ditampilkan di jendela, termasuk kalau tidak ada perubahan atau gagal. */
const hasilBI = (judul, ...isi) => dialog(judul, isi.map(t => h('p', {}, t)), [{ teks: 'Tutup', utama: true }]);
async function tarikBukuInduk(bahan, sem){
  try { await perbaruiBukuInduk(bahan, sem); }
  catch (e){ if (e.message === 'SESI_HABIS') throw e; await hasilBI('Buku Induk belum diperbarui', 'Data rapor sudah tersimpan.', e.message); }
}
async function perbaruiBukuInduk(bahan, sem){
  let r;
  try { r = await panggil('rpr_bi_tarik', { p_semester: sem, p_data: bahan, p_simpan: false }); }
  catch (e){ if (/belum dipasang/i.test(e.message)) throw new Error('Buku Induk belum tersambung. Jalankan 6_buku_induk.sql di Supabase, menu SQL Editor, lalu tekan Tarik data lagi.'); throw e; }
  const buka = (judul, a, isi) => a.length ? h('details', { open: a.length <= 12 }, h('summary', {}, judul + ' (' + a.length + ')'), h('ul', { style: 'margin:6px 0 12px;padding-left:20px;line-height:1.5' }, a.map(isi))) : null;
  const tulisan = v => !v ? '(kosong)' : /^\d{4}-\d\d-\d\d$/.test(v) ? tglPanjang(v) : v;
  const banyak = r.hilang.length > 5 && r.hilang.length > r.aktif * 0.4, tetap = !r.baru.length && !r.berubah.length && !r.hilang.length;
  if (!tetap && !await tanya('Perbarui Buku Induk juga?', [
    h('p', {}, 'Data rapor sudah tersimpan. Ini perubahan untuk Buku Induk di SILIMA: ' + r.baru.length + ' siswa baru, ' + r.berubah.length + ' berubah, ' + r.sama + ' tetap, ' + r.hilang.length + ' tidak ditemukan.'),
    banyak ? h('p', { class: 'merah' }, 'Banyak siswa tidak ditemukan. Pastikan data Dapodik semester ini sudah lengkap sebelum menyimpan.') : null,
    buka('Tidak ditemukan di Dapodik, akan ditandai Perlu dikonfirmasi', r.hilang, x => h('li', {}, x.nama + (x.kelas ? ', ' + x.kelas : ''))),
    buka('Berubah', r.berubah, x => h('li', {}, h('b', {}, x.nama), x.beda.map(b => h('div', { class: 'ket' }, b.f + ': ' + tulisan(b.l) + ' menjadi ' + tulisan(b.b))))),
    buka('Siswa baru', r.baru, x => h('li', {}, x.nama + (x.kelas ? ', ' + x.kelas : ', belum masuk kelas'))),
    r.kembali.length ? h('p', { class: 'ket' }, 'Masih ada di Dapodik tetapi di Buku Induk sudah lulus, pindah, atau keluar. Statusnya tidak diubah: ' + r.kembali.join(', ') + '.') : null,
    r.kosong ? h('p', { class: 'ket' }, r.kosong + ' isian kini kosong di Dapodik. Isi lamanya di Buku Induk dipertahankan.') : null,
    h('p', { class: 'ket' }, 'Isian yang Anda lengkapi sendiri, foto, dan nilai di Buku Induk tidak diubah.')].filter(Boolean), 'Perbarui Buku Induk')){ kabar('Data rapor tersimpan. Buku Induk tidak diubah.'); return; }
  const s = await panggil('rpr_bi_tarik', { p_semester: sem, p_data: bahan, p_simpan: true });
  if (tetap) await hasilBI('Buku Induk sudah sesuai Dapodik', 'Data rapor sudah tersimpan.', 'Semua data ' + s.sama + ' siswa di Buku Induk sama dengan Dapodik, jadi tidak ada yang perlu diubah.', 'Data ' + s.guru + ' guru untuk SILIMA dan ' + s.pembelajaran + ' pembelajaran untuk MAPPATABE\' ikut diperbarui.');
  else await hasilBI('Buku Induk sudah diperbarui', s.baru.length + ' siswa baru, ' + s.berubah.length + ' berubah, ' + s.hilang.length + ' perlu dikonfirmasi.', 'Data ' + s.guru + ' guru untuk SILIMA dan ' + s.pembelajaran + ' pembelajaran untuk MAPPATABE\' ikut diperbarui.');
}

/* ---------- membandingkan ---------- */
const angka = v => v == null || v === '' || isNaN(+v) ? null : Math.round(+v);
const hidup = x => String(x.soft_delete == null ? 0 : x.soft_delete) !== '1';
async function bacaMatev(sem){ return (await dapo('getMatevNilai', sem, '&a_dari_template=1')).filter(hidup); }
async function bacaNilai(sem, id){ return (await dapo('getNilai', sem, '&table=rapor&id_evaluasi=' + encodeURIComponent(id))).filter(n => hidup(n) && (!n.id_evaluasi || n.id_evaluasi === id)); }
async function bandingkan(r, matev, maju){
  const sem = D.semester.semester_id, hasil = [];
  for (const p of pembDi(r.rombel_id)){
    maju('Membaca ' + infoMapel(p).nama_rapor + ' ' + r.nama);
    const sek = matev.filter(m => m.rombongan_belajar_id === p.rombel_id);
    let calon = matev.filter(m => m.pembelajaran_id === p.pemb_id);
    if (!calon.length && p.mapel_kunci === p.mapel_dapodik) calon = sek.filter(m => String(m.mata_pelajaran_id).trim() === p.mapel_dapodik);
    if (calon.length > 1){ const nm = calon.filter(m => rapi(m.nm_mata_evaluasi).toLowerCase() === p.nama.toLowerCase()); if (nm.length === 1) calon = nm; }
    const x = { p, r, matev: null, baris: [], masalah: '' };
    let rows = [];
    if (calon.length > 1){ const isi = []; for (const m of calon){ const q = await bacaNilai(sem, m.id_evaluasi); if (q.length) isi.push([m, q]); } if (isi.length === 1){ x.matev = isi[0][0]; rows = isi[0][1]; } else x.masalah = 'Ada ' + calon.length + ' mata evaluasi untuk mapel ini di Dapodik. Rapikan dulu di Dapodik, menu Nilai.'; }
    else if (calon.length){ x.matev = calon[0]; rows = await bacaNilai(sem, calon[0].id_evaluasi); }
    x.semua = rows;
    const per = {}; rows.forEach(n => { (per[n.anggota_rombel_id] = per[n.anggota_rombel_id] || []).push(n); });
    siswaDi(r.rombel_id).filter(s => ikut(p, s.pd_id)).forEach(asal => {
      const s = Object.assign({}, asal, { anggota_id: IX.ang[p.rombel_id + '|' + asal.pd_id] });
      if (!per[s.anggota_id] && per[asal.anggota_id]) s.anggota_id = asal.anggota_id;
      const lk = IX.nilai[p.pemb_id + '|' + s.pd_id], d = per[s.anggota_id] || [], b = { s, lama: d[0] || null, nilai: adaNilai(lk) ? lk.nilai : null };
      b.ket = b.lama && rapi(b.lama.ket_kognitif) ? b.lama.ket_kognitif : TANDA;   // deskripsi lama di Dapodik tidak diubah
      const v = b.lama ? angka(b.lama.nilai_kognitif_angka) : null;
      if (d.length > 1) b.st = 'dobel';
      else if (b.nilai == null) b.st = v != null ? 'hanya_dapodik' : 'kosong';
      else if (v == null) b.st = 'baru';
      else b.st = v === b.nilai ? 'sama' : 'beda';
      x.baris.push(b);
    });
    hasil.push(x);
  }
  return hasil;
}

/* ---------- keabsahan data ----------
   ID siswa, kelas, dan pembelajaran dicocokkan dengan Dapodik SAAT INI, bukan dengan data
   waktu ditarik dulu. Baris yang tidak cocok ditahan dan tidak mungkin ikut terkirim. */
function periksaSah(hasil, rb, pd){
  const K2 = {}, A2 = {}, P2 = {}, N2 = {}, cek = []; pd.forEach(s => { N2[s.peserta_didik_id] = s; });
  rb.forEach(r => { K2[r.rombongan_belajar_id] = r; (r.anggota_rombel || []).forEach(a => { A2[a.anggota_rombel_id] = { pd: a.peserta_didik_id, r: r.rombongan_belajar_id }; }); (r.pembelajaran || []).forEach(p => { P2[p.pembelajaran_id] = { m: String(p.mata_pelajaran_id), r: r.rombongan_belajar_id }; }); });
  const salahKelas = [], salahSiswa = [], salahNilai = [], seragam = [], rendah = [], jauh = [];
  hasil.forEach(x => {
    const lb = x.r.nama + ', ' + infoMapel(x.p).nama_rapor, p = P2[x.p.pemb_id], okP = K2[x.p.rombel_id] && p && p.r === x.p.rombel_id && p.m === x.p.mapel_dapodik; if (!okP) salahKelas.push(lb);
    const isi = x.baris.filter(b => b.nilai != null);
    isi.forEach(b => {
      const a = A2[b.s.anggota_id], n = N2[b.s.pd_id], okS = a && a.pd === b.s.pd_id && (a.r === x.p.rombel_id || a.r === x.r.rombel_id) && n && rapi(n.nama).toLowerCase() === rapi(b.s.nama).toLowerCase() && (!b.s.nisn || bersih(n.nisn) === b.s.nisn);
      if (!okS && salahSiswa.indexOf(x.r.nama + ', ' + b.s.nama) < 0) salahSiswa.push(x.r.nama + ', ' + b.s.nama);
      const okN = Number.isInteger(b.nilai) && b.nilai >= 0 && b.nilai <= 100; if (!okN) salahNilai.push(lb + ', ' + b.s.nama);
      if (!okP || !okS || !okN){ if (b.st !== 'sama') b.st = 'ditahan'; return; }
      if (b.st !== 'baru' && b.st !== 'beda') return;
      if (b.nilai < 50) rendah.push(lb + ', ' + b.s.nama + ': ' + b.nilai);
      if (b.lama && Math.abs(angka(b.lama.nilai_kognitif_angka) - b.nilai) >= 15) jauh.push(lb + ', ' + b.s.nama + ': ' + angka(b.lama.nilai_kognitif_angka) + ' menjadi ' + b.nilai);
    });
    if (isi.length > 4 && isi.every(b => b.nilai === isi[0].nilai) && isi.some(b => b.st === 'baru' || b.st === 'beda')) seragam.push(lb + ' semuanya ' + isi[0].nilai);
  });
  const uji = (a, baik, buruk, kelas) => cek.push(a.length ? { k: kelas, t: buruk, a } : baik ? { k: 'baik', t: baik } : null);
  uji(salahKelas, 'Kelas dan mapel sama dengan Dapodik saat ini', 'Kelas atau mapel sudah berubah di Dapodik. Ulangi langkah 2.', 'tolak');
  uji(salahSiswa, 'Nama, NISN, dan kelas setiap siswa sama dengan Dapodik saat ini', 'Data siswa berbeda dengan Dapodik. Ulangi langkah 2.', 'tolak');
  uji(salahNilai, 'Semua nilai berupa angka bulat 0 sampai 100', 'Nilai tidak wajar', 'tolak');
  uji(rendah, '', 'Nilai di bawah 50, pastikan bukan salah ketik', 'awas'); uji(jauh, '', 'Berubah 15 angka atau lebih dari yang ada di Dapodik', 'awas'); uji(seragam, '', 'Nilai satu kelas sama semua', 'awas');
  if (!D.semester.terkunci) cek.push({ k: 'awas', t: 'Nilai belum dikunci, guru masih bisa mengubah setelah dikirim. Kunci di menu Pengaturan.' });
  return cek.filter(Boolean);
}

/* Mengembalikan isi Dapodik memakai file cadangan. Baris yang ditulis tetap baris lama yang sama. */
async function pulihkan(cad, maju){
  const sem = D.semester.semester_id; if (!cad || cad.semester !== sem || !Array.isArray(cad.nilai)) throw new Error('File ini bukan cadangan nilai untuk semester yang sedang dibuka.');
  const per = {}; cad.nilai.forEach(n => { (per[n.id_evaluasi] = per[n.id_evaluasi] || []).push(n); }); const balik = [];
  for (const id of Object.keys(per)){ maju('Membandingkan cadangan dengan Dapodik'); const kini = {}; (await bacaNilai(sem, id)).forEach(n => { kini[n.nilai_id] = n; }); per[id].forEach(n => { const k = kini[n.nilai_id]; if (k && (angka(k.nilai_kognitif_angka) !== angka(n.nilai_kognitif_angka) || rapi(k.ket_kognitif) !== rapi(n.ket_kognitif))) balik.push([n, k]); }); }
  if (!balik.length) return 0;
  if (!await tanya('Kembalikan ' + balik.length + ' nilai di Dapodik?', 'Nilai yang sekarang ada di Dapodik diganti dengan isi cadangan tanggal ' + (cad.waktu || '-') + '. Nilai yang baru ditambahkan setelah itu tidak dihapus.', 'Kembalikan nilai lama', true)) return -1;
  await jembatan('cadangan', { method: 'POST', body: JSON.stringify({ semester: sem, waktu: waktuKini(), nilai: balik.map(b => b[1]) }) });
  let n = 0; for (const b of balik){ maju('Mengembalikan nilai', ++n, balik.length); await kirimSatu('postNilai?table=rapor&semester_id=' + sem, Object.assign({}, b[0], { last_update: waktuKini(), last_sync: '1901-01-01 00:00:00' })); }
  let cocok = 0; for (const id of Object.keys(per)){ const kini = {}; (await bacaNilai(sem, id)).forEach(q => { kini[q.nilai_id] = q; }); balik.forEach(b => { const q = b[0].id_evaluasi === id && kini[b[0].nilai_id]; if (q && angka(q.nilai_kognitif_angka) === angka(b[0].nilai_kognitif_angka)) cocok++; }); }
  await panggil('rpr_catat', { p_aksi: 'kembalikan nilai dari cadangan', p_rinci: { jumlah: cocok } }).catch(() => {});
  if (cocok !== balik.length) throw new Error('Hanya ' + cocok + ' dari ' + balik.length + ' nilai yang berhasil dikembalikan. Ulangi sekali lagi.');
  return cocok;
}

/* ---------- mengirim ---------- */
const uuid = () => { if (crypto.randomUUID) return crypto.randomUUID(); const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [].map.call(b, (x, i) => ([4, 6, 8, 10].indexOf(i) >= 0 ? '-' : '') + ('0' + x.toString(16)).slice(-2)).join(''); };
const waktuKini = () => { const d = new Date(), z = n => ('0' + n).slice(-2); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); };
async function kirimSatu(ep, badan){
  const f = () => jembatan(ep, { method: 'POST', body: JSON.stringify(badan) });
  try { return await f(); } catch (e){ if (!e.sementara) throw e; await new Promise(k => setTimeout(k, 1500)); return f(); }
}
async function cariPengubah(matev, sem){
  const m = matev.find(x => x.updater_id); if (m) return m.updater_id;
  const o = (await dapo('getPengguna', sem)).filter(x => x.pengguna_id && /operator/i.test(x.peran_id_str || ''));
  const id = o.map(x => x.pengguna_id).filter((x, i, z) => z.indexOf(x) === i);
  if (id.length !== 1) throw new Error('Akun operator Dapodik tidak bisa ditentukan otomatis. Buat satu mata evaluasi lewat aplikasi Dapodik dulu, lalu ulangi.');
  return id[0];
}
async function kirimKeDapodik(hasil, status, matev, maju, batal, satuSaja){
  const sem = D.semester.semester_id, smt = String(SMT(sem).smt), kini = waktuKini(), lap = { baru: 0, ubah: 0, gagal: [], tidakCocok: [], cadangan: '', berhenti: false };
  const kerja = hasil.filter(x => !x.masalah).map(x => ({ x, b: x.baris.filter(b => status.indexOf(b.st) >= 0) })).filter(w => w.b.length);
  if (satuSaja){ const w = kerja.find(k => k.x.matev) || kerja[0]; kerja.length = 0; if (w){ w.b = w.b.slice(0, 1); kerja.push(w); lap.contoh = w.b[0].s.nama + ', ' + infoMapel(w.x.p).nama_rapor + ', ' + w.x.r.nama + ', nilai ' + w.b[0].nilai; } }
  const total = kerja.reduce((n, w) => n + w.b.length, 0); if (!total) return lap;
  const pengubah = await cariPengubah(matev, sem);
  maju('Mencadangkan nilai yang ada di Dapodik', 0, total);
  lap.cadangan = (await jembatan('cadangan', { method: 'POST', body: JSON.stringify({ semester: sem, waktu: kini, mata_evaluasi: kerja.map(w => w.x.matev).filter(Boolean), nilai: kerja.reduce((a, w) => a.concat(w.x.semua || []), []) }) })).nama;
  let n = 0, beruntun = 0;
  luar: for (const w of kerja){
    const x = w.x, label = infoMapel(x.p).nama_rapor + ' ' + x.r.nama;
    if (!x.matev) x.matev = matev.find(m => m.pembelajaran_id === x.p.pemb_id) || null;
    if (!x.matev){
      const m = { id_evaluasi: uuid(), nm_mata_evaluasi: x.p.nama, a_dari_template: '1', no_urut: String(pembDi(x.r.rombel_id).indexOf(x.p) + 1), kkm_kognitif: '0.00', kkm_psikomotorik: '0.00', rombongan_belajar_id: x.p.rombel_id, mata_pelajaran_id: x.p.mapel_dapodik, pembelajaran_id: x.p.pemb_id, create_date: kini, last_update: kini, soft_delete: '0', last_sync: '1901-01-01 00:00:00', updater_id: pengubah };
      maju('Mendaftarkan ' + label, n, total);
      try { await kirimSatu('postMatevRapor?semester_id=' + sem, m); x.matev = m; matev.push(m); }
      catch (e){ lap.gagal.push(label + ': ' + e.message); n += w.b.length; continue; }
    }
    const terkirim = [];
    for (const b of w.b){
      if (batal()){ lap.berhenti = true; }
      if (lap.berhenti) break;
      maju(label + ', ' + b.s.nama, ++n, total);
      const l = b.lama || {};
      const d = { nilai_id: l.nilai_id || uuid(), id_evaluasi: x.matev.id_evaluasi, anggota_rombel_id: b.s.anggota_id, nilai_kognitif_angka: String(b.nilai), ket_kognitif: b.ket, a_beku: l.a_beku == null ? '0' : String(l.a_beku), rapor_ke: l.rapor_ke == null ? smt : String(l.rapor_ke), create_date: l.create_date || kini, last_update: kini, soft_delete: '0', last_sync: '1901-01-01 00:00:00', updater_id: x.matev.updater_id || pengubah };
      try {
        try { await kirimSatu('postNilai?table=rapor&semester_id=' + sem, d); }
        catch (e){ if (!/pembelajaran_id/i.test(e.message)) throw e; await kirimSatu('postNilai?table=rapor&semester_id=' + sem, Object.assign({ pembelajaran_id: x.p.pemb_id }, d)); }
        terkirim.push(b); beruntun = 0;
      } catch (e){ lap.gagal.push(label + ', ' + b.s.nama + ': ' + e.message); if (++beruntun >= 5){ lap.berhenti = true; lap.gagal.push('Pengiriman dihentikan karena lima kali gagal berturut-turut.'); } }
    }
    if (terkirim.length){
      maju('Memeriksa ulang ' + label, n, total);
      try {
        const per = {}; (await bacaNilai(sem, x.matev.id_evaluasi)).forEach(q => { (per[q.anggota_rombel_id] = per[q.anggota_rombel_id] || []).push(q); });
        terkirim.forEach(b => { const q = per[b.s.anggota_id] || []; if (q.length === 1 && angka(q[0].nilai_kognitif_angka) === b.nilai && rapi(q[0].ket_kognitif) === rapi(b.ket)) lap[b.lama ? 'ubah' : 'baru']++; else lap.tidakCocok.push(label + ', ' + b.s.nama); });
      } catch (e){ terkirim.forEach(b => lap.tidakCocok.push(label + ', ' + b.s.nama)); }
    }
    if (lap.berhenti) break luar;
  }
  await panggil('rpr_catat', { p_aksi: 'kirim nilai ke Dapodik', p_rinci: { semester: sem, baru: lap.baru, diperbarui: lap.ubah, gagal: lap.gagal.length, tidak_cocok: lap.tidakCocok.length, cadangan: lap.cadangan } }).catch(() => {});
  return lap;
}

/* ---------- tampilan ---------- */
LAYAR.dapodik = el => halamanDapodik(el, false);
LAYAR.kirim = el => halamanDapodik(el, true);
async function halamanDapodik(el, kirim){
  el.append(h('h1', {}, kirim ? 'Kirim ke Dapodik' : 'Tarik data Dapodik')); const w = h('div', {}); el.append(w);
  let st = null; try { const r = await fetch('/api/status', { cache: 'no-store', headers: { 'X-Wassele': '1' } }); st = await r.json(); } catch (e){}
  if (!w.isConnected) return;
  if (!st || !st.jembatan){
    tambah(w, [h('p', {}, 'Ini alamat online, tempat guru mengisi nilai. Tarik dan kirim Dapodik dikerjakan dari komputer yang terpasang Dapodik.'), h('ol', { class: 'langkah' }, h('li', {}, 'Di komputer itu, buka aplikasi Dapodik.'), h('li', {}, 'Buka folder ', K.NAMA, ', klik dua kali ', h('b', {}, 'Buka-Wassele.bat'), '.'), h('li', {}, 'Browser terbuka di ', h('b', {}, 'localhost:8602'), '. Masuk sebagai operator, lalu buka menu ini lagi.'))]); return;
  }
  const url = h('input', { value: st.url }), npsn = h('input', { value: st.npsn, inputmode: 'numeric' }), tok = h('input', { type: 'password', autocomplete: 'off', placeholder: st.adaToken ? 'Sudah tersimpan, isi kalau mau diganti' : 'Tempel token dari Dapodik' });
  const info = h('p', { class: 'ket' }), b1 = h('button', { class: st.adaToken ? '' : 'utama', onclick: () => sibuk(b1, async () => {
    await jembatan('atur', { method: 'POST', body: JSON.stringify({ url: url.value, npsn: npsn.value, token: tok.value }) }); tok.value = '';
    const s = (await dapo('getSekolah', D.semester ? D.semester.semester_id : semDefault()))[0]; if (!s) throw new Error('Dapodik tidak mengirim data sekolah.'); info.textContent = 'Tersambung ke ' + s.nama + '.';
  }) }, 'Simpan dan tes sambungan');
  const semDefault = () => { const d = new Date(), t = d.getFullYear(), m = d.getMonth(); return m >= 6 ? t + '1' : (t - 1) + '2'; };
  const ops = {}; [semDefault()].concat(D.daftar_semester).forEach(s => { ops[s] = 1; }); const t0 = +semDefault().slice(0, 4); [t0 + '1', t0 + '2'].forEach(s => { ops[s] = 1; });
  let sem = D.semester ? D.semester.semester_id : semDefault();
  const langkah = (n, judul, ...isi) => h('section', { class: 'tahap' }, h('h2', {}, h('span', {}, n), judul), isi);

  const b2 = h('button', { class: 'utama', onclick: () => sibuk(b2, async () => {
    const jalan = t => { inf2.textContent = t; };
    jalan('Membaca data sekolah'); const sek = (await dapo('getSekolah', sem))[0]; if (!sek) throw new Error('Dapodik tidak mengirim data sekolah.');
    jalan('Membaca data guru'); const gtk = await dapo('getGtk', sem);
    jalan('Membaca data kelas dan pembelajaran'); const rb = await dapo('getRombonganBelajar', sem);
    jalan('Membaca data siswa'); const pd = await dapo('getPesertaDidik', sem);
    const x = ubahBentuk(sek, gtk, pd, rb, sem), ks = x.rombel.filter(r => r.jenis === '1').length; jalan('');
    if (!ks || !x.siswa.length || !x.pembelajaran.length) throw new Error('Data semester ' + SMT(sem).nama + ' ' + SMT(sem).ta + ' di Dapodik masih kosong. Tidak ada yang diganti.');
    const lama = D.semester && D.semester.semester_id === sem ? D.siswa.length : 0;
    if (!await tanya('Simpan data ini?', [h('table', { class: 'buku-nilai' }, [['Sekolah', x.sekolah.nama], ['Semester', SMT(sem).nama + ' ' + SMT(sem).ta], ['Siswa', x.siswa.length + (lama ? ' (sebelumnya ' + lama + ')' : '')], ['Kelas', x.rombel.filter(r => r.jenis === '1').map(r => r.nama + ': ' + x.anggota.filter(a => a.rombel_id === r.rombel_id).length + ' siswa').join(', ')], x.hilang ? ['Anggota kelas dilewati', x.hilang + ', karena datanya tidak ada di daftar siswa aktif Dapodik'] : null, ['Kelas mapel pilihan', x.rombel.filter(r => r.jenis !== '1' && r.jenis !== '51').map(r => r.nama + ': ' + x.anggota.filter(a => a.rombel_id === r.rombel_id).length + ' siswa').join(', ') || 'Tidak ada'], ['Ekstrakurikuler', x.rombel.filter(r => r.jenis === '51').length], ['Pembelajaran', x.pembelajaran.length], ['Guru', x.guru.length], ['Pembelajaran tanpa guru', x.pembelajaran.filter(p => !p.ptk_id).length]].filter(Boolean).map(r => h('tr', {}, h('th', {}, r[0]), h('td', {}, r[1])))), h('p', {}, 'Nilai, TP, dan catatan yang sudah diisi tidak dihapus.')], 'Simpan')) return;
    await kirimSimpanan(); delete x.hilang; await panggil('rpr_simpan_dapodik', { p_semester: sem, p_data: x }); semesterPilih = sem; await muat();
    /* Semester yang sudah lewat tidak boleh mengembalikan kelas siswa di Buku Induk. */
    if (sem < semDefault()) kabar('Data dari Dapodik tersimpan. Buku Induk tidak diubah karena ini semester yang sudah lewat.');
    else await tarikBukuInduk(bahanBukuInduk(sek, gtk, pd, rb.filter(r => !r.semester_id || String(r.semester_id) === sem)), sem);
  }) }, 'Tarik data'), inf2 = h('span', { class: 'ket' }, D.semester && D.semester.ditarik_pada ? 'Terakhir ditarik ' + new Date(D.semester.ditarik_pada).toLocaleString('id-ID') : '');
  if (!kirim) w.append(h('ol', { class: 'arus' }, ['Dapodik', 'Program ini', 'Online, diisi guru', 'Program ini', 'Dapodik'].map(x => h('li', {}, x))));
  if (!kirim) tambah(w, [langkah(1, 'Sambungkan ke Dapodik', h('details', { open: !st.adaToken }, h('summary', {}, st.adaToken ? 'Token sudah tersimpan di komputer ini' : 'Isi NPSN dan token'), h('p', { class: 'ket' }, 'Token dibuat di Dapodik, menu Pengaturan, Web Service. Token hanya disimpan di komputer ini.'), kolom('Alamat Dapodik', url), kolom('NPSN', npsn), kolom('Token Web Service', tok), b1, info)),
    langkah(2, 'Tarik dari Dapodik, kirim ke online', h('p', { class: 'ket' }, 'Siswa, guru, kelas, ekskul, dan pembelajaran. Setelah itu Buku Induk di SILIMA ikut diperbarui, dan perubahannya ditampilkan dulu sebelum disimpan.'), h('div', { class: 'alat' }, pilihan(Object.keys(ops).sort().reverse().map(s => [s, SMT(s).nama + ' ' + SMT(s).ta]), sem, v => { sem = v; }, 'Semester yang ditarik'), b2, inf2))]);
  if (!kirim || !D.semester) return;
  if (!st.adaToken) w.append(h('p', { class: 'catatan' }, 'Komputer ini belum tersambung ke Dapodik. ', h('a', { href: '#dapodik' }, 'Sambungkan dulu')));

  let hasil = [], matev = [], stop = false; const area = h('div', {}), pil = pilihan([['', 'Semua kelas']].concat(kelas().map(r => [r.rombel_id, namaKelas(r)])), '', () => {}, 'Kelas');
  const prog = h('div', { class: 'maju', hidden: true }, h('progress', { max: 1, value: 0 }), h('span', {}));
  const maju = (t, n, N) => { prog.hidden = false; const p = prog.firstChild; if (N){ p.max = N; p.value = n; } else p.removeAttribute('value'); prog.lastChild.textContent = t + (N ? ' (' + n + ' dari ' + N + ')' : ''); };
  let sah = [], sudahAmbil = false; const kunciUji = 'wsl_uji_' + D.semester.semester_id, info3 = h('div', {});
  const ambilOnline = async () => {
    if (Object.keys(S.kotor).length) await kirimSimpanan(); if (Object.keys(S.kotor).length) throw new Error('Masih ada isian yang belum tersimpan. Tunggu sebentar lalu ulangi.');
    D = await panggil('rpr_muat', { p_semester: D.semester.semester_id }); susunIndeks(); sudahAmbil = true;
    kosongkan(info3).append(h('table', { class: 'buku-nilai' }, h('thead', {}, h('tr', {}, h('th', {}, 'Kelas'), h('th', { class: 'ang' }, 'Nilai terisi'), h('th', {}, 'Belum terisi'))), h('tbody', {}, kelas().map(r => { const ps = pembDi(r.rombel_id), ss = siswaDi(r.rombel_id), kr = ps.map(p => [p, ss.filter(s => ikut(p, s.pd_id) && !adaNilai(IX.nilai[p.pemb_id + '|' + s.pd_id])).length]).filter(q => q[1]); const N = ps.reduce((a, p) => a + ss.filter(s => ikut(p, s.pd_id)).length, 0), k = kr.reduce((a, q) => a + q[1], 0); return h('tr', {}, h('th', {}, r.nama), h('td', { class: 'ang' }, (N - k) + ' dari ' + N), h('td', {}, kr.length ? kr.map(q => infoMapel(q[0]).nama_rapor + ' (' + q[1] + ')').join(', ') : 'Tidak ada')); }))), h('p', { class: 'ket' }, 'Diambil dari online ' + new Date().toLocaleTimeString('id-ID') + '. Nilai yang kosong tidak ikut dikirim.'));
  };
  const periksa = async () => {
    await ambilOnline();
    maju('Mencocokkan sekolah'); const s = (await dapo('getSekolah', D.semester.semester_id))[0] || {}; if (rapi(s.npsn) !== rapi(D.sekolah.npsn)) throw new Error('Dapodik ini milik ' + (s.nama || 'sekolah lain') + ', bukan ' + D.sekolah.nama + '.');
    matev = await bacaMatev(D.semester.semester_id); hasil = []; for (const r of kelas().filter(x => !pil.value || x.rombel_id === pil.value)) hasil = hasil.concat(await bandingkan(r, matev, maju));
    maju('Mencocokkan siswa dan kelas dengan Dapodik'); sah = periksaSah(hasil, await dapo('getRombonganBelajar', D.semester.semester_id), await dapo('getPesertaDidik', D.semester.semester_id));
  };
  const b3 = h('button', { class: 'utama', onclick: () => sibuk(b3, async () => { await ambilOnline(); bp.classList.add('utama'); b3.classList.remove('utama'); }) }, 'Ambil nilai dari online');
  const bp = h('button', { onclick: () => sibuk(bp, async () => { kosongkan(area); try { await periksa(); lukis(); } finally { prog.hidden = true; } }) }, 'Periksa data');
  const NAMA_ST = { baru: 'belum ada di Dapodik', beda: 'berbeda', sama: 'sama', hanya_dapodik: 'hanya ada di Dapodik', dobel: 'dobel di Dapodik', ditahan: 'ditahan, tidak dikirim', kosong: 'kosong di keduanya' };
  function lukis(lap){
    const j = {}; hasil.forEach(x => x.baris.forEach(b => { j[x.masalah ? 'masalah' : b.st] = (j[x.masalah ? 'masalah' : b.st] || 0) + 1; }));
    kosongkan(area); if (lap) area.append(lap);
    const lulusUji = baca(kunciUji) === '1';
    const tb = (t, st, tanyaTeks, utama, satu) => { const b = h('button', { class: utama ? 'utama' : 'bahaya', onclick: () => sibuk(b, async () => {
      if (!await tanya(t + '?', tanyaTeks, t, !utama)) return;
      stop = false; const hs = h('button', { onclick: () => { stop = true; hs.disabled = true; } }, 'Hentikan'); prog.append(hs); [].forEach.call(area.querySelectorAll('button'), z => { z.disabled = true; });
      let l; try { l = await kirimKeDapodik(hasil, st, matev, maju, () => stop, satu); } finally { hs.remove(); prog.hidden = true; }
      if (satu && !l.gagal.length && !l.tidakCocok.length && l.baru + l.ubah === 1) tulis(kunciUji, '1');
      await periksa().finally(() => { prog.hidden = true; });
      lukis(h('div', { class: 'catatan' + (l.gagal.length || l.tidakCocok.length ? ' merah' : ' hijau') }, h('b', {}, l.baru + ' nilai baru dan ' + l.ubah + ' perubahan sudah masuk Dapodik dan sudah diperiksa ulang.'), l.berhenti ? ' Pengiriman berhenti sebelum selesai.' : '', satu && baca(kunciUji) === '1' ? h('p', {}, 'Uji kirim berhasil: ' + l.contoh + '. Buka aplikasi Dapodik, menu Nilai, dan pastikan nilai itu terlihat benar. Kalau sudah, lanjutkan mengirim yang lain.') : null, l.gagal.length ? h('ul', {}, l.gagal.slice(0, 30).map(z => h('li', {}, z))) : null, l.tidakCocok.length ? h('p', {}, 'Terkirim tetapi tidak cocok saat dibaca ulang: ' + l.tidakCocok.join('; ')) : null, l.cadangan ? h('p', { class: 'kecil' }, 'Cadangan isi Dapodik sebelumnya: jembatan\\cadangan\\' + l.cadangan) : null));
    }) }, t); return b; };
    const ambil = async (btn, timpa) => sibuk(btn, async () => {
      if (terkunci()) throw new Error('Nilai semester ini terkunci. Buka dulu kuncinya di menu Pengaturan.');
      const st = timpa ? ['hanya_dapodik', 'beda'] : ['hanya_dapodik'], rows = []; hasil.forEach(x => { if (!x.masalah) x.baris.forEach(b => { if (st.indexOf(b.st) >= 0) rows.push({ pemb_id: x.p.pemb_id, pd_id: b.s.pd_id, nilai: angka(b.lama.nilai_kognitif_angka), teks: bukanDeskripsi(b.lama.ket_kognitif) ? '' : rapi(b.lama.ket_kognitif) }); }); });
      if (timpa && !await tanya('Pakai nilai dari Dapodik?', j.beda + ' nilai yang diisi guru di aplikasi ini akan diganti dengan nilai Dapodik.', 'Ganti dengan nilai Dapodik', true)) return;
      const q = await panggil('rpr_ambil_nilai', { p_rows: rows, p_timpa: !!timpa }); await periksa(); prog.hidden = true; lukis(h('p', { class: 'catatan hijau' }, q.jumlah + ' nilai dari Dapodik sudah masuk ke aplikasi ini.'));
    });
    tambah(area, [h('dl', { class: 'hitung' }, ['sama', 'baru', 'beda', 'hanya_dapodik', 'ditahan', 'dobel', 'masalah', 'kosong'].filter(k => j[k]).map(k => h('div', { class: 's-' + k }, h('dt', {}, k === 'masalah' ? 'perlu dirapikan' : NAMA_ST[k]), h('dd', {}, j[k])))),
      h('ul', { class: 'cek-sah' }, sah.map(c => h('li', { class: c.k }, c.t, c.a ? h('details', {}, h('summary', {}, 'Lihat ' + c.a.length), h('ul', {}, c.a.slice(0, 60).map(z => h('li', {}, z)))) : null))),
      h('div', { class: 'alat' }, j.hanya_dapodik ? (() => { const b = h('button', { onclick: () => ambil(b) }, 'Ambil ' + j.hanya_dapodik + ' nilai dari Dapodik'); return b; })() : null,
        !lulusUji && (j.baru || j.beda) ? tb('Uji kirim 1 nilai dulu', [j.baru ? 'baru' : 'beda'], 'Satu nilai dikirim ke Dapodik lalu dibaca ulang. Tombol kirim semua terbuka setelah uji ini berhasil.', true, true) : null,
        lulusUji && j.baru ? tb('Kirim ' + j.baru + ' nilai baru', ['baru'], 'Nilai yang sudah ada di Dapodik tidak disentuh.', true) : null,
        lulusUji && j.beda ? tb('Perbarui ' + j.beda + ' nilai di Dapodik', ['beda'], j.beda + ' nilai yang sudah ada di Dapodik akan diganti dengan nilai dari aplikasi ini. Isi lama dicadangkan dulu ke file.', false) : null,
        j.beda ? (() => { const b = h('button', { onclick: () => ambil(b, true) }, 'Pakai nilai Dapodik'); return b; })() : null),
      !j.baru && !j.beda && j.sama ? h('p', { class: 'catatan hijau' }, 'Tidak ada yang perlu dikirim.') : null,
      hasil.map(x => { const c = {}; x.baris.forEach(b => { c[b.st] = (c[b.st] || 0) + 1; }); const tampil = x.baris.filter(b => b.st !== 'sama' && b.st !== 'kosong');
        return h('details', { class: 'banding', open: !!x.masalah }, h('summary', {}, h('b', {}, x.r.nama + ', ' + infoMapel(x.p).nama_rapor), ' ', h('span', {}, x.masalah ? 'perlu dirapikan' : Object.keys(c).map(k => c[k] + ' ' + NAMA_ST[k]).join(', '))), x.masalah ? h('p', { class: 'merah' }, x.masalah) : null,
          tampil.length ? h('div', { class: 'gulir' }, h('table', { class: 'buku-nilai' }, h('thead', {}, h('tr', {}, h('th', {}, 'Nama'), h('th', { class: 'ang' }, 'Dapodik'), h('th', { class: 'ang' }, 'Di sini'), h('th', {}, 'Keterangan'))), h('tbody', {}, tampil.map(b => { const v = b.lama ? angka(b.lama.nilai_kognitif_angka) : null; return h('tr', {}, h('th', {}, b.s.nama), h('td', { class: 'ang' }, v == null ? '-' : v), h('td', { class: 'ang' + (b.st === 'beda' && v !== b.nilai ? ' merah' : '') }, b.nilai == null ? '-' : b.nilai), h('td', {}, NAMA_ST[b.st])); })))) : null); })]);
  }
  const berkas = h('input', { type: 'file', accept: '.json', hidden: true, onchange: () => sibuk(bk, async () => { const f = berkas.files[0]; berkas.value = ''; if (!f) return; let c; try { c = JSON.parse(await f.text()); } catch (e){ throw new Error('File cadangan tidak bisa dibaca.'); } try { const n = await pulihkan(c, maju); if (n >= 0) kabar(n ? n + ' nilai lama sudah kembali di Dapodik.' : 'Isi Dapodik sudah sama dengan cadangan.'); kosongkan(area); } finally { prog.hidden = true; } }) });
  const bk = h('button', { onclick: () => berkas.click() }, 'Pilih file cadangan');
  tambah(w, [langkah(1, 'Ambil nilai dari online', h('p', { class: 'ket' }, 'Setelah guru selesai mengisi, ambil hasilnya ke komputer ini.'), h('div', { class: 'alat' }, b3), info3),
    langkah(2, 'Periksa, lalu kirim ke Dapodik', h('p', { class: 'ket' }, 'Yang dikirim hanya angka nilai akhir, sama seperti e-Rapor resmi. Deskripsi tetap untuk rapor cetak. Pemeriksaan hanya membaca, tidak ada yang terkirim sebelum Anda menekan tombol kirim.'), h('div', { class: 'alat' }, pil, bp), prog, area),
    h('details', { class: 'riwayat' }, h('summary', {}, 'Kembalikan nilai lama dari cadangan'), h('p', { class: 'ket' }, 'Setiap pengiriman membuat cadangan di folder jembatan\\cadangan. Pakai ini kalau nilai yang terlanjur diganti ternyata salah.'), bk, berkas)]);
  panggil('rpr_log_daftar').then(l => { if (l.length && w.isConnected) w.append(h('details', { class: 'riwayat' }, h('summary', {}, 'Riwayat'), h('ul', {}, l.map(x => h('li', {}, new Date(x.waktu).toLocaleString('id-ID') + ', ' + x.oleh + ': ' + x.aksi + (x.rinci.baru != null ? ' (' + x.rinci.baru + ' baru, ' + x.rinci.diperbarui + ' diperbarui, ' + x.rinci.gagal + ' gagal)' : x.rinci.jumlah != null ? ' (' + x.rinci.jumlah + ' nilai)' : '')))))); }).catch(() => {});
}
