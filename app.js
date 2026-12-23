{
const $ = id => document.getElementById(id), KEY = 'jp-scholarship-v1', PAGE = 40;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch {} }};
const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
const ROUTE = {school: '学校推荐', direct: '自己申请', both: '自己申请或学校推荐', embassy: '向日本使领馆申请'};
const WHY = {stage: '阶段', level: '学历或年级', age: '年龄', nation: '国籍', pref: '学校所在地', school: '指定学校', field: '专业', gender: '性别', jp: '日语', overlap: '不能同时领', self: '自己确认过'};
const IDS = ['stage','level','year','age','nation','pref','school','field','jp','gender','overlap'];
const fill = (id, o) => $(id).insertAdjacentHTML('beforeend', Object.entries(o).map(([k, t]) => `<option value="${k}">${t}</option>`).join(''));
fill('level', LEVELS); fill('nation', NATIONS); fill('field', FIELDS); fill('pref', Object.fromEntries(PREFS.map(x => [x, x])));
const saved = store.get('p', {}); for (const i of IDS) if (saved[i]) $(i).value = saved[i];
// 默认白天模式，选过之后记住
const theme = dark => {
  if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  $('theme').querySelector('span').textContent = dark ? '白天' : '夜间';
  $('theme').setAttribute('aria-label', dark ? '切换到白天模式' : '切换到夜间模式');
  document.querySelector('meta[name=theme-color]').content = dark ? '#12161d' : '#ffffff';
};
theme(store.get('theme', 'light') === 'dark');
$('theme').onclick = () => { const dark = !document.documentElement.dataset.theme; theme(dark); store.set('theme', dark ? 'dark' : 'light'); };
const stars = new Set(store.get('s', []));
const answers = store.get('a', {});
let DB, SCHOOLS = [], MAP = {}, STATUS = {}, tab = 'yes', chips = new Set(), why = '', month = null, shown = PAGE, opened = new Set();
const NOW = new Date();
const profile = () => Object.fromEntries(IDS.map(i => [i, $(i).value.trim()]));
const man = n => (Math.round(n * 10) / 10).toString();
const overlapText = o => o === 0 ? '不可以' : o === 99 ? '可以' : o == null ? '资料没有写' : o === -1 ? '有条件，见要项' : `可以，其他奖学金每月不超过 ${man(o)} 万`;
const lvText = lv => Object.entries(lv).map(([k, y]) => LEVELS[k].replace(/（.*/, '') + (y.includes('last') ? '（最后一年）' : y.length ? `（${y.length > 1 ? y[0] + '–' + y.at(-1) : y[0]} 年级）` : '')).join('、');
const payText = v => { const x = Object.entries(v.pay || {}); if (!x.length) return '未公布'; const u = [...new Set(x.map(a => a[1]))]; return u.length === 1 ? `${man(u[0])} 万` : x.map(([k, n]) => `${LEVELS[k].replace(/（.*/, '')} ${man(n)} 万`).join('，'); };
const winText = v => (v.win || []).map(([a, b, c, d, ex]) => { const f = (m, x) => ex ? `${m}/${x}` : `${m} 月${x <= 10 ? '上旬' : x <= 20 ? '中旬' : '下旬'}`; return a === 4 && c === 3 ? '全年' : a ? (ex ? `${f(a, b)}–${f(c, d)}` : a === c && b === 1 && d > 27 ? `${a} 月` : `${b === 1 ? a + ' 月' : f(a, b)}至 ${d > 27 ? c + ' 月底' : f(c, d)}`) : `${f(c, d)}截止`; }).join('；') || '未公布';

