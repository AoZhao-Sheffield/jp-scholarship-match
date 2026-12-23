#!/usr/bin/env python3
"""后台管理。运行 python3 tools/admin.py，浏览器会打开管理页面。
只监听本机 127.0.0.1，每次启动换一个口令，别的网站和别的电脑都调用不了。只用标准库。"""
import datetime, hashlib, http.server, json, os, pathlib, re, secrets, subprocess, sys, threading, webbrowser
import validate
ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA, STATUS, SITE, BACK = ROOT/'data/scholarships.json', ROOT/'data/status.json', ROOT/'data/site.json', ROOT/'local/backups'
PORT = int(os.environ.get('PORT', 8770)); TOKEN = secrets.token_urlsafe(24); LOCK = threading.Lock(); JOB = {'proc': None, 'out': ''}
TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'}
FILES = {'/': ROOT/'index.html', '/admin': ROOT/'tools/admin/admin.html', '/admin.js': ROOT/'tools/admin/admin.js', '/admin.css': ROOT/'tools/admin/admin.css',
         **{'/' + n: ROOT/n for n in ('index.html', 'style.css', 'app.js', 'rules.js', 'data/scholarships.json', 'data/status.json', 'data/schools.json', 'data/site.json')}}
class Problem(Exception):
    def __init__(self, msg, code=400): super().__init__(msg); self.code = code
version = lambda: hashlib.sha256(DATA.read_bytes()).hexdigest()[:16]
read = lambda p, d=None: json.loads(p.read_text()) if p.exists() else d
def write(path, text):                                  # 先写临时文件再替换，中途断电也不会留下半个文件
    t = path.with_suffix('.tmp'); t.write_text(text); os.replace(t, path)
def dump(d):                                            # 一行一项，提交时容易看出改了哪里
    row = lambda e: json.dumps(e, ensure_ascii=False, separators=(',', ':'))
    return '{"meta":' + json.dumps(d['meta'], ensure_ascii=False) + ',\n"items":[\n' + ',\n'.join(map(row, d['items'])) + '\n]}\n'
def backup():
    BACK.mkdir(parents=True, exist_ok=True); text = DATA.read_text(); have = sorted(BACK.glob('*.json'))
    if have and have[-1].read_text() == text: return
    (BACK/f'{datetime.datetime.now():%Y%m%d-%H%M%S-%f}.json').write_text(text)
    for p in sorted(BACK.glob('*.json'))[:-50]: p.unlink()
def save(d):
    bad = validate.check(d)
    if bad: raise Problem('没有保存。' + '；'.join(bad[:5]))
    d['meta']['updated'] = datetime.date.today().isoformat(); backup(); write(DATA, dump(d))
def status_text(s): return json.dumps(s, ensure_ascii=False, separators=(',', ':')).replace('},"http', '},\n"http') + '\n'
def state():
    s = read(STATUS, {'items': {}, 'pages': {}})
    return {'version': version(), 'data': read(DATA), 'site': read(SITE, {'repo': '', 'email': ''}), 'checked': s.get('checked', ''), 'changed': {k: v['changed'] for k, v in s['items'].items()},
            'fail': {u: p['fail'] for u, p in s['pages'].items() if p.get('fail')}, 'backups': [p.name for p in sorted(BACK.glob('*.json'), reverse=True)] if BACK.exists() else [],
            'running': running(), 'report': (ROOT/'report.md').read_text() if (ROOT/'report.md').exists() else ''}
def running(): return JOB['proc'] is not None and JOB['proc'].poll() is None
def fresh(b):
    if b.get('version') != version(): raise Problem('数据在别处改过了。请先刷新页面，再重新修改。', 409)
def put(b):
    fresh(b); d = read(DATA); e = b['item']
    if not isinstance(e, dict): raise Problem('内容不对')
    if e.get('id'):
        i = next((i for i, x in enumerate(d['items']) if x['id'] == e['id']), None)
        if i is None: raise Problem('这一项已经不存在了', 409)
        d['items'][i] = e
    else:                                               # 编号只往上加，删掉的编号不再用，避免别人的收藏指到新项目
        used = [int(x['id'][1:]) for x in d['items']]; d['meta']['last'] = max([d['meta'].get('last', 0), *used]) + 1
        e = {'id': f"s{d['meta']['last']:03d}", **{k: v for k, v in e.items() if k != 'id'}}; d['items'].append(e)
    save(d); return {'id': e['id']}
def delete(b):
    fresh(b); d = read(DATA); n = len(d['items']); used = [int(x['id'][1:]) for x in d['items']]
    d['meta']['last'] = max([d['meta'].get('last', 0), *used]); d['items'] = [x for x in d['items'] if x['id'] != b['id']]
    if len(d['items']) == n: raise Problem('这一项已经不存在了', 409)
    save(d)
