#!/bin/zsh
# Builds the Mac installer disk image (default ~/Desktop/OMQM-Lite-Mac.dmg). Bundles this Mac's Node.js (same chip type only).
set -euo pipefail
SRC="${0:A:h}"; OUT="${1:-$HOME/Desktop/OMQM-Lite-Mac.dmg}"   # 2nd arg: path to a Node binary (e.g. an x64 one for Intel Macs)
NODE="${2:-$(command -v node)}"; [[ -x "$NODE" ]] || { echo "Cần Node.js để đóng gói."; exit 1; }
[[ -f "$SRC/HUONG-DAN-OMQM-Lite.docx" ]] || { echo "Thiếu HUONG-DAN-OMQM-Lite.docx"; exit 1; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
STAGE="$W/OM-QM Lite"; mkdir -p "$STAGE"

mkapp() { # mkapp "<App name>" <bundle id> <script body file>
	local APPD="$STAGE/$1.app"
	mkdir -p "$APPD/Contents/MacOS" "$APPD/Contents/Resources"
	cp "$3" "$APPD/Contents/MacOS/run"; chmod 755 "$APPD/Contents/MacOS/run"
	cat > "$APPD/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$1</string><key>CFBundleDisplayName</key><string>$1</string>
<key>CFBundleIdentifier</key><string>$2</string><key>CFBundleExecutable</key><string>run</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>0.3.0</string>
<key>LSMinimumSystemVersion</key><string>12.0</string><key>LSUIElement</key><true/>
</dict></plist>
PL
}

cat > "$W/install-run" <<'RUN'
#!/bin/zsh
D="$(cd "$(dirname "$0")/../Resources/payload" && pwd)"
while pgrep -x "Microsoft Excel" >/dev/null 2>&1; do
	r=$(osascript -e 'button returned of (display dialog "Excel đang mở. Hãy lưu công việc và thoát hẳn Excel (Cmd+Q), rồi bấm Tiếp tục." with title "OM/QM Lite" buttons {"Huỷ","Tiếp tục"} default button 2 with icon caution)' 2>/dev/null) || exit 0
	[[ "$r" == "Huỷ" ]] && exit 0
done
exec "$D/install.sh" --gui
RUN
cat > "$W/uninstall-run" <<'RUN'
#!/bin/zsh
D="$(cd "$(dirname "$0")/../Resources/payload" && pwd)"
exec "$D/uninstall.sh" --gui
RUN
mkapp "Cài đặt OM-QM Lite" com.omqmlite.installer "$W/install-run"
mkapp "Gỡ cài đặt OM-QM Lite" com.omqmlite.uninstaller "$W/uninstall-run"
I="$STAGE/Cài đặt OM-QM Lite.app/Contents/Resources/payload"; mkdir -p "$I/runtime"
rsync -a "$SRC/taskpane.html" "$SRC/taskpane.css" "$SRC/server.mjs" "$SRC/manifest.xml" "$SRC/assets" "$SRC/lib" "$SRC/src" "$SRC/install.sh" "$SRC/uninstall.sh" "$I/"
cp "$NODE" "$I/runtime/node"; chmod 755 "$I/runtime/node"
U="$STAGE/Gỡ cài đặt OM-QM Lite.app/Contents/Resources/payload"; mkdir -p "$U"; cp "$SRC/uninstall.sh" "$U/"
cp "$SRC/HUONG-DAN-OMQM-Lite.docx" "$STAGE/"
cat > "$STAGE/DOC-TRUOC-NHE.txt" <<'TXT'
OM/QM Lite – add-in Excel cho Mac (thay cho POM-QM / Excel OM-QM)

CÀI ĐẶT (khoảng 2 phút)
1. Lưu công việc và thoát hẳn Excel (Cmd+Q).
2. Bấm đúp "Cài đặt OM-QM Lite".
   - Nếu macOS báo "không thể xác minh nhà phát triển": bấm chuột phải vào app -> Open (Mở) -> Open.
   - macOS hỏi mật khẩu máy một lần (để tin cậy chứng chỉ cục bộ) -> nhập mật khẩu.
3. Mở Excel: Home -> Add-ins -> Developer Add-ins -> OM/QM Lite. Nút OM/QM Lite hiện trên tab Home.

Hướng dẫn đầy đủ: HUONG-DAN-OMQM-Lite.docx (mở bằng Word).
Gỡ cài đặt: bấm đúp "Gỡ cài đặt OM-QM Lite".
Yêu cầu: macOS 12+, Excel cho Mac, internet khi dùng. Gói này dành cho đúng loại chip ghi trong tên file (AppleSilicon hoặc Intel).
TXT
for a in "$STAGE"/*.app; do codesign --force -s - "$a" >/dev/null 2>&1 || true; done
rm -f "$OUT"
hdiutil create -quiet -volname "OM-QM Lite" -srcfolder "$STAGE" -fs HFS+ -format UDZO -ov "$OUT"
echo "Đã tạo: $OUT"; ls -lh "$OUT" | awk '{print "  "$5"  "$9}'
