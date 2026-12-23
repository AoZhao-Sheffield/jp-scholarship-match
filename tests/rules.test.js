// node --test tests/     规则的基本情况，改 rules.js 后必须全部通过
const test = require('node:test'), assert = require('node:assert');
const {judge, nextWindow, dateText, findSchools, toICS} = require('../rules.js');
const E = (v, o = {}) => ({stage: ['in'], jp: '', v: [{lv: {ms: [], phd: []}, ...v}], ...o});
const s = (v, p, o) => judge(E(v, o), p).s;
test('没填条件时不排除任何项目', () => assert.notEqual(s({age: {max: 20}, nat: {in: ['vn']}, sch: {names: ['X大学']}, flags: ['female']}, {}), 'no'));
test('学历和年级', () => {
  assert.equal(s({}, {level: 'ms'}), 'go'); assert.equal(s({}, {level: 'ug'}), 'no');
  assert.equal(s({lv: {ug: [3, 4]}}, {level: 'ug', year: '2'}), 'no'); assert.equal(s({lv: {ug: [3, 4]}}, {level: 'ug', year: '3'}), 'go');
  assert.equal(s({lv: {ug: [3, 4]}}, {level: 'ug'}), 'ask'); assert.equal(s({lv: {phd: ['last']}}, {level: 'phd', year: '1'}), 'ask');
});
test('年龄边界', () => {
  assert.equal(s({age: {max: 30}}, {age: '29'}), 'go'); assert.equal(s({age: {max: 30}}, {age: '30'}), 'ask'); assert.equal(s({age: {max: 30}}, {age: '31'}), 'no');
  assert.equal(s({age: {max: 29, soft: true}}, {age: '31'}), 'ask'); assert.equal(s({age: {min: 17, max: 21}}, {age: '16'}), 'no');
});
test('国籍', () => {
  assert.equal(s({nat: {in: ['vn', 'id']}}, {nation: 'vn'}), 'go'); assert.equal(s({nat: {in: ['vn', 'id']}}, {nation: 'in'}), 'no');
  assert.equal(s({nat: {in: [], ask: true}}, {nation: 'cn'}), 'ask'); assert.equal(s({nat: {in: [], ask: true, k: 'gdp', not: ['cn']}}, {nation: 'cn'}), 'no');
  assert.equal(s({nat: {in: ['cn'], ask: true, k: 'dalian'}}, {nation: 'vn'}), 'no'); assert.equal(s({nat: {in: ['vn'], more: true}}, {nation: 'zz'}), 'ask');
});
test('学校', () => {
  const v = {sch: {names: ['東京大学', '慶應義塾大学']}};
  assert.equal(s(v, {school: '東京大学'}), 'go'); assert.equal(s(v, {school: '慶応義塾大学'}), 'go'); assert.equal(s(v, {school: '東京大学大学院'}), 'go');
  assert.equal(s(v, {school: '東京理科大学'}), 'no'); assert.equal(s(v, {}), 'ask');
  assert.equal(s({sch: {prefs: ['大阪府']}}, {pref: '東京都'}), 'no'); assert.equal(s({sch: {prefs: ['大阪府']}}, {pref: '大阪府'}), 'go'); assert.equal(s({sch: {prefs: ['大阪府'], city: '堺市'}}, {pref: '大阪府'}), 'ask');
});
test('同时领', () => {
  assert.equal(s({overlap: 0}, {overlap: '5'}), 'no'); assert.equal(s({overlap: 0}, {overlap: '0'}), 'go'); assert.equal(s({overlap: 5}, {overlap: '5'}), 'go');
  assert.equal(s({overlap: 5}, {overlap: '5.1'}), 'no'); assert.equal(s({overlap: 99}, {overlap: '20'}), 'go'); assert.equal(s({}, {overlap: '5'}), 'ask');
});
test('日语、性别、阶段、专业', () => {
  assert.equal(s({}, {jp: 'n'}, {jp: 'yes'}), 'no'); assert.equal(s({}, {jp: 'y'}, {jp: 'yes'}), 'go'); assert.equal(s({}, {}, {jp: 'yes'}), 'ask');
  assert.equal(s({flags: ['female']}, {gender: 'm'}), 'no'); assert.equal(s({flags: ['male']}, {gender: 'f'}), 'no');
  assert.equal(s({}, {stage: 'pre'}), 'no'); assert.equal(s({field: {tags: ['eng']}}, {field: 'hum'}), 'no'); assert.equal(s({field: {tags: ['eng']}}, {field: 'eng'}), 'go');
});
test('多档时取最有利的一档', () => assert.equal(judge({stage: ['in'], jp: '', v: [{lv: {ug: []}, age: {max: 25}}, {lv: {ms: []}, age: {max: 35}}]}, {level: 'ms', age: '30'}).s, 'go'));
test('募集期跨年和进行中', () => {
  const w = nextWindow({win: [[11, 1, 1, 31, true]]}, new Date(2026, 11, 23)); assert.ok(w.open); assert.equal(w.left, 39); assert.equal(w.end.getFullYear(), 2027);
  const j = nextWindow({win: [[11, 1, 1, 31, true]]}, new Date(2027, 0, 31)); assert.equal(j.left, 0);
  const n = nextWindow({win: [[4, 1, 5, 10, false]]}, new Date(2026, 4, 11)); assert.equal(n.end.getFullYear(), 2027); assert.ok(!n.open);
  assert.equal(nextWindow({}, new Date()), null); assert.equal(dateText({end: new Date(2027, 1, 28), exact: false}), '2 月底前后');
});

