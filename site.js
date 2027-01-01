// Blunder Hunt stüdyosu: sunucusu yoktur. Videolar gizli depoda durur; sayfa onları kullanıcının kendi anahtarıyla okur.
{
const DEPO = 'vansamett12-commits/satranc-bulmaca', DAL = 'uzun-video', AKIS = 'uzun-yayin.yml', ISTEK = 'uzun-istek.yml', AD = 'bh-anahtar';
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

async function indir(dosya, boyut, dugme, cubuk, not, dal = DAL, ac_ = null) {
  dugme.disabled = true; cubuk.hidden = false; cubuk.value = 0; not.textContent = '';
  try {
    const oku = (await ham(dosya, dal)).body.getReader(), parca = []; let n = 0;
    for (;;) { const { done, value } = await oku.read(); if (done) break; parca.push(value); n += value.length; cubuk.value = n / boyut; }
    if (n !== boyut) throw new Error('İndirme yarıda kaldı, tekrar dene.');
    const u = URL.createObjectURL(new Blob(parca, { type: 'video/mp4' }));
    if (ac_) ac_(u); else { el('a', { href: u, download: dosya }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); not.textContent = 'Video indirildi.'; }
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
const MESGUL = [AKIS, 'paylas.yml', 'uret.yml', 'site.yml'];
async function bosMu(akis) {
  const l = (await (await api('/actions/runs?per_page=15')).json()).workflow_runs, grup = MESGUL.includes(akis) && akis !== AKIS ? MESGUL.slice(1) : [akis];
  if (l.some((k) => k.status !== 'completed' && grup.some((m) => k.path?.includes(m)))) throw new Error('Sistem şu an başka bir iş yapıyor. Birkaç dakika sonra tekrar dene.');
}
async function calistir(akis, inputs, not, yazi) {
  await bosMu(akis);
  const son = async () => (await (await api(`/actions/workflows/${akis}/runs?per_page=1`)).json()).workflow_runs[0];
  const once = (await son())?.id;
  await api(`/actions/workflows/${akis}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }) });
  not.textContent = yazi;
  for (let i = 0; i < 200; i++) {
    await bekle(6);
    let k; try { k = await son(); } catch { continue; }
    if (k && k.id !== once && k.status === 'completed') { if (k.conclusion !== 'success') throw new Error('İşlem tamamlanamadı. Tekrar basma; Claude’a yaz, nedenine baksın.'); return; }
  }
  throw new Error('Uzun sürdü. Tekrar basma; biraz sonra Yenile’ye bas.');
}

async function kart(dosya, hepsi, iz) {
  const ad = dosya.name.replace(/\.mp4$/, ''), yer = `uzun/bolumler/${ad}/yayin`;
  const [md, d] = await Promise.all([ham(`${yer}/YAYIN.md`).then((r) => r.text()), hepsi.some((x) => x.name === `${ad}.json`) ? ham(`${ad}.json`, DAL).then((r) => r.json()) : null]);
  const baslik = bolum(md, 'Başlık').match(/\*\*(.+?)\*\*/)?.[1] ?? ad, aciklama = bolum(md, 'Açıklama').replace(/^```\n?|\n?```$/g, ''), [sinif, yazi] = durumu(d), z = d && iz.video[d.id];
  const resim = el('img', { alt: `Kapak: ${baslik}` }), cubuk = el('progress', { max: 1, hidden: true }), not = el('p'); not.setAttribute('role', 'status');
  ham(`${yer}/kapak.png`).then((r) => r.blob()).then((b) => { resim.src = URL.createObjectURL(new Blob([b], { type: 'image/png' })); }).catch(() => {});
  const in_ = el('button', { textContent: `İndir (${Math.round(dosya.size / 1e6)} MB)` }); in_.onclick = () => indir(dosya.name, dosya.size, in_, cubuk, not);
  const oynat = el('div'), izle = el('button', { className: 's', textContent: 'İzle' });
  izle.onclick = async () => {
    izle.disabled = true;
    try { await indir(dosya.name, dosya.size, in_, cubuk, not, DAL, (u) => { const v = el('video', { controls: true, playsInline: true, src: u }); v.style.cssText = 'width:100%;border-radius:12px'; oynat.append(v); v.play().catch(() => {}); }); }
    finally { izle.disabled = !!oynat.firstChild; }
  };
  const tus = el('span', { className: 't' }, izle, in_);
  const is = (dugme, f) => { dugme.onclick = async () => { dugme.disabled = true; try { await f(); } catch (e) { not.textContent = e.message; dugme.disabled = false; } }; tus.append(dugme); };
  if (!d) is(el('button', { className: 'k', textContent: 'YouTube’a yükle' }), async () => { const s = await sor(baslik); if (!s) throw new Error(''); await calistir(AKIS, { adim: 'yukle', bolum: ad, saat: s }, not, 'Yükleniyor. Genelde birkaç dakika sürer, sayfayı kapatsan da devam eder.'); await ac(); });
  else {
    if (/^[\w-]{11}$/.test(d.id)) tus.append(el('a', { className: 'd', href: sinif === 'yayinda' ? `https://youtu.be/${d.id}` : `https://studio.youtube.com/video/${d.id}/edit`, target: '_blank', rel: 'noreferrer', textContent: sinif === 'yayinda' ? 'YouTube’da aç' : 'Studio’da aç' }));
    is(el('button', { className: 's', textContent: 'Durumu tazele' }), async () => { await calistir(AKIS, { adim: 'kontrol', bolum: ad, saat: '' }, not, 'YouTube’a bakılıyor...'); await ac(); });
  }
  const yorum = bolum(md, 'Sabit yorum'), kop = el('button', { className: 's', textContent: 'Yorumu kopyala' });
  kop.onclick = () => navigator.clipboard.writeText(yorum).then(() => { kop.textContent = 'Kopyalandı'; }, () => { kop.textContent = 'Elle seçip kopyala'; });
  const kutu = el('article', {}, resim, el('div', { className: 'i' }, el('span', { className: `r ${sinif}`, textContent: yazi }), el('h2', { textContent: baslik }), ...(z && sinif === 'yayinda' ? [el('p', { textContent: `${sayi(z.izlenme)} izlenme · ${sayi(z.begeni)} beğeni · ${sayi(z.yorum)} yorum` })] : []), tus, cubuk, not, oynat),
    el('details', {}, el('summary', { textContent: 'Açıklama, etiketler ve sabit yorum' }), el('pre', { textContent: aciklama }), el('pre', { textContent: bolum(md, 'Etiketler') }), el('pre', { textContent: yorum }), kop));
  return { kutu, sinif, yayin: d?.yayin, z };
}
// --- Kısa videolar ---
const SERI = { hata: 'Hata Avı', hiz: '3 saniyede mat', unlu: 'Usta partileri', uzun: 'Uzun videodan' }, sayi = (n) => n.toLocaleString('tr-TR'), gunu = (d) => new Date(d).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
const KDAL = 'kisa-video', tamam = (x) => x && !['hata', 'belirsiz'].includes(x);
function sonrakiler(yml, n) { // bundan sonraki n paylaşım saati
  const s = [...yml.matchAll(/cron: '(\d+) (\d+) \* \* \*'/g)].map((m) => [+m[2], +m[1]]), c = [], b = new Date();
  for (let g = 0; s.length && c.length < n; g++) c.push(...s.map(([sa, dk]) => Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate() + g, sa, dk)).filter((t) => t > b).sort((x, y) => x - y));
  return c.slice(0, n);
}
function satir(g, { saat, ilk, dosya, izlenme }) {
  const [baslik] = g.aciklama.split('\n'), not = el('p'), cubuk = el('progress', { max: 1, hidden: true }), kutu = el('div', { className: 'p' }, cubuk, not), tus = el('span', { className: 't' }); not.setAttribute('role', 'status');
  const bilgi = [g.bulmacalar?.[0]?.startsWith('mac-') ? 'Büyük maç hatası' : SERI[g.seri] ?? g.seri, ...(g.rezerv ? [] : [`${g.acilis === 'yeni' ? 'Yeni' : 'Eski'} açılış`])];
  if (saat) bilgi.unshift(`${ilk ? 'Sıradaki: ' : ''}${tr(saat)}`); else if (g.paylasildi || tamam(g.youtube)) bilgi.unshift(gunu(g.paylasildi ?? g.youtube));
  if (izlenme) bilgi.push(`${sayi(izlenme.izlenme)} izlenme`, `${sayi(izlenme.begeni)} beğeni`, `${sayi(izlenme.yorum)} yorum`);
  for (const [ad, d] of [['Instagram', g.instagram], ['YouTube', g.youtube]]) if (d && !tamam(d)) bilgi.push(`${ad}: kontrol gerekli`); else if (!saat && !d) bilgi.push(`${ad}: sırada`);
  if (dosya) {
    const izle = el('button', { className: 's', textContent: 'İzle' }), in_ = el('button', { className: 's', textContent: 'İndir' });
    izle.onclick = async () => {
      izle.disabled = true; not.textContent = 'Video açılıyor...';
      try { const b = await (await ham(g.dosya, KDAL)).blob(); const v = el('video', { controls: true, playsInline: true, src: URL.createObjectURL(new Blob([b], { type: 'video/mp4' })) }); kutu.append(v); v.play().catch(() => {}); not.textContent = ''; }
      catch (e) { not.textContent = e.message; izle.disabled = false; }
    };
    in_.onclick = () => indir(g.dosya, dosya.size, in_, cubuk, not, KDAL); tus.append(izle, in_);
  }
  // YouTube'a ileri tarihle yüklenen video, saati gelene kadar "planlı" görünür.
  const planli = tamam(g.youtube) && g.ytYayin && new Date(g.ytYayin) > new Date();
  const rozet = planli ? el('span', { className: 'r kuruldu', textContent: `YouTube’da planlı: ${tr(g.ytYayin)}` }) : saat && tamam(g.youtube) ? el('span', { className: 'r yayinda', textContent: 'YouTube’da yayında' }) : '';
  if (saat && !g.instagram && !g.youtube) {
    const p = el('button', { className: 'k', textContent: 'Şimdi paylaş' });
    p.onclick = () => {
      $('ne2').textContent = `No ${g.sira}: ${baslik}`; const s = $('onay2'); s.returnValue = '';
      s.onclose = async () => {
        if (s.returnValue !== 'evet') return;
        document.querySelectorAll('#kisa .k').forEach((x) => { x.disabled = true; });
        try { await calistir('paylas.yml', { sira: String(g.sira) }, not, 'Paylaşılıyor. Birkaç dakika sürer, sayfayı kapatsan da devam eder.'); await ac(); $('mesaj').textContent = `No ${g.sira} paylaşıldı.`; }
        catch (e) { not.textContent = e.message; document.querySelectorAll('#kisa .k').forEach((x) => { x.disabled = false; }); }
      };
      s.showModal();
    };
    tus.append(p);
  }
  if (/^[\w-]{11}$/.test(g.ytId ?? '')) tus.append(el('a', { className: 'd', href: planli ? `https://studio.youtube.com/video/${g.ytId}/edit` : `https://youtube.com/shorts/${g.ytId}`, target: '_blank', rel: 'noreferrer', textContent: 'YouTube’da aç' }));
  return el('div', { className: `v${ilk ? ' ilk' : ''}` }, el('strong', { textContent: g.sira }), el('div', {}, el('h3', { textContent: baslik }), el('small', { textContent: bilgi.join(' · ') }), rozet), tus, kutu);
}
async function kisalar() {
  const yok = (v) => (e) => { if (e.durum === 404) return v; throw e; };
  const [g, yml, iz, dal, ayar] = await Promise.all([ham('veri/gecmis.json').then((r) => r.json()), ham('.github/workflows/paylas.yml').then((r) => r.text()),
    ham('veri/izlenme.json').then((r) => r.json()).catch(yok({ video: {} })), api(`/contents?ref=${KDAL}`).then((r) => r.json()).catch(yok([])), ham('ayarlar.json').then((r) => r.json())]);
  const bekleyen = g.filter((x) => !x.instagram), biten = g.filter((x) => x.instagram).reverse(), gunluk = [...yml.matchAll(/cron: '/g)].length;
  // Saati ayrılmış (rezerv) video o saatte görünür, öbürleri kalan saatlere sırayla yerleşir.
  const ayrik = (x) => Date.parse(`${x.rezerv.replace(' ', 'T')}:00+03:00`), dolu = new Set(bekleyen.filter((x) => x.rezerv).map(ayrik)), bos = sonrakiler(yml, bekleyen.length + 40).filter((t) => !dolu.has(t));
  const sirali = bekleyen.map((x) => ({ x, t: x.rezerv ? ayrik(x) : bos.shift() })).sort((a, b) => a.t - b.t), sira = sirali.map((s) => s.x), saatler = sirali.map((s) => s.t);
  const top = g.reduce((t, x) => t + (iz.video[x.ytId]?.izlenme ?? 0), 0), kutu = (b, y) => el('div', {}, el('b', { textContent: b }), y);
  const not = el('p'), tazele = el('button', { className: 's', textContent: 'İzlenmeleri güncelle' }); not.setAttribute('role', 'status');
  tazele.onclick = async () => { tazele.disabled = true; try { await calistir('site.yml', {}, not, 'YouTube’dan sayılar alınıyor. Bir iki dakika sürer.'); await ac(); } catch (e) { not.textContent = e.message; tazele.disabled = false; } };
  // Üretim: yalnızca o günün eksik videoları yapılır; tamamsa tuş kapalıdır.
  const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date()), eksik = Math.max(0, ayar.gunlukUretim - g.filter((x) => x.tarih === bugun && !x.rezerv).length);
  const unot = el('p'), uret = el('button', { className: 'k', disabled: !eksik, textContent: eksik ? `Bugünün videolarını üret (${eksik})` : 'Bugünün videoları hazır' }); unot.setAttribute('role', 'status');
  uret.onclick = async () => {
    uret.disabled = true;
    try { await calistir('uret.yml', { yenile: '' }, unot, `${eksik} video üretiliyor. Bitince sıraya düşer, sayfayı kapatsan da devam eder.`); await ac(); $('mesaj').textContent = 'Yeni videolar sıraya eklendi.'; }
    catch (e) { unot.textContent = e.message; uret.disabled = false; }
  };
  $('kisa').replaceChildren(
    el('div', { className: 'o' }, kutu(sira.length, `sırada${gunluk ? `, ${sayi(Math.floor(sira.length / gunluk * 10) / 10)} gün yeter` : ''}`), kutu(biten.filter((x) => tamam(x.instagram)).length, 'paylaşıldı'), kutu(saatler[0] ? new Date(saatler[0]).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) : '-', 'sıradaki paylaşım'), kutu(iz.guncel ? sayi(top) : '-', iz.guncel ? `YouTube izlenmesi (${tr(iz.guncel)})` : 'YouTube izlenmesi')),
    el('section', {}, el('h2', { textContent: 'Sırada' }), el('p', { style: 'margin-bottom:12px' }, uret, unot), ...(sira.length ? sira.map((x, i) => satir(x, { saat: saatler[i], ilk: !i, dosya: dal.find((d) => d.name === x.dosya) })) : [el('p', { textContent: 'Sıra boş. Yeni videolar her sabah kendiliğinden üretilir.' })])),
    el('section', {}, el('h2', { textContent: 'Paylaşılanlar' }), el('p', { style: 'margin-bottom:12px' }, tazele, not), ...biten.map((x) => satir(x, { izlenme: iz.video[x.ytId] }))));
}
const ASAMA = { bekliyor: 'Sırada, başlanmadı', metin: 'Metin yazılıyor', onay: 'Metin ve ses onayını bekliyor', ses: 'Seslendiriliyor', canlandirma: 'Video hazırlanıyor' };
function planSatiri(v, i) {
  const not = el('p'), tus = el('span', { className: 't' }); not.setAttribute('role', 'status');
  if (!i && v.asama === 'bekliyor') {
    const b = el('button', { className: 'k', disabled: !!v.istendi, textContent: v.istendi ? 'İstek alındı' : 'Hazırlığı başlat' });
    b.onclick = async () => { b.disabled = true; try { await calistir(ISTEK, { ad: v.ad }, not, 'İstek bırakılıyor...'); await ac(); $('mesaj').textContent = 'İstek alındı. Claude metni hazırlayıp onayına sunacak.'; } catch (e) { not.textContent = e.message; b.disabled = false; } };
    tus.append(b);
  }
  return el('div', { className: 'v' }, el('strong', { textContent: i + 1 }), el('div', {}, el('h3', { textContent: v.ad }), el('small', { textContent: v.istendi && v.asama === 'bekliyor' ? `İstendi: ${tr(v.istendi)}` : ASAMA[v.asama] ?? v.asama })), tus, el('div', { className: 'p' }, not));
}
async function uzunlar() {
  const yok = (v) => (e) => { if (e.durum === 404) return v; throw e; };
  const [hepsi, plan, iz] = await Promise.all([api(`/contents?ref=${DAL}`).then((r) => r.json()), ham('veri/uzun-plan.json').then((r) => r.json()).catch(yok([])), ham('veri/izlenme.json').then((r) => r.json()).catch(yok({ video: {} }))]);
  const l = await Promise.all(hepsi.filter((x) => /^[\w-]+\.mp4$/.test(x.name)).map((x) => kart(x, hepsi, iz)));
  const biten = l.filter((x) => x.sinif === 'yayinda').reverse(), sira = l.filter((x) => x.sinif !== 'yayinda'), ilk = sira.map((x) => x.yayin).filter(Boolean).sort()[0];
  const kutu = (b, y) => el('div', {}, el('b', { textContent: b }), y), bolme = (ad, bos, c, ...ust) => el('section', {}, el('h2', { textContent: ad }), ...ust, ...(c.length ? c : [el('p', { textContent: bos })]));
  const not = el('p'), tazele = el('button', { className: 's', textContent: 'İzlenmeleri güncelle' }); not.setAttribute('role', 'status');
  tazele.onclick = async () => { tazele.disabled = true; try { await calistir('site.yml', {}, not, 'YouTube’dan sayılar alınıyor. Bir iki dakika sürer.'); await ac(); } catch (e) { not.textContent = e.message; tazele.disabled = false; } };
  $('liste').replaceChildren(
    el('div', { className: 'o' }, kutu(sira.length, 'yayın bekliyor'), kutu(biten.length, 'yayında'), kutu(ilk ? new Date(ilk).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) : '-', ilk ? `sıradaki yayın (${tr(ilk).replace(/ \S+$/, '')})` : 'sıradaki yayın'), kutu(iz.guncel ? sayi(biten.reduce((t, x) => t + (x.z?.izlenme ?? 0), 0)) : '-', 'YouTube izlenmesi')),
    bolme('Yayın bekleyenler', 'Bekleyen uzun video yok.', sira.map((x) => x.kutu)), bolme('Hazırlanacaklar', 'Planda video yok.', plan.map(planSatiri)),
    bolme('Yayınlananlar', 'Henüz yayınlanan uzun video yok.', biten.map((x) => x.kutu), el('p', { style: 'margin-bottom:12px' }, tazele, not)));
}
// Ölçüm: depodaki gerçek sayılardan çizilir. Ölçülemeyen yerde sebebi yazar.
async function olcumler() {
  const yok = (v) => (e) => { if (e.durum === 404) return v; throw e; }, al = (y, v) => ham(y).then((r) => r.json()).catch(yok(v));
  const [a, hip, fikir, deney, ars, rapor] = await Promise.all([al('veri/analiz.json', null), al('veri/hipotezler.json', []), al('veri/fikirler.json', { fikirler: [] }), al('deney/plan.json', null), al('veri/arsiv.json', null), ham('veri/raporlar/gunluk.md').then((r) => r.text()).catch(yok(''))]);
  if (!a) { $('olcum').replaceChildren(el('p', { textContent: 'Henüz ölçüm yok. İlk rapor sabah üretimiyle birlikte yazılır.' })); return; }
  const kutu = (b, y) => el('div', {}, el('b', { textContent: b }), y), n = (x) => (x === null || x === undefined ? 'ölçülemedi' : sayi(Math.round(x * 10) / 10)), d = (o) => (o?.deger !== undefined ? sayi(o.deger) : o?.durum ?? '-');
  const tablo = (bas, l) => el('div', { style: 'overflow-x:auto;background:#fff;border-radius:14px;padding:6px 14px' }, el('table', { style: 'width:100%;border-collapse:collapse;font-size:15px' }, el('tr', {}, ...bas.map((x) => el('th', { textContent: x, style: 'text-align:left;padding:8px;white-space:nowrap' }))), ...l.map((r) => el('tr', {}, ...r.map((x) => el('td', { textContent: x, style: 'padding:8px;border-top:1px solid #e6dcc4' }))))));
  const bolum = (ad, ...c) => el('section', {}, el('h2', { textContent: ad }), ...c), ALAN = { bicim: 'Biçim', acilis: 'Açılış', kanca: 'Kanca', dusun: 'Düşünme süresi (sn)', saat: 'Paylaşım saati', grup: 'Deney grubu', cagri: 'Abone çağrısı' };
  const sh = a.video.filter((v) => v.tur === 'shorts'), uz = a.video.filter((v) => v.tur === 'uzun');
  $('olcum').replaceChildren(
    el('div', { className: 'o' }, kutu(n(a.shorts.medyan24), `24 saatlik medyan (${a.shorts.olculen24} ölçüm)`), kutu(n(a.shorts.medyanOlgun), '48 saati dolanların medyanı'), kutu(n(a.kanal?.[2]), 'abone'), kutu(sayi(sh.filter((v) => v.izlenme >= 2000).length), '2.000 izlenmeyi geçen')),
    bolum('Bugünün özeti', el('pre', { textContent: rapor || 'Günlük rapor henüz yazılmadı.' })),
    bolum('Karşılaştırma', el('p', { style: 'margin-bottom:12px', textContent: 'Aynı yaştaki videolar karşılaştırılır. 5 ölçümden az olan satır ipucu bile sayılmaz.' }), ...Object.entries(ALAN).filter(([k]) => a.karsilastirma[k]?.length).map(([k, ad]) => el('div', { style: 'margin-bottom:14px' }, tablo([ad, 'Video', '24 saatlik medyan', 'Durum'], a.karsilastirma[k].map((x) => [String(x.deger), sayi(x.video), n(x.medyan), x.yeterli ? 'ilk sinyal' : 'yetersiz veri']))))),
    bolum('İzlenme grupları', tablo(['Grup (48 saati dolan Shorts)', 'Video'], a.shorts.gruplar.map(([g, x]) => [g, sayi(x)])), el('p', { style: 'margin-top:8px', textContent: `Dağıtımı durulan: ${a.shorts.duruldu}. Gruplar bizim ayrımımız, YouTube’un eşikleri değil.` })),
    bolum('Videolar', tablo(['No', 'Video', 'İzlenme', '24 saat', '72 saat', '7 gün', 'Abone'], [...sh, ...uz].map((v) => [v.no ?? '-', v.baslik, sayi(v.izlenme ?? 0), d(v.s24), d(v.s72), d(v.g7), v.abone ?? '-']))),
    bolum('28 videoluk deney', el('p', { style: 'margin-bottom:12px', textContent: deney ? `Durum: ${deney.durum}. İlk gün: ${deney.basla}.` : 'Plan yok.' }), ...(deney ? [el('details', { style: 'background:#fff;border:0;border-radius:14px' }, el('summary', { textContent: 'Planı göster' }), tablo(['Gün', 'Saat', 'Grup', 'Biçim', 'Taktik'], deney.video.map((v) => [v.gun, v.saat, v.grup, v.bicim, v.taktik.join(' + ')])))] : [])),
    bolum('Hipotezler', tablo(['No', 'Hipotez', 'Sonuç', 'Karar'], hip.map((h) => [h.no, h.ad, h.sonuc, h.karar ?? '-']))),
    bolum('Fikirler', tablo(['Fikir', 'Tür', 'İşlendi mi', 'Not'], fikir.fikirler.map((f) => [f.ad, f.tur, f.islendi === false ? 'hayır' : String(f.islendi), f.not]))),
    bolum('Arşiv', el('p', { textContent: ars ? `${ars.maclar.length} büyük maç konumu, ${ars.bulmacalar.length} bulmaca kayıtlı. Motordan geçen: ${[...ars.maclar, ...ars.bulmacalar].filter((b) => b.dogrulama.gecti).length}. Tekrar kullanılan: ${ars.tekrar.length}.` : 'Arşiv henüz yazılmadı.' })));
}
function sekme() {
  const h = ['#uzun', '#olcum'].includes(location.hash) ? location.hash : '#kisa'; for (const [k, i] of [['#uzun', 'liste'], ['#olcum', 'olcum'], ['#kisa', 'kisa']]) $(i).hidden = !anahtar || h !== k;
  document.querySelectorAll('nav a').forEach((a) => { if (a.hash === h) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
async function ac() {
  $('giris').hidden = !!anahtar; $('nav').hidden = $('yenile').hidden = $('cik').hidden = !anahtar; sekme();
  if (!anahtar) { $('liste').replaceChildren(); $('kisa').replaceChildren(); $('olcum').replaceChildren(); return; }
  $('mesaj').textContent = 'Getiriliyor...';
  const h = (await Promise.allSettled([kisalar(), uzunlar(), olcumler()])).find((x) => x.status === 'rejected');
  $('mesaj').textContent = h ? h.reason.message : '';
  if (h?.reason.durum === 401) { $('liste').replaceChildren(); $('kisa').replaceChildren(); $('olcum').replaceChildren(); }
}
addEventListener('hashchange', () => { sekme(); scrollTo(0, 0); });
$('giris').onsubmit = (e) => { e.preventDefault(); anahtar = $('anahtar').value.trim(); $('anahtar').value = ''; try { localStorage.setItem(AD, anahtar); } catch { /* yalnız bu oturum */ } ac(); };
$('cik').onclick = () => { anahtar = ''; try { localStorage.removeItem(AD); } catch { /* yok */ } $('mesaj').textContent = ''; ac(); };
$('yenile').onclick = ac;
ac();
}
