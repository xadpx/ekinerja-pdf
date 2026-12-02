/* ===== KONFIGURASI (ubah di sini) ===== */
const CONFIG = {
  WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbwQ4hK486-VphngkjuRBtnNGzjBI1Yf5XKH4kmtGaK2F9lyZcoCGiXkpB9uq9iAjMaz/exec', // berakhiran /exec
  SECRET: '',            // opsional; harus sama dengan SECRET di Code.gs
  IMG_MAX_PX: 1600,      // sisi terpanjang foto (piksel), cukup tajam untuk cetak A4
  IMG_QUALITY: 0.8,      // kualitas JPEG awal (0-1)
  IMG_TARGET_KB: 300,    // target ukuran per foto; kompresi diperkuat otomatis bila lebih besar
  IMG_MIN_QUALITY: 0.55, // batas terendah kualitas JPEG
  IMG_MIN_PX: 1100,      // batas terkecil sisi terpanjang
  PREVIEW_MAX_PAGES: 30
};

if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const $ = s => document.querySelector(s);
const APP_VERSION = '12';
{ const v = document.getElementById('ver'); if (v) v.textContent = APP_VERSION; }
const REQUIRED = ['date','fname','btnAdd','btnDoc','inDoc','btnList','pickBox','selYear','selTW','selMonth','inFiles','list','empty','btnMerge','prog','bar','progTxt','msg','stepEdit','stepDone','rName','rInfo','preview','upStatus','btnUp','btnSavePdf','btnNew','destName','btnSet','sheet','setCur','pin','fid','setMsg','btnCheck','btnSaveFolder','btnSetClose'];
const missing = REQUIRED.filter(id => !document.getElementById(id));
if (missing.length) {
  document.body.insertAdjacentHTML('afterbegin', '<div style="background:#b3261e;color:#fff;padding:12px 16px;font-size:14px">index.html tidak cocok dengan script.js (elemen hilang: ' + missing.join(', ') + '). Unggah ulang index.html terbaru ke GitHub, lalu muat ulang halaman.</div>');
  throw new Error('Elemen hilang: ' + missing.join(', '));
}
const pad = n => String(n).padStart(2, '0');
let items = [], uid = 0, pdfBlob = null, pdfName = '', pdfPages = 0, drag = null;
let curDest = '', checked = null, folderTree = [], activeFolderId = '';

/* ----- Tanggal & nama file ----- */
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function currentName() {
  const [y, m, d] = ($('#date').value || todayISO()).split('-');
  return `${d}-${m}-${y}_EKINERJA.pdf`;
}
$('#date').value = todayISO();
let dateTouched = false;
$('#date').addEventListener('change', () => { dateTouched = true; $('#fname').textContent = currentName(); });
// Jika aplikasi dibiarkan terbuka sampai ganti hari, segarkan tanggal (kecuali sudah diubah manual)
document.addEventListener('visibilitychange', () => {
  if (document.hidden || dateTouched || !$('#stepDone').hidden) return;
  if ($('#date').value !== todayISO()) { $('#date').value = todayISO(); $('#fname').textContent = currentName(); }
});
$('#fname').textContent = currentName();

