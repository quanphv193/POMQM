// OM/QM Lite - Windows setup (per-user, no admin). Cross-compiled with mingw-w64 by make-windows-exe.sh.
// Writes the add-in manifest to %LOCALAPPDATA%\OMQM-Lite and registers it for Excel via the
// HKCU\Software\Microsoft\Office\16.0\WEF\Developer key. "Uninstall.exe" is a copy of this program (/uninstall).
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#include <windows.h>
#include <tlhelp32.h>
#include <shellapi.h>
#include <shlobj.h>
#include <wchar.h>
#include "payload.h"

#define ID   L"3f6b8a12-5c4d-4e7a-b9f0-1d2c3e4a5b6c"
#define DEV  L"Software\\Microsoft\\Office\\16.0\\WEF\\Developer"
#define UNK  L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OMQM-Lite"
#define TITLE L"OM/QM Lite"

static int excel_running(void) {
	PROCESSENTRY32W pe; pe.dwSize = sizeof pe; int found = 0;
	HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
	if (s == INVALID_HANDLE_VALUE) return 0;
	if (Process32FirstW(s, &pe)) do { if (!_wcsicmp(pe.szExeFile, L"EXCEL.EXE")) found = 1; } while (!found && Process32NextW(s, &pe));
	CloseHandle(s); return found;
}
static int write_file(const wchar_t *path, const unsigned char *d, unsigned n) {
	HANDLE h = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
	if (h == INVALID_HANDLE_VALUE) return 0;
	DWORD w = 0; BOOL ok = WriteFile(h, d, n, &w, NULL); CloseHandle(h); return ok && w == n;
}
static void wipe_dir(const wchar_t *dir) { // recursive delete of a directory (double-NUL terminated path)
	wchar_t p[MAX_PATH + 2]; wcsncpy(p, dir, MAX_PATH); p[MAX_PATH] = 0; p[wcslen(p) + 1] = 0;
	SHFILEOPSTRUCTW op = {0}; op.wFunc = FO_DELETE; op.pFrom = p; op.fFlags = FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI;
	SHFileOperationW(&op);
}
static void paths(wchar_t *inst, wchar_t *wef) {
	wchar_t la[MAX_PATH]; SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, la);
	swprintf(inst, MAX_PATH, L"%ls\\OMQM-Lite", la);
	swprintf(wef, MAX_PATH, L"%ls\\Microsoft\\Office\\16.0\\Wef", la);
}

