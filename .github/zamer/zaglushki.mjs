// Р1127, только ветка замера: заглушки до 2 музеев × 365 дней × 39 языков. Карточка дня — копия шаблонного дня с новым key,
// перевод на язык — копия перевода шаблонного дня (строки и пути совпадают). Существующее не трогаем.
import fs from 'node:fs';
const SHABLON = { iskusstvo: '01-11', izobreteniya: '01-06' };
const kody = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
let kart = 0, per = 0;
for (const [m, sh] of Object.entries(SHABLON)) {
  const yaml = fs.readFileSync(`src/content/dni-shablon/${m}/${sh}.yaml`, 'utf8');
  for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 864e5) {
    const key = new Date(t).toISOString().slice(5, 10);
    const f = `src/content/dni-shablon/${m}/${key}.yaml`;
    if (!fs.existsSync(f)) {
      fs.writeFileSync(f, yaml.replace(/^key: .*$/m, `key: ${key}`).replace(/^nomer_dnya: "(.*)"$/m, `nomer_dnya: "$1-z${key}"`));
      kart++;
    }
    for (const c of kody) {
      const p = `src/data/perevod/${c}/${m}-${key}.json`;
      if (!fs.existsSync(p)) { fs.copyFileSync(`src/data/perevod/${c}/${m}-${sh}.json`, p); per++; }
    }
  }
}
console.log(`заглушек: карточек ${kart}, переводов ${per}`);