test('自己确认过的条件会改变结果', () => {
  const e = {id: 's999', stage: ['in'], jp: 'yes', v: [{lv: {ms: []}, sch: {listed: true}}]}, p = {stage: 'in', level: 'ms'};
  const asks = judge(e, p).ask.map(x => x.t);
  assert.equal(asks.length, 2);
  assert.equal(judge(e, p, {[asks[0]]: 'y'}).s, 'ask');
  assert.equal(judge(e, p, {[asks[0]]: 'y', [asks[1]]: 'y'}).s, 'go');
  assert.equal(judge(e, p, {[asks[0]]: 'n'}).no[0].k, 'self');
  assert.equal(judge(e, p, {'别的条件': 'n'}).s, 'ask');
});
test('学校可以用中文、日文、英文搜索', () => {
  const {list, map} = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../data/schools.json'), 'utf8'));
  const top = q => findSchools(q, list, map)[0]?.[0];
  for (const q of ['早稻田大学', '早稲田', '早稻田', 'waseda', '早大']) assert.equal(top(q), '早稲田大学');
  for (const q of ['东京大学', '東京大学', '东大', 'The University of Tokyo', 'tokyo univ']) assert.equal(top(q), '東京大学');
  for (const [q, n] of [['osaka univ', '大阪大学'], ['kyoto univ', '京都大学'], ['nagoya univ', '名古屋大学'], ['kyushu univ', '九州大学'], ['hokkaido univ', '北海道大学'], ['庆应', '慶應義塾大学'], ['东京工业大学', '東京科学大学'], ['东京艺术大学', '東京芸術大学'], ['广岛大学', '広島大学'], ['关西学院', '関西学院大学'], ['冲绳科学', '沖縄科学技術大学院大学'], ['ritsumeikan asia', '立命館アジア太平洋大学'], ['北陆先端', '北陸先端科学技術大学院大学']]) assert.equal(top(q), n);
  assert.equal(findSchools('  ', list, map).length, 0);
  assert.equal(list.find(x => x[0] === '大阪大学')[1], '大阪府');
});
test('日历文件', () => {
  const e = {id: 's001', org: 'テスト,財団', prog: '長い名前の奨学金'.repeat(6), route: 'direct', url: 'https://example.com/'};
  const now = new Date(2026, 11, 23), end = new Date(2027, 1, 28);
  const s = toICS([{e, w: {end, exact: true}}], now);
  assert.deepEqual(s.match(/DTSTART;VALUE=DATE:\d+/g).map(x => x.slice(-8)), ['20270129', '20270221', '20270228']);
  assert.ok(s.includes('DTEND;VALUE=DATE:20270301') && s.includes('テスト\\,財団') && !s.includes('大概'));
  assert.ok(s.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75) && s.endsWith('END:VCALENDAR\r\n'));
  // 学校推荐提前更多；已经过去的提醒不生成；推算的日期写明大概
  const t = toICS([{e: {...e, route: 'school'}, w: {end: new Date(2027, 0, 31), exact: false}}], now);
  assert.deepEqual(t.match(/DTSTART;VALUE=DATE:\d+/g).map(x => x.slice(-8)), ['20270101', '20270124', '20270131']);
  assert.ok(t.includes('（大概）') && t.replace(/\r\n /g, '').includes('校内截止会更早'));
});
