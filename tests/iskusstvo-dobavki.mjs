// Сторож добавок страницы дня Музея искусств (Р928 п.10): у каждой карточки дня ссылки «Поделиться» ведут
// во ВКонтакте, Одноклассники и Telegram с адресом дня; снимок скачивается только у общественного достояния
// с подписью «название — автор — музей — лицензия»; связи — другие дни календаря, без самого дня и без повторов;
// архив — весь год. Запуск: node tests/iskusstvo-dobavki.mjs
import fs from 'node:fs';
import yaml from 'js-yaml';
import assert from 'node:assert/strict';
import { faktyZag } from '../src/lib/den-razmetka.mjs';
import { urovniPazla } from '../src/lib/dni-iskusstvo.mjs';
import { podelitsya, skachat, svyazi, kartinaDnya, arhiv, klyuchHudozhnika, hudozhnik, vklyucheno } from '../src/lib/iskusstvo-dobavki.mjs';

const papka = 'src/content/dni-shablon/iskusstvo';
let n = 0;
const vseDni = fs.readdirSync(papka).filter((x) => x.endsWith('.yaml')).map((f) => ({ f, d: yaml.load(fs.readFileSync(`${papka}/${f}`, 'utf8')) }));
const kartochkiDnya = vseDni.map(({ d }) => d);
for (const { f, d } of vseDni) {
  const url = d.head.og.url;
  const soc = podelitsya({ url, title: 'Картина дня', image: d.head.og.image });
  assert.deepEqual(soc.map((x) => x.id), ['vk', 'ok', 'tg'], `${f}: не три соцсети`);
  for (const x of soc) assert.ok(x.href.startsWith('https://') && x.href.includes(encodeURIComponent(url)), `${f}: ${x.id} без адреса дня`);

  const s = skachat(d);
  if (s) {
    assert.match(s.podpis, /^«[^»]+» — .+ — .+ — общественное достояние/, `${f}: подпись не «название — автор — музей — лицензия»: ${s.podpis}`);
    assert.ok(s.href && s.imya, `${f}: нет файла снимка`);
  }
  // через 71 год после смерти — можно, раньше — нельзя
  const smert = Number(/умер в (\d{4})/.exec(d.oblozhka?.license ?? '')?.[1] ?? d.oblozhka?.prava?.god_smerti_avtora);
  if (s && smert) assert.equal(skachat(d, smert + 70), null, `${f}: снимок отдан раньше 70 лет после смерти`);

  const v = svyazi(d.muzei, d.key, 6, kartochkiDnya);
  // Р1016: художник связей и подпись снимка — только своего дня
  const svoy = kartinaDnya(d);
  if (v.hudozhnik) assert.equal(v.hudozhnik.imya, svoy.avtor, `${f}: художник связей «${v.hudozhnik.imya}», а у дня «${svoy.avtor}»`);
  if (s && svoy.nazvanie) assert.ok(s.podpis.startsWith(`«${svoy.nazvanie}»`), `${f}: подпись снимка не о картине дня: ${s.podpis}`);
  const vse = [...(v.hudozhnik?.dni ?? []), ...v.temy.flatMap((t) => t.dni)];
  assert.ok(vse.length > 0, `${f}: нет ни одной связи`);
  for (const x of vse) assert.notEqual(x.date, d.key, `${f}: связь на самого себя`);
  for (const t of v.temy) assert.equal(new Set(t.dni.map((x) => x.date)).size, t.dni.length, `${f}: повтор в теме ${t.nazvanie}`);
  n++;
}
// закрытая лицензия — снимка нет
assert.equal(skachat({ oblozhka: { license: 'с разрешения музея' }, zum: { src: '/x.jpg' } }), null);
// Р1016: календарь отстал от переделанного дня (01-14 в календаре — «Святая Русь» Нестерова) — картина и художник из карточки дня
const snegurochka = { muzei: 'iskusstvo', key: '01-14', lead: { h1: '«Снегурочка»', hook: 'Снегурочка одна в ночном лесу' },
  oblozhka: { podpis: 'Виктор Васнецов, «Снегурочка», 1899. Холст, масло. 115 × 79,8 см. Государственная Третьяковская галерея, инв. 24698', license: 'общественное достояние (автор умер в 1926 году)' },
  zum: { src: '/muzei/iskusstvo/media/snegurochka.jpg' } };
const v14 = svyazi('iskusstvo', '01-14', 6, [snegurochka]);
assert.notEqual(v14.hudozhnik?.imya, 'Михаил Нестеров');
assert.equal(skachat(snegurochka).podpis, '«Снегурочка» — Виктор Васнецов — Государственная Третьяковская галерея — общественное достояние (автор умер в 1926 году)');
// один художник при разном написании
assert.equal(klyuchHudozhnika('Рублев Андрей'), klyuchHudozhnika('Андрей Рублёв'));
assert.equal(hudozhnik('Икона, XV век'), null);
// Счётчики из данных (Р1016): число в заголовке равно числу того, что под ним на странице
for (const { f, d } of vseDni) {
  const bloki = [d.fakty ?? []].flat(), vsego = bloki.reduce((s, b) => s + (b.udary ?? []).length, 0);
  if (bloki[0]?.kicker) assert.match(faktyZag(bloki[0], vsego), new RegExp(`>${vsego} факт`), `${f}: первый заголовок фактов не ${vsego}`);
  if (d.pazl) for (const code of ['ru', 'en']) {
    const u = urovniPazla({ setka: 3, ...d.pazl }, code);
    assert.equal(new Set(u.map((x) => x.h2)).size, u.length, `${f} ${code}: у уровней пазла один h2 — число частей не меняется`);
  }
}
const en = urovniPazla({ setka: 3, h2: 'Put together a nine-part Christmas Tree Market' }, 'en');
assert.deepEqual(en.map((x) => x.h2), ['Put the painting together from 9 pieces', 'Put the painting together from 16 pieces', 'Put the painting together from 36 pieces']);
assert.match(faktyZag({ kicker: 'Ещё пять фактов', h2: 'Факты дня', udary: [1, 2, 3, 4, 5] }, 15), />Ещё 5 фактов</);
const god = arhiv('iskusstvo');
assert.equal(new Set(god.map((x) => x.date)).size, god.length, 'архив: даты повторяются');
assert.ok(god.length >= 365, `архив: дней ${god.length}, меньше года`);
assert.equal(vklyucheno('netTakogoFlaga', 'iskusstvo'), false);
console.log(`iskusstvo-dobavki: дней — ${n}, соцсети, снимок, связи и архив (${god.length}) в порядке`);