def seen(b):                                            # 官网改动已经看过：去掉网站上的「有改动」标注
    if running(): raise Problem('正在检查官网，等检查完再处理。', 409)
    s = read(STATUS); url = next((x['url'] for x in read(DATA)['items'] if x['id'] == b['id']), None)
    if url is None: raise Problem('这一项已经不存在了', 409)
    for x in read(DATA)['items']:
        if x['url'] == url: s['items'].pop(x['id'], None)
    s['items'].pop(b['id'], None); s['pages'].get(url, {}).pop('changed', None); write(STATUS, status_text(s))
def site(b):
    repo, email = b['repo'].strip(), b['email'].strip()
    if repo and not re.fullmatch(r'[A-Za-z0-9-]+/[\w.-]+', repo): raise Problem('仓库要写成「用户名/仓库名」')
    if email and not re.fullmatch(r'[\w.+-]+@[\w-]+(\.[\w-]+)+', email): raise Problem('邮箱格式不对')
    write(SITE, json.dumps({'repo': repo, 'email': email}) + '\n')
def restore(b):
    fresh(b); p = BACK/b['name']
    if not re.fullmatch(r'[\d-]+\.json', b['name']) or not p.exists(): raise Problem('没有这份备份')
    d = read(p); now = read(DATA); d['meta']['last'] = max([d['meta'].get('last', 0), now['meta'].get('last', 0), *(int(x['id'][1:]) for x in now['items'])]); save(d)
def check(b):
    if running(): raise Problem('已经在检查了', 409)
    JOB['out'] = ''; JOB['proc'] = subprocess.Popen([sys.executable, str(ROOT/'tools/check.py')], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=ROOT)
    threading.Thread(target=lambda p: JOB.update(out=p.communicate()[0].strip()[-2000:]), args=(JOB['proc'],), daemon=True).start()
ACTIONS = {'put': put, 'delete': delete, 'seen': seen, 'site': site, 'restore': restore, 'check': check}
class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, kind='application/json'):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', kind + '; charset=utf-8'); self.send_header('Content-Length', str(len(body)))
        for k, v in (('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff'), ('X-Frame-Options', 'DENY'), ('Referrer-Policy', 'no-referrer')): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def local(self):                                    # 只认本机地址，防止外部域名指到 127.0.0.1
        return self.headers.get('Host', '') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')
    def do_GET(self):
        if not self.local(): return self.send(403, {'error': '只能在本机使用'})
        path = self.path.split('?')[0]
        if path in ('/api/state', '/api/job'):
            if not self.allowed(): return self.send(403, {'error': '口令不对，请刷新页面'})
            if path == '/api/job': return self.send(200, {'running': running(), 'out': JOB['out'], 'ok': JOB['proc'] is None or JOB['proc'].poll() in (None, 0)})
            with LOCK: return self.send(200, state())
        f = FILES.get(path)
        if not f or not f.exists(): return self.send(404, {'error': '没有这个页面'})
        body = f.read_bytes()
        if path == '/admin': body = body.replace(b'__TOKEN__', TOKEN.encode())
        self.send(200, body, TYPES[f.suffix])
    def allowed(self): return secrets.compare_digest(self.headers.get('X-Token', '').encode(), TOKEN.encode())
    def do_POST(self):
        if not self.local() or not self.allowed(): return self.send(403, {'error': '口令不对，请刷新页面'})
        act = ACTIONS.get(self.path.removeprefix('/api/')); size = int(self.headers.get('Content-Length') or 0)
        if not act or not 0 < size < 2_000_000: return self.send(404, {'error': '没有这个操作'})
        try:
            body = json.loads(self.rfile.read(size))
            with LOCK: out = act(body) or {}
            self.send(200, out)
        except Problem as x: self.send(x.code, {'error': str(x)})
        except (KeyError, TypeError, ValueError, AttributeError) as x: self.send(400, {'error': f'提交的内容不对（{x}）'})
if __name__ == '__main__':
    try: srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    except OSError: sys.exit(f'端口 {PORT} 已被占用，可能后台已经开着：http://127.0.0.1:{PORT}/admin')
    url = f'http://127.0.0.1:{PORT}/admin'; print(f'后台：{url}\n网站预览：http://127.0.0.1:{PORT}/\n按 Ctrl+C 关闭', flush=True)
    if '--no-open' not in sys.argv: threading.Timer(.4, webbrowser.open, [url]).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: print('\n已关闭')
