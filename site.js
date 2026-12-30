// Blunder Hunt stüdyosu: sunucusu yoktur. Videolar gizli depoda durur; sayfa onları kullanıcının kendi anahtarıyla okur.
{
const DEPO = 'vansamett12-commits/satranc-bulmaca', DAL = 'uzun-video', AKIS = 'uzun-yayin.yml', AD = 'bh-anahtar';
const $ = (i) => document.getElementById(i), bekle = (s) => new Promise((r) => setTimeout(r, s * 1000));
const el = (ad, o = {}, ...c) => { const e = Object.assign(document.createElement(ad), o); e.append(...c); return e; };
let anahtar = ''; try { anahtar = localStorage.getItem(AD) ?? ''; } catch { /* gizli sekme */ }
const HATA = { 401: 'Anahtar geçersiz ya da süresi dolmuş. Çıkış yapıp yenisini gir.', 403: 'Anahtarın buna izni yok ya da GitHub kısa süreliğine sınırladı.', 404: 'Bulunamadı. Anahtar satranc-bulmaca deposuna açık mı?' };

async function api(yol, o = {}) {
  let r;
  try { r = await fetch(`https://api.github.com/repos/${DEPO}${yol}`, { cache: 'no-store', ...o, headers: { Accept: o.ham ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${anahtar}` } }); }
  catch { throw new Error('GitHub’a ulaşılamadı. İnternetini kontrol edip tekrar dene.'); }
  if (!r.ok) throw Object.assign(new Error(HATA[r.status] ?? `GitHub hatası (${r.status}).`), { durum: r.status });
  return r;
}
const ham = (yol, dal = 'main') => api(`/contents/${yol}?ref=${dal}`, { ham: true });
const bolum = (md, ad) => md.split(`## ${ad}\n`)[1]?.split('\n## ')[0].trim() ?? '';
const tr = (d) => new Date(d).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
function durumu(d) {
  if (!d) return ['hazir', 'Hazır, yüklenmedi'];
  if (d.gizlilik === 'public' || (d.yayin && new Date(d.yayin) <= new Date())) return ['yayinda', 'Yayında'];
  return d.yayin ? ['kuruldu', `Kuruldu: ${tr(d.yayin)}`] : ['kuruldu', 'YouTube’da gizli'];
}

async function indir(dosya, boyut, dugme, cubuk, not) {
  dugme.disabled = true; cubuk.hidden = false; cubuk.value = 0; not.textContent = '';
  try {
    const oku = (await ham(dosya, DAL)).body.getReader(), parca = []; let n = 0;
    for (;;) { const { done, value } = await oku.read(); if (done) break; parca.push(value); n += value.length; cubuk.value = n / boyut; }
    if (n !== boyut) throw new Error('İndirme yarıda kaldı, tekrar dene.');
    const u = URL.createObjectURL(new Blob(parca, { type: 'video/mp4' }));
    el('a', { href: u, download: dosya }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    not.textContent = 'Video indirildi.';
  } catch (e) { not.textContent = e.message; }
  dugme.disabled = false; cubuk.hidden = true;
}

// Türkiye yıl boyu UTC+3.
const aksam = () => { const d = new Date(Date.now() + 3 * 36e5); if (d.getUTCHours() >= 19) d.setUTCDate(d.getUTCDate() + 1); return `${d.toISOString().slice(0, 10)}T20:00`; };
function sor(baslik) {
  $('ne').textContent = baslik; $('saat').value = aksam(); $('hemen').checked = false; $('saat').disabled = false; $('uyari').textContent = '';
  return new Promise((r) => {
    const s = $('onay'); s.returnValue = '';
    $('hemen').onchange = () => { $('saat').disabled = $('hemen').checked; };
    $('evet').onclick = (e) => { if (!$('hemen').checked && !(new Date(`${$('saat').value}:00+03:00`) - Date.now() > 20 * 6e4)) { e.preventDefault(); $('uyari').textContent = 'Saat en az 20 dakika sonrası olmalı.'; } };
    s.onclose = () => r(s.returnValue !== 'evet' ? null : $('hemen').checked ? 'hemen' : new Date(`${$('saat').value}:00+03:00`).toISOString());
    s.showModal();
  });
}
async function calistir(ad, adim, saat, not) {
  const son = async () => (await (await api(`/actions/workflows/${AKIS}/runs?per_page=1`)).json()).workflow_runs[0];
  const once = (await son())?.id;
  await api(`/actions/workflows/${AKIS}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { adim, bolum: ad, saat: saat ?? '' } }) });
  for (let i = 0; i < 60; i++) {
    not.textContent = adim === 'yukle' ? 'Yükleniyor. Genelde birkaç dakika sürer, sayfayı kapatsan da devam eder.' : 'YouTube’a bakılıyor...';
    await bekle(6);
    const k = await son();
    if (k && k.id !== once && k.status === 'completed') { if (k.conclusion !== 'success') throw new Error('İşlem tamamlanamadı. Claude’a yaz, nedenine baksın.'); return; }
  }
  throw new Error('Uzun sürdü. Biraz sonra Yenile’ye bas; tekrar yüklemeye gerek yok.');
}

async function kart(dosya, hepsi) {
  const ad = dosya.name.replace(/\.mp4$/, ''), yer = `uzun/bolumler/${ad}/yayin`;
  const [md, d] = await Promise.all([ham(`${yer}/YAYIN.md`).then((r) => r.text()), hepsi.some((x) => x.name === `${ad}.json`) ? ham(`${ad}.json`, DAL).then((r) => r.json()) : null]);
  const baslik = bolum(md, 'Başlık').match(/\*\*(.+?)\*\*/)?.[1] ?? ad, aciklama = bolum(md, 'Açıklama').replace(/^```\n?|\n?```$/g, ''), [sinif, yazi] = durumu(d);
  const resim = el('img', { alt: `Kapak: ${baslik}` }), cubuk = el('progress', { max: 1, hidden: true }), not = el('p'); not.setAttribute('role', 'status');
  ham(`${yer}/kapak.png`).then((r) => r.blob()).then((b) => { resim.src = URL.createObjectURL(new Blob([b], { type: 'image/png' })); }).catch(() => {});
  const in_ = el('button', { textContent: `İndir (${Math.round(dosya.size / 1e6)} MB)` }); in_.onclick = () => indir(dosya.name, dosya.size, in_, cubuk, not);
  const tus = el('span', { className: 't' }, in_);
  const is = (dugme, f) => { dugme.onclick = async () => { dugme.disabled = true; try { await f(); } catch (e) { not.textContent = e.message; dugme.disabled = false; } }; tus.append(dugme); };
  if (!d) is(el('button', { className: 'k', textContent: 'YouTube’a yükle' }), async () => { const s = await sor(baslik); if (!s) throw new Error(''); await calistir(ad, 'yukle', s, not); await ac(); });
  else {
    if (/^[\w-]{11}$/.test(d.id)) tus.append(el('a', { className: 'd', href: sinif === 'yayinda' ? `https://youtu.be/${d.id}` : `https://studio.youtube.com/video/${d.id}/edit`, target: '_blank', rel: 'noreferrer', textContent: sinif === 'yayinda' ? 'YouTube’da aç' : 'Studio’da aç' }));
    is(el('button', { className: 's', textContent: 'Durumu tazele' }), async () => { await calistir(ad, 'kontrol', '', not); await ac(); });
  }
  const yorum = bolum(md, 'Sabit yorum'), kop = el('button', { className: 's', textContent: 'Yorumu kopyala' });
  kop.onclick = () => navigator.clipboard.writeText(yorum).then(() => { kop.textContent = 'Kopyalandı'; }, () => { kop.textContent = 'Elle seçip kopyala'; });
  return el('article', {}, resim, el('div', { className: 'i' }, el('span', { className: `r ${sinif}`, textContent: yazi }), el('h2', { textContent: baslik }), tus, cubuk, not),
    el('details', {}, el('summary', { textContent: 'Açıklama, etiketler ve sabit yorum' }), el('pre', { textContent: aciklama }), el('pre', { textContent: bolum(md, 'Etiketler') }), el('pre', { textContent: yorum }), kop));
}
async function ac() {
  $('giris').hidden = !!anahtar; $('yenile').hidden = $('cik').hidden = !anahtar; if (!anahtar) return $('liste').replaceChildren();
  $('mesaj').textContent = 'Videolar getiriliyor...';
  try {
    const hepsi = await (await api(`/contents?ref=${DAL}`)).json(), v = hepsi.filter((x) => /^[\w-]+\.mp4$/.test(x.name)).reverse();
    $('liste').replaceChildren(...await Promise.all(v.map((x) => kart(x, hepsi)))); $('mesaj').textContent = v.length ? '' : 'Henüz video yok.';
  } catch (e) { $('liste').replaceChildren(); $('mesaj').textContent = e.message; }
}
$('giris').onsubmit = (e) => { e.preventDefault(); anahtar = $('anahtar').value.trim(); $('anahtar').value = ''; try { localStorage.setItem(AD, anahtar); } catch { /* yalnız bu oturum */ } ac(); };
$('cik').onclick = () => { anahtar = ''; try { localStorage.removeItem(AD); } catch { /* yok */ } $('mesaj').textContent = ''; ac(); };
$('yenile').onclick = ac;
ac();
}