function rows() {
  const p = profile(), q = norm($('q').value);
  return DB.items.map(e => { const j = judge(e, p, answers[e.id]), w = nextWindow(j.v, NOW); return {e, j, w, pay: payOf(j.v, p), rate: j.v.rate ? j.v.rate[0] / j.v.rate[1] : -1}; })
    .filter(r => !q || norm(r.e.org + r.e.prog).includes(q));
}
const passChips = r => (!chips.has('direct') || ['direct','both'].includes(r.e.route)) && (!chips.has('noitv') || !r.j.v.itv && r.e.src === 'jasso') && (!chips.has('open') || r.w?.open) && (!chips.has('sure') || r.j.s === 'go');
const mkey = r => r.w ? (r.w.end.getFullYear() * 12 + r.w.end.getMonth()) - (NOW.getFullYear() * 12 + NOW.getMonth()) : 12;

function item(r) {
  const {e, j, w} = r, id = e.id, st = STATUS[id];
  const plain = /^((私費|海外|一般|大学)?(外国人|留学生|奨学金))/.test(e.prog);      // 名称太笼统时把机构名放在前面
  const title = !e.prog || plain ? e.org : e.prog, sub = [plain ? e.prog : e.prog && e.org, ROUTE[e.route]].filter(Boolean).join('，');
  const line = j.s === 'no' ? j.no.map(x => x.t).join('；') : j.s === 'go' ? '条件全部符合' : `要确认：${j.ask.slice(0, 2).map(x => x.t).join('；')}${j.ask.length > 2 ? `，另有 ${j.ask.length - 2} 项` : ''}`;
  const blank = !IDS.some(i => $(i).value);
  const url = e.url || 'https://www.google.com/search?q=' + encodeURIComponent(`${e.org} ${e.prog} 外国人留学生 奨学金 募集要項`);
  const src = DB.meta.sources[e.src];
  const done = [...j.ok.filter(x => x.self), ...j.no.filter(x => x.self).map(x => ({...x, no: true}))];
  return `<li><details data-id="${id}"${opened.has(id) ? ' open' : ''}><summary>
<div class="when">${w ? `<b>${dateText(w)}</b><span>${w.open ? '正在募集，' : ''}${w.left ? `${w.exact ? '' : '约'}剩 ${w.left} 天` : '今天截止'}</span>` : '<b>时间未公布</b><span>见官网或问学校</span>'}</div>
<div class="what"><div class="name" lang="ja">${esc(title)}</div><div class="sub">${esc(sub)}</div><div class="st ${j.s}">${esc(blank && j.s === 'go' ? '没有特别限制' : line)}</div></div>
<div class="pay">${r.pay ? `<b>${man(r.pay)} 万</b><br><span>日元/月</span>` : '<b>见说明</b>'}</div></summary>
<div class="more">
${e.diff ? `<p class="diff">资料不一致：${esc(e.diff)}。以官网为准。</p>` : ''}${st?.changed ? `<p class="diff">官网在 ${esc(st.changed)} 检查时有改动，可能已出新的募集信息。</p>` : ''}
${j.no.length ? `<div><h3>不能申请的原因</h3><ul>${j.no.map(x => `<li>${esc(x.t)}</li>`).join('')}</ul></div>` : ''}
${j.ask.length ? `<div><h3>要自己确认</h3><ul class="ask">${j.ask.map(x => `<li><span>${esc(x.t)}</span><span class="yn"><button type="button" data-ans="y" data-id="${id}" data-t="${esc(x.t)}">符合</button><button type="button" data-ans="n" data-id="${id}" data-t="${esc(x.t)}">不符合</button></span></li>`).join('')}</ul></div>` : ''}
${done.length ? `<div><h3>你确认过的</h3><ul class="ask">${done.map(x => `<li><span>${esc(x.t)}：${x.no ? '不符合' : '符合'}</span><span class="yn"><button type="button" class="fix" data-ans="" data-id="${id}" data-t="${esc(x.t)}">重新选</button></span></li>`).join('')}</ul></div>` : ''}
${e.note ? `<p>${esc(e.note)}</p>` : ''}
<table><thead><tr><th>对象</th><th>金额（每月）</th><th>年龄</th><th>与其他奖学金同时领</th><th>募集时间</th><th>录取/申请</th></tr></thead><tbody>${e.v.map(v => `<tr>${[['对象', lvText(v.lv)], ['金额（每月）', payText(v) + (v.plus ? '，另有学费或旅费' : '')], ['年龄', v.age ? (v.age.min ? `${v.age.min}–${v.age.max} 岁` : `${v.age.max} 岁以下`) : '没有写'], ['同时领', overlapText(v.overlap)], ['募集时间', winText(v)], ['录取/申请', v.rate ? `${v.rate[0]} / ${v.rate[1]} 人` : '未公布']].map(([l, t]) => `<td data-l="${l}">${esc(t)}</td>`).join('')}</tr>`).join('')}</tbody></table>
${j.v.nat || j.v.sch?.names ? `<p>${[j.v.nat ? esc(natText(j.v)) : '', j.v.sch?.names ? `<span lang="ja">指定学校：${esc(j.v.sch.names.join('、'))}</span>` : ''].filter(Boolean).join('。')}</p>` : ''}
<p>${j.v.itv === true ? '审查有面试。' : !j.v.itv && e.src === 'jasso' ? '资料里只写了书面审查。' : '资料没有写是否面试。'}</p>
<p class="send"><a class="go" href="${esc(url)}" target="_blank" rel="noopener">${e.url ? '打开官网' : '搜索募集要项'}</a>${w ? `<button type="button" data-ics="${id}">截止日加进日历</button>` : ''}</p>
<p class="sub">来源：${esc(src.name)}${e.page ? `，第 ${e.page} 页` : ''}，资料时间 ${esc(src.asof)}${e.checked ? `，人工核对于 ${esc(e.checked)}` : ''}。<button type="button" class="fix" data-fix="${id}">数据有误？</button></p>
</div></details><button type="button" class="star" data-star="${id}" aria-pressed="${stars.has(id)}" aria-label="收藏 ${esc(title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.900-.8z"/></svg></button></li>`;
}
function draw() {
  if (!DB) return;
  const all = rows(), yes = all.filter(r => r.j.s !== 'no'), no = all.filter(r => r.j.s === 'no'), st = all.filter(r => stars.has(r.e.id));
  const n = {yes: yes.length, no: no.length, star: st.length};
  document.querySelectorAll('[data-tab]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tab === tab); b.querySelector('b').textContent = n[b.dataset.tab]; });
  document.querySelectorAll('[data-chip]').forEach(b => b.setAttribute('aria-pressed', chips.has(b.dataset.chip)));
  let base = {yes, no, star: st}[tab].filter(passChips);
  // 不能申请：按原因看，只差一个原因的最值得看
  const cnt = {}; if (tab === 'no') for (const r of base) for (const x of r.j.no) (cnt[x.k] ??= new Set()).add(r.e.id);
  if (tab !== 'no' || !cnt[why] && why !== 'one') why = '';
  $('why').hidden = tab !== 'no' || !base.length;
  const one = base.filter(r => r.j.no.length === 1);
  $('why').innerHTML = `<button type="button" data-why="one" aria-pressed="${why === 'one'}">只差一条 ${one.length}</button>` + Object.entries(cnt).sort((a, b) => b[1].size - a[1].size).map(([k, s]) => `<button type="button" data-why="${k}" aria-pressed="${why === k}">${WHY[k]} ${s.size}</button>`).join('');
  if (why) base = why === 'one' ? one : base.filter(r => r.j.no.some(x => x.k === why));
  const bins = Array(13).fill(0); base.forEach(r => bins[Math.min(12, mkey(r))]++);
  const top = Math.max(1, ...bins);
  $('months').innerHTML = bins.map((c, i) => { const m = (NOW.getMonth() + i) % 12 + 1; return `<button type="button" data-m="${i}" aria-pressed="${month === i}" aria-label="${i === 12 ? '时间未公布或更晚' : m + ' 月截止'}，${c} 项"><i data-n="${c || ''}" style="height:${Math.round(c / top * 80)}%"></i>${i === 12 ? '未定' : m + ' 月'}</button>`; }).join('');
  const filled = IDS.some(i => $(i).value), soon = base.filter(r => r.w && r.w.left <= 60).length;
  const more = ['school','pref','year','stage','field','jp','gender','overlap'].filter(i => $(i).value).length;
  $('extra').querySelector('summary span').textContent = more ? `（已填 ${more} 项）` : '';
  const na = Object.values(answers).reduce((s, x) => s + Object.keys(x).length, 0);
  $('forget').hidden = !na; $('forget').textContent = `清除确认记录（${na}）`;
  $('cal-all').hidden = tab !== 'star' || !st.length;
  $('peek').querySelector('span').textContent = `${n.yes} 项可以考虑`; peek();
  $('sum').textContent = tab === 'yes' ? filled ? `${base.length} 项可以考虑，${base.filter(r => r.j.s === 'go').length} 项完全符合` : `共 ${base.length} 项，${soon} 项在 60 天内截止` : tab === 'no' ? `${base.length} 项不能申请，看看差在哪里` : `收藏了 ${base.length} 项`;
  let L = month == null ? base : base.filter(r => Math.min(12, mkey(r)) === month);
  const s = $('sort').value;
  L.sort((a, b) => s === 'pay' ? b.pay - a.pay : s === 'rate' ? b.rate - a.rate : (a.w ? a.w.end : Infinity) - (b.w ? b.w.end : Infinity) || b.pay - a.pay);
  $('list').innerHTML = L.slice(0, shown).map(item).join('') || `<li class="none">${tab === 'star' && !stars.size ? '还没有收藏。点奖学金右边的星形就会放到这里。' : '没有符合的结果。可以取消几个筛选，或到「不能申请」里看差在哪里。'}</li>`;
  $('more').hidden = L.length <= shown; $('more').textContent = `再显示 ${Math.min(PAGE, L.length - shown)} 项`;
}
const reset = () => { shown = PAGE; draw(); };
$('form').addEventListener('input', () => { store.set('p', profile()); month = null; reset(); });
// 手机上：填过条件、结果还没进入画面时，底部显示结果数
let seen = false;
const peek = () => { $('peek').hidden = seen || !IDS.some(i => $(i).value); };
new IntersectionObserver(es => { const r = es.at(-1); seen = r.isIntersecting || r.boundingClientRect.top < 0; peek(); }, {rootMargin: '0px 0px -120px'}).observe(document.querySelector('.cal'));
$('peek').querySelector('button').onclick = () => { tab = 'yes'; month = null; reset(); document.activeElement?.blur(); document.querySelector('.cal').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); };
$('form').addEventListener('submit', e => e.preventDefault());
// 自己确认条件
const setAnswer = (id, t, a) => { const m = answers[id] ??= {}; if (a) m[t] = a; else delete m[t]; if (!Object.keys(m).length) delete answers[id]; store.set('a', answers); };
let undo = null, timer;
const toast = (msg, back) => { $('toast').querySelector('span').textContent = msg; $('toast').querySelector('button').hidden = !back; undo = back; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 7000); };
$('toast').querySelector('button').onclick = () => { undo?.(); $('toast').hidden = true; };
$('forget').onclick = () => { const old = JSON.stringify(answers); for (const k in answers) delete answers[k]; store.set('a', answers); draw(); toast('已清除确认记录', () => { Object.assign(answers, JSON.parse(old)); store.set('a', answers); draw(); }); };
// 学校搜索
{
  const box = $('school'), ul = $('school-list'); let hits = [], at = -1, typed = false;
  const close = () => { ul.hidden = true; at = -1; box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); };
  const mark = () => { [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === at)); at >= 0 ? (box.setAttribute('aria-activedescendant', 'sc' + at), ul.children[at].scrollIntoView({block: 'nearest'})) : box.removeAttribute('aria-activedescendant'); };
  const choose = x => { typed = false; box.value = x[0]; if (x[1]) $('pref').value = x[1]; close(); $('form').dispatchEvent(new Event('input')); };
  const show = () => { hits = findSchools(box.value, SCHOOLS, MAP); at = -1; ul.innerHTML = hits.map((x, i) => `<li role="option" id="sc${i}" data-i="${i}" aria-selected="false"><span lang="ja">${esc(x[0])}</span><small>${esc(x[1])}</small></li>`).join(''); ul.hidden = !hits.length; box.setAttribute('aria-expanded', !!hits.length); };
  box.addEventListener('input', () => { typed = true; show(); });
  box.addEventListener('keydown', ev => {
    if (ev.isComposing) return;
    if (ev.key === 'Escape') close();
    else if (ev.key === 'Enter' && !ul.hidden) { ev.preventDefault(); choose(hits[Math.max(0, at)]); }
    else if (['ArrowDown','ArrowUp'].includes(ev.key) && hits.length) { ev.preventDefault(); if (ul.hidden) show(); at = (at + (ev.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark(); }
  });
  ul.addEventListener('pointerdown', ev => ev.preventDefault());
  ul.addEventListener('click', ev => { const li = ev.target.closest('li'); if (li) choose(hits[li.dataset.i]); });
  // 没点选就离开：名称完全对得上时，自动换成正式日文名
  box.addEventListener('blur', () => { const x = typed && findSchools(box.value, SCHOOLS, MAP, 1)[0]; if (x && [x[0], ...x[2]].some(n => foldName(n, MAP) === foldName(box.value, MAP))) choose(x); else close(); });
}
// 日历
const saveICS = id => {
  const p = profile(), pick = DB.items.filter(e => id === 'all' ? stars.has(e.id) : e.id === id).map(e => ({e, w: nextWindow(judge(e, p, answers[e.id]).v, NOW)})), have = pick.filter(x => x.w);
  if (!have.length) return toast('这些项目的截止时间还没有公布，没有可以导出的日期');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toICS(have, new Date(), location.protocol === 'https:' ? location.href : '')], {type: 'text/calendar;charset=utf-8'}));
  a.download = '奖学金截止日.ics'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`已生成 ${have.length} 项的日历文件，打开即可加入日历${pick.length > have.length ? `。另有 ${pick.length - have.length} 项时间未公布` : ''}`);
};
$('clear').onclick = () => { $('form').reset(); IDS.forEach(i => $(i).value = ''); store.set('p', {}); month = null; reset(); };
$('q').oninput = $('sort').onchange = reset;
$('more').onclick = () => { shown += PAGE; draw(); };
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.open) openBox(d.open);
  else if (d.ics) saveICS(d.ics);
  else if (d.ans != null) {
    const before = answers[d.id]?.[d.t]; setAnswer(d.id, d.t, d.ans); opened.add(d.id); draw();
    const el = document.querySelector(`details[data-id="${d.id}"]`);
    if (el) (el.querySelector('[data-ans]') || el.querySelector('summary')).focus({preventScroll: true});
    else toast(tab === 'yes' ? '已移到「不能申请」' : '已移到「可以考虑」', () => { setAnswer(d.id, d.t, before); draw(); });
  }
  else if (d.fix) { const e = DB.items.find(x => x.id === d.fix); openBox('talk', '数据有误', `${e.org} ${e.prog}`.trim() + `（${e.id}）\n`); $('talk-text').focus(); }
  else if (d.tab) { tab = d.tab; month = null; reset(); }
  else if (d.chip) { chips.has(d.chip) ? chips.delete(d.chip) : chips.add(d.chip); month = null; reset(); }
  else if (d.why) { why = why === d.why ? '' : d.why; month = null; reset(); }
  else if (d.m) { month = month === +d.m ? null : +d.m; reset(); $('months').children[d.m].focus({preventScroll: true}); }
  else if (d.star) { stars.has(d.star) ? stars.delete(d.star) : stars.add(d.star); store.set('s', [...stars]); if (tab === 'star') draw(); else { b.setAttribute('aria-pressed', stars.has(d.star)); document.querySelector('[data-tab=star] b').textContent = stars.size; } }
});
$('list').addEventListener('toggle', ev => { const id = ev.target.dataset.id; ev.target.open ? opened.add(id) : opened.delete(id); }, true);
// ── 使用指南、反馈与合作 ──
// 设置在 data/site.json：repo 写成「用户名/仓库名」，留空时在 GitHub Pages 上从网址识别；email 填了才有「发邮件」按钮，邮箱会公开
const CONTACT = {repo: '', email: ''};
let REPO = (location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] + '/' + (location.pathname.split('/')[1] || location.hostname) : '');
const HINT = {'数据有误': '哪项奖学金、哪里不对、正确的信息和官网链接', '补充奖学金': '奖学金名称、官网链接、对象、金额和募集时间', '功能建议': '遇到了什么问题，希望怎么改', '合作或参与维护': '想参与哪方面，如核对数据、翻译、写代码'};
const hint = () => $('talk-text').placeholder = HINT[$('talk-type').value];
const openBox = (id, type, text) => { if (type) { $('talk-type').value = type; $('talk-text').value = text; } $('talk-msg').textContent = REPO || CONTACT.email ? '' : '网站发布到 GitHub 后才能提交，现在可以先复制内容。'; hint(); $(id).showModal(); $(id).scrollTop = 0; };
const talkText = () => $('talk-text').value.trim();
const contact = x => { Object.assign(CONTACT, x); REPO = CONTACT.repo || REPO; $('talk-send').hidden = !REPO; $('talk-mail').hidden = !CONTACT.email; };
contact({});
$('talk-type').onchange = hint;
$('talk-form').onsubmit = ev => { ev.preventDefault(); if (!REPO) return; const t = talkText(), title = `[${$('talk-type').value}] ${t.split('\n')[0].slice(0, 50)}`;
  window.open(`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(t)}`, '_blank', 'noopener');
  $('talk-msg').textContent = '已打开 GitHub。登录后点提交才会发出。'; };
