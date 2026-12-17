"""Join municipal trial notices to government open data, never geocode guesses."""
import csv
import io
import json
import subprocess
import sys

TC = 'https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=c047b32f-b57a-459c-abd4-5969885c60a6'
KH = 'https://openapi.kcg.gov.tw/Api/Service/Get/30c58c88-4f53-45a0-8393-e655feaaa65b'
TC_NOTICE = 'https://tcparking.taichung.gov.tw/ParkWeb/Announcement/Detail/113587'
KH_NOTICE = 'https://smd.kcg.gov.tw/News_Content.aspx?n=1E972F3EDBD081FA&s=B77903A6F5FEC338&sms=8F868CAD9ED6B45C'
# Local keys are permanent even when no coordinates have been confirmed.
tc = [
 ('H', '惠新停車場', '西屯區臺灣大道、惠來路口'),
 ('1657', '豐原轉運中心停車場', '豐原區豐勢路一段147巷'),
 ('695', '馬龍潭機車停車場', '西屯區馬龍潭路、龍富路5段'),
 ('C', '朝富停車場', '西屯區市政北六路、河南路三段'),
 ('580', '秋紅谷停車場', '西屯區台灣大道三段、河南路三段'),
 ('715', '春安停車場', '南屯區建功路、春安三街'),
 ('1603', '城隍機車停車場', '南區忠孝路、忠孝路157巷路口'),
 ('772', '大慶停車場', '南區文心南路、建國北路口'),
 ('1364', '舊建國市場機車停車場', '東區建國路、八德街'),
 ('706', '太和停車場', '北屯區太和路二段、太和二街'),
 ('516', '建成停車場', '北區東光五街、東光路'),
 ('570', '櫻花停車場', '西屯區櫻花路36號'),
 ('M', '第二市場停車場（興中）', '中區大誠街、成功路'),
 ('558', '臺中市政府交通局大樓附屬平面停車場', '西區民權路101號')]
kh = [
 ('都會公園','都會公園停車場','楠梓區德民路、高楠公路與監理南街交會處'),
 ('高雄高工','高雄高工立體停車場','三民區大豐二路與大順二路口'),
 ('鳳山捷運機車','鳳山捷運站機車停車場','鳳山區捷運鳳山站 1 號出口旁'),
 ('鳳山國中機車','鳳山國中捷運站機車停車場','鳳山區捷運鳳山國中站 1 號出口旁'),
 ('前鎮高中機車','前鎮高中捷運站機車停車場','前鎮區捷運前鎮高中站 1 號出口旁')]


def get(url):
    return subprocess.check_output(['curl','-fsSL','--retry','1','--connect-timeout','10','--max-time','30',
                                    '--max-filesize','8000000',url]).decode('utf8').lstrip('\ufeff')


def build(t, k, cached=()):
    result = []
    for city, prefix, notice, dataset, entries in [
        ('臺中市','TC',TC_NOTICE,84195,tc), ('高雄市','KH',KH_NOTICE,46944,kh)]:
        if (prefix == 'TC' and t is None) or (prefix == 'KH' and k is None):
            previous = [r for r in cached if r['city'] == city]
            if {r['id'] for r in previous} != {prefix+entry[0] for entry in entries}:
                raise ValueError('Incomplete cache')
            result.extend(previous)
            continue
        for key, name, addr in entries:
            p = dict(city=city, id=prefix+key, name=name, addr=addr, url=notice,
                     registry='https://data.gov.tw/dataset/'+str(dataset),
                     checked='2026-12-17', kind='一般機車格試辦')
            if prefix == 'TC':
                p['policy'] = '2026/9/1 起依各場機車格標準計費。車身過長或過寬放不下，公告指示改停汽車格，請核對場內動線。'
                if key.isdigit():
                    matches = [r for r in t if r[2] == key and r[6] == '公有'
                               and addr.replace('、','與') in r[3].replace('、','與')]
                    r, = matches
                    p.update(lat=float(r[4]), lng=float(r[5]))
            else:
                p['policy'] = '2026/8/1 起紅、黃牌可斜停，最多兩個普通機車格，按現場普通機車費率。'
                if key != '高雄高工':
                    r, = [r for r in k if r['場名'] == key and addr.startswith(r['行政區'])]
                    p.update(lat=float(r['緯度']), lng=float(r['經度']), tel=r['聯絡電話'])
                    if r['收費標準'] == '機車計次(15元/日)':
                        p['policy'] += ' 市府清冊列機車每日 15 元，請核對現場牌價。'
            if 'lat' in p:
                if not (24 < p['lat'] < 24.4 and 120.5 < p['lng'] < 120.9 if prefix == 'TC'
                        else 22.5 < p['lat'] < 22.8 and 120.2 < p['lng'] < 120.5):
                    raise ValueError(p['id'])
            result.append(p)
    return result


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    from pathlib import Path
    cached = json.loads(Path('motorbang/parking.json').read_text(encoding='utf8'))['regional']

    def fetch(city):
        try:
            return get(TC if city == '臺中市' else KH)
        except subprocess.CalledProcessError as e:
            print(f'::warning::{city} source unavailable ({e.returncode}), retaining previous records', file=sys.stderr)
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        t, k = pool.map(fetch, ['臺中市','高雄市'])
    rows = build(list(csv.reader(io.StringIO(t)))[1:] if t else None, json.loads(k)['data'] if k else None, cached)
    print(json.dumps(rows))
