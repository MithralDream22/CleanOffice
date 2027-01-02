#!/usr/bin/env python3
"""Puts the CleanOffice name and logo into the DesktopEditors program of ONLYOFFICE 10.0.

The name and the logo are compiled in. Compiling the program anew would need the whole
toolchain of ONLYOFFICE, so this replaces them in the finished file. Nothing moves: every
logo is at most as large as the old one, and the texts take the place of two addresses for
Windows updates, which the Linux version does not use.

Usage: patch_binary.py DesktopEditors
"""
import re, struct, sys, zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x400000
NAME = b'CleanOffice'
SITE = b'https://github.com/MithralDream22/CleanOffice'


def chunks(png):
    at = 8
    while True:
        size, kind = struct.unpack('>I4s', png[at:at + 8])
        yield kind, png[at + 8:at + 8 + size]
        at += 12 + size
        if kind == b'IEND':
            return


def png_length(data, at):
    start = at
    at += 8
    while True:
        size, kind = struct.unpack('>I4s', data[at:at + 8])
        at += 12 + size
        if kind == b'IEND':
            return at - start


def alpha_rows(png):
    """Alpha channel of an 8-bit RGBA PNG"""
    parts = {}
    for kind, body in chunks(png):
        parts[kind] = parts.get(kind, b'') + body
    w, h, depth, color = struct.unpack('>IIBB', parts[b'IHDR'][:10])
    assert (depth, color) == (8, 6)
    raw, rows, prev, step = zlib.decompress(parts[b'IDAT']), [], bytes(w * 4), w * 4 + 1
    for y in range(h):
        f, row = raw[y * step], bytearray(raw[y * step + 1:(y + 1) * step])
        for i in range(len(row)):
            a, b, c = row[i - 4] if i > 3 else 0, prev[i], prev[i - 4] if i > 3 else 0
            if f == 1: add = a
            elif f == 2: add = b
            elif f == 3: add = (a + b) // 2
            elif f == 4:
                p = a + b - c
                add = min((abs(p - a), 0, a), (abs(p - b), 1, b), (abs(p - c), 2, c))[2]
            else: add = 0
            row[i] = (row[i] + add) & 255
        prev = bytes(row)
        rows.append(row[3::4])
    return w, h, rows


