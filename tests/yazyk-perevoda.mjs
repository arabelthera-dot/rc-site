// Язык переведённой страницы дня (Р1032 мера 6): title, h1 и description на языке адреса, иначе флага нет.
// Запуск: node tests/yazyk-perevoda.mjs
import assert from 'node:assert/strict';
import { chuzhoyYazyk, netStrokTitle, tekstyDnya } from '../src/lib/yazyk-perevoda.mjs';

// брак из разбора 05.12: de/01-05 — английская приставка у немецкого хука
assert.equal(chuzhoyYazyk('de', '5 January in Russian history: Kein Name, kein Lächeln'), 'английский');
assert.equal(chuzhoyYazyk('de', 'Kein Name, kein Lächeln, keine Handbewegung — und sie schaut, als würde sie jetzt reden.'), null);
assert.equal(chuzhoyYazyk('nl', 'The history of the painting and the day it was shown'), 'английский');
// английское название картины в кавычках и «quiz» (есть в nl) — не брак: nl iskusstvo-01-09
assert.equal(chuzhoyYazyk('nl', '"The Whirlwind" van Filip Malyavin: vijf boeren in het rood. Geschiedenis, feiten, spel en quiz.'), null);
assert.equal(chuzhoyYazyk('pl', 'To jest obraz z września, który był w muzeum'), null);
assert.equal(chuzhoyYazyk('fr', 'Portrait d\'une inconnue en robe rose'), null);
assert.equal(chuzhoyYazyk('en', 'Portrait of an Unknown Woman in a Pink Dress'), null);
// письменность
assert.equal(chuzhoyYazyk('hi', 'Portrait of an unknown woman'), 'латиница');
assert.equal(chuzhoyYazyk('zh-Hans', '1 January in Russian history: 俄国最快乐的画展'), 'латиница');
assert.equal(chuzhoyYazyk('ja', 'ロコトフの「ピンクのドレスを着た見知らぬ女性の肖像」'), null);
assert.equal(chuzhoyYazyk('fr', 'Портрет неизвестной в розовом платье'), 'русский');
assert.equal(chuzhoyYazyk('km', 'អង្គការ Troika'), null, 'имя латиницей среди кхмерского — не брак');
assert.equal(chuzhoyYazyk('ar', '<b>صورة</b> &amp; لوحة'), null, 'разметка и сущности не считаются');
assert.equal(chuzhoyYazyk('de', '1834'), 'пусто');

// title собирается как на странице: шаблон denVIstorii языка, месяц из mesyacyR, хук перевода
const t = tekstyDnya('en', '01-05', { 'lead.hook': 'No name', 'lead.h1': 'Portrait', 'head.description': 'About' });
assert.equal(t.title, '5 January in Russian history: No name');
assert.deepEqual([t.h1, t.description], ['Portrait', 'About']);
assert.equal(tekstyDnya('de', '01-05', {}).h1, null, 'нет поля в переводе — null (на странице осталась бы русская карточка)');
// хвост title дня с условной датой (01-01) — из строк языка; нет строки — брак (О18: «— Museum of Russian Art — Russian Civilization» на hi)
assert.deepEqual(netStrokTitle('en', 'iskusstvo'), []);
assert.deepEqual(netStrokTitle('xx', 'iskusstvo'), ['denVIstorii', 'mesyacyR', 'portalImya', 'muzeyImya-iskusstvo']);
console.log('yazyk-perevoda: ок');
