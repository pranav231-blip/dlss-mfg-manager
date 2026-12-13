local fs = require("fs")
local logger = require("logger")
local utils = require("utils")

local ffi_ok, ffi = pcall(require, "ffi")
local win32_ready = false
local shell32 = nil
local user32 = nil

if ffi_ok and ffi then
    local cdef_ok, cdef_err = pcall(ffi.cdef, [[
        typedef uint32_t DWORD;
        typedef int32_t LONG;
        typedef int BOOL;
        typedef void* HANDLE;
        typedef void* HWND;
        typedef const char* LPCSTR;
        typedef const uint16_t* LPCWSTR;
        typedef uint16_t* LPWSTR;

        typedef struct {
            DWORD nLength;
            void* lpSecurityDescriptor;
            BOOL bInheritHandle;
        } DMM_SECURITY_ATTRIBUTES;

        typedef struct {
            DWORD cb;
            LPWSTR lpReserved;
            LPWSTR lpDesktop;
            LPWSTR lpTitle;
            DWORD dwX;
            DWORD dwY;
            DWORD dwXSize;
            DWORD dwYSize;
            DWORD dwXCountChars;
            DWORD dwYCountChars;
            DWORD dwFillAttribute;
            DWORD dwFlags;
            uint16_t wShowWindow;
            uint16_t cbReserved2;
            void* lpReserved2;
            HANDLE hStdInput;
            HANDLE hStdOutput;
            HANDLE hStdError;
        } DMM_STARTUPINFOW;

        typedef struct {
            HANDLE hProcess;
            HANDLE hThread;
            DWORD dwProcessId;
            DWORD dwThreadId;
        } DMM_PROCESS_INFORMATION;

        BOOL CloseHandle(HANDLE hObject);
        int MultiByteToWideChar(unsigned int CodePage, DWORD dwFlags, LPCSTR lpMultiByteStr, int cbMultiByte, LPWSTR lpWideCharStr, int cchWideChar);
        int WideCharToMultiByte(unsigned int CodePage, DWORD dwFlags, LPCWSTR lpWideCharStr, int cchWideChar, char* lpMultiByteStr, int cbMultiByte, LPCSTR lpDefaultChar, BOOL* lpUsedDefaultChar);
        HANDLE CreateFileW(LPCWSTR lpFileName, DWORD dwDesiredAccess, DWORD dwShareMode, DMM_SECURITY_ATTRIBUTES* lpSecurityAttributes, DWORD dwCreationDisposition, DWORD dwFlagsAndAttributes, HANDLE hTemplateFile);
        BOOL CreateProcessW(LPCWSTR lpApplicationName, LPWSTR lpCommandLine, void* lpProcessAttributes, void* lpThreadAttributes, BOOL bInheritHandles, DWORD dwCreationFlags, void* lpEnvironment, LPCWSTR lpCurrentDirectory, DMM_STARTUPINFOW* lpStartupInfo, DMM_PROCESS_INFORMATION* lpProcessInformation);
        DWORD WaitForSingleObject(HANDLE hHandle, DWORD dwMilliseconds);
        BOOL GetExitCodeProcess(HANDLE hProcess, DWORD* lpExitCode);
        BOOL TerminateProcess(HANDLE hProcess, unsigned int uExitCode);
        DWORD GetCurrentThreadId(void);
    ]])

    local shell_ok, shell_mod = pcall(ffi.load, "shell32")
    local shell_cdef_ok = pcall(ffi.cdef, [[
        void* ShellExecuteW(void* hwnd, const uint16_t* lpOperation, const uint16_t* lpFile, const uint16_t* lpParameters, const uint16_t* lpDirectory, int nShowCmd);
    ]])

    local user_ok, user_mod = pcall(ffi.load, "user32")
    local user_cdef_ok = pcall(ffi.cdef, [[
        HWND GetForegroundWindow(void);
        DWORD GetWindowThreadProcessId(HWND hWnd, DWORD* lpdwProcessId);
        BOOL AttachThreadInput(DWORD idAttach, DWORD idAttachTo, BOOL fAttach);
        BOOL BringWindowToTop(HWND hWnd);
        BOOL SetForegroundWindow(HWND hWnd);
        BOOL ShowWindow(HWND hWnd, int nCmdShow);
        BOOL IsIconic(HWND hWnd);
        BOOL IsWindowVisible(HWND hWnd);
        BOOL AllowSetForegroundWindow(DWORD dwProcessId);
        HWND FindWindowExW(HWND hWndParent, HWND hWndChildAfter, LPCWSTR lpszClass, LPCWSTR lpszWindow);
        int GetWindowTextW(HWND hWnd, LPWSTR lpString, int nMaxCount);
    ]])

    if cdef_ok and shell_ok and shell_cdef_ok then
        shell32 = shell_mod
        if user_ok and user_cdef_ok then
            user32 = user_mod
        end
        win32_ready = true
    else
        logger:warn("[DLSS & MFG Manager] Win32 FFI init incomplete: " .. tostring(cdef_err))
    end