/* ----- Tambah file ----- */
function kindOf(f) {
  const n = f.name.toLowerCase(), t = (f.type || '').toLowerCase();
  if (t === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (/\.(heic|heif)$/.test(n) || /hei[cf]/.test(t)) return 'heic';
  if (/\.png$/.test(n) || t === 'image/png') return 'png';
  if (/\.jpe?g$/.test(n) || t === 'image/jpeg') return 'jpg';
  return null;
}
const LABEL = { pdf: 'PDF', jpg: 'Foto JPG', png: 'Foto PNG', heic: 'Foto HEIC' };
function showMsg(t, cls) { const m = $('#msg'); m.textContent = t; m.className = 'msg ' + (cls || ''); m.hidden = !t; }

function addFiles(fileList, cam) {
  const rejected = [];
  for (const f of fileList) {
    const k = kindOf(f);
    if (!k) { rejected.push(f.name); continue; }
    items.push({ id: ++uid, file: f, kind: k, cam: !!cam && k !== 'pdf' });
  }
  showMsg(rejected.length ? 'Format tidak didukung: ' + rejected.join(', ') : '', 'err');
  render();
}
$('#btnAdd').onclick = () => $('#inFiles').click();
$('#btnDoc').onclick = () => $('#inDoc').click(); // iOS menampilkan pilihan: Pustaka Foto / Ambil Foto / Pilih File
$('#inFiles').addEventListener('change', e => { addFiles([...e.target.files], false); e.target.value = ''; });
$('#inDoc').addEventListener('change', e => { addFiles([...e.target.files], true); e.target.value = ''; });

/* ----- Daftar & drag-and-drop sentuh ----- */
function render(badId) {
  const ul = $('#list'); ul.innerHTML = '';
  items.forEach(it => {
    const li = document.createElement('li');
    li.dataset.id = it.id; if (it.id === badId) li.className = 'bad';
    li.innerHTML = '<span class="handle" title="Geser">☰</span><span class="ico"></span><div class="info"><div class="nm"></div><div class="tp"></div><button class="tag" hidden></button></div><button class="del" aria-label="Hapus">✕</button>';
    li.querySelector('.ico').textContent = it.kind === 'pdf' ? '📄' : '🖼️';
    li.querySelector('.nm').textContent = it.file.name;
    li.querySelector('.tp').textContent = LABEL[it.kind] + (it.cam ? ' · Judul: Dokumentasi' : '') + ' · ' + (it.file.size / 1048576).toFixed(2) + ' MB';
    li.querySelector('.del').onclick = () => { items = items.filter(x => x.id !== it.id); render(); };
    const tg = li.querySelector('.tag'); // tandai foto sebagai dokumentasi (dari sumber mana pun)
    if (it.kind !== 'pdf') {
      tg.hidden = false; tg.className = 'tag' + (it.cam ? ' on' : '');
      tg.textContent = it.cam ? '✓ Dokumentasi' : 'Jadikan dokumentasi';
      tg.onclick = () => { it.cam = !it.cam; render(); };
    }
    ul.appendChild(li);
  });
  $('#empty').hidden = items.length > 0;
  $('#btnMerge').disabled = items.length === 0;
}
const list = $('#list');
list.addEventListener('pointerdown', e => {
  const h = e.target.closest('.handle'); if (!h) return;
  drag = h.closest('li'); drag.classList.add('drag'); h.setPointerCapture(e.pointerId); e.preventDefault();
});
list.addEventListener('pointermove', e => {
  if (!drag) return;
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('#list > li');
  if (el && el !== drag) {
    const r = el.getBoundingClientRect();
    list.insertBefore(drag, e.clientY < r.top + r.height / 2 ? el : el.nextSibling);
  }
  if (e.clientY < 90) window.scrollBy(0, -12); else if (e.clientY > innerHeight - 90) window.scrollBy(0, 12);
});
function endDrag() {
  if (!drag) return;
  drag.classList.remove('drag'); drag = null;
  items = [...list.children].map(li => items.find(x => x.id == li.dataset.id));
  render();
}
list.addEventListener('pointerup', endDrag);
list.addEventListener('pointercancel', endDrag);

/* ----- Penggabungan ----- */
const tick = () => new Promise(r => setTimeout(r, 30));
function setProg(p, t) { $('#prog').hidden = false; $('#bar').style.width = Math.round(p * 100) + '%'; $('#progTxt').textContent = t; }

function loadImg(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => res({ i, u });
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Gambar rusak atau tidak dapat dibaca')); };
    i.src = u;
  });
}
async function prepImage(file, kind) {
  let blob = file;
  if (kind === 'heic') {
    if (typeof heic2any === 'undefined') throw new Error('Konverter HEIC tidak termuat');
    const r = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    blob = Array.isArray(r) ? r[0] : r;
  }
  const { i, u } = await loadImg(blob);
  const w0 = i.naturalWidth, h0 = i.naturalHeight;
  if (!w0 || !h0) { URL.revokeObjectURL(u); throw new Error('Gambar tidak valid'); }
  // PNG (sering berisi teks/tangkapan layar) diberi batas lebih longgar agar tetap terbaca
  const P = kind === 'png' ? { kb: CONFIG.IMG_TARGET_KB * 2, q: 0.7, px: 1400 }
                           : { kb: CONFIG.IMG_TARGET_KB, q: CONFIG.IMG_MIN_QUALITY, px: CONFIG.IMG_MIN_PX };
  let px = Math.min(CONFIG.IMG_MAX_PX, Math.max(w0, h0)), q = CONFIG.IMG_QUALITY, out, w, h;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  try {
    for (;;) { // kompres bertahap: turunkan kualitas dulu, lalu ukuran, sampai di bawah target
      const sc = px / Math.max(w0, h0);
      w = Math.max(1, Math.round(w0 * sc)); h = Math.max(1, Math.round(h0 * sc));
      c.width = w; c.height = h;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(i, 0, 0, w, h);
      out = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
      if (!out) throw new Error('Gagal memproses gambar');
      if (out.size <= P.kb * 1024) break;
      if (q - 0.1 >= P.q - 0.001) q = Math.round((q - 0.1) * 100) / 100;
      else if (px * 0.85 >= P.px) { px = Math.round(px * 0.85); q = 0.75; }
      else break;
    }
  } finally { URL.revokeObjectURL(u); c.width = c.height = 0; }
  return { bytes: await out.arrayBuffer(), w, h };
}

