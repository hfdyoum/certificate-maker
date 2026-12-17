'use strict';
const $ = id => document.getElementById(id);
const KEY = 'certMaker.v1';
const FIELDS = ['template','title','org','name','desc','course','date','signer','c1','c2','font','size','orient'];
const TEMPLATES = [
  ['Classic Gold','ذهبي كلاسيكي','#145C45','#C9A45C'],
  ['Emerald Band','الشريط الزمردي','#0B3026','#C9A45C'],
  ['Midnight Green','الأخضر الداكن','#0B3026','#D9B970'],
  ['Modern Corners','الزوايا الحديثة','#1F3A5F','#B8863B']];
const images = {}, cache = {};
let lang = 'en', currentId = null, projects = [];
try { lang = localStorage.getItem(KEY+'.lang') || 'en'; projects = clean(JSON.parse(localStorage.getItem(KEY) || '[]')); }
catch { toast('Saved data could not be read'); }

const t = (en, ar) => lang === 'ar' ? ar : en;
const isAr = s => /[\u0600-\u06FF]/.test(s);
function toast(msg) { const e = $('toast'); e.textContent = msg; e.style.display = 'block'; clearTimeout(e.t); e.t = setTimeout(() => e.style.display = 'none', 3500); }
function el(tag, text, fn, cls) { const e = document.createElement(tag); e.textContent = text || ''; if (fn) e.onclick = fn; if (cls) e.className = cls; return e; }

// Keeps only well-formed records; images must be embedded data URLs (never remote links)
function clean(list) {
  if (!Array.isArray(list)) throw Error('bad file');
  return list.filter(p => p && p.d && Array.isArray(p.names)).map(p => {
    const d = {};
    FIELDS.forEach(k => d[k] = String(p.d[k] ?? ''));
    ['logo','sign','stamp'].forEach(k => { if (String(p.d[k]).startsWith('data:image/')) d[k] = p.d[k]; });
    return { id: String(p.id), updated: Number(p.updated) || Date.now(), d, names: p.names.map(String).filter(Boolean) };
  });
}
function store(next) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); projects = next; refresh(); return true; }
  catch { toast(t('Storage is full. Export a backup, then delete old records.','التخزين ممتلئ. صدّر نسخة ثم احذف سجلات قديمة.')); return false; }
}

