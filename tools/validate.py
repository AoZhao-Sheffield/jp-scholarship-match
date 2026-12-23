#!/usr/bin/env python3
"""检查 data/scholarships.json 的格式。改完数据后运行，提交时 GitHub Actions 也会运行。"""
import json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
js = (ROOT/'rules.js').read_text()
keys = lambda n: set(re.findall(r"(\w+):'", re.search(rf'const {n} = \{{(.*?)\}};', js)[1]))
LV, NA, FI = keys('LEVELS'), keys('NATIONS'), keys('FIELDS'); FL = {'female', 'male', 'live', 'job', 'special', 'event'}
DATE = re.compile(r'20\d\d-\d\d-\d\d')
def check(d):
    """返回问题列表，空列表表示没有问题"""
    bad, seen = [], set()
    for e in d['items']:
        def need(ok, msg): ok or bad.append(f"{e.get('id')} {e.get('org')}：{msg}")
        try: check_one(e, d, need, seen)
        except (KeyError, TypeError, ValueError, AttributeError, IndexError) as x: need(False, f'缺少内容或类型不对（{type(x).__name__}：{x}）')
    return bad
def check_one(e, d, need, seen):
    need(re.fullmatch(r's\d{3,}', e['id']), 'id 不对'); need(e['id'] not in seen, 'id 重复'); seen.add(e['id'])
    need(e['org'], '缺财团名'); need(e['route'] in ('school', 'direct', 'both', 'embassy'), 'route 不对'); need(e['stage'] and set(e['stage']) <= {'in', 'pre'}, 'stage 不对')
    need(e['url'] == '' or re.fullmatch(r'https?://[\w.-]+\.\w+[^\s"<>]*', e['url']), 'url 不对'); need(e['src'] in d['meta']['sources'], 'src 不对'); need(e['jp'] in ('yes', 'no', ''), 'jp 不对'); need(e['v'], '缺 v')
    need(all(isinstance(e[k], str) for k in ('prog', 'note', 'diff')), '文字栏不对'); need('checked' not in e or DATE.fullmatch(e['checked']), '核对日期不对')
    for v in e['v']:
        need(v['lv'] and set(v['lv']) <= LV, '学历代码不对'); need(set(v.get('pay', {})) <= set(v['lv']), 'pay 有多余的学历')
        need(all(0 < x <= 60 for x in v.get('pay', {}).values()), '月额不合理，单位是万日元'); need(all(15 <= x <= 70 for k, x in v.get('age', {}).items() if k != 'soft'), '年龄不合理')
        need(set(v.get('nat', {}).get('in', [])) <= NA, '国籍代码不对'); need(set(v.get('field', {}).get('tags', [])) <= FI, '专业代码不对'); need(set(v.get('flags', [])) <= FL, 'flags 不对')
        o = v.get('overlap'); need(o is None or o in (-1, 99) or 0 <= o <= 60, 'overlap 不对')
        r = v.get('rate'); need(r is None or 0 < r[0] <= r[1] < 5000, '录取数不合理')
        for w in v.get('win', []): need(len(w) == 5 and (w[0] is None or 1 <= w[0] <= 12 and 1 <= w[1] <= 31) and 1 <= w[2] <= 12 and 1 <= w[3] <= 31, f'募集期不对 {w}')
if __name__ == '__main__':
    d = json.loads((ROOT/'data/scholarships.json').read_text()); bad = check(d)
    print('\n'.join(bad) or f"{len(d['items'])} 项，格式正确"); sys.exit(bool(bad))
