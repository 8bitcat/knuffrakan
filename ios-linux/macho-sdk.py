#!/usr/bin/env python3
# Visar och rättar SDK-versionen i LC_BUILD_VERSION (lld skriver minos som sdk, t.ex. 15.0, och App Store
# Connect avvisar då bygget med ITMS-90725 «built with the iOS 15.0 SDK»).
#   python3 macho-sdk.py <binär> [ny-sdk t.ex. 27.1]
import struct, sys

LC_BUILD_VERSION = 0x32
def ver(v): return f"{v >> 16}.{(v >> 8) & 0xff}.{v & 0xff}"
def enc(s):
    p = [int(x) for x in s.split('.')] + [0, 0]
    return (p[0] << 16) | (p[1] << 8) | p[2]

path = sys.argv[1]
ny = sys.argv[2] if len(sys.argv) > 2 else None
b = bytearray(open(path, 'rb').read())
magic = struct.unpack_from('<I', b, 0)[0]
if magic != 0xfeedfacf: sys.exit(f'inte en tunn 64-bitars Mach-O ({magic:#x})')
ncmds = struct.unpack_from('<I', b, 16)[0]
off = 32
for _ in range(ncmds):
    cmd, size = struct.unpack_from('<II', b, off)
    if cmd == LC_BUILD_VERSION:
        platform, minos, sdk = struct.unpack_from('<III', b, off + 8)
        print(f'{path}: platform {platform} minos {ver(minos)} sdk {ver(sdk)}')
        if ny:
            struct.pack_into('<I', b, off + 16, enc(ny))
            print(f'  -> sdk {ny}')
    off += size
if ny: open(path, 'wb').write(b)