/* ---------- Drawing (the canvas shapes Arabic natively, so PDF = preview) ---------- */
function loadImg(src) {
  return cache[src] ||= new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
const family = f => f === 'Inter' ? 'Inter, Tajawal, sans-serif' : '"Playfair Display", Amiri, serif';
async function draw(canvas, d, name, scale = 2) {
  const land = d.orient !== 'p', W = land ? 1188 : 840, H = land ? 840 : 1188, tpl = +d.template || 0;
  const sample = [d.title, d.org, name, d.course, d.desc].join(' ');
  await Promise.all(['Inter','Tajawal','Amiri','"Playfair Display"'].flatMap(f => [400,700].map(w => document.fonts.load(`${w} 30px ${f}`, sample || 'a').catch(() => {}))));
  const [logo, sign, stamp] = await Promise.all(['logo','sign','stamp'].map(k => d[k] ? loadImg(d[k]) : null));
  canvas.width = W*scale; canvas.height = H*scale;
  const x = canvas.getContext('2d'); x.scale(scale, scale);
  const ar = isAr(d.title + d.org + d.course + d.desc + name), dark = tpl === 2;
  const main = d.c1, accent = d.c2, ink = dark ? '#F4F1E6' : '#202923';
  const rect = (a,b,w,h,c) => { x.fillStyle = c; x.fillRect(a,b,w,h); };
  const frame = (m,c,lw) => { x.strokeStyle = c; x.lineWidth = lw; x.strokeRect(m,m,W-2*m,H-2*m); };
  const poly = (pts,c) => { x.fillStyle = c; x.beginPath(); pts.forEach(p => x.lineTo(...p)); x.fill(); };
  rect(0,0,W,H, dark ? main : '#FFFEFB');
  let left = 90, width = W-180;
  if (tpl === 0) { frame(26,main,14); frame(46,accent,3); frame(54,accent,1); }
  if (tpl === 1) {
    const band = 150;
    rect(ar ? W-band : 0,0,band,H,main); rect(ar ? W-band-12 : band,0,12,H,accent);
    left = ar ? 50 : band+50; width = W-band-100; frame(20,accent,1.5);
  }
  if (tpl === 2) { frame(30,accent,3); frame(42,accent,1); [[42,42],[W-42,42],[42,H-42],[W-42,H-42]].forEach(([a,b]) => poly([[a-18,b],[a,b-18],[a+18,b],[a,b+18]],accent)); }
  if (tpl === 3) {
    poly([[0,0],[270,0],[0,270]],main); poly([[0,290],[290,0],[320,0],[0,320]],accent);
    poly([[W,H],[W-270,H],[W,H-270]],main); poly([[W,H-290],[W-290,H],[W-320,H],[W,H-320]],accent);
    frame(24,main,2);
  }
  const cx = left + width/2, font = family(d.font);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = ar ? 'rtl' : 'ltr';
  // Wraps to width and shrinks until it fits in maxLines
  function text(s, y, size, color, bold, maxLines = 1, w = width, at = cx) {
    if (!s) return;
    let lines;
    for (;; size--) {
      x.font = `${bold ? 700 : 400} ${size}px ${font}`;
      lines = [''];
      s.split(/\s+/).forEach(word => { const n = lines.length-1, joined = (lines[n]+' '+word).trim(); if (x.measureText(joined).width <= w || !lines[n]) lines[n] = joined; else lines.push(word); });
      if ((lines.length <= maxLines && lines.every(l => x.measureText(l).width <= w)) || size <= 9) break;
    }
    x.fillStyle = color;
    lines.forEach((l,i) => x.fillText(l, at, y + (i-(lines.length-1)/2)*size*1.45, w));
  }
  function image(img, a, b, w, h) {
    if (!img) return;
    const r = Math.min(w/img.width, h/img.height);
    x.drawImage(img, a-img.width*r/2, b-img.height*r/2, img.width*r, img.height*r);
  }
  const Y = p => H*p, head = dark ? accent : main;
  image(logo, cx, Y(.13), 160, H*.095);
  text(d.org, Y(.21), 25, ink, true);
  text(d.title, Y(.31), 54, head, true);
  text(ar ? 'تُمنح هذه الشهادة إلى' : 'This certificate is presented to', Y(.405), 19, ink);
  text(name, Y(.49), 48, dark ? '#fff' : main, true);
  rect(cx-170, Y(.545), 340, 2, accent);
  text(d.desc, Y(.615), 20, ink, false, 3, width*.82);
  text(d.course, Y(.71), 29, head, true, 2, width*.85);
  const col = width*.28, a = left+col/2+20, b = left+width-col/2-20;
  const dateX = ar ? b : a, signX = ar ? a : b;
  const when = d.date ? new Date(d.date+'T12:00').toLocaleDateString(ar ? 'ar-DZ' : 'en-GB', {day:'numeric',month:'long',year:'numeric'}) : '';
  image(sign, signX, Y(.81), col*.8, H*.075);
  image(stamp, cx, Y(.83), 130, 120);
  [[dateX, when, ar ? 'تاريخ الإصدار' : 'Issue date'], [signX, d.signer, ar ? 'التوقيع' : 'Signature']].forEach(([at,value,label]) => {
    text(value, Y(.855), 19, ink, false, 1, col, at);
    rect(at-col/2, Y(.875), col, 1.5, accent);
    text(label, Y(.902), 15, ink, false, 1, col, at);
  });
}

/* ---------- Editor ---------- */
function data() { const d = {...images}; FIELDS.forEach(k => d[k] = $(k).value.trim()); return d; }
const bulkNames = () => $('bulk').value.split('\n').map(s => s.trim()).filter(Boolean);
const allNames = () => bulkNames().length ? bulkNames() : [$('name').value.trim()].filter(Boolean);
let drawing = false, again = false;
async function preview() {
  if (drawing) { again = true; return; }
  drawing = true;
  do {
    again = false;
    const tmp = document.createElement('canvas');
    await draw(tmp, data(), $('name').value.trim() || allNames()[0] || t('Recipient Name','اسم المستلم'));
    $('cv').width = tmp.width; $('cv').height = tmp.height; $('cv').getContext('2d').drawImage(tmp,0,0);
  } while (again);
  drawing = false;
}
function people() {
  const names = bulkNames(), box = $('people');
  box.replaceChildren();
  if (names.length) box.append(el('b', t(`${names.length} recipients`, `عدد المستلمين: ${names.length}`)));
  const set = list => { $('bulk').value = list.join('\n'); people(); preview(); };
  names.forEach((n,i) => {
    const row = el('div','',null,'row'), input = el('input');
    input.value = n; input.setAttribute('aria-label', t('Recipient','المستلم'));
    input.onchange = () => { names[i] = input.value.trim(); set(names.filter(Boolean)); };
    row.append(input,
      el('button', t('View','عرض'), () => { $('name').value = n; preview(); }),
      el('button', 'PDF', () => download(data(), n)),
      el('button', '✕', () => { names.splice(i,1); $('name').value = ''; set(names); }, 'danger'));
    box.append(row);
  });
}
function valid(names) {
  const miss = ['title','org'].filter(k => !$(k).value.trim());
  if (miss.length || !names.length) { toast(t('Fill in the title, organization and at least one recipient.','أدخل العنوان واسم المؤسسة ومستلمًا واحدًا على الأقل.')); return false; }
  return true;
}
function record(d, names) {
  const old = projects.find(p => p.id === currentId);
  const p = { id: old ? old.id : String(Date.now()), updated: Date.now(), d, names: [...new Set([...(old ? old.names : []), ...names])] };
  if (!store([p, ...projects.filter(q => q.id !== p.id)])) return false;
  currentId = p.id; return true;
}
function fill(d, name) {
  FIELDS.forEach(k => $(k).value = d[k] ?? '');
  $('name').value = name;
  ['logo','sign','stamp'].forEach(k => d[k] ? images[k] = d[k] : delete images[k]);
}
function fresh(tpl = 0) {
  currentId = null;
  fill({template:tpl, title:t('Certificate of Achievement','شهادة تقدير'), org:'', desc:t('In recognition of successfully completing','تقديرًا لإتمامه بنجاح'), course:'', date:new Date().toLocaleDateString('en-CA'), signer:'', c1:TEMPLATES[tpl][2], c2:TEMPLATES[tpl][3], font:'Inter', size:'a4', orient:'l'}, '');
  $('bulk').value = ''; document.querySelectorAll('[data-img]').forEach(i => i.value = '');
  people();
}

/* ---------- Output ---------- */
const safe = s => s.replace(/[\\/:*?"<>|]/g,'').slice(0,60) || 'certificate';
async function render(d, name) { const c = document.createElement('canvas'); await draw(c,d,name); return c.toDataURL('image/jpeg',.94); }
async function makePdf(d, name) {
  const o = d.orient === 'p' ? 'portrait' : 'landscape';
  const doc = new jspdf.jsPDF({orientation:o, unit:'mm', format:d.size || 'a4'});
  doc.addImage(await render(d,name), 'JPEG', 0, 0, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight());
  return doc;
}
function saveBlob(blob, filename) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function download(d, name) {
  if (!window.jspdf) return toast(t('PDF library not loaded. Check your connection.','تعذر تحميل مكتبة PDF. تحقق من الاتصال.'));
  if (!d.title || !d.org || !name) return valid([]);
  const doc = await makePdf(d,name);
  saveBlob(doc.output('blob'), safe(name)+'.pdf');
  if (document.querySelector('#edit.on')) record(d,[name]);
}
async function zipAll() {
  const names = allNames(), d = data();
  if (!valid(names)) return;
  if (!window.JSZip || !window.jspdf) return toast(t('Libraries not loaded. Check your connection.','تعذر تحميل المكتبات. تحقق من الاتصال.'));
  $('zip').disabled = true;
  try {
    const zip = new JSZip();
    for (let i = 0; i < names.length; i++) {
      toast(`${i+1} / ${names.length}`);
      zip.file(`${i+1}-${safe(names[i])}.pdf`, (await makePdf(d,names[i])).output('arraybuffer'));
    }
    saveBlob(await zip.generateAsync({type:'blob'}), 'certificates.zip');
    record(d,names);
  } finally { $('zip').disabled = false; }
}
async function importSheet(file) {
  try {
    const wb = /\.csv$/i.test(file.name) ? XLSX.read(await file.text(), {type:'string', raw:true}) : XLSX.read(await file.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, raw:false});
    const header = /^(name|full name|recipient|الاسم|اسم المستلم|الاسم الكامل)$/i;
    let col = (rows[0] || []).findIndex(c => header.test(String(c).trim()));
    const start = col < 0 ? 0 : 1; col = Math.max(col,0);
    const names = rows.slice(start).map(r => String(r[col] ?? '').replace(/^\uFEFF/,'').trim()).filter(Boolean);
    if (!names.length) throw Error('empty');
    $('bulk').value = [...bulkNames(), ...names].join('\n'); people(); preview();
    toast(t(`Imported ${names.length} names`, `تم استيراد ${names.length} اسمًا`));
  } catch { toast(t('No names could be read from this file.','تعذرت قراءة أسماء من هذا الملف.')); }
}

/* ---------- Pages ---------- */
function show(id) {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('on', s.id === id));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === id));
  if (id === 'edit') preview();
  if (id === 'tpl') gallery();
}
function open(p) { currentId = p.id; fill(p.d, p.names[0] || ''); $('bulk').value = p.names.length > 1 ? p.names.join('\n') : ''; people(); show('edit'); }
function refresh() {
  $('sCerts').textContent = projects.reduce((n,p) => n+p.names.length, 0);
  $('sPeople').textContent = new Set(projects.flatMap(p => p.names)).size;
  const empty = () => el('p', t('Nothing here yet. Create your first certificate.','لا يوجد شيء بعد. أنشئ شهادتك الأولى.'));
  $('recent').replaceChildren(...projects.slice(0,5).map(p => {
    const row = el('div','',null,'row');
    row.append(el('span', `${p.d.title}: ${p.d.course || p.d.org} (${p.names.length})`), el('button', t('Open','فتح'), () => open(p)));
    return row;
  }));
  if (!projects.length) $('recent').append(empty());
  const q = $('search').value.trim().toLowerCase();
  const rows = projects.flatMap(p => p.names.filter(n => n.toLowerCase().includes(q)).map(n => {
    const row = el('div','',null,'row');
    row.append(el('span', `${n} — ${p.d.title} (${p.d.date})`),
      el('button', t('Preview','معاينة'), async () => { $('modalImg').src = await render(p.d,n); $('modal').showModal(); }),
      el('button', 'PDF', () => download(p.d,n)),
      el('button', t('Delete','حذف'), () => {
        if (!confirm(t(`Delete the certificate for ${n}?`, `حذف شهادة ${n}؟`))) return;
        store(projects.map(x => x.id === p.id ? {...x, names:x.names.filter(m => m !== n)} : x).filter(x => x.names.length));
      }, 'danger'));
    return row;
  }));
  $('records').replaceChildren(...(rows.length ? rows : [q ? el('p', t('No matching names.','لا توجد أسماء مطابقة.')) : empty()]));
}
function gallery() {
  $('gallery').replaceChildren(...TEMPLATES.map((tp,i) => {
    const b = el('button','',() => { $('template').value = i; $('c1').value = tp[2]; $('c2').value = tp[3]; show('edit'); }), c = el('canvas');
    b.append(c, el('b', t(tp[0],tp[1])));
    draw(c, {...data(), template:i, c1:tp[2], c2:tp[3], orient:'l', title:t('Certificate of Achievement','شهادة تقدير'), org:t('Your Organization','اسم مؤسستك')}, t('Recipient Name','اسم المستلم'), .5);
    return b;
  }));
}
function setLang(l) {
  lang = l;
  try { localStorage.setItem(KEY+'.lang', l); } catch {}
  document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-ar]').forEach(e => { e.dataset.en ||= e.textContent; e.textContent = e.dataset[l]; });
  $('lang').value = l;
  const chosen = $('template').value || 0;
  $('template').replaceChildren(...TEMPLATES.map((tp,i) => new Option(t(tp[0],tp[1]), i)));
  $('template').value = chosen;
  refresh(); people();
}