end

local M = {}
M.ready = win32_ready

local function quote_arg(s)
    return '"' .. tostring(s or ""):gsub('"', '\\"') .. '"'
end

local function to_wide(str)
    if type(str) ~= "string" or str == "" or not win32_ready then
        return nil
    end
    local len = ffi.C.MultiByteToWideChar(65001, 0, str, -1, nil, 0)
    if len <= 0 then
        return nil
    end
    local buf = ffi.new("uint16_t[?]", len)
    ffi.C.MultiByteToWideChar(65001, 0, str, -1, buf, len)
    return buf
end

local function from_wide(buf, wlen)
    if not buf or wlen <= 0 or not win32_ready then
        return ""
    end
    local blen = ffi.C.WideCharToMultiByte(65001, 0, buf, wlen, nil, 0, nil, nil)
    if blen <= 0 then
        return ""
    end
    local out = ffi.new("char[?]", blen)
    ffi.C.WideCharToMultiByte(65001, 0, buf, wlen, out, blen, nil, nil)
    return ffi.string(out, blen)
end

function M.shell_open(target, args_str, work_dir, show_cmd)
    if not win32_ready or not shell32 then
        return false, "Win32 ShellExecuteW unavailable"
    end
    local op_w = to_wide("open")
    local file_w = to_wide(target)
    local args_w = (type(args_str) == "string" and args_str ~= "") and to_wide(args_str) or nil
    local dir_w = (type(work_dir) == "string" and work_dir ~= "") and to_wide(work_dir) or nil
    local n_show = tonumber(show_cmd) or 1

    local res = shell32.ShellExecuteW(nil, op_w, file_w, args_w, dir_w, n_show)
    local code = tonumber(ffi.cast("intptr_t", res))
    if not code or code <= 32 then
        return false, "Failed to launch (ShellExecute code " .. tostring(code) .. ")"
    end
    return true, nil
end

local function list_explorer_windows()
    local hwnds = {}
    if not win32_ready or not user32 then
        return hwnds
    end
    local cls_w = to_wide("CabinetWClass")
    local cur = nil
    for _ = 1, 64 do
        cur = user32.FindWindowExW(nil, cur, cls_w, nil)
        if cur == nil then
            break
        end
        if user32.IsWindowVisible(cur) ~= 0 then
            hwnds[#hwnds + 1] = cur
        end
    end
    return hwnds
end

local function bring_window_to_foreground(hwnd)
    if not win32_ready or not user32 or hwnd == nil then
        return
    end
    local fg = user32.GetForegroundWindow()
    local fg_tid = (fg ~= nil) and user32.GetWindowThreadProcessId(fg, nil) or 0
    local my_tid = ffi.C.GetCurrentThreadId()
    local target_tid = user32.GetWindowThreadProcessId(hwnd, nil)

    if fg_tid ~= 0 and fg_tid ~= my_tid then
        user32.AttachThreadInput(my_tid, fg_tid, 1)
    end
    if target_tid ~= 0 and target_tid ~= my_tid and target_tid ~= fg_tid then
        user32.AttachThreadInput(my_tid, target_tid, 1)
    end

    user32.AllowSetForegroundWindow(0xFFFFFFFF)
    if user32.IsIconic(hwnd) ~= 0 then
        user32.ShowWindow(hwnd, 9)
    else
        user32.ShowWindow(hwnd, 5)
    end
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)

    if target_tid ~= 0 and target_tid ~= my_tid and target_tid ~= fg_tid then
        user32.AttachThreadInput(my_tid, target_tid, 0)
    end
    if fg_tid ~= 0 and fg_tid ~= my_tid then
        user32.AttachThreadInput(my_tid, fg_tid, 0)
    end
end

function M.open_folder(win_path)
    if type(win_path) ~= "string" or win_path == "" then
        return false, "Invalid folder path"
    end

    local before_set = {}
    if user32 then
        user32.AllowSetForegroundWindow(0xFFFFFFFF)
        for _, h in ipairs(list_explorer_windows()) do
            before_set[tostring(h)] = true
        end
    end

    local ok, err = M.shell_open(win_path, nil, nil, 1)
    if not ok then
        return false, err
    end

    if user32 then
        local leaf = (win_path:gsub("\\+$", ""):match("([^\\]+)$") or win_path):lower()
        local title_buf = ffi.new("uint16_t[260]")
        local target_hwnd = nil

        for _ = 1, 14 do
            utils.sleep(25)
            local after = list_explorer_windows()
            for _, h in ipairs(after) do
                if not before_set[tostring(h)] then
                    target_hwnd = h
                    break
                end
            end
            if target_hwnd then break end
            for _, h in ipairs(after) do
                local tlen = user32.GetWindowTextW(h, title_buf, 260)
                if tlen > 0 then
                    local tstr = from_wide(title_buf, tlen):lower()
                    if leaf ~= "" and tstr:find(leaf, 1, true) then
                        target_hwnd = h
                        break
                    end
                end
            end
            if target_hwnd then break end
        end

        if target_hwnd then
            bring_window_to_foreground(target_hwnd)
        end
    end

    return true, nil