$('#btnMerge').onclick = async () => {
  const { PDFDocument } = PDFLib;
  $('#btnMerge').disabled = true; showMsg('');
  let cur = null;
  try {
    const out = await PDFDocument.create();
    const font = await out.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const M = 24, TB = 44, GAP = 16; // margin, ruang judul, jarak antar foto
    const place = (pg, im, x, y, cw, ch) => { // foto proporsional, tidak terpotong, di tengah kotak
      const sc = Math.min(cw / im.w, ch / im.h), dw = im.w * sc, dh = im.h * sc;
      pg.drawImage(im.img, { x: x + (cw - dw) / 2, y: y + (ch - dh) / 2, width: dw, height: dh });
    };
    const addTitle = (pg, PH, PW) => {
      const T = 'Dokumentasi', tw = font.widthOfTextAtSize(T, 18);
      pg.drawText(T, { x: (PW - tw) / 2, y: PH - M - 18, size: 18, font, color: PDFLib.rgb(0.043, 0.145, 0.275) });
    };
    // Foto kamera yang berurutan dikelompokkan: maksimal 2 foto per halaman Dokumentasi
    const units = [];
    for (let k = 0; k < items.length; k++) {
      if (items[k].cam && items[k + 1] && items[k + 1].cam) { units.push([items[k], items[k + 1]]); k++; }
      else units.push([items[k]]);
    }
    const n = units.length;
    for (let k = 0; k < n; k++) {
      const u = units[k]; cur = u[0];
      setProg(k / n, `Memproses ${k + 1} dari ${n}: ${u.map(x => x.file.name).join(' + ')}`); await tick();
      if (cur.kind === 'pdf') {
        const src = await PDFDocument.load(await cur.file.arrayBuffer(), { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(p => out.addPage(p));
        continue;
      }
      const ims = [];
      for (const it of u) {
        cur = it;
        const { bytes, w, h } = await prepImage(it.file, it.kind);
        ims.push({ img: await out.embedJpg(bytes), w, h });
      }
      if (u.length === 2) { // halaman Dokumentasi berisi 2 foto (atas dan bawah)
        const PW = 595.28, PH = 841.89, areaH = PH - 2 * M - TB, cellH = (areaH - GAP) / 2, cw = PW - 2 * M;
        const pg = out.addPage([PW, PH]);
        place(pg, ims[0], M, M + cellH + GAP, cw, cellH);
        place(pg, ims[1], M, M, cw, cellH);
        addTitle(pg, PH, PW);
      } else {
        const im = ims[0], land = im.w > im.h, PW = land ? 841.89 : 595.28, PH = land ? 595.28 : 841.89;
        const t = cur.cam ? TB : 0, pg = out.addPage([PW, PH]);
        place(pg, im, M, M, PW - 2 * M, PH - 2 * M - t);
        if (cur.cam) addTitle(pg, PH, PW);
      }
    }
    cur = null;
    setProg(0.95, 'Menyimpan PDF…'); await tick();
    const bytes = await out.save();
    pdfBlob = new Blob([bytes], { type: 'application/pdf' });
    pdfName = currentName(); pdfPages = out.getPageCount();
    setProg(1, 'Selesai');
    await showResult();
  } catch (err) {
    console.error(err);
    showMsg(`Gagal memproses${cur ? ` “${cur.file.name}”` : ''}: ${err.message}. Hapus atau ganti file tersebut, lalu coba lagi.`, 'err');
    render(cur && cur.id);
  } finally { $('#btnMerge').disabled = items.length === 0; $('#prog').hidden = true; }
};

/* ----- Hasil & pratinjau ----- */
async function showResult() {
  $('#stepEdit').hidden = true; $('#stepDone').hidden = false; scrollTo(0, 0);
  $('#rName').textContent = pdfName;
  $('#rInfo').textContent = `${pdfPages} halaman · ${(pdfBlob.size / 1048576).toFixed(2)} MB`;
  setUp('');
  const box = $('#preview'); box.innerHTML = '';
  try {
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await pdfBlob.arrayBuffer()) }).promise;
    const cnt = Math.min(doc.numPages, CONFIG.PREVIEW_MAX_PAGES);
    for (let p = 1; p <= cnt; p++) {
      const page = await doc.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(2, (box.clientWidth * 1.5) / base.width) });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      box.appendChild(c);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      page.cleanup();
    }
    if (doc.numPages > cnt) box.insertAdjacentHTML('beforeend', `<p class="hint">Pratinjau menampilkan ${cnt} halaman pertama dari ${doc.numPages}.</p>`);
    doc.destroy();
  } catch (e) { box.innerHTML = '<p class="hint">Pratinjau tidak tersedia, tetapi PDF sudah dibuat.</p>'; }
}

