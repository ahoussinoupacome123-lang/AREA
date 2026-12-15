#!/usr/bin/env python3
"""Turns a `script` capture into a playable animation.

    python3 ops/demo/render-recording.py recording-2026-12-15 demo-2026-12-15.gif

There is no ffmpeg and no screen on the machine that made this, so the demo
could not be screen-captured. What it CAN do is replay the real terminal
session - the one `run-demo.sh` produced, timings included - and draw it.

Faithfulness rules, because a recording that quietly invents things is worse
than none:

  * one frame per real output chunk, in the order and at the pace the timing
    file records. No typing effect is simulated.
  * the only edit is that a gap longer than MAX_GAP is shortened. The demo
    spends up to two minutes waiting for a poll, and nobody watches that. The
    timestamps printed inside the frames remain the real ones, so the actual
    elapsed time is still visible on screen.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

COLS, ROWS = 124, 32
FONT_SIZE = 13
PAD = 14
MAX_GAP = 2.2          # seconds: longer waits are shortened to this
LAST_FRAME_HOLD = 4.0

BG = (10, 10, 10)
FG = (232, 232, 232)
# The subset of SGR codes this capture actually uses.
SGR = {
    0: FG, 1: (255, 255, 255), 31: (248, 113, 113), 32: (74, 222, 128),
    33: (251, 191, 36), 34: (96, 165, 250), 35: (192, 132, 252), 36: (34, 211, 238),
    37: FG, 39: FG, 90: (140, 140, 140),
}
XTERM = {1: (248, 113, 113), 2: (74, 222, 128), 3: (251, 191, 36), 4: (96, 165, 250)}

ANSI = re.compile(rb'\x1b\[([0-9;]*)m')


class Screen:
    """A scrolling line buffer with a cursor column.

    The column matters: this capture ends every line with CR LF, and a CR that
    erased the line instead of returning to column 0 blanked the whole
    recording - which is exactly what the first attempt at this did.
    """

    def __init__(self):
        self.lines: list[list[tuple[str, tuple]]] = [[]]
        self.col = 0
        self.colour = FG

    def feed(self, data: bytes) -> None:
        i = 0
        while i < len(data):
            m = ANSI.match(data, i)
            if m:
                self._sgr(m.group(1).decode())
                i = m.end()
                continue
            b = data[i:i + 1]
            if b == b'\x1b':                      # another escape: skip to its final byte
                j = i + 1
                while j < len(data) and not (0x40 <= data[j] <= 0x7e):
                    j += 1
                i = j + 1
                continue
            # Multi-byte UTF-8 must be consumed whole: decoding byte by byte
            # turned every em dash in the output into replacement blocks.
            n = 1
            if b[0] >= 0xf0:
                n = 4
            elif b[0] >= 0xe0:
                n = 3
            elif b[0] >= 0xc0:
                n = 2
            ch = data[i:i + n].decode('utf-8', 'replace')
            i += n - 1
            if ch == '\n':
                self.lines.append([])
                self.col = 0
            elif ch == '\r':
                self.col = 0                       # return, do NOT erase
            elif ch == '\t':
                for _ in range(4 - self.col % 4):
                    self._put(' ')
            elif ch >= ' ':
                self._put(ch)
            i += 1

    def _put(self, ch: str) -> None:
        line = self.lines[-1]
        while len(line) <= self.col:
            line.append((' ', FG))
        line[self.col] = (ch, self.colour)
        self.col += 1

    def _sgr(self, params: str) -> None:
        parts = [int(p) for p in params.split(';') if p != ''] or [0]
        if parts[:2] == [38, 5] and len(parts) > 2:
            self.colour = XTERM.get(parts[2], FG)
            return
        for p in parts:
            if p in SGR:
                self.colour = SGR[p]

    def view(self) -> list[list[tuple[str, tuple]]]:
        return [ln[:COLS] for ln in self.lines[-ROWS:]]


def render(view, font, cw, ch) -> Image.Image:
    img = Image.new('RGB', (COLS * cw + PAD * 2, ROWS * ch + PAD * 2), BG)
    d = ImageDraw.Draw(img)
    for row, line in enumerate(view):
        for col, (chx, colour) in enumerate(line):
            if chx != ' ':
                d.text((PAD + col * cw, PAD + row * ch), chx, font=font, fill=colour)
    return img


def main() -> int:
    stem = sys.argv[1] if len(sys.argv) > 1 else 'recording-2026-12-15'
    out = sys.argv[2] if len(sys.argv) > 2 else 'demo.gif'
    here = Path(__file__).parent
    cast = (here / f'{stem}.cast').read_bytes()
    timing = (here / f'{stem}.timing').read_text().split('\n')

    # Drop the "Script started on ..." banner the tool writes itself.
    nl = cast.find(b'\n')
    body, cursor = cast[nl + 1:], 0

    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', FONT_SIZE)
    cw = round(font.getlength('M'))
    ch = FONT_SIZE + 5

    screen, frames, delays = Screen(), [], []
    for entry in timing:
        if not entry.strip():
            continue
        delay, count = entry.split()
        chunk = body[cursor:cursor + int(count)]
        cursor += int(count)
        screen.feed(chunk)
        frames.append(render(screen.view(), font, cw, ch))
        delays.append(min(float(delay), MAX_GAP))

    # Each frame is shown until the NEXT one arrives, so shift the delays.
    shown = [int(d * 1000) for d in delays[1:]] + [int(LAST_FRAME_HOLD * 1000)]
    shown = [max(ms, 120) for ms in shown]

    target = here / out
    frames[0].save(target, save_all=True, append_images=frames[1:],
                   duration=shown, loop=0, optimize=True)
    total = sum(shown) / 1000
    print(f'{target}  {len(frames)} frames, {total:.0f}s, '
          f'{frames[0].size[0]}x{frames[0].size[1]}, {target.stat().st_size / 1024:.0f} KB')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
