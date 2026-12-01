// Сторож добавок страницы дня Музея искусств (Р928 п.10): у каждой карточки дня ссылки «Поделиться» ведут
// во ВКонтакте, Одноклассники и Telegram с адресом дня; снимок скачивается только у общественного достояния
// с подписью «название — автор — музей — лицензия»; связи — другие дни календаря, без самого дня и без повторов;
// архив — весь год. Запуск: node tests/iskusstvo-dobavki.mjs
import fs from 'node:fs';
import yaml from 'js-yaml';
import assert from 'node:assert/strict';
import { podelitsya, skachat, svyazi, arhiv, klyuchHudozhnika, hudozhnik, vklyucheno } from '../src/lib/iskusstvo-dobavki.mjs';

const papka = 'src/content/dni-shablon/iskusstvo';
let n = 0;
for (const f of fs.readdirSync(papka).filter((x) => x.endsWith('.yaml'))) {
  const d = yaml.load(fs.readFileSync(`${papka}/${f}`, 'utf8'));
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

  const v = svyazi(d.muzei, d.key);
  const vse = [...(v.hudozhnik?.dni ?? []), ...v.temy.flatMap((t) => t.dni)];
  assert.ok(vse.length > 0, `${f}: нет ни одной связи`);
  for (const x of vse) assert.notEqual(x.date, d.key, `${f}: связь на самого себя`);
  for (const t of v.temy) assert.equal(new Set(t.dni.map((x) => x.date)).size, t.dni.length, `${f}: повтор в теме ${t.nazvanie}`);
  n++;
}
// закрытая лицензия — снимка нет
assert.equal(skachat({ oblozhka: { license: 'с разрешения музея' }, zum: { src: '/x.jpg' } }), null);
// один художник при разном написании
assert.equal(klyuchHudozhnika('Рублев Андрей'), klyuchHudozhnika('Андрей Рублёв'));
assert.equal(hudozhnik('Икона, XV век'), null);
const god = arhiv('iskusstvo');
assert.equal(new Set(god.map((x) => x.date)).size, god.length, 'архив: даты повторяются');
assert.ok(god.length >= 365, `архив: дней ${god.length}, меньше года`);
assert.equal(vklyucheno('netTakogoFlaga', 'iskusstvo'), false);
console.log(`iskusstvo-dobavki: дней — ${n}, соцсети, снимок, связи и архив (${god.length}) в порядке`);
