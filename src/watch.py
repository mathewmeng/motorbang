"""Watch policy evidence. A difference requires human review, never auto-authorizes parking."""
import concurrent.futures
import hashlib
import html
import json
import re
import subprocess
import sys
from pathlib import Path
from regional import TC_NOTICE, KH_NOTICE

rules = json.loads(Path('src/rules.json').read_text(encoding='utf8'))
sources = {k: r[2] for k,r in rules.items() if r[2]}
sources.update({
    '臺中路外': TC_NOTICE,
    '高雄路外公告': 'https://orgws.kcg.gov.tw/001/KcgOrgUploadFiles/275/RelFile/66731/533966/45d01531-e826-4c5e-a1f7-88a8282a6e6c.pdf',
    '中央112': 'https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=112',
    '中央190': 'https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=190',
    '北市路外': 'https://pma.gov.taipei/News_Content.aspx?n=E860B620A78D1DAA&s=0DB7A1C1CB23D433'
})
baseline = Path('src/evidence.json')


def digest(data):
    if not data.startswith(b'%PDF'):
        text = data.decode('utf-8')
        text = re.sub(r'<(script|style)\b[^>]*>.*?</\1>', '', text, flags=re.I|re.S)
        links = re.findall(r'href="([^"]+\.pdf)"',text,re.I)
        text = html.unescape(re.sub('<[^>]+>', '\n', text))
        lines = sorted(set(re.sub(r'\s+', '', x) for x in text.splitlines()
                           if re.search('大型重|重機|機車格|停放線|機車停車格|汽車停車格|車輛停放|跨格', x)))
        if not lines:
            raise ValueError('no relevant text')
        data = '\n'.join(lines+sorted(links)).encode()
    return hashlib.sha256(data).hexdigest()


def check(item):
    name,url = item
    try:
        raw = subprocess.check_output(['curl','-fsSL','--compressed','--max-time','40','--retry','1',
                                       '--max-filesize','8000000',url])
        return name,digest(raw)
    except Exception as e:
        print('Cannot verify',name,str(e)[:90])
        return name,None


if __name__ == '__main__':
    known = json.loads(baseline.read_text(encoding='utf8'))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        current = dict(pool.map(check,sources.items()))
    issues = [k for k,v in current.items() if not v or known.get(k)!=v]
    for k in issues:
        print('::warning::Review policy source', k, sources[k])
    print('Policy sources checked:',len(current),'review:',len(issues))
    if issues:
        sys.exit(1)