$('talk-mail').onclick = () => { if ($('talk-form').reportValidity()) location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent('奖学金查询：' + $('talk-type').value)}&body=${encodeURIComponent(talkText())}`; };
$('talk-copy').onclick = async () => { if (!$('talk-form').reportValidity()) return; try { await navigator.clipboard.writeText(`[${$('talk-type').value}]\n${talkText()}`); $('talk-msg').textContent = '已复制。'; } catch { $('talk-text').select(); $('talk-msg').textContent = '没能自动复制，内容已选中，请手动复制。'; } };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('[data-close]')) d.close(); }));
const load = u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
Promise.all([load('data/scholarships.json'), load('data/status.json').catch(() => ({})), load('data/schools.json').catch(() => ({list: [], map: {}})), load('data/site.json').catch(() => ({}))]).then(([d, s, sc, site]) => {
  contact(site);
  DB = d; SCHOOLS = sc.list; MAP = sc.map; STATUS = s.items || {};
  $('src').innerHTML = `资料来源：${Object.values(d.meta.sources).map(x => x.url ? `<a href="${esc(x.url)}">${esc(x.name)}</a>` : esc(x.name)).join('；')}。共 ${d.items.length} 项，数据整理于 ${esc(d.meta.updated)}${s.checked ? `，官网最近检查于 ${esc(s.checked)}` : ''}。本站与以上机构没有关系。`;
  draw();
}).catch(() => { $('sum').textContent = '数据没有读取成功。请刷新页面；如果是直接双击打开的文件，要用本地服务器打开，方法见 README。'; });
}
