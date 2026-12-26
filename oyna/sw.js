/* MERCAN ROTASI, tarayıcı sürümü: internetsiz açılış. hazirla.py SURUM'u (çıktının özeti) ve DOSYALAR'ı yazar.
   Kural: önce ağ. İnternet varken her açılışta sunucudaki sayfa sorulur (değişmediyse yalnız "değişmedi" yanıtı gelir), yani
   yeni sürüm ilk internetli açılışta gelir. Sayfa SURE içinde bütünüyle inmezse saklanan kopya açılır; inmeyi arka planda
   sürdüren istek bitince kopyayı yeniler, yeni sürüm bir sonraki açılışta gelir.
   Yalnız aşağıdaki dosyalara karışır: oyun sunucusuna giden istekler ve sitenin öbür sayfaları buradan geçmez. */
'use strict';
const SURUM = '827f2de2d767';
const DOSYALAR = ["./", "uygulama.webmanifest", "simge-192.png", "simge-512.png", "simge-512-maske.png"];          // ilki sayfanın kendisi ('./')
const ON_EK = 'mercan-oyna-';           // bu adreste başka oyunların saklama alanı da olabilir: yalnız bu ön ek silinir
const AD = ON_EK + SURUM;
const SURE = 3000;                      // ms

const KOK = self.registration.scope;
const adres = (d) => new URL(d, KOK).href;
const BILINEN = new Set(DOSYALAR.map(adres));
// hangi saklanan dosya: ek (?...) ve sayfanın açık adı sayılmaz. Tanınmayan istekte null
function anahtar(url) {
  const u = new URL(url);
  u.search = ''; u.hash = '';
  if (u.href === adres('index.html')) return KOK;
  return BILINEN.has(u.href) ? u.href : null;
}
// saklanabilir yanıt: hatasız, bu siteden ve yönlendirilmemiş
const saglam = (y) => y.status === 200 && y.type === 'basic' && !y.redirected;
// agdan()'ın bütünüyle inmiş, saklanmış yanıtı: orada yeniden kurulduğu için türü 'default' olur, hata yanıtı olduğu gibi gelir
const inmis = (y) => !!y && y.type === 'default';

// tarayıcının kendi ara belleği (GitHub on dakika verir) atlanır, sunucuya sorulur; gövde sonuna dek beklenir ki yarıda kalan
// indirme ne gösterilsin ne saklansın
async function agdan(k) {
  const y = await fetch(k, { cache: 'no-cache', credentials: 'same-origin' });
  if (!saglam(y)) return y;
  return new Response(await y.arrayBuffer(), { status: 200, headers: { 'content-type': y.headers.get('content-type') || '' } });
}
// saklama alanı bozuksa ya da tarayıcı açtırmıyorsa null: internet varken oyun yine açılmalı, bu yüzden ağ onu beklemez
const depoAc = async () => { try { return await caches.open(AD); } catch (e) { return null; } };

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const depo = await caches.open(AD);
  // sayfa inmezse ya da saklanamazsa (yer yok) kurulum olmaz: eski sürüm ve saklanan kopyası kalır. Simge gibi yan dosyalar
  // kurulumu bozmaz
  try {
    const y = await agdan(KOK);
    if (!inmis(y)) throw new Error('sayfa alınamadı');
    await depo.put(KOK, y);
  } catch (x) { await caches.delete(AD).catch(() => {}); throw x; }
  await Promise.all(DOSYALAR.slice(1).map(async (d) => {
    try { const y = await agdan(adres(d)); if (inmis(y)) await depo.put(adres(d), y); } catch (x) { /* yan dosya */ }
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(ON_EK) && k !== AD) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const k = e.request.method === 'GET' ? anahtar(e.request.url) : null;
  if (!k) return;
  const ag = agdan(k), depo = depoAc();
  // süre dolup kopya gösterilse de indirme ve saklama sürsün; saklanamazsa oyun yine açılır, eski kopya durur
  e.waitUntil((async () => {
    try { const y = await ag, kopya = inmis(y) && y.clone(), c = await depo; if (kopya && c) await c.put(k, kopya); } catch (x) { /* bağlantı ya da yer yok */ }
  })());
  e.respondWith((async () => {
    let dolan;
    const sure = new Promise((r) => { dolan = setTimeout(r, SURE, null); });
    const y = await Promise.race([ag.catch(() => null), sure]);
    clearTimeout(dolan);
    if (inmis(y)) return y;
    // bağlantı yok, süre doldu ya da sunucu hata verdi: saklanan kopya; o da yoksa ağ ne derse o
    const c = await depo, eski = c && await c.match(k).catch(() => null);
    return eski || y || ag;
  })());
});
