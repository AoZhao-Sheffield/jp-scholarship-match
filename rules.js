// 判断规则。只读数据和条件，不碰页面，方便测试。
// 条件 p：{stage,level,year,age,nation,pref,school,field,gender,jp,overlap,live}，没填的留空，留空就不拿它排除任何项目。
const LEVELS = {ug:'学部（本科）', ms:'修士', phd:'博士', res:'研究生 / 研究员', prof:'专门职大学院', jc:'短期大学', kosen:'高专', voc:'专门学校', jls:'日语学校', pre:'大学别科', aud:'听讲生', hs:'高中'};
const NATIONS = {cn:'中国大陆', hk:'中国香港', mo:'中国澳门', tw:'中国台湾', kr:'韩国', mn:'蒙古', vn:'越南', id:'印度尼西亚', mm:'缅甸', ph:'菲律宾', th:'泰国', my:'马来西亚', kh:'柬埔寨', la:'老挝', sg:'新加坡', bn:'文莱', tl:'东帝汶', np:'尼泊尔', bd:'孟加拉国', lk:'斯里兰卡', in:'印度', pk:'巴基斯坦', bt:'不丹', mv:'马尔代夫', uz:'乌兹别克斯坦', kz:'哈萨克斯坦', kg:'吉尔吉斯斯坦', tj:'塔吉克斯坦', tm:'土库曼斯坦', af:'阿富汗', xa:'亚洲其他国家', ua:'乌克兰', us:'美国', zz:'其他国家或地区'};
const FIELDS = {eng:'工学・信息', sci:'理学', med:'医・齿・药・护理', agr:'农・水产・食品', hum:'人文', soc:'社会科学・经管・法', art:'美术・设计', music:'音乐'};
const DAY = 864e5;
const norm = s => (s || '').normalize('NFKC').replace(/慶応/g, '慶應').replace(/芸術/g, '藝術').replace(/\s/g, '').toLowerCase();

// 学校名按整名比较，避免「東京大学」命中别的学校；写成「東京大学大学院」也算同一所
const school = s => { const x = norm(s), y = x.replace(/大学院$/, ''); return y === x || y.endsWith('大学') ? y : y + '大学'; };
const sameSchool = (a, b) => school(a) === school(b);

