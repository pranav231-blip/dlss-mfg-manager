local fs = require("fs")
local json = require("json")
local logger = require("logger")
local millennium = require("millennium")
local utils = require("utils")
local win32 = require("win32")
local upscaler = require("upscaler")

local resolved_paths_cache = {}

local function get_plugin_dir()
    local backend_path = utils.get_backend_path and utils.get_backend_path() or nil
    if type(backend_path) == "string" and backend_path ~= "" then
        local trimmed = backend_path:gsub("[/\\]+$", "")
        if trimmed:lower():match("%.lua$") then
            trimmed = fs.parent_path(trimmed)
        end
        if fs.filename(trimmed):lower() == "backend" then
            return fs.parent_path(trimmed)
        end
        return trimmed
    end
    local install_dir = millennium.get_install_path and millennium.get_install_path() or ""
    return fs.join(install_dir, "plugins", "dlss-mfg-manager")
end

local function get_steam_dir()
    local ok, sp = pcall(millennium.steam_path)
    if ok and type(sp) == "string" and sp ~= "" then
        return sp:gsub("[/\\]+$", "")
    end
    return "X:\\Games\\Steam"
end

local function get_data_dir()
    return fs.join(get_plugin_dir(), "data")
end

local function get_config_path()
    return fs.join(get_data_dir(), "config.json")
end

local function decode_args(payload)
    if type(payload) == "table" then
        return payload
    end
    if type(payload) ~= "string" or payload == "" then
        return {}
    end
    local ok, decoded = pcall(json.decode, payload)
    if ok and type(decoded) == "table" then
        return decoded
    end
    return {}
end

local function load_config()
    local path = get_config_path()
    local cfg = { version = 1, games = {} }
    if fs.exists(path) then
        local raw = utils.read_file(path)
        if raw and raw ~= "" then
            local ok, decoded = pcall(json.decode, raw)
            if ok and type(decoded) == "table" then
                cfg = decoded
            else
                logger:error("[DLSS & MFG Manager] Failed to parse data/config.json")
            end
        end
    end
    if type(cfg.games) ~= "table" then
        cfg.games = {}
    end
    upscaler.ensure_upscaler_defaults(cfg)
    return cfg
end

local function save_config(cfg)
    local dir = get_data_dir()
    fs.create_directories(dir)
    upscaler.ensure_upscaler_defaults(cfg)
    local path = get_config_path()
    local tmp = path .. ".tmp"
    local encoded = json.encode(cfg)
    local ok, err = utils.write_file(tmp, encoded)
    if not ok then
        logger:error("[DLSS & MFG Manager] Failed to write config.json.tmp: " .. tostring(err))
        return false, tostring(err)
    end
    if fs.exists(path) then
        fs.remove(path)
    end
    local renamed, rerr = fs.rename(tmp, path)
    if not renamed then
        logger:error("[DLSS & MFG Manager] Failed to rename config.json.tmp: " .. tostring(rerr))
        return false, tostring(rerr)
    end
    return true, nil
end

local function ensure_game_entry(cfg, game_key, title, is_non_steam)
    local entry = cfg.games[game_key]
    if type(entry) ~= "table" then
        entry = {
            title = title or game_key,
            isNonSteam = is_non_steam == true,
        }
        cfg.games[game_key] = entry
    else
        if type(title) == "string" and title ~= "" then
            entry.title = title
        end
        if is_non_steam ~= nil then
            entry.isNonSteam = is_non_steam == true
        end
    end
    upscaler.ensure_game_upscaler_entry(entry)
    return entry
end