def small_logo(name, width, gray, limit):
    """The logo is one color, so a palette of see-through steps is enough"""
    w, h, rows = alpha_rows((HERE / 'png' / f'logo-on-{name}-{width}.png').read_bytes())
    for bits, levels in ((4, 16), (4, 10), (4, 7), (2, 4)):
        raw = b''
        for row in rows:
            px = [round(a * (levels - 1) / 255) for a in row]
            px += [0] * (-len(px) % (8 // bits))
            raw += b'\0' + bytes(sum(v << (8 - bits - bits * k) for k, v in enumerate(px[i:i + 8 // bits])) for i in range(0, len(px), 8 // bits))
        body = [(b'IHDR', struct.pack('>IIBBBBB', w, h, bits, 3, 0, 0, 0)), (b'PLTE', bytes([gray] * 3) * levels),
                (b'tRNS', bytes(round(255 * i / (levels - 1)) for i in range(levels))), (b'IDAT', zlib.compress(raw, 9)), (b'IEND', b'')]
        png = b'\x89PNG\r\n\x1a\n' + b''.join(struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d)) for k, d in body)
        if len(png) <= limit:
            return png
    raise SystemExit(f'The {width} px logo does not fit')


def main(path):
    data = bytearray(Path(path).read_bytes())

    def once(what):
        found = [m.start() for m in re.finditer(re.escape(what), data)]
        assert len(found) == 1, (what, found)
        return found[0]

    def resource(at, new):
        """Qt keeps the length in the four bytes before the content"""
        size = struct.unpack('>I', data[at - 4:at])[0]
        assert len(new) <= size, (hex(at), len(new), size)
        data[at - 4:at] = struct.pack('>I', len(new))
        data[at:at + size] = new.ljust(size, b'\0')

    # Logos
    svgs = [m.start() for m in re.finditer(rb'<svg [^>]*width="85" height="20"', data)]
    assert len(svgs) == 2
    for at in svgs:
        dark = b'fill="#fff"' in data[at:at + 140]
        resource(at, (HERE / f'logo-on-{"dark" if dark else "light"}.svg').read_bytes())
    count = 0
    for m in list(re.finditer(b'\x89PNG\r\n', data)):
        at = m.start()
        w, h = struct.unpack('>II', data[at + 16:at + 24])
        size = struct.unpack('>I', data[at - 4:at])[0]
        if (w, h) in ((85, 20), (106, 25), (128, 30), (149, 35)):
            gray = logo_color(bytes(data[at:at + size]))
            resource(at, small_logo('dark' if gray > 127 else 'light', w, 255 if gray > 127 else 0x44, size))
            count += 1
        elif (w, h) == (64, 64):
            size, new = png_length(data, at), (HERE / 'png' / 'icon-64-palette.png').read_bytes()
            assert len(new) <= size, (size, len(new))
            data[at:at + size] = new.ljust(size, b'\0')
            count += 1
    assert count == 9, count

    # Texts
    free = once(b'https://download.onlyoffice.com/install/desktop/editors/windows/onlyoffice/appcastdev.json\0')
    end = data.index(b'\0', once(b'https://download.onlyoffice.com/install/desktop/editors/windows/onlyoffice/appcast.json\0'))
    data[free:end] = bytes(end - free)
    name_at, site_at = free, free + len(NAME) + 1
    data[name_at:name_at + len(NAME)] = NAME
    data[site_at:site_at + len(SITE)] = SITE
    assert site_at + len(SITE) < end

    code = range(*text_section(data))
    def redirect(old, new_at, new_length, expected):
        """Every "lea reg, [old text]" takes the new text, and the length that follows it changes too"""
        targets = [m.start() + 1 for m in re.finditer(b'\0' + re.escape(old) + b'\0', data)]
        done = 0
        for i in re.finditer(rb'\x48\x8d[\x35\x3d]', data[code.start:code.stop]):
            at = code.start + i.start()
            if at + 7 + struct.unpack_from('<i', data, at + 3)[0] in targets:
                struct.pack_into('<i', data, at + 3, new_at - at - 7)
                length = b'\xba' + struct.pack('<I', len(old))
                k = data.find(length, at + 7, at + 20)
                if k >= 0:
                    struct.pack_into('<I', data, k + 1, new_length)
                done += 1
        assert done == expected, (old, done)
    redirect(b'ONLYOFFICE', name_at, len(NAME), 7)
    redirect(b'ONLYOFFICE Desktop Editors', name_at, len(NAME), 1)
    redirect(b'http://www.onlyoffice.com', site_at, len(SITE), 1)

    form = once(b'ONLYOFFICE Form Document\0 (*')
    data[form:form + 10] = b'Electronic'
    Path(path).write_bytes(data)


def logo_color(png):
    """Brightness of the old logo, so that the new one suits the same background"""
    parts = {}
    for kind, body in chunks(png):
        parts.setdefault(kind, body)
    if parts[b'IHDR'][9] == 3:
        alpha = parts.get(b'tRNS', b'')
        solid = [i for i in range(len(parts[b'PLTE']) // 3) if i >= len(alpha) or alpha[i] > 200]
        return parts[b'PLTE'][solid[0] * 3]
    w, h, raw = *struct.unpack('>II', parts[b'IHDR'][:8]), b''.join(b for k, b in chunks(png) if k == b'IDAT')
    raw, prev, solid, step = zlib.decompress(raw), bytes(w * 2), [], w * 2 + 1
    for y in range(h):
        f, row = raw[y * step], bytearray(raw[y * step + 1:(y + 1) * step])
        for i in range(len(row)):
            a, b, c = row[i - 2] if i > 1 else 0, prev[i], prev[i - 2] if i > 1 else 0
            p = a + b - c
            add = [0, a, b, (a + b) // 2, min((abs(p - a), 0, a), (abs(p - b), 1, b), (abs(p - c), 2, c))[2]][f]
            row[i] = (row[i] + add) & 255
        prev = bytes(row)
        solid += [row[i] for i in range(0, len(row), 2) if row[i + 1] == 255]
    return max(set(solid), key=solid.count)


def text_section(data):
    table, = struct.unpack_from('<Q', data, 0x28)
    size, number, names = struct.unpack_from('<HHH', data, 0x3a)
    sections = [struct.unpack_from('<IIQQQQ', data, table + size * i) for i in range(number)]
    for name, _, _, address, offset, length in sections:
        at = sections[names][4] + name
        if data[at:data.index(b'\0', at)] == b'.text':
            assert address - offset == BASE
            return offset, offset + length
    raise SystemExit('No program code found')


if __name__ == '__main__':
    main(sys.argv[1])
