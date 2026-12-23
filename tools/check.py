#!/usr/bin/env python3
"""检查各财团官网有没有改动、链接还能不能打开。只用标准库，约一分钟内跑完。
结果写入 data/status.json，改动摘要写入 report.md（有内容时 GitHub Actions 会开一个 Issue）。
仓库里只存每行文字的短哈希，不存网页原文。"""
import concurrent.futures as cf, datetime, hashlib, html, json, pathlib, re, ssl, sys, urllib.error, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
KEY = re.compile(r'奨学|募集|応募|締切|締め切|出願|申請|受付|scholarship|deadline|application', re.I)
CTX = ssl.create_default_context(); CTX.options |= 0x4      # 允许旧式 TLS 重新协商，证书仍然验证
def fetch(url):
    q = urllib.request.Request(urllib.parse.quote(url.split('#')[0], safe=':/?=&%~'), headers={'User-Agent': 'Mozilla/5.0 (compatible; scholarship-change-check)', 'Accept-Language': 'ja'})
    with urllib.request.urlopen(q, timeout=15, context=CTX) as r: raw = r.read(2_000_000)
    m = re.search(rb'charset=["\']?([\w-]+)', raw[:4000]); encs = [m[1].decode()] if m else []
    for e in encs + ['utf-8', 'cp932', 'euc-jp']:
        try: return raw.decode(e)
        except (UnicodeDecodeError, LookupError): pass
    return raw.decode('utf-8', 'ignore')
def lines(page):
    page = re.sub(r'(?is)<(script|style|noscript)\b.*?</\1>', ' ', page)
    text = html.unescape(re.sub(r'<[^>]+>', '\n', page))
    out = {re.sub(r'\s+', ' ', l).strip()[:300] for l in text.split('\n') if KEY.search(l)}
    return {l for l in out if len(l) > 3} | {'PDF ' + p.rsplit('/', 1)[-1] for p in re.findall(r'href=["\']([^"\']+\.pdf)', page, re.I)}
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()[:10]
def main():
    items = json.loads((ROOT/'data/scholarships.json').read_text())['items']
    f = ROOT/'data/status.json'; old = json.loads(f.read_text()) if f.exists() else {'items': {}, 'pages': {}}
    today = datetime.date.today().isoformat(); urls = {}
    for e in items:
        if e['url']: urls.setdefault(e['url'], []).append(e)
    def one(u):
        try: return u, lines(fetch(u)), ''
        except urllib.error.HTTPError as x: return u, None, f'HTTP {x.code}'
        except Exception as x: return u, None, type(x).__name__
    with cf.ThreadPoolExecutor(24) as pool: res = list(pool.map(one, urls))
    pages, status, changed, broken = {}, {}, [], []
    for u, ls, err in res:
        prev = old['pages'].get(u, {}); names = '、'.join(dict.fromkeys(e['org'] for e in urls[u])); p = dict(prev)
        if ls is None:
            p['fail'] = prev.get('fail', 0) + 1
            if p['fail'] == 2: broken.append(f'- {names}：{err} {u}')     # 连续两次打不开才报告，避免偶发故障
        else:
            p.pop('fail', None); h = sorted(map(sha, ls))
            if 'h' in prev:
                new = [l for l in ls if sha(l) not in prev['h']]
                if new: p['changed'] = today; changed.append(f'- **{names}** {u}\n' + '\n'.join('  - `' + l[:120].replace('`', "'") + '`' for l in sorted(new)[:6]))
            p['h'] = h
        pages[u] = p
        if p.get('changed') and (datetime.date.today() - datetime.date.fromisoformat(p['changed'])).days <= 45:
            for e in urls[u]: status[e['id']] = {'changed': p['changed']}
    failed = sum(r[1] is None for r in res)
    if failed > len(res) / 2: sys.exit(f'{failed}/{len(res)} 个网页打不开，可能是网络问题，这次不写结果')
    f.write_text(json.dumps({'checked': today, 'items': status, 'pages': pages}, ensure_ascii=False, separators=(',', ':')).replace('},"http', '},\n"http') + '\n')
    rep = ''
    if changed: rep += '## 官网有改动\n请打开官网核对，需要时修改 `data/scholarships.json`。\n\n' + '\n'.join(changed) + '\n\n'
    if broken: rep += '## 链接连续两次打不开\n' + '\n'.join(broken) + '\n'
    (ROOT/'report.md').write_text(rep)
    print(f'检查 {len(res)} 个网页：{len(changed)} 个有改动，{failed} 个打不开')
if __name__ == '__main__': main()