end

function M.run_hidden_capture(exe_path, cmdline, tmp_dir, timeout_ms)
    if not win32_ready then
        local out, status = utils.exec(cmdline)
        local code = tonumber(status) or 0
        return code, tostring(out or ""), ""
    end

    fs.create_directories(tmp_dir)
    local uid = utils.uuid()
    local out_path = fs.join(tmp_dir, "dmm_out_" .. uid .. ".tmp")
    local err_path = fs.join(tmp_dir, "dmm_err_" .. uid .. ".tmp")

    local sa = ffi.new("DMM_SECURITY_ATTRIBUTES")
    sa.nLength = ffi.sizeof("DMM_SECURITY_ATTRIBUTES")
    sa.lpSecurityDescriptor = nil
    sa.bInheritHandle = 1

    local GENERIC_WRITE = 0x40000000
    local FILE_SHARE_READ_WRITE = 3
    local CREATE_ALWAYS = 2
    local FILE_ATTRIBUTE_NORMAL = 0x80
    local INVALID_HANDLE = ffi.cast("HANDLE", ffi.cast("intptr_t", -1))

    local hOut = ffi.C.CreateFileW(to_wide(out_path), GENERIC_WRITE, FILE_SHARE_READ_WRITE, sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nil)
    local hErr = ffi.C.CreateFileW(to_wide(err_path), GENERIC_WRITE, FILE_SHARE_READ_WRITE, sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nil)

    if hOut == INVALID_HANDLE or hErr == INVALID_HANDLE then
        if hOut ~= INVALID_HANDLE and hOut ~= nil then ffi.C.CloseHandle(hOut) end
        if hErr ~= INVALID_HANDLE and hErr ~= nil then ffi.C.CloseHandle(hErr) end
        pcall(fs.remove, out_path)
        pcall(fs.remove, err_path)
        return -1, "", "Failed to create output capture handles"
    end

    local si = ffi.new("DMM_STARTUPINFOW")
    si.cb = ffi.sizeof("DMM_STARTUPINFOW")
    si.dwFlags = 0x00000101 -- STARTF_USESTDHANDLES | STARTF_USESHOWWINDOW
    si.wShowWindow = 0        -- SW_HIDE
    si.hStdInput = nil
    si.hStdOutput = hOut
    si.hStdError = hErr

    local pi = ffi.new("DMM_PROCESS_INFORMATION")
    local app_w = (exe_path and exe_path ~= "") and to_wide(exe_path) or nil
    local cmd_w = to_wide(cmdline)
    local CREATE_NO_WINDOW = 0x08000000

    local created = ffi.C.CreateProcessW(app_w, cmd_w, nil, nil, 1, CREATE_NO_WINDOW, nil, nil, si, pi)

    ffi.C.CloseHandle(hOut)
    ffi.C.CloseHandle(hErr)

    if created == 0 then
        pcall(fs.remove, out_path)
        pcall(fs.remove, err_path)
        return -1, "", "CreateProcessW failed for " .. tostring(exe_path)
    end

    local wait_ms = timeout_ms or 60000
    local wait_res = ffi.C.WaitForSingleObject(pi.hProcess, wait_ms)
    local exit_code = -1
    if wait_res == 0x00000102 then
        ffi.C.TerminateProcess(pi.hProcess, 1)
    else
        local code_buf = ffi.new("DWORD[1]")
        if ffi.C.GetExitCodeProcess(pi.hProcess, code_buf) ~= 0 then
            exit_code = tonumber(code_buf[0]) or -1
        end
    end

    if pi.hProcess ~= nil then ffi.C.CloseHandle(pi.hProcess) end
    if pi.hThread ~= nil then ffi.C.CloseHandle(pi.hThread) end

    local stdout_str = utils.read_file(out_path) or ""
    local stderr_str = utils.read_file(err_path) or ""
    pcall(fs.remove, out_path)
    pcall(fs.remove, err_path)

    return exit_code, stdout_str, stderr_str
end

