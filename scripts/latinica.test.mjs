// Проверка остатков кириллицы в переводе (src/lib/latinica.mjs ostatki, sovremenno, bezRusskih). Запуск: node scripts/latinica.test.mjs
import assert from 'node:assert/strict';
import { ostatki, sovremenno, bezRusskih } from '../src/lib/latinica.mjs';

const v = (x) => `[${sovremenno(x)}]`;
// подряд идущие русские слова — один оборот; дореформенное письмо — к современному
assert.equal(ostatki('Barrack съ чумными больными, 1892', [], 'en', v), 'Barrack [с чумными больными], 1892');
assert.equal(sovremenno('Къ столѣтію Юрьевскаго'), 'К столетию Юрьевскаго');
// дословный кусок не трогается, слово через дефис — в оборот
assert.equal(ostatki('The вестник of «Нива» слобода-село', ['«Нива»'], 'fr', v), 'The [вестник] of «Нива» [слобода-село]');
// украинский: только слова с русскими буквами; казахский — не трогается
assert.equal(ostatki('Він показывает Київ', [], 'uk', v), 'Він [показывает] Київ');
assert.equal(ostatki('Қазақ сөзі', [], 'kk', v), 'Қазақ сөзі');
// повтор кириллицей — латиницей; у uk — украинскими буквами
assert.equal(bezRusskih('въ слободѣ', 'de'), 'v slobode');
assert.equal(bezRusskih('Кишинёв крышки', 'uk'), 'Кишиньов кришки');
console.log('latinica: ok');
