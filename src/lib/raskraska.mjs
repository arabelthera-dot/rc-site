// Раскраска картины дня (Р909, перечень п.19). Контуры и 8 цветов машина берёт из скана картины —
// scripts/raskraska.py пишет public/muzei/<музей>/raskraska/ММ-ДД.{png,json}; страница их только показывает.
// Своего поля в карточке нет: нет готовой раскраски — нет блока, старые дни не меняются.
// Флаг PUBLIC_RASKRASKA=0 выключает блок на всех днях (откат без правки кода).
// Образец — Google Arts & Culture «Art Coloring Book»: https://artsandculture.google.com/experiment/art-coloring-book/1QGsh6vSfAQBgQ
// Игра — public/assets/iskusstvo-raskraska.js, вид — public/assets/iskusstvo-raskraska.css.
import fs from 'node:fs';

export const raskraskaOn = () => process.env.PUBLIC_RASKRASKA !== '0';

/** Данные раскраски дня или null: { png, w, h, palitra, cveta, metki, imya }. */
export function raskraskaDnya(d) {
  if (!raskraskaOn()) return null;
  const put = `public/muzei/${d.muzei}/raskraska/${d.key}.json`;
  if (!fs.existsSync(put)) return null;
  const r = JSON.parse(fs.readFileSync(put, 'utf8'));
  // раскраска собрана с другого скана — показывать нельзя, сторож (raskraska.py --proverka) уже красный
  const skan = d.zum?.src || d.oblozhka?.src;
  if (!skan || r.skan !== skan) return null;
  return { png: `raskraska/${d.key}.png?v=${r.sha.slice(0, 8)}`, w: r.w, h: r.h, palitra: r.palitra, cveta: r.cveta, metki: r.metki, imya: `raskraska-${d.key}.png` };
}