static int do_install(void) {
	wchar_t inst[MAX_PATH], wef[MAX_PATH], p[MAX_PATH], self[MAX_PATH];
	paths(inst, wef);
	if (MessageBoxW(NULL, L"Cài đặt OM/QM Lite cho Excel?\n\nAdd-in thay thế POM-QM / Excel OM-QM: hơn 100 mô hình dự báo, quy hoạch tuyến tính, tồn kho, hàng đợi, PERT/CPM, tài chính, chất lượng...\n\nHãy lưu công việc và THOÁT HẲN Excel trước khi tiếp tục. Không cần quyền Administrator.", TITLE, MB_OKCANCEL | MB_ICONQUESTION) != IDOK) return 0;
	while (excel_running())
		if (MessageBoxW(NULL, L"Excel đang mở. Hãy lưu công việc và thoát hẳn Excel (đóng hết các cửa sổ), rồi bấm Thử lại.", TITLE, MB_RETRYCANCEL | MB_ICONEXCLAMATION) != IDRETRY) return 0;
	CreateDirectoryW(inst, NULL);
	swprintf(p, MAX_PATH, L"%ls\\manifest.xml", inst);
	if (!write_file(p, manifest_xml, manifest_xml_len)) { MessageBoxW(NULL, L"Lỗi: không ghi được file vào thư mục cài đặt.", TITLE, MB_ICONERROR); return 1; }
	swprintf(p, MAX_PATH, L"%ls\\HUONG-DAN-OMQM-Lite.docx", inst);
	write_file(p, guide_docx, guide_docx_len);
	GetModuleFileNameW(NULL, self, MAX_PATH);
	swprintf(p, MAX_PATH, L"%ls\\Uninstall.exe", inst);
	CopyFileW(self, p, FALSE);
	wchar_t man[MAX_PATH]; swprintf(man, MAX_PATH, L"%ls\\manifest.xml", inst);
	HKEY k;
	if (RegCreateKeyExW(HKEY_CURRENT_USER, DEV, 0, NULL, 0, KEY_SET_VALUE, NULL, &k, NULL) != ERROR_SUCCESS ||
	    RegSetValueExW(k, ID, 0, REG_SZ, (const BYTE *)man, (DWORD)((wcslen(man) + 1) * sizeof(wchar_t))) != ERROR_SUCCESS) {
		MessageBoxW(NULL, L"Lỗi: không ghi được registry (HKCU).", TITLE, MB_ICONERROR); return 1;
	}
	RegCloseKey(k);
	if (RegCreateKeyExW(HKEY_CURRENT_USER, UNK, 0, NULL, 0, KEY_SET_VALUE, NULL, &k, NULL) == ERROR_SUCCESS) {
		wchar_t un[MAX_PATH + 16]; swprintf(un, MAX_PATH + 16, L"\"%ls\\Uninstall.exe\" /uninstall", inst);
		const wchar_t *name = L"OM/QM Lite (add-in Excel)", *ver = L"0.3.0";
		RegSetValueExW(k, L"DisplayName", 0, REG_SZ, (const BYTE *)name, (DWORD)((wcslen(name) + 1) * 2));
		RegSetValueExW(k, L"DisplayVersion", 0, REG_SZ, (const BYTE *)ver, (DWORD)((wcslen(ver) + 1) * 2));
		RegSetValueExW(k, L"UninstallString", 0, REG_SZ, (const BYTE *)un, (DWORD)((wcslen(un) + 1) * 2));
		RegCloseKey(k);
	}
	wipe_dir(wef); // Office rebuilds its add-in cache
	if (MessageBoxW(NULL, L"ĐÃ CÀI XONG OM/QM Lite.\n\nMở Excel, vào Insert (Chèn) > My Add-ins > mục \"Developer Add-ins\" > OM/QM Lite. Sau đó nút OM/QM Lite hiện trên tab Home. Cần có internet khi dùng.\n\nMở file hướng dẫn (Word) ngay bây giờ?", TITLE, MB_YESNO | MB_ICONINFORMATION) == IDYES) {
		swprintf(p, MAX_PATH, L"%ls\\HUONG-DAN-OMQM-Lite.docx", inst);
		ShellExecuteW(NULL, L"open", p, NULL, NULL, SW_SHOWNORMAL);
	}
	return 0;
}

static int do_uninstall(void) {
	wchar_t inst[MAX_PATH], wef[MAX_PATH], cmd[2 * MAX_PATH + 64];
	paths(inst, wef);
	if (MessageBoxW(NULL, L"Gỡ OM/QM Lite khỏi Excel?", TITLE, MB_OKCANCEL | MB_ICONQUESTION) != IDOK) return 0;
	HKEY k;
	if (RegOpenKeyExW(HKEY_CURRENT_USER, DEV, 0, KEY_SET_VALUE, &k) == ERROR_SUCCESS) { RegDeleteValueW(k, ID); RegCloseKey(k); }
	RegDeleteKeyW(HKEY_CURRENT_USER, UNK);
	wipe_dir(wef);
	// this exe lives in the folder being removed: finish the job from a detached cmd after we exit
	swprintf(cmd, 2 * MAX_PATH + 64, L"cmd /c ping -n 3 127.0.0.1 >nul & rmdir /s /q \"%ls\"", inst);
	STARTUPINFOW si = {0}; si.cb = sizeof si; si.dwFlags = STARTF_USESHOWWINDOW; si.wShowWindow = SW_HIDE;
	PROCESS_INFORMATION pi; if (CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi)) { CloseHandle(pi.hThread); CloseHandle(pi.hProcess); }
	MessageBoxW(NULL, L"Đã gỡ OM/QM Lite. Thoát và mở lại Excel để nút biến mất.", TITLE, MB_ICONINFORMATION);
	return 0;
}

int WINAPI wWinMain(HINSTANCE h, HINSTANCE p, PWSTR cl, int sh) {
	(void)h; (void)p; (void)sh;
	return wcsstr(cl, L"/uninstall") ? do_uninstall() : do_install();
}