/* ---------- Events ---------- */
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
$('newBtn').onclick = () => { fresh(); show('edit'); };
FIELDS.forEach(k => $(k).addEventListener('input', preview));
$('template').addEventListener('change', () => { const tp = TEMPLATES[$('template').value]; $('c1').value = tp[2]; $('c2').value = tp[3]; preview(); });
$('bulk').oninput = () => { $('name').value = ''; people(); preview(); };
$('sheet').onchange = e => { if (e.target.files[0]) importSheet(e.target.files[0]); e.target.value = ''; };
document.querySelectorAll('[data-img]').forEach(input => input.onchange = async () => {
  const file = input.files[0]; if (!file) return;
  if (!file.type.startsWith('image/') || file.size > 5e6) return toast(t('Choose an image under 5 MB.','اختر صورة أقل من 5 ميغابايت.'));
  const url = URL.createObjectURL(file), img = await loadImg(url);
  if (!img || !img.width) return toast(t('This image could not be read.','تعذرت قراءة الصورة.'));
  const c = document.createElement('canvas'), r = Math.min(1, 500/Math.max(img.width,img.height));
  c.width = img.width*r; c.height = img.height*r; c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  URL.revokeObjectURL(url);
  images[input.dataset.img] = c.toDataURL('image/png'); preview();
});
$('clearImg').onclick = () => { ['logo','sign','stamp'].forEach(k => delete images[k]); document.querySelectorAll('[data-img]').forEach(i => i.value = ''); preview(); };
$('pdf').onclick = () => { const n = $('name').value.trim() || allNames()[0]; if (valid(n ? [n] : [])) download(data(), n); };
$('zip').onclick = zipAll;
$('save').onclick = () => { const n = allNames(); if (valid(n) && record(data(), n)) toast(t('Saved','تم الحفظ')); };
$('print').onclick = async () => {
  const n = $('name').value.trim() || allNames()[0], d = data();
  if (!valid(n ? [n] : [])) return;
  const img = el('img'); img.src = await render(d,n);
  const style = $('pageStyle') || document.head.appendChild(Object.assign(el('style'), {id:'pageStyle'}));
  style.textContent = `@page{size:${d.size.toUpperCase()} ${d.orient === 'p' ? 'portrait' : 'landscape'};margin:0}`;
  $('printArea').replaceChildren(img); await img.decode(); record(d,[n]); window.print();
};
$('search').oninput = refresh;
$('lang').onchange = e => setLang(e.target.value);
$('export').onclick = () => saveBlob(new Blob([JSON.stringify(projects)], {type:'application/json'}), 'certificates-backup.json');
$('import').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const incoming = clean(JSON.parse(await file.text()));
    if (!incoming.length) throw Error('empty');
    if (store([...incoming, ...projects.filter(p => !incoming.some(q => q.id === p.id))])) toast(t('Backup imported','تم استيراد النسخة'));
  } catch { toast(t('This is not a valid backup file.','ملف النسخة الاحتياطية غير صالح.')); }
  e.target.value = '';
};
$('wipe').onclick = () => { if (confirm(t('Delete all saved certificates?','حذف كل الشهادات المحفوظة؟'))) { currentId = null; store([]); } };

setLang(lang); fresh(); refresh(); show('dash');