local function resolve_steam_game_install_dir(app_id)
    local steam_dir = get_steam_dir()
    local libs = { steam_dir }
    local seen = { [steam_dir:lower()] = true }

    local vdf_path = fs.join(steam_dir, "config", "libraryfolders.vdf")
    if fs.exists(vdf_path) then
        local raw = utils.read_file(vdf_path) or ""
        for p in raw:gmatch('"path"%s*"([^"]+)"') do
            local clean = p:gsub("\\\\", "\\")
            if clean ~= "" and not seen[clean:lower()] then
                seen[clean:lower()] = true
                libs[#libs + 1] = clean
            end
        end
    end

    local manifest_name = "appmanifest_" .. tostring(app_id) .. ".acf"
    for _, lib in ipairs(libs) do
        local acf = fs.join(lib, "steamapps", manifest_name)
        if fs.exists(acf) then
            local raw = utils.read_file(acf) or ""
            local installdir = raw:match('"installdir"%s*"([^"]+)"')
            if installdir and installdir ~= "" then
                local full = fs.join(lib, "steamapps", "common", installdir)
                if fs.is_directory(full) then
                    return full
                end
            end
        end
    end
    return nil
end

local function read_le_u32(s, pos)
    local a, b, c, d = s:byte(pos, pos + 3)
    if not d then return nil end
    return ((d * 256 + c) * 256 + b) * 256 + a
end

local function parse_shortcut_from_vdf(raw, target_appid)
    local needle = "\2appid\0"
    local pos = 1
    while true do
        local idx = raw:find(needle, pos, true)
        if not idx then break end
        local val_pos = idx + #needle
        local id_val = read_le_u32(raw, val_pos)
        if id_val == target_appid then
            local next_idx = raw:find(needle, val_pos + 4, true)
            local slice = raw:sub(math.max(1, idx - 64), (next_idx and (next_idx - 1)) or #raw)
            local start_dir = slice:match("\1StartDir\0([^\0]+)\0")
            local exe_path = slice:match("\1Exe\0([^\0]+)\0")
            return start_dir, exe_path
        end
        pos = val_pos + 4
    end
    return nil, nil
end

local function resolve_shortcut_game_dir(app_id, hint_start_dir, hint_exe)
    local steam_dir = get_steam_dir()
    local userdata = fs.join(steam_dir, "userdata")
    local target_id = tonumber(app_id)

    if target_id and fs.is_directory(userdata) then
        local users = fs.list(userdata) or {}
        for _, u in ipairs(users) do
            if u.is_directory then
                local vdf = fs.join(u.path, "config", "shortcuts.vdf")
                if fs.exists(vdf) then
                    local raw = utils.read_file(vdf)
                    if raw and raw ~= "" then
                        local start_dir, exe_path = parse_shortcut_from_vdf(raw, target_id)
                        if start_dir then
                            local clean_dir = utils.trim(start_dir):gsub('^"', ''):gsub('"$', '')
                            if clean_dir ~= "" and fs.is_directory(clean_dir) then
                                return clean_dir
                            end
                        end
                        if exe_path then
                            local clean_exe = utils.trim(exe_path):gsub('^"', ''):gsub('"$', '')
                            local parent = clean_exe ~= "" and fs.parent_path(clean_exe) or ""
                            if parent ~= "" and fs.is_directory(parent) then
                                return parent
                            end
                        end
                    end
                end
            end
        end
    end

    if type(hint_start_dir) == "string" and hint_start_dir ~= "" then
        local clean = utils.trim(hint_start_dir):gsub('^"', ''):gsub('"$', '')
        if fs.is_directory(clean) then return clean end
    end
    if type(hint_exe) == "string" and hint_exe ~= "" then
        local clean = utils.trim(hint_exe):gsub('^"', ''):gsub('"$', '')
        local parent = fs.parent_path(clean)
        if parent ~= "" and fs.is_directory(parent) then return parent end
    end
    return nil
end

local function resolve_game_install_dir(game_key, hint_start_dir, hint_exe)
    local steam_id = tostring(game_key or ""):match("^steam_(%d+)$")
    if steam_id then
        return resolve_steam_game_install_dir(steam_id) or ""
    end
    local shortcut_id = tostring(game_key or ""):match("^shortcut_(%d+)$")
    return resolve_shortcut_game_dir(shortcut_id, hint_start_dir, hint_exe) or ""
end

local function get_cached_or_resolve_install_dir(game_key, hint_start_dir, hint_exe)
    local cached = resolved_paths_cache[game_key]
    if cached and type(cached.gameInstallPath) == "string" and cached.gameInstallPath ~= "" and fs.is_directory(cached.gameInstallPath) then
        return cached.gameInstallPath
    end
    local resolved = resolve_game_install_dir(game_key, hint_start_dir, hint_exe)
    if resolved ~= "" then
        resolved_paths_cache[game_key] = resolved_paths_cache[game_key] or {}
        resolved_paths_cache[game_key].gameInstallPath = resolved
    end
    return resolved
end

function GetGameUpscalerStatus(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = type(cfg.games[game_key]) == "table"
        and cfg.games[game_key]
        or { title = tostring(args.title or game_key), isNonSteam = args.isNonSteam == true }
    upscaler.ensure_game_upscaler_entry(entry)

    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local res = upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, args.fetchReleases == true)
    return json.encode(res)
end

function SaveGameUpscalerConfig(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local res = upscaler.apply_game_settings(get_plugin_dir(), cfg, game_key, entry, install_dir, args)
    save_config(cfg)
    return json.encode(res)
end

function InstallOptiScaler(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local ok, err = upscaler.install_optiscaler(get_plugin_dir(), cfg, game_key, entry, install_dir, args.versionId)
    save_config(cfg)
    if not ok then
        return json.encode({ ok = false, error = err or "Failed to install OptiScaler" })
    end
    return json.encode(upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, false))
end

function InstallUpscaler(payload)
    return InstallOptiScaler(payload)
end

function GetUpscalerReleases(payload)
    local args = decode_args(payload)
    local cfg = load_config()
    local res = upscaler.refresh_github_releases(get_plugin_dir(), cfg, args.fetchReleases ~= false)
    return json.encode({
        ok = true,
        versions = res.versions or {},
        optiscaler = res.optiscaler,
        mfg = res.mfg,
        errors = res.errors or {},
    })
end

function RemoveOptiScaler(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local ok, err = upscaler.remove_optiscaler(get_plugin_dir(), cfg, game_key, entry, install_dir)
    save_config(cfg)
    if not ok then
        return json.encode({ ok = false, error = err or "Failed to remove OptiScaler" })
    end
    return json.encode(upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, false))
end

function InstallMfgUnlocker(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local ok, err = upscaler.install_mfg(get_plugin_dir(), cfg, game_key, entry, install_dir, args.proxyDll)
    save_config(cfg)
    if not ok then
        return json.encode({ ok = false, error = err or "Failed to inject MFG Unlocker" })
    end
    return json.encode(upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, false))
end

function RenameMfgProxyDll(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local ok, err = upscaler.rename_mfg(get_plugin_dir(), cfg, game_key, entry, install_dir, args.proxyDll)
    save_config(cfg)
    if not ok then
        return json.encode({ ok = false, error = err or "Failed to rename MFG proxy DLL" })
    end
    return json.encode(upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, false))
end

function RemoveMfgUnlocker(payload)
    local args = decode_args(payload)
    local game_key = tostring(args.gameKey or "")
    if game_key == "" then
        return json.encode({ ok = false, error = "Missing gameKey" })
    end

    local cfg = load_config()
    local entry = ensure_game_entry(cfg, game_key, args.title, args.isNonSteam)
    local install_dir = get_cached_or_resolve_install_dir(game_key, args.shortcutStartDir, args.shortcutExe)
    local clean_logs = args.cleanLogs ~= false
    local ok, err = upscaler.remove_mfg(get_plugin_dir(), cfg, game_key, entry, install_dir, clean_logs)
    save_config(cfg)
    if not ok then
        return json.encode({ ok = false, error = err or "Failed to remove MFG Unlocker" })
    end
    return json.encode(upscaler.get_game_status(get_plugin_dir(), cfg, game_key, entry, install_dir, false))
end

function PickFileDialog(payload)
    local args = decode_args(payload)
    local title = tostring(args.title or "Select Game Executable")
    local initial_dir = tostring(args.initialDir or "")
    local filter_mode = tostring(args.filterMode or "exe")
    local ok, selected, err = win32.pick_file_dialog(get_plugin_dir(), title, initial_dir, filter_mode)
    if not ok then
        return json.encode({
            ok = false,
            cancelled = false,
            path = "",
            error = err or "Failed to open file picker",
        })
    end
    return json.encode({
        ok = true,
        cancelled = selected == "",
        path = selected,
    })
end

function OpenPathFolder(payload)
    local args = decode_args(payload)
    local raw_path = utils.trim(tostring(args.path or "")):gsub('^"', ''):gsub('"$', '')
    if raw_path == "" then
        return json.encode({ ok = false, error = "No path specified" })
    end
    local folder = fs.is_directory(raw_path) and raw_path or fs.parent_path(raw_path)
    if not folder or folder == "" then
        return json.encode({ ok = false, error = "Could not resolve folder for: " .. raw_path })
    end
    local win_path = folder:gsub("/", "\\"):gsub("\\+$", "")
    if win_path:match("^%a:$") then
        win_path = win_path .. "\\"
    end
    if not fs.is_directory(win_path) then
        return json.encode({ ok = false, error = "Folder does not exist on disk: " .. win_path })
    end
    local ok, err = win32.open_folder(win_path)
    return json.encode({ ok = ok, path = win_path, error = err })
end

function LaunchSteamUri(payload)
    local args = decode_args(payload)
    local uri = utils.trim(tostring(args.uri or ""))
    if not uri:match("^steam://rungameid/%d+$") then
        return json.encode({ ok = false, error = "Invalid Steam launch URI" })
    end
    local ok, err = win32.shell_open(uri, nil, nil, 1)
    return json.encode({ ok = ok, error = err })
end

function OpenUrlInChrome(payload)
    local args = decode_args(payload)
    local url = utils.trim(tostring(args.url or ""))
    if url == "" then
        return json.encode({ ok = false, error = "Missing url" })
    end
    local tmp_dir = fs.join(get_plugin_dir(), "data", "tmp")
    local ok, err = win32.open_url_in_chrome(url, tmp_dir)
    return json.encode({ ok = ok, url = url, error = err })
end

local function on_load()
    millennium.ready()
    load_config()
    logger:info("[DLSS & MFG Manager] LuaJIT backend loaded (win32=" .. tostring(win32.ready) .. ")")
end

local function on_unload()
    logger:info("[DLSS & MFG Manager] LuaJIT backend unloaded")
end

local function on_frontend_loaded()
    logger:info("[DLSS & MFG Manager] Frontend loaded")
end

return {
    on_load = on_load,
    on_unload = on_unload,
    on_frontend_loaded = on_frontend_loaded,
}
