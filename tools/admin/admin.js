{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TOKEN = document.querySelector('meta[name=token]').content;
const ROUTE = {school: '学校推荐', direct: '自己申请', both: '自己申请或学校推荐', embassy: '向日本使领馆申请'};
const FLAGS = {female: '只收女性', male: '只收男性', live: '限现住地', job: '限就职地或意向', special: '限永住等身份', event: '须参加活动'};
const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
const TODO = {'': '全部', nourl: '没有官网链接', nowin: '没有募集时间', changed: '官网有改动', fail: '官网打不开', diff: '资料不一致', never: '还没核对过'};
let S, page = 'items', item = null, clean = '';
const api = async (path, body) => { const r = await fetch('api/' + path, {method: body ? 'POST' : 'GET', headers: {'X-Token': TOKEN, 'Content-Type': 'application/json'}, body: body && JSON.stringify(body)}).catch(() => { throw new Error('连不上后台程序。请看它是不是已经关了。'); }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
let timer; const toast = m => { $('toast').firstElementChild.textContent = m; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 5000); };
const ask = (title, text, yes) => new Promise(ok => { $('ask-t').textContent = title; $('ask-p').textContent = text; $('ask-y').textContent = yes; const end = v => { $('ask').onclose = null; $('ask').close(); ok(v); }; $('ask-y').onclick = () => end(true); $('ask-n').onclick = () => end(false); $('ask').onclose = () => ok(false); $('ask').showModal(); $('ask-n').focus(); });
const refresh = async () => { S = await api('state'); draw(); };

// ── 列表 ──
const issues = e => [!e.url && 'nourl', !e.v.some(v => v.win?.length) && 'nowin', S.changed[e.id] && 'changed', S.fail[e.url] && 'fail', e.diff && 'diff', !e.checked && 'never'].filter(Boolean);
function draw() {
  const I = S.data.items, cnt = {}; I.forEach(e => issues(e).forEach(k => cnt[k] = (cnt[k] || 0) + 1));
  $('info').textContent = `共 ${I.length} 项。数据更新于 ${S.data.meta.updated}。保存的是这台电脑上的文件，推送到 GitHub 后网站才会更新。`;
  document.querySelectorAll('[data-page]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.page === page); $('p-' + b.dataset.page).hidden = b.dataset.page !== page; });
  document.querySelector('[data-page=items] b').textContent = I.length; document.querySelector('[data-page=sites] b').textContent = (cnt.changed || 0) + (cnt.fail || 0) || '';
  const t = $('todo').value; $('todo').innerHTML = Object.entries(TODO).map(([k, x]) => `<option value="${k}">${x}${k ? ` ${cnt[k] || 0}` : ''}</option>`).join(''); $('todo').value = t;
  const q = norm($('q').value), L = I.filter(e => (!t || issues(e).includes(t)) && (!q || norm(e.id + e.org + e.prog).includes(q)));
  $('count').textContent = `${L.length} 项`;
  $('rows').innerHTML = L.map(e => `<li><button type="button" data-id="${esc(e.id)}"><small>${esc(e.id)}</small><div lang="ja"><b>${esc(e.org)}</b><small>${esc(e.prog)}</small></div><span>${esc(issues(e).filter(k => k !== 'never').map(k => TODO[k]).join('，') || (e.checked ? '核对于 ' + e.checked : ''))}</span></button></li>`).join('');
  // 官网检查
  $('site-info').textContent = S.checked ? `最近检查于 ${S.checked}。检查约需一分钟，会打开每个财团的官网，和上次对比。` : '还没有检查过。';
  const site = (e, note, seen) => `<div class="site"><div><b lang="ja">${esc(e.org)}</b><small>${esc(note)} <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.url)}</a></small></div><div class="send"><button type="button" data-id="${esc(e.id)}">修改数据</button>${seen ? `<button type="button" data-seen="${esc(e.id)}">已处理</button>` : ''}</div></div>`;
  const ch = I.filter(e => S.changed[e.id]), fa = I.filter(e => S.fail[e.url]);
  $('sites').innerHTML = `<h2>有改动 ${ch.length}</h2>${ch.map(e => site(e, `${S.changed[e.id]} 发现改动。`, true)).join('') || '<p class="note">没有需要处理的改动。</p>'}<h2>打不开 ${fa.length}</h2>${fa.map(e => site(e, `连续 ${S.fail[e.url]} 次没打开。`)).join('') || '<p class="note">都能打开。</p>'}`;
  if (document.activeElement?.form !== $('site-form')) { $('s-repo').value = S.site.repo || ''; $('s-email').value = S.site.email || ''; }
  $('backs').innerHTML = S.backups.map(n => { const m = n.match(/(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/); return `<li><span>${m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : esc(n)}</span><button type="button" class="link" data-back="${esc(n)}">恢复</button></li>`; }).join('') || '<li>还没有备份</li>';
  $('run').disabled = S.running; if (S.running) watch();
}

// ── 编辑 ──
const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${String(v ?? '') === k ? ' selected' : ''}>${esc(t)}</option>`).join('');
const inp = (n, l, v, o = {}) => `<label class="${o.c || ''}">${l}<input data-f="${n}" value="${esc(v)}"${o.num ? ' inputmode="decimal"' : ''} placeholder="${esc(o.p || '')}"${o.ja ? ' lang="ja"' : ''}></label>`;
const sel = (n, l, o, v, c = '') => `<label class="${c}">${l}<select data-f="${n}">${opt(o, v)}</select></label>`;
const ck = (n, l, on, val = '') => `<label class="ck"><input type="checkbox" data-f="${n}" value="${esc(val)}"${on ? ' checked' : ''}>${esc(l)}</label>`;
const area = (n, l, v, rows = 2) => `<label class="w4">${l}<textarea data-f="${n}" rows="${rows}">${esc(v)}</textarea></label>`;
const winRow = w => `<div class="win"><input data-w="0" inputmode="numeric" value="${w[0] ?? ''}" aria-label="开始月">月<input data-w="1" inputmode="numeric" value="${w[1] ?? ''}" aria-label="开始日">日 至<input data-w="2" inputmode="numeric" value="${w[2] ?? ''}" aria-label="截止月">月<input data-w="3" inputmode="numeric" value="${w[3] ?? ''}" aria-label="截止日">日<label class="ck"><input type="checkbox" data-w="4"${w[4] ? ' checked' : ''}>确切日期</label><button type="button" class="link" data-act="win-">去掉</button></div>`;
function tier(v, i, n) {
  const a = v.age || {}, t = v.nat, s = v.sch || {}, f = v.field, o = v.overlap, year = y => y.includes('last') ? '最后一年' : y.join(',');
  return `<section class="tier" data-i="${i}"><h3>条件${n > 1 ? ' ' + (i + 1) : ''}${n > 1 ? '<button type="button" class="link" data-act="tier-">去掉这一档</button>' : ''}</h3>
<h4>学历、年级、月额（万日元）</h4><div class="lv">${Object.entries(LEVELS).map(([k, l]) => { const on = !!v.lv[k]; return `<div data-lv="${k}"><label class="ck"><input type="checkbox"${on ? ' checked' : ''}>${l}</label><input data-y aria-label="${l}年级" placeholder="不限年级" value="${on ? year(v.lv[k]) : ''}"${on ? '' : ' disabled'}><input data-p inputmode="decimal" aria-label="${l}月额" placeholder="未公布" value="${v.pay?.[k] ?? ''}"${on ? '' : ' disabled'}></div>`; }).join('')}</div>
<p class="note">年级写成 1,2 这样；只收最后一年写「最后一年」。</p>${ck('plus', '另有学费或旅费', v.plus)}
<h4>募集时间</h4><p class="note">只知道截止日时，开始日期留空。</p><div data-wins>${(v.win || []).map(winRow).join('')}</div><button type="button" class="link" data-act="win+">加一段时间</button>
<div class="g">${inp('min', '最低年龄', a.min, {num: 1})}${inp('max', '最高年龄', a.max, {num: 1})}${sel('ov', '同时领其他奖学金', {'': '资料没有写', 0: '不可以', 99: '可以', '-1': '有条件', cap: '有金额上限'}, o == null ? '' : [0, 99, -1].includes(o) ? o : 'cap')}${inp('cap', '其他奖学金上限（万/月）', o != null && ![0, 99, -1].includes(o) ? o : '', {num: 1})}
${inp('r0', '录取人数', v.rate?.[0], {num: 1})}${inp('r1', '申请人数', v.rate?.[1], {num: 1})}${sel('itv', '面试', {'': '没有写', yes: '有', '?': '不清楚'}, v.itv === true ? 'yes' : v.itv === '?' ? '?' : '')}</div>${ck('soft', '年龄只是希望，不是硬性条件', a.soft)}
<h4>国籍</h4><div class="g">${sel('nat', '限制', {'': '不限国籍', on: '只收下面勾选的'}, t ? 'on' : '', 'w2')}${inp('more_zh', '名单以外的说明', v.more_zh, {c: 'w2', p: '如 亚洲和非洲国家'})}</div>
<div data-nat${t ? '' : ' hidden'}><div class="checks nations">${Object.entries(NATIONS).map(([k, l]) => ck('nation', l, t?.in.includes(k), k)).join('')}</div><div class="checks">${ck('natmore', '还有没列出的国家', t?.more)}${ck('natask', '另有条件，要看要项', t?.ask)}</div></div>
<h4>学校</h4><div class="g">${area('names', '指定学校（日文名，一行一所，不填就是不限）', (s.names || []).join('\n'), 3)}${inp('prefs', '都道府县（用空格隔开）', (s.prefs || []).join(' '), {c: 'w2', p: '如 東京都 大阪府', ja: 1})}${inp('city', '市区', s.city, {c: 'w2', ja: 1})}</div><div class="checks">${ck('listed', '只收指定学校，但名单没有公开', s.listed)}${ck('near', '包括周边地区', s.near)}</div>
<h4>专业</h4><div class="checks">${Object.entries(FIELDS).map(([k, l]) => ck('tag', l, f?.tags?.includes(k), k)).join('')}${ck('fask', '有具体限定，要看要项', f?.ask)}</div>
<h4>其他要求</h4><div class="checks">${Object.entries(FLAGS).map(([k, l]) => ck('flag', l, v.flags?.includes(k), k)).join('')}</div></section>`;
}
const EMPTY = {id: '', org: '', prog: '', route: 'direct', stage: ['in'], url: '', note: '', src: '', page: null, v: [{lv: {}}], jp: '', diff: ''};
function form(e) {
  $('fields').innerHTML = `<div class="g">${inp('org', '机构名（日文）', e.org, {c: 'w2', ja: 1})}${inp('prog', '奖学金名（日文，可以不填）', e.prog, {c: 'w2', ja: 1})}${inp('url', '官网链接', e.url, {c: 'w4', p: 'https://'})}${sel('route', '申请方式', ROUTE, e.route)}${sel('jp', '日语要求', {'': '没有写', yes: '要求', no: '不要求'}, e.jp)}${sel('src', '资料来源', Object.fromEntries(Object.entries(S.data.meta.sources).map(([k, x]) => [k, x.name])), e.src)}${inp('page', '页码', e.page, {num: 1})}${area('note', '说明', e.note)}${area('diff', '资料不一致的地方', e.diff, 1)}</div>
<div class="checks">${ck('stage', '已在日本可申请', e.stage.includes('in'), 'in')}${ck('stage', '来日前可申请', e.stage.includes('pre'), 'pre')}</div>${e.checked ? `<p class="note">上次核对于 ${esc(e.checked)}</p>` : ''}
<div id="tiers">${e.v.map((v, i) => tier(v, i, e.v.length)).join('')}</div><p style="margin-top:20px"><button type="button" class="link" data-act="tier+">不同学历条件不同时，再加一档</button></p>`;
}
const keep = (now, old = []) => [...old.filter(x => now.includes(x)), ...now.filter(x => !old.includes(x))];      // 没改的保持原来的顺序，提交记录里只看到真正的改动
const num = (s, what) => { s = s.normalize('NFKC').trim(); if (s === '') return null; const n = Number(s); if (!Number.isFinite(n)) throw new Error(`${what}要填数字`); return n; };
const int = (s, what) => { const n = num(s, what); if (n != null && !Number.isInteger(n)) throw new Error(`${what}要填整数`); return n; };
function collect() {
  const get = (r, n) => r.querySelector(`[data-f="${n}"]`), val = (r, n) => get(r, n).value.trim(), on = (r, n) => get(r, n).checked, many = (r, n) => [...r.querySelectorAll(`[data-f="${n}"]:checked`)].map(x => x.value);
  const F = $('fields'), e = {...item, org: val(F, 'org'), prog: val(F, 'prog'), url: val(F, 'url'), route: val(F, 'route'), jp: val(F, 'jp'), src: val(F, 'src'), page: int(val(F, 'page'), '页码'), note: val(F, 'note'), diff: val(F, 'diff'), stage: keep(many(F, 'stage'), item.stage)};
  if (!e.org) throw new Error('请填机构名'); if (!e.stage.length) throw new Error('「已在日本」和「来日前」至少选一个');
  if (e.url && !/^https?:\/\/[^\s"<>]+\.[^\s"<>]+$/.test(e.url)) throw new Error('官网链接要以 https:// 开头');
  e.v = [...document.querySelectorAll('.tier')].map((T, i) => {
    const v = structuredClone(item.v[i] ?? {}), set = (k, x) => { x === undefined ? delete v[k] : v[k] = x; };
    v.lv = {}; const pay = {};
    T.querySelectorAll('[data-lv]').forEach(d => { if (!d.querySelector('[type=checkbox]').checked) return; const k = d.dataset.lv, y = d.querySelector('[data-y]').value.normalize('NFKC').trim(), p = num(d.querySelector('[data-p]').value, LEVELS[k] + '的月额');
      v.lv[k] = /最后|last/.test(y) ? ['last'] : y ? y.split(/[\s,、，]+/).filter(Boolean).map(x => { if (!/^[1-6]$/.test(x)) throw new Error(`${LEVELS[k]}的年级写成 1,2 这样`); return +x; }) : []; if (p != null) pay[k] = p; });
    if (!Object.keys(v.lv).length) throw new Error('请至少勾选一个学历');
    set('pay', Object.keys(pay).length ? pay : undefined); set('plus', on(T, 'plus') || undefined);
    const win = [...T.querySelectorAll('.win')].map(r => { const g = n => r.querySelector(`[data-w="${n}"]`), [a, b, c, d] = [0, 1, 2, 3].map(n => int(g(n).value, '募集时间')); if ([a, b, c, d].every(x => x == null)) return null; if (c == null || d == null) throw new Error('募集时间要填截止的月和日'); if ((a == null) !== (b == null)) throw new Error('开始日期的月和日要一起填'); return [a, b, c, d, g(4).checked]; }).filter(Boolean);
    set('win', win.length ? win : undefined);
    const min = int(val(T, 'min'), '年龄'), max = int(val(T, 'max'), '年龄'), age = {}; if (max != null) age.max = max; if (min != null) age.min = min; if (Object.keys(age).length && on(T, 'soft')) age.soft = true; set('age', Object.keys(age).length ? age : undefined);
    const o = val(T, 'ov'), cap = num(val(T, 'cap'), '金额上限'); if (o === 'cap' && !(cap > 0)) throw new Error('请填其他奖学金的金额上限'); if (o === '') { if (v.overlap != null) delete v.overlap; } else v.overlap = o === 'cap' ? cap : +o;
    const r0 = int(val(T, 'r0'), '录取人数'), r1 = int(val(T, 'r1'), '申请人数'); if ((r0 == null) !== (r1 == null)) throw new Error('录取人数和申请人数要一起填'); set('rate', r0 == null ? undefined : [r0, r1]);
    const itv = val(T, 'itv'); if (itv) v.itv = itv === 'yes' ? true : '?'; else if (v.itv) delete v.itv;
    if (val(T, 'nat')) { const n = {...v.nat, in: keep(many(T, 'nation'), v.nat?.in)}; for (const [k, f] of [['more', 'natmore'], ['ask', 'natask']]) on(T, f) ? n[k] = true : delete n[k]; if (!n.in.length && !n.ask && !n.more) throw new Error('限定了国籍，请至少勾选一个'); v.nat = n; } else delete v.nat;
    set('more_zh', val(T, 'more_zh') || undefined);
    const s = {...v.sch}, names = val(T, 'names').split(/[\n、,，]+/).map(x => x.trim()).filter(Boolean), prefs = val(T, 'prefs').split(/[\s、,，]+/).filter(Boolean), bad = prefs.find(x => !PREFS.includes(x)); if (bad) throw new Error(`「${bad}」不是都道府县的日文名`);
    for (const [k, x] of [['names', names.length && names], ['prefs', prefs.length && prefs], ['city', val(T, 'city')], ['listed', on(T, 'listed')], ['near', on(T, 'near')]]) x ? s[k] = x : delete s[k]; set('sch', Object.keys(s).length ? s : undefined);
    const f = {...v.field}, tags = many(T, 'tag'); tags.length ? f.tags = keep(tags, f.tags) : delete f.tags; on(T, 'fask') ? f.ask = true : delete f.ask; set('field', Object.keys(f).length ? f : undefined);
    const fl = many(T, 'flag'); set('flags', fl.length ? keep(fl, v.flags) : undefined);
    return v;
  });
  return e;
}
// 没存就关闭时要能发现改动，所以直接比较输入框的内容
const snap = () => JSON.stringify([...$('fields').querySelectorAll('input,select,textarea')].map(x => x.type === 'checkbox' ? x.checked : x.value));
function openEdit(e, title) { item = structuredClone(e); if (!item.src) item.src = Object.keys(S.data.meta.sources)[0]; form(item); $('edit-t').textContent = title; $('err').textContent = ''; $('copy').hidden = $('del').hidden = !item.id; clean = snap(); if (!$('edit').open) $('edit').showModal(); $('edit').scrollTop = 0; }
const close = async () => { if (snap() !== clean && !await ask('还没有保存', '关闭后，这次的修改会丢掉。', '不保存，直接关闭')) return; clean = snap(); $('edit').close(); };
$('cancel').onclick = close; $('edit').oncancel = ev => { ev.preventDefault(); close(); };
$('ef').onsubmit = async ev => {
  ev.preventDefault(); $('err').textContent = ''; const btns = $('edit').querySelectorAll('.foot button');
  try { const e = collect(); if (ev.submitter?.name === 'checked') { const d = new Date(); e.checked = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
    btns.forEach(b => b.disabled = true); const r = await api('put', {version: S.version, item: e}); $('edit').close(); await refresh(); toast(`已保存 ${r.id}`);
  } catch (x) { $('err').textContent = x.message; $('err').scrollIntoView({block: 'center'}); } finally { btns.forEach(b => b.disabled = false); }
};
$('copy').onclick = () => { try { const e = collect(); delete e.checked; openEdit({...e, id: ''}, '新增奖学金'); clean = ''; toast('已复制，改好后保存'); } catch (x) { $('err').textContent = x.message; } };
$('del').onclick = async () => { if (!await ask(`删除「${item.org}」？`, '网站上不再显示这一项。删错了可以在「备份」里恢复。', '删除')) return; try { await api('delete', {version: S.version, id: item.id}); $('edit').close(); await refresh(); toast('已删除'); } catch (x) { $('err').textContent = x.message; } };
$('fields').addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
  if (a === 'win+') b.previousElementSibling.insertAdjacentHTML('beforeend', winRow([]));
  else if (a === 'win-') b.parentElement.remove();
  else try { const e = collect(); a === 'tier+' ? e.v.push({lv: {}}) : e.v.splice(+b.closest('.tier').dataset.i, 1); item = e; $('err').textContent = ''; form(e); if (a === 'tier+') document.querySelector('.tier:last-child').scrollIntoView(); } catch (x) { $('err').textContent = x.message + '，再增减条件'; $('err').scrollIntoView({block: 'center'}); }
});
$('fields').addEventListener('change', ev => { const d = ev.target.closest('[data-lv]'); if (d && ev.target.type === 'checkbox') d.querySelectorAll('input:not([type=checkbox])').forEach(x => x.disabled = !ev.target.checked); if (ev.target.dataset.f === 'nat') ev.target.closest('.tier').querySelector('[data-nat]').hidden = !ev.target.value; });
addEventListener('beforeunload', ev => { if ($('edit').open && snap() !== clean) ev.preventDefault(); });

// ── 其他操作 ──
let watching = false;
async function watch() {
  if (watching) return; watching = true; $('run').disabled = true; $('job').textContent = '正在检查，约需一分钟…';
  try { let j; do { await new Promise(r => setTimeout(r, 1500)); j = await api('job'); } while (j.running); $('job').textContent = (j.ok ? '' : '检查没有完成。') + j.out; watching = false; await refresh(); } catch (x) { watching = false; $('job').textContent = x.message; $('run').disabled = false; }
}
$('run').onclick = async () => { try { await api('check', {go: 1}); watch(); } catch (x) { toast(x.message); } };
$('site-form').onsubmit = async ev => { ev.preventDefault(); try { await api('site', {repo: $('s-repo').value, email: $('s-email').value}); document.activeElement?.blur(); await refresh(); toast('设置已保存'); } catch (x) { toast(x.message); } };
$('add').onclick = () => openEdit(EMPTY, '新增奖学金');
$('q').oninput = $('todo').onchange = draw;
document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.page) { page = d.page; draw(); }
  else if (d.id) { const e = S.data.items.find(x => x.id === d.id); openEdit(e, `修改 ${e.id}`); }
  else if (d.seen) { try { await api('seen', {id: d.seen}); await refresh(); toast('已去掉网站上的改动提示'); } catch (x) { toast(x.message); } }
  else if (d.back) { if (await ask('恢复这份备份？', '现在的数据会先自动备份，再换成这一份。', '恢复')) try { await api('restore', {version: S.version, name: d.back}); await refresh(); toast('已恢复'); } catch (x) { toast(x.message); } }
});
const themeText = () => $('theme2').textContent = document.documentElement.dataset.theme ? '白天' : '夜间'; themeText();
$('theme2').onclick = () => { const dark = !document.documentElement.dataset.theme; if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme; try { localStorage.setItem('jp-scholarship-v1theme', dark ? '"dark"' : '"light"'); } catch {} themeText(); };
refresh().catch(x => $('info').textContent = x.message);
}