function judgeOne(e, v, p, ans) {
  const no = [], ask = [], ok = [];
  const pick = (r, t, k) => r.push({t, k});
  if (p.stage) (e.stage.includes(p.stage) ? pick(ok, p.stage === 'in' ? '在日学生可申请' : '来日前可申请') : pick(no, p.stage === 'in' ? '只收来日前的申请人' : '只收已在日本的学生', 'stage'));
  if (p.level) {
    const ys = v.lv[p.level];
    if (!ys) pick(no, `对象不包括${LEVELS[p.level]}`, 'level');
    else if (ys.includes('last')) pick(ask, '只收最后一年的学生');
    else if (ys.length && p.year && !ys.includes(+p.year)) pick(no, `只收 ${ys.join('、')} 年级`, 'level');
    else if (ys.length && !p.year) pick(ask, `只收 ${ys.join('、')} 年级`);
    else pick(ok, '学历符合');
  }
  if (v.age && p.age) {
    const {max, min, soft} = v.age, a = +p.age;
    if (max && a > max) soft ? pick(ask, `希望 ${max} 岁以下，不是硬性条件`) : pick(no, `限 ${max} 岁以下`, 'age');
    else if (min && a < min) pick(no, `限 ${min} 岁以上`, 'age');
    else if (max && a === max) pick(ask, `限 ${max} 岁以下，你刚好在线上，看清按哪天计算`);
    else pick(ok, max ? `年龄在 ${max} 岁以内` : '年龄符合');
  } else if (v.age) pick(ask, v.age.max ? `限 ${v.age.max} 岁以下` : `限 ${v.age.min} 岁以上`);
  const n = v.nat;
  if (n && p.nation) {
    if (n.not && n.not.includes(p.nation)) pick(no, '限人均 GDP 较低的发展中国家', 'nation');
    else if (n.in.includes(p.nation)) n.ask ? pick(ask, n.k === 'dalian' ? '限中国大连市出身' : '国籍符合，另有永住或在日韩国人等条件') : pick(ok, '国籍符合');
    else if (n.ask && n.k !== 'dalian' && !n.in.length) pick(ask, n.k === 'gdp' ? '限人均 GDP 较低的发展中国家' : '限财团指定的国家');
    else if (n.more && ['zz','xa'].includes(p.nation)) pick(ask, v.more_zh ? `这一档限${v.more_zh}` : '限部分国家，名单见官网');
    else pick(no, natText(v), 'nation');
  } else if (n) pick(ask, natText(v));
  const s = v.sch || {};
  if (s.names) {
    if (!p.school) pick(ask, `限 ${s.names.length} 所大学`);
    else s.names.some(x => sameSchool(x, p.school)) ? pick(ok, '你的学校在指定名单里') : pick(no, `限指定的 ${s.names.length} 所大学`, 'school');
  } else {
    if (s.prefs) {
      const where = s.city || (s.prefs.length > 4 ? `${s.prefs[0]}等 ${s.prefs.length} 个都府县` : s.prefs.join('、'));
      if (p.pref && !s.prefs.includes(p.pref)) pick(no, `限${where}的学校`, 'pref');
      else if (!p.pref || s.city || s.near) pick(ask, `限${where}${s.near ? '一带' : ''}的学校`);
      else pick(ok, '学校所在地符合');
    }
    if (s.listed) pick(ask, '只收指定学校，问学校是否在名单里');
  }
  const f = v.field;
  if (f) {
    const names = (f.tags || []).map(t => FIELDS[t]).join('、');
    if (f.tags && p.field && !f.tags.includes(p.field)) pick(no, `限${names}`, 'field');
    else if (f.ask) pick(ask, '专业有具体限定，见要项');
    else if (!p.field) pick(ask, `限${names}`);
    else pick(ok, '专业符合');
  }
  const g = v.flags || [];
  if (g.includes('female')) p.gender === 'm' ? pick(no, '只收女性', 'gender') : p.gender === 'f' ? pick(ok, '只收女性') : pick(ask, '只收女性');
  if (g.includes('male')) p.gender === 'f' ? pick(no, '只收男性', 'gender') : p.gender === 'm' ? pick(ok, '只收男性') : pick(ask, '只收男性');
  if (g.includes('live')) pick(ask, '对现住地有要求');
  if (g.includes('job')) pick(ask, '对毕业后的就职地或意向有要求');
  if (g.includes('special')) pick(ask, '对永住资格等身份有要求');
  if (g.includes('event')) pick(ask, '须参加例会或交流活动');
  if (e.jp === 'yes') p.jp === 'n' ? pick(no, '要求日语能力', 'jp') : p.jp === 'y' ? pick(ok, '日语要求可以满足') : pick(ask, '要求日语能力');
  if (p.overlap !== '' && p.overlap != null && +p.overlap > 0) {
    const o = v.overlap, cur = +p.overlap;
    if (o === 0) pick(no, '不能和现有奖学金同时领', 'overlap');
    else if (o == null || o === -1) pick(ask, '能否和现有奖学金同时领，要看要项');
    else if (o !== 99 && cur > o) pick(no, `现有奖学金超过每月 ${o} 万的上限`, 'overlap');
    else pick(ok, '可以和现有奖学金同时领');
  }
  // 用户自己确认过的条件：y 算符合，n 算不符合
  if (ans) for (let i = ask.length; i--;) { const a = ans[ask[i].t]; if (a) { const [x] = ask.splice(i, 1); (a === 'y' ? ok : no).unshift({t: x.t, k: 'self', self: true}); } }
  return {s: no.length ? 'no' : ask.length ? 'ask' : 'go', no, ask, ok, v};
}
function natText(v) {
  const n = v.nat, c = n.in;
  if (n.k === 'gdp') return '限人均 GDP 较低的发展中国家';
  if (n.k === 'dalian') return c.length > 1 ? '限中国大连市和泰国' : '限中国大连市出身';
  if (v.more_zh) return `限${v.more_zh}`;
  if (n.ask && !c.length) return '限财团指定的国家';
  if (c.length > 28) return n.more ? '限亚洲等地区' : '限亚洲国家';
  if (c.length > 6) return `限 ${c.length}${n.more ? ' 个以上' : ' 个'}国家或地区，如${c.slice(0, 3).map(x => NATIONS[x]).join('、')}`;
  return '限' + (c.map(x => NATIONS[x]).join('、') || '部分国家') + (n.more && c.length ? '等' : '');
}
// 一个奖学金按学历分几档，取对这个人最有利的一档
function judge(e, p, ans) {
  const rank = {go: 0, ask: 1, no: 2};
  return e.v.map(v => judgeOne(e, v, p, ans)).sort((a, b) => rank[a.s] - rank[b.s] || a.no.length - b.no.length || a.ask.length - b.ask.length)[0];
}
// 把每年重复的募集期落到具体日期。返回 {open,start,end,exact,left}
function nextWindow(v, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), out = [];
  for (const [sm, sd, em, ed, exact] of v.win || []) for (const y of [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1]) {
    const start = sm && new Date(y, sm - 1, sd), wrap = sm && (em < sm || em === sm && ed < sd);
    const last = new Date(y + (wrap ? 1 : 0), em, 0).getDate();
    const end = new Date(y + (wrap ? 1 : 0), em - 1, Math.min(ed, last));
    if (end >= today) out.push({start, end, exact, open: !!start && start <= today, left: Math.round((end - today) / DAY)});
  }
  return out.sort((a, b) => a.end - b.end)[0] || null;
}
const payOf = (v, p) => { const x = v.pay || {}; return p.level && x[p.level] != null ? x[p.level] : Math.max(0, ...Object.values(x)); };
const dateText = w => { const m = w.end.getMonth() + 1, d = w.end.getDate(); return w.exact ? `${m} 月 ${d} 日` : `${m} 月${d <= 10 ? '上旬' : d <= 20 ? '中旬' : '底'}前后`; };
// 学校搜索。list 每项 [日文名, 都道府县, 其他叫法]，map 把简体繁体字换成日文汉字
const foldName = (s, map) => [...norm(s).replace(/^the(?=univ)/, '')].map(c => map[c] || c).join('').replace(/[・\-,.()（）'’]/g, '');
function findSchools(text, list, map, max = 8) {
  const q = foldName(text, map); if (!q) return [];
  const score = x => { const names = [x[0], ...x[2]].map(n => foldName(n, map)); return Math.min(...names.map(n => n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9)); };
  return list.map(x => [score(x), x]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1][0].length - b[1][0].length).slice(0, max).map(x => x[1]);
}
// 日历文件。每项三条全天日程：两次提醒和截止日。用独立日程，因为有些日历导入时会丢掉提醒设置
function toICS(rows, now, link) {
  const pad = n => String(n).padStart(2, '0'), day = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), today = add(now, 0);
  const text = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const fold = l => { const out = []; let cur = '', size = 0; for (const c of l) { const n = new TextEncoder().encode(c).length; if (size + n > 73) { out.push(cur); cur = ' '; size = 1; } cur += c; size += n; } out.push(cur); return out.join('\r\n'); };
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//scholarship-match//ZH', 'CALSCALE:GREGORIAN'];
  for (const {e, w} of rows) {
    if (!w) continue;
    const name = [e.org, e.prog].filter(Boolean).join(' '), school = e.route === 'school' || e.route === 'both', about = w.exact ? '' : '（大概）';
    const note = [w.exact ? '' : '日期按往年推算，请以官网为准。', school ? '走学校推荐的话，校内截止会更早，请先问留学生窗口。' : '', e.url || link || ''].filter(Boolean).join('\n');
    for (const n of school ? [60, 30, 7, 0] : [30, 7, 0]) {
      const d = add(w.end, -n); if (d < today) continue;
      L.push('BEGIN:VEVENT', `UID:${e.id}-${day(w.end)}-${n}@scholarship-match`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(d)}`, `DTEND;VALUE=DATE:${day(add(d, 1))}`,
        `SUMMARY:${text(n ? `还有 ${n} 天${about}：${name}` : `截止${about}：${name}`)}`, `DESCRIPTION:${text(note)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT9H', `DESCRIPTION:${text(name)}`, 'END:VALARM', 'END:VEVENT');
    }
  }
  return L.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n';
}
if (typeof module !== 'undefined') module.exports = {judge, nextWindow, payOf, natText, dateText, findSchools, toICS};
