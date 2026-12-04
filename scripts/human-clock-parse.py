"""Extract desktop rows once (the page repeats them for mobile).

Raw lyrics are used only in external scratch for matching. Public exports contain
song/time facts, source and contributor credit, not Human Clock's lyric blocks.
"""
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path
import sys

class SongList(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.row, self.cell = [], None, None
    def handle_starttag(self, tag, attrs):
        if tag == 'tr' and ('class', 'tsList_row') in attrs:
            self.row = []
        if tag == 'td' and self.row is not None:
            self.cell = ''
        if tag == 'br' and self.cell is not None:
            self.cell += '\n'
    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data
    def handle_endtag(self, tag):
        if tag == 'td' and self.cell is not None:
            self.row.append(self.cell.strip())
            self.cell = None
        if tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = None

def parse(html):
    parser = SongList()
    parser.feed(html)
    songs, occurrences = [], {}
    for cells in parser.rows:
        if len(cells) != 4:
            raise ValueError('Unexpected Human Clock table layout')
        artist, _, title = cells[1].partition('\n')
        artist, title = artist.strip(), title.strip()
        identity = '\n'.join([cells[0], artist, title, cells[3]])
        occurrences[identity] = occurrences.get(identity, 0) + 1
        song_id = 'human-' + hashlib.sha256((identity + '\n' + str(occurrences[identity])).encode()).hexdigest()[:20]
        songs.append(dict(id=song_id, artist=artist, title=title, timeLabel=cells[0],
                          contributor=cells[3], quote=cells[2].strip('"'),
                          sourceUrl='https://humanclock.com/songlist'))
    if not songs:
        raise ValueError('No Human Clock songs found')
    return songs

if __name__ == '__main__':
    Path(sys.argv[2]).write_text(json.dumps(parse(Path(sys.argv[1]).read_text()), ensure_ascii=False))
