// Какие полные страницы дней проверять на заявке (Р1175, п.96, разбор Р1162 раздел 1 п.2). Прежде oshibki-js на каждой
// заявке открывал все 140 страниц всех музеев (3,4 мин из 15), а красное из чужого дня останавливало заявку своего.
// Теперь: заявка про день — только её дни; про музей — только страницы этого музея; общая деталь (шаблон, стили,
// компоненты, src/lib, astro.config, package.json, scripts, public/assets и всё неопознанное) — все страницы, как прежде.
// Полный обход после каждой выкладки — задача oshibki-js в zhivoy.yml.
//   vybrat(fajly, muzei) → { vse: true, prichina } | { vse: false, dni: Set('музей/ММ-ДД'), muzei: Set('музей') }

// Не касаются страниц: описания, машины вне сборки, процессы GitHub, тесты.
const NEJTRALNO = /^(docs|tools|tests|\.github)\/|^[^/]+\.md$|^\.[^/]+$/;
// Данные музея и дня лежат только здесь; тот же ярлык музея в scripts/ или src/lib — общая деталь.
const DANNYE = /^(src\/content|src\/data|data|public\/muzei)\//;
const DEN = /(?:^|[^\d])(\d\d-\d\d)(?=$|[^\d])/;

export function vybrat(fajly, muzei) {
  // Длинные ярлыки первыми: kalendar-pobed прежде гипотетического kalendar.
  const yarlyki = [...muzei].sort((a, b) => b.length - a.length);
  const dni = new Set(), muzeiVse = new Set();
  for (const f of fajly) {
    if (NEJTRALNO.test(f)) continue;
    if (!DANNYE.test(f)) return { vse: true, prichina: f };
    const ostatok = f.replace(DANNYE, '');
    let m = null, posle = '';
    for (const y of yarlyki) {
      const r = new RegExp(`(?:^|/)${y}(?:/|-|\\.|_)(.*)$`).exec(ostatok);
      if (r) { m = y; posle = r[1]; break; }
    }
    if (!m) return { vse: true, prichina: f };
    const d = DEN.exec(posle);
    if (d) dni.add(`${m}/${d[1]}`); else muzeiVse.add(m);
  }
  return { vse: false, dni, muzei: muzeiVse };
}