/* ----- Upload ke Google Drive ----- */
function setUp(html, cls) { const m = $('#upStatus'); m.innerHTML = html; m.className = 'msg ' + (cls || ''); m.hidden = !html; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(new Error('Gagal membaca PDF'));
    r.readAsDataURL(blob);
  });
}
$('#btnUp').onclick = async () => {
  const btn = $('#btnUp');
  if (!/^https:\/\/script\.google\.com\//.test(CONFIG.WEB_APP_URL)) {
    setUp('URL Web App belum diatur di script.js (CONFIG.WEB_APP_URL).', 'err'); return;
  }
  btn.disabled = true; btn.textContent = 'MENGUNGGAH…'; setUp('Mengunggah ke Google Drive, mohon tunggu…');
  try {
    const data = await toBase64(pdfBlob);
    const j = await api({ filename: pdfName, data });
    setUp(`✅ Berhasil diunggah.<br>Nama file: <b>${esc(j.name)}</b><br>Folder: ${esc(j.folder)}<br><a href="${esc(j.url)}" target="_blank" rel="noopener">Buka di Google Drive</a>`, 'ok');
    btn.textContent = 'UPLOAD ULANG'; setDest(j.folder);
  } catch (err) {
    setUp('❌ Upload gagal: ' + esc(err.message), 'err');
    btn.textContent = 'COBA LAGI';
  } finally { btn.disabled = false; }
};