function M.pick_file_dialog(plugin_dir, title, initial_dir, filter_mode)
    local script_path = fs.join(plugin_dir, "backend", "pick_file.ps1")
    if not fs.exists(script_path) then
        return false, "", "Picker script not found: " .. script_path
    end

    local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
    local ps_exe = fs.join(sys_root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    local app_exe = fs.exists(ps_exe) and ps_exe or ""
    local ps_cmd = app_exe ~= "" and ('"' .. app_exe .. '"') or "powershell.exe"

    local clean_title = utils.trim(tostring(title or "Select File")):gsub('"', "'")
    if clean_title == "" then
        clean_title = "Select File"
    end

    local clean_init = utils.trim(tostring(initial_dir or "")):gsub("/", "\\"):gsub('"', "")
    if clean_init:match("^%a:\\?$") then
        clean_init = clean_init:sub(1, 2) .. "\\."
    else
        clean_init = clean_init:gsub("\\+$", "")
    end

    local mode = (filter_mode == "all") and "all" or "exe"
    local args = string.format(
        '%s -NoProfile -NonInteractive -WindowStyle Hidden -Sta -ExecutionPolicy Bypass -File %s -Title %s -FilterMode "%s"',
        ps_cmd,
        '"' .. script_path .. '"',
        '"' .. clean_title .. '"',
        mode
    )
    if clean_init ~= "" then
        args = args .. string.format(' -InitialDir %s', '"' .. clean_init .. '"')
    end

    local tmp_dir = fs.join(plugin_dir, "data", "tmp")
    local code, out_str, err_str = M.run_hidden_capture(app_exe, args, tmp_dir, 180000)
    local selected = utils.trim(tostring(out_str or ""))
    if selected ~= "" then
        return true, selected, nil
    end
    if code ~= 0 and err_str ~= "" then
        return false, "", utils.trim(err_str)
    end
    return true, "", nil
end

function M.open_url_in_chrome(url, tmp_dir)
    local clean_url = utils.trim(tostring(url or ""))
    if not clean_url:match("^https?://") then
        return false, "Only http:// and https:// URLs are supported"
    end
    if clean_url:find('"', 1, true) or clean_url:find("[\r\n]", 1, false) then
        return false, "Invalid characters in URL"
    end

    local prog_files = utils.getenv("ProgramFiles") or "C:\\Program Files"
    local prog_files_x86 = utils.getenv("ProgramFiles(x86)") or "C:\\Program Files (x86)"
    local local_app = utils.getenv("LOCALAPPDATA") or ""

    local chrome_candidates = {
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        fs.join(prog_files, "Google", "Chrome", "Application", "chrome.exe"),
        fs.join(prog_files_x86, "Google", "Chrome", "Application", "chrome.exe"),
    }
    if local_app ~= "" then
        chrome_candidates[#chrome_candidates + 1] = fs.join(local_app, "Google", "Chrome", "Application", "chrome.exe")
    end

    for _, chrome_exe in ipairs(chrome_candidates) do
        if chrome_exe ~= "" and fs.exists(chrome_exe) then
            local ok, err = M.shell_open(chrome_exe, quote_arg(clean_url), nil, 1)
            if ok then
                return true, nil
            end
            logger:warn("[DLSS & MFG Manager] ShellExecuteW chrome.exe failed: " .. tostring(err))
        end
    end

    local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
    local cmd_exe = fs.join(sys_root, "System32", "cmd.exe")
    local app_exe = fs.exists(cmd_exe) and cmd_exe or ""
    local cmd_bin = app_exe ~= "" and quote_arg(app_exe) or "cmd.exe"
    local start_cmd = string.format('%s /c start "" chrome %s', cmd_bin, quote_arg(clean_url))
    local code = M.run_hidden_capture(app_exe, start_cmd, tmp_dir, 6000)
    if code == 0 then
        return true, nil
    end

    -- Fallback to system default browser only if Google Chrome is unavailable
    return M.shell_open(clean_url, nil, nil, 1)
end

function M.compute_file_sha256(file_path, tmp_dir)
    if type(file_path) ~= "string" or file_path == "" or not fs.exists(file_path) then
        return nil
    end
    local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
    local cert_exe = fs.join(sys_root, "System32", "certutil.exe")
    local app_exe = fs.exists(cert_exe) and cert_exe or ""
    local cmd_bin = app_exe ~= "" and quote_arg(app_exe) or "certutil.exe"
    local cmd = string.format('%s -hashfile %s SHA256', cmd_bin, quote_arg(file_path))
    local code, out_str = M.run_hidden_capture(app_exe, cmd, tmp_dir, 15000)
    if code ~= 0 or type(out_str) ~= "string" or out_str == "" then
        return nil
    end
    for line in out_str:gmatch("[^\r\n]+") do
        local compact = line:gsub("%s+", ""):lower()
        if #compact == 64 and compact:match("^[0-9a-f]+$") then
            return compact
        end
    end
    return nil
end

return M
