"""Discover and validate New Taipei's large motorcycle parking directory."""
import datetime
from html.parser import HTMLParser
import json
import re
import subprocess
from urllib.parse import parse_qs, urljoin, urlsplit

ORIGIN = 'https://www.traffic.ntpc.gov.tw'
INDEX = ORIGIN + '/home.jsp?id=4d3574c6b0b14630'


class DirectoryLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = set()

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        url = urljoin(INDEX, dict(attrs).get('href') or '')
        parts = urlsplit(url)
        if not url.startswith(ORIGIN + '/websitedowndoc?'):
            return
        params = parse_qs(parts.query)
        name = params.get('filedisplay', [''])[0]
        if not re.fullmatch(r'traffic/\d+\.pdf', params.get('file', [''])[0]):
            return
        match = re.search(r'新北市.*停車場.*大型重型機車.*統計表.*?(\d{3,4})(\d\d)(\d\d)\D*\.pdf$', name)
        if match:
            year, month, day = map(int, match.groups())
            date = datetime.date(year + 1911 if year < 1000 else year, month, day)
            self.links.add((date.isoformat(), url))

    def latest(self):
        if not self.links:
            raise ValueError('No dated parking PDF on traffic bureau index')
        date, url = max(self.links)
        if date > (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).date().isoformat():
            raise ValueError('Future directory date')
        return date, url


def parse(text):
    rows = []
    seen = set()
    spaces = 0
    total = None
    if '新北市停車場大型重型機車格位及適當空間統計表' not in text:
        raise ValueError('Unexpected PDF title')
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(('行政區', '新北市停車場大型重型機車格位及適當空間統計表')):
            continue
        summary = re.fullmatch(r'(\d+)\s*場\s*(\d+)\s*格', line)
        if summary and total is None:
            total = tuple(map(int, summary.groups()))
            continue
        row = re.fullmatch(r'([一-鿿]{2,3}區)\s+(.+?)\s+([1-9]\d*)(格汽車格位優先重機停放)?', line)
        if not row or total is not None:
            raise ValueError('Unexpected parking table format')
        district, name, count, note = row.groups()
        if (district, name) in seen:
            raise ValueError('Duplicate parking lot')
        seen.add((district, name))
        rows.append([district, name, count + (note or '')])
        if not note:
            spaces += int(count)
    if total != (len(rows), spaces) or not rows:
        raise ValueError('PDF totals disagree with parking rows')
    return rows


def download(url):
    return subprocess.check_output(['curl', '-fsS', '--max-time', '45', '--retry', '2',
                                    '--max-filesize', '8000000', url])


def refresh():
    links = DirectoryLinks()
    links.feed(download(INDEX).decode('utf-8'))
    date, url = links.latest()
    pdf = download(url)
    if not pdf.startswith(b'%PDF-'):
        raise ValueError('Invalid PDF')
    text = subprocess.check_output(['pdftotext', '-layout', '-', '-'], input=pdf, timeout=20)
    return dict(directoryDate=date, directoryUrl=url, directory=parse(text.decode('utf-8')))


if __name__ == '__main__':
    print(json.dumps(refresh(), ensure_ascii=False))