/* ----- Simpan ke iPhone ----- */
$('#btnSavePdf').onclick = async () => {
  const file = new File([pdfBlob], pdfName, { type: 'application/pdf' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: pdfName }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const u = URL.createObjectURL(pdfBlob), a = document.createElement('a');
  a.href = u; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
};

/* ----- Dokumen baru ----- */
$('#btnNew').onclick = () => {
  if (!confirm('Mulai dokumen baru? Daftar file saat ini akan dikosongkan (file asli di perangkat tidak dihapus).')) return;
  items = []; pdfBlob = null; $('#preview').innerHTML = ''; $('#btnUp').textContent = 'UPLOAD KE DRIVE';
  $('#date').value = todayISO(); dateTouched = false; $('#fname').textContent = currentName(); showMsg('');
  $('#stepDone').hidden = true; $('#stepEdit').hidden = false; render(); scrollTo(0, 0);
};
render();

/* ----- Komunikasi dengan Apps Script ----- */
const urlOk = () => /^https:\/\/script\.google\.com\//.test(CONFIG.WEB_APP_URL);
async function api(body, ms = 120000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  let res;
  try {
    res = await fetch(CONFIG.WEB_APP_URL, {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // tanpa preflight CORS
      body: JSON.stringify(Object.assign({ secret: CONFIG.SECRET }, body))
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Waktu habis menunggu server Apps Script. Periksa internet lalu coba lagi.');
    throw new Error('Tidak dapat terhubung ke server Apps Script (' + e.message + '). Periksa internet, URL /exec, akses Web App “Anyone”, dan izin skrip sudah disetujui.');
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new Error('Server membalas HTTP ' + res.status);
  let j; try { j = await res.json(); } catch { throw new Error('Balasan server tidak valid. Pastikan akses Web App “Anyone” dan URL berakhiran /exec.'); }
  if (!j.ok) throw new Error(j.error || 'Permintaan ditolak server');
  return j;
}

/* ----- Folder tujuan & Pengaturan ----- */
function setDest(name) {
  curDest = name || '';
  $('#destName').textContent = name || 'belum diatur / tidak dapat diakses';
  $('#setCur').textContent = name || '-';
}
async function loadDest() {
  if (!urlOk()) { $('#destName').textContent = 'URL Web App belum diatur'; return; }
  try { { const f = (await api({ action: 'info' }, 20000)).folder; setDest(f && (f.label || f.name)); } }
  catch (e) { $('#destName').textContent = 'tidak dapat dimuat'; }
}
function setMsg(t, cls) { const m = $('#setMsg'); m.textContent = t; m.className = 'msg ' + (cls || ''); m.hidden = !t; }
function closeSheet() { $('#pickBox').hidden = true; folderTree = []; $('#sheet').hidden = true; $('#pin').value = ''; $('#fid').value = ''; checked = null; $('#btnSaveFolder').disabled = true; setMsg(''); }
$('#btnSet').onclick = () => { setMsg(''); $('#setCur').textContent = curDest || '-'; $('#sheet').hidden = false; };
$('#btnSetClose').onclick = closeSheet;
$('#fid').addEventListener('input', () => { $('#selMonth').value = ''; checked = null; $('#btnSaveFolder').disabled = true; $('#btnSaveFolder').textContent = 'SIMPAN FOLDER TUJUAN'; });

$('#btnCheck').onclick = async () => {
  if (!urlOk()) return setMsg('URL Web App belum diatur di script.js', 'err');
  const btn = $('#btnCheck'); btn.disabled = true; setMsg('Memeriksa folder…'); $('#btnSaveFolder').disabled = true;
  try {
    const j = await api({ action: 'check', pin: $('#pin').value, folderId: $('#fid').value });
    checked = { input: $('#fid').value, name: j.folder.name, parent: j.folder.parent };
    setMsg(`Folder valid: ${j.folder.name}${j.folder.parent ? ' (di dalam ' + j.folder.parent + ')' : ''}. Akses tulis tersedia.`, 'ok');
    $('#btnSaveFolder').disabled = false;
  } catch (e) { checked = null; setMsg(e.message, 'err'); }
  finally { btn.disabled = false; }
};

$('#btnSaveFolder').onclick = async () => {
  if (!checked) return;
  const loc = checked.name + (checked.parent ? ' (di dalam ' + checked.parent + ')' : '');
  if (!confirm(`Ganti folder tujuan upload?\n\nDari: ${curDest || '-'}\nKe: ${loc}\n\nHanya berlaku untuk upload berikutnya. File lama tidak dipindahkan.`)) return;
  const btn = $('#btnSaveFolder'); btn.disabled = true; setMsg('Menyimpan…');
  try {
    const j = await api({ action: 'set', pin: $('#pin').value, folderId: checked.input });
    setDest(j.folder.label || j.folder.name); $('#fid').value = ''; checked = null;
    if (folderTree.length) { activeFolderId = j.folder.id || ''; fillYears(); }
    setMsg('Folder tujuan diganti ke: ' + (j.folder.label || j.folder.name), 'ok'); btn.textContent = 'TERSIMPAN ✓';
  } catch (e) { setMsg(e.message, 'err'); btn.disabled = false; }
};

/* ----- Pilih folder dari daftar (E-Kinerja > Tahun > Triwulan > Bulan) ----- */
function opt(v, t) { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }
function resetSave() { checked = null; $('#btnSaveFolder').disabled = true; $('#btnSaveFolder').textContent = 'SIMPAN FOLDER TUJUAN'; }
function findActive() { // [indeks tahun, indeks triwulan] yang memuat folder aktif
  for (let i = 0; i < folderTree.length; i++)
    for (let j = 0; j < folderTree[i].folders.length; j++) {
      const t = folderTree[i].folders[j];
      if (t.id === activeFolderId || t.folders.some(m => m.id === activeFolderId)) return [i, j];
    }
  return null;
}
function fillYears() {
  const sy = $('#selYear'); sy.innerHTML = '';
  folderTree.forEach((y, i) => sy.appendChild(opt(i, y.name)));
  const a = findActive();
  const yi = a ? a[0] : Math.max(0, folderTree.findIndex(y => y.name.indexOf(String(new Date().getFullYear())) >= 0));
  sy.value = String(yi); fillTW(a ? a[1] : -1);
}
function fillTW(sel) {
  const y = folderTree[+$('#selYear').value], st = $('#selTW'); st.innerHTML = '';
  st.appendChild(opt('', '— pilih triwulan —'));
  (y ? y.folders : []).forEach((t, j) => st.appendChild(opt(j, t.name)));
  if (sel >= 0) st.value = String(sel);
  fillMonths();
}
function fillMonths() {
  const y = folderTree[+$('#selYear').value], ti = $('#selTW').value, sm = $('#selMonth'); sm.innerHTML = '';
  const t = y && ti !== '' ? y.folders[+ti] : null;
  sm.appendChild(opt('', '— pilih bulan —'));
  (t ? t.folders : []).forEach(m => sm.appendChild(opt(m.id, m.name + (m.id === activeFolderId ? ' (aktif)' : ''))));
  resetSave();
  if (t && !t.folders.length) setMsg('Folder triwulan ini belum punya folder bulan.', 'err');
}
$('#selYear').onchange = () => { setMsg(''); fillTW(-1); };
$('#selTW').onchange = () => { setMsg(''); fillMonths(); };
$('#selMonth').onchange = () => {
  const id = $('#selMonth').value, btn = $('#btnSaveFolder');
  btn.textContent = 'SIMPAN FOLDER TUJUAN';
  if (!id) { resetSave(); return setMsg(''); }
  const t = folderTree[+$('#selYear').value].folders[+$('#selTW').value], m = t.folders.find(x => x.id === id);
  $('#fid').value = ''; checked = { input: id, name: m.name, parent: t.name };
  if (id === activeFolderId) { btn.disabled = true; setMsg('Folder ini sudah aktif.'); }
  else { btn.disabled = false; setMsg(`Terpilih: ${m.name} (di dalam ${t.name}).`, 'ok'); }
};
$('#btnList').onclick = async () => {
  if (!urlOk()) return setMsg('URL Web App belum diatur di script.js', 'err');
  const btn = $('#btnList'); btn.disabled = true; setMsg('Memuat daftar folder…');
  try {
    const j = await api({ action: 'list', pin: $('#pin').value }, 60000);
    folderTree = j.years || []; activeFolderId = j.active || ''; fillYears();
    $('#pickBox').hidden = !folderTree.length;
    setMsg(folderTree.length ? 'Pilih tahun, triwulan, lalu bulan.' : 'Tidak ada folder tahun di dalam folder E-Kinerja.', folderTree.length ? '' : 'err');
  } catch (e) { setMsg(e.message, 'err'); }
  finally { btn.disabled = false; }
};
loadDest();
