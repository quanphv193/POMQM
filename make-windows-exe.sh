#!/bin/zsh
# Builds the Windows setup program (default ~/Desktop/OMQM-Lite-Setup.exe) with the mingw-w64 cross compiler.
# Needs: brew install mingw-w64
set -euo pipefail
SRC="${0:A:h}"; OUT="${1:-$HOME/Desktop/OMQM-Lite-Setup.exe}"
CC="$(command -v x86_64-w64-mingw32-gcc)" || { echo "Cần mingw-w64: brew install mingw-w64"; exit 1; }
[[ -f "$SRC/HUONG-DAN-OMQM-Lite.docx" ]] || { echo "Thiếu HUONG-DAN-OMQM-Lite.docx"; exit 1; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
cp "$SRC/windows/manifest.xml" "$W/manifest.xml"; cp "$SRC/HUONG-DAN-OMQM-Lite.docx" "$W/guide.docx"; cp "$SRC/windows/installer.c" "$W/"
(cd "$W" && xxd -i manifest.xml > payload.h && xxd -i guide.docx >> payload.h)
rm -f "$OUT"
"$CC" -Os -s -municode -mwindows -finput-charset=UTF-8 -fexec-charset=UTF-8 -I"$W" "$W/installer.c" -o "$OUT" -lshell32 -ladvapi32 -lole32
echo "Đã tạo: $OUT"; ls -lh "$OUT" | awk '{print "  "$5"  "$9}'; file "$OUT"
