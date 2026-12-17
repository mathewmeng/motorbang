import unittest
from directory import DirectoryLinks, parse

TABLE = """新北市停車場大型重型機車格位及適當空間統計表
行政區   停車場名稱     大型重型機車停放空間
八里區   渡船頭平面停車場  6
永和區   永和國小地下停車場  2格汽車格位優先重機停放
2場6格"""


class TestDirectory(unittest.TestCase):
    def test_discovery(self):
        links = DirectoryLinks()
        for date, host in [('1150112', ''), ('1140512', ''), ('1150212', 'https://example.org')]:
            links.feed(f'<a href="{host}&#x2f;websitedowndoc?file=traffic/123.pdf&amp;filedisplay=新北市停車場大型重型機車格位及適當空間統計表({date}).pdf">下載</a>')
        self.assertEqual(links.latest()[0], '2026-01-12')

    def test_spaces(self):
        self.assertEqual(parse(TABLE)[1][2], '2格汽車格位優先重機停放')

    def test_reject_bad_table(self):
        for bad in ['2場8格', '3場6格', '', '備註\n2場6格']:
            with self.assertRaises(ValueError):
                parse(TABLE.replace('2場6格', bad))


if __name__ == '__main__':
    unittest.main()
