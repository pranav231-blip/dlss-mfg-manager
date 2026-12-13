local fs = require("fs")
local json = require("json")
local logger = require("logger")
local utils = require("utils")
local win32 = require("win32")

local M = {}

local DEFAULT_OPTISCALER_REPO = "optiscaler/OptiScaler-nightly"
local FALLBACK_OPTISCALER_REPO = "optiscaler/OptiScaler"
local DEFAULT_MFG_REPO = "dashdogy/MFG-Unlocker"

local SHORTCUT_MAP = {
    ["0x08"] = "Backspace",
    ["0x2d"] = "Insert",
    ["0x24"] = "Home",
    ["0x23"] = "End",
    ["0x79"] = "F10",
    ["0x21"] = "Page Up",
}

local OPTISCALER_PRESET_DLLS = {
    "dxgi.dll",
    "version.dll",
    "winmm.dll",
    "d3d12.dll",
    "dbghelp.dll",
    "winhttp.dll",
}

local MFG_PRESET_DLLS = {
    "version.dll",
    "winmm.dll",
    "dbghelp.dll",
    "winhttp.dll",
    "dsound.dll",
    "d3d12.dll",
    "dxgi.dll",
}

local function quote_arg(s)
    return '"' .. tostring(s or ""):gsub('"', '\\"') .. '"'
end

local function norm_path(p)
    return tostring(p or ""):gsub("/", "\\"):gsub("\\+$", "")
end

local function sanitize_repo_slug(slug, fallback)
    local clean = utils.trim(tostring(slug or ""))
    clean = clean:gsub("^https?://github%.com/", ""):gsub("/+$", "")
    if clean:match("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$") then
        return clean
    end
    return fallback
end

local function sanitize_dll_name(name, fallback)
    local raw = utils.trim(tostring(name or "")):match("([^/\\]+)$") or ""
    raw = raw:gsub('[<>:"/|?*]', "")
    if raw == "" then
        return fallback or "dxgi.dll"
    end
    if not raw:lower():match("%.dll$") then
        raw = raw .. ".dll"
    end
    return raw:lower()
end

local function normalize_install_mode(mode)
    local m = tostring(mode or "optiscaler"):lower()
    if m == "dx12" or m == "dx11" or m == "dx9" or m == "vulkan" or m == "optiscaler" then
        return m
    end
    return "optiscaler"
end

function M.ensure_upscaler_defaults(cfg)
    if type(cfg.upscaler) ~= "table" then
        cfg.upscaler = {}
    end
    cfg.upscaler.optiscalerRepo = sanitize_repo_slug(cfg.upscaler.optiscalerRepo, DEFAULT_OPTISCALER_REPO)
    cfg.upscaler.mfgRepo = sanitize_repo_slug(cfg.upscaler.mfgRepo, DEFAULT_MFG_REPO)
    return cfg.upscaler
end

function M.ensure_game_upscaler_entry(entry)
    if type(entry.upscaler) ~= "table" then
        entry.upscaler = {}
    end
    local u = entry.upscaler
    u.selectedExe = type(u.selectedExe) == "string" and u.selectedExe or ""
    u.installMode = normalize_install_mode(u.installMode)
    u.api = (tostring(u.api or "dx12"):lower() == "vulkan") and "vulkan" or "dx12"
    u.model = (tostring(u.model or "new"):lower() == "old") and "old" or "new"
    u.dllName = sanitize_dll_name(u.dllName, "dxgi.dll")
    u.mfgProxyDll = sanitize_dll_name(u.mfgProxyDll or u.mfgStandaloneDll, "version.dll")
    u.mfgStandaloneDll = nil
    local sk = tostring(u.shortcutKey or "0x08"):lower()
    if not SHORTCUT_MAP[sk] then
        sk = "0x08"
    end
    u.shortcutKey = sk
    return u
end

local function get_cache_root(plugin_dir)
    return fs.join(plugin_dir, "data", "upscaler_cache")
end

local function get_releases_meta_path(plugin_dir)
    return fs.join(get_cache_root(plugin_dir), "releases.json")
end

local function get_mfg_state_path(plugin_dir)
    return fs.join(plugin_dir, "data", "mfg-state.json")
end

local function get_manifest_path(plugin_dir, game_key)
    local safe = tostring(game_key or "unknown"):gsub("[^A-Za-z0-9_%-]", "_")
    return fs.join(plugin_dir, "data", "manifests", safe .. ".json")
end

local function get_backup_dir(plugin_dir, game_key)
    local safe = tostring(game_key or "unknown"):gsub("[^A-Za-z0-9_%-]", "_")
    return fs.join(plugin_dir, "data", "manifests", "backups", safe)
end

local function read_text_file(path)
    local f = io.open(path, "rb")
    if not f then
        return nil
    end
    local data = f:read("*a")
    f:close()
    return data
end

local function write_text_file(path, content)
    local parent = fs.parent_path(path)
    if parent and parent ~= "" then
        fs.create_directories(parent)
    end
    local f, err = io.open(path, "wb")
    if not f then
        return false, err
    end
    f:write(content)
    f:close()
    return true, nil
end

local function load_json_file(path, default_val)
    if not fs.exists(path) then
        return default_val
    end
    local raw = read_text_file(path)
    if type(raw) ~= "string" or raw == "" then
        return default_val
    end
    local ok, decoded = pcall(json.decode, raw)
    if ok and type(decoded) == "table" then
        return decoded
    end
    return default_val
end

local function save_json_file(path, tbl)
    local ok, encoded = pcall(json.encode, tbl)
    if not ok then
        return false, "Failed to encode JSON"
    end
    return write_text_file(path, encoded)
end

local function load_mfg_state(plugin_dir)
    local st = load_json_file(get_mfg_state_path(plugin_dir), {})
    if type(st.knownHashes) ~= "table" then
        st.knownHashes = {}
    end
    if type(st.games) ~= "table" then
        st.games = {}
    end
    return st
end

local function save_mfg_state(plugin_dir, st)
    return save_json_file(get_mfg_state_path(plugin_dir), st)
end

local function get_curl_exe()
    local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
    local p = fs.join(sys_root, "System32", "curl.exe")
    return fs.exists(p) and p or "curl.exe"
end

local function get_tar_exe()
    local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
    local p = fs.join(sys_root, "System32", "tar.exe")
    return fs.exists(p) and p or "tar.exe"
end

local function get_7z_exe()
    local candidates = {
        "C:\\Program Files\\7-Zip\\7z.exe",
        "C:\\Program Files (x86)\\7-Zip\\7z.exe",
    }
    for _, p in ipairs(candidates) do
        if fs.exists(p) then
            return p
        end
    end
    return nil
end

local function pick_best_release_asset(assets)
    if type(assets) ~= "table" then
        return nil
    end
    local best = nil
    local best_score = -1
    for _, asset in ipairs(assets) do
        if type(asset) == "table" then
            local name = tostring(asset.name or "")
            local lower = name:lower()
            local url = tostring(asset.browser_download_url or "")
            if url ~= ""
                and not lower:match("%.txt$")
                and not lower:match("%.sig$")
                and not lower:match("sha256")
                and not lower:find("linux", 1, true)
                and not lower:find("macos", 1, true)
            then
                local score = -1
                if lower:match("%.7z$") then
                    score = 100
                elseif lower:match("%.zip$") then
                    score = 95
                end
                if score > 0 then
                    if lower:find("win", 1, true) or lower:find("x64", 1, true) then
                        score = score + 5
                    end
                    if lower:find("test", 1, true) or lower:find("debug", 1, true) or lower:find("pdb", 1, true) then
                        score = score - 25
                    end
                    if score > best_score then
                        best_score = score
                        best = {
                            name = name,
                            url = url,
                            size = tonumber(asset.size) or 0,
                        }
                    end
                end
            end
        end
    end
    return best
end

local function derive_optiscaler_display_tag(repo_slug, tag, asset_name)
    local repo_low = tostring(repo_slug or ""):lower()
    local tag_str = tostring(tag or "")
    local tag_low = tag_str:lower()
    local asset_low = tostring(asset_name or ""):lower()
    if repo_low:find("nightly", 1, true)
        or tag_low:match("^nightly")
        or asset_low:find("v10.0.0", 1, true)
        or asset_low:find("0.10.0", 1, true)
    then
        return "v0.10.0-dev"
    end
    return tag_str
end

local function fetch_single_repo_release(plugin_dir, repo_slug)
    local tmp_dir = fs.join(plugin_dir, "data", "tmp")
    local curl_exe = get_curl_exe()

    local function query_url(url)
        local cmd = string.format(
            '%s -fsSL --connect-timeout 10 --max-time 25 -H "User-Agent: DLSSMFGManager" -H "Accept: application/vnd.github+json" %s',
            quote_arg(curl_exe),
            quote_arg(url)
        )
        local code, out, err = win32.run_hidden_capture(curl_exe, cmd, tmp_dir, 30000)
        if code ~= 0 or type(out) ~= "string" or out == "" then
            return nil, (err ~= "" and err or ("GitHub request failed (exit " .. tostring(code) .. ")"))
        end
        local ok_dec, decoded = pcall(json.decode, out)
        if not ok_dec or type(decoded) ~= "table" then
            return nil, "Invalid JSON from GitHub API"
        end
        return decoded, nil
    end

    local is_nightly = repo_slug:lower():find("nightly", 1, true) ~= nil
    local rel = nil
    local asset = nil
    local err = nil

    if is_nightly then
        local list, list_err = query_url("https://api.github.com/repos/" .. repo_slug .. "/releases?per_page=5")
        if type(list) == "table" then
            for _, item in ipairs(list) do
                if type(item) == "table" and item.draft ~= true then
                    local cand_asset = pick_best_release_asset(item.assets)
                    if cand_asset then
                        rel = item
                        asset = cand_asset
                        break
                    end
                end
            end
        end
        err = list_err
    else
        local latest, lerr = query_url("https://api.github.com/repos/" .. repo_slug .. "/releases/latest")
        if latest and type(latest.assets) == "table" then
            local cand_asset = pick_best_release_asset(latest.assets)
            if cand_asset then
                rel = latest
                asset = cand_asset
            end
        end
        if not rel then
            local list, list_err = query_url("https://api.github.com/repos/" .. repo_slug .. "/releases?per_page=5")
            if type(list) == "table" then
                for _, item in ipairs(list) do
                    if type(item) == "table" and item.draft ~= true then
                        local cand_asset = pick_best_release_asset(item.assets)
                        if cand_asset then
                            rel = item
                            asset = cand_asset
                            break
                        end
                    end
                end
            end
            err = lerr or list_err
        end
    end

    if not rel or not asset then
        return nil, err or ("No .7z or .zip release asset found in " .. repo_slug)
    end

    local tag = tostring(rel.tag_name or rel.name or "latest")
    return {
        repo = repo_slug,
        tag = tag,
        displayTag = derive_optiscaler_display_tag(repo_slug, tag, asset.name),
        publishedAt = tostring(rel.published_at or ""),
        htmlUrl = tostring(rel.html_url or ""),
        assetName = asset.name,
        assetUrl = asset.url,
        assetSize = asset.size,
        fetchedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    }, nil
end

local function fetch_github_release(plugin_dir, tool_key, repo_slug)
    local rel, err = fetch_single_repo_release(plugin_dir, repo_slug)
    if rel then
        return rel, nil
    end

    if tool_key == "optiscaler" and repo_slug:lower() ~= FALLBACK_OPTISCALER_REPO:lower() then
        logger:warn("[DLSS & MFG Manager] Primary OptiScaler repo failed (" .. tostring(err) .. "), trying fallback " .. FALLBACK_OPTISCALER_REPO)
        local fb_rel, fb_err = fetch_single_repo_release(plugin_dir, FALLBACK_OPTISCALER_REPO)
        if fb_rel then
            fb_rel.usedFallback = true
            return fb_rel, nil
        end
        return nil, err or fb_err
    end

    return nil, err
end

local function sanitize_tag_folder(tag)
    local s = tostring(tag or "latest"):gsub("[^A-Za-z0-9_.%-]", "_")
    return s ~= "" and s or "latest"
end

local function find_file_recursive(root_dir, target_lower, depth)
    depth = depth or 0
    if depth > 4 or not fs.is_directory(root_dir) then
        return nil
    end
    local entries = fs.list(root_dir) or {}
    for _, e in ipairs(entries) do
        if not e.is_directory and tostring(e.name or ""):lower() == target_lower then
            return e.path
        end
    end
    for _, e in ipairs(entries) do
        if e.is_directory then
            local found = find_file_recursive(e.path, target_lower, depth + 1)
            if found then
                return found
            end
        end
    end
    return nil
end

local function remove_dir_recursive(dir_path)
    if not fs.is_directory(dir_path) then
        return
    end
    local entries = fs.list(dir_path) or {}
    for _, e in ipairs(entries) do
        if e.is_directory then
            remove_dir_recursive(e.path)
        else
            pcall(fs.remove, e.path)
        end
    end
    pcall(fs.remove, dir_path)
end

local function extract_archive(plugin_dir, dl_path, extract_dir, asset_name)
    local tmp_dir = fs.join(plugin_dir, "data", "tmp")
    local tar_exe = get_tar_exe()
    local tar_cmd = string.format('%s -xf %s -C %s', quote_arg(tar_exe), quote_arg(dl_path), quote_arg(extract_dir))
    local code, _, err = win32.run_hidden_capture(tar_exe, tar_cmd, tmp_dir, 90000)
    if code == 0 then
        return true, nil
    end

    local seven_z = get_7z_exe()
    if seven_z then
        local sz_cmd = string.format('%s x -y -o%s %s', quote_arg(seven_z), quote_arg(extract_dir), quote_arg(dl_path))
        local zcode, _, zerr = win32.run_hidden_capture(seven_z, sz_cmd, tmp_dir, 90000)
        if zcode == 0 then
            return true, nil
        end
        err = zerr ~= "" and zerr or err
    end

    if tostring(asset_name or ""):lower():match("%.zip$") then
        local sys_root = utils.getenv("SystemRoot") or "C:\\Windows"
        local ps_exe = fs.join(sys_root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
        local ps_cmd = string.format(
            '%s -NoProfile -NonInteractive -WindowStyle Hidden -Command "Expand-Archive -LiteralPath %s -DestinationPath %s -Force"',
            quote_arg(ps_exe),
            quote_arg(dl_path),
            quote_arg(extract_dir)
        )
        local pcode, _, perr = win32.run_hidden_capture(ps_exe, ps_cmd, tmp_dir, 90000)
        if pcode == 0 then
            return true, nil
        end
        err = perr ~= "" and perr or err
    end

    return false, err or ("Archive extraction failed (exit " .. tostring(code) .. ")")
end

local function register_mfg_binary_hash(plugin_dir, bin_path, tag)
    if type(bin_path) ~= "string" or bin_path == "" or not fs.exists(bin_path) then
        return nil, 0
    end
    local tmp_dir = fs.join(plugin_dir, "data", "tmp")
    local sha = win32.compute_file_sha256(bin_path, tmp_dir)
    local ok_sz, sz = pcall(fs.file_size, bin_path)
    local size_bytes = ok_sz and (tonumber(sz) or 0) or 0
    if sha then
        local mfg_st = load_mfg_state(plugin_dir)
        mfg_st.knownHashes[sha] = {
            tag = tostring(tag or "v1.7.3"),
            sizeBytes = size_bytes,
            fileName = fs.filename(bin_path),
        }
        save_mfg_state(plugin_dir, mfg_st)
    end
    return sha, size_bytes
end

local function ensure_release_cached(plugin_dir, tool_key, repo_slug, force_fetch)
    local meta_path = get_releases_meta_path(plugin_dir)
    local all_meta = load_json_file(meta_path, {})
    local cached_meta = type(all_meta[tool_key]) == "table" and all_meta[tool_key] or nil

    if not force_fetch and cached_meta and cached_meta.repo == repo_slug and cached_meta.tag then
        local cand = fs.join(get_cache_root(plugin_dir), tool_key, sanitize_tag_folder(cached_meta.tag))
        if fs.is_directory(cand) and cached_meta.extractedRoot and fs.is_directory(cached_meta.extractedRoot)
            and cached_meta.primaryBinary and fs.exists(cached_meta.primaryBinary)
        then
            return true, cached_meta, nil
        end
    end

    local rel, ferr = fetch_github_release(plugin_dir, tool_key, repo_slug)
    if not rel then
        if cached_meta and cached_meta.extractedRoot and fs.is_directory(cached_meta.extractedRoot)
            and cached_meta.primaryBinary and fs.exists(cached_meta.primaryBinary)
        then
            return true, cached_meta, nil
        end
        return false, nil, ferr
    end

    local extract_dir = fs.join(get_cache_root(plugin_dir), tool_key, sanitize_tag_folder(rel.tag))
    local marker_file = nil
    if tool_key == "optiscaler" then
        marker_file = find_file_recursive(extract_dir, "optiscaler.dll", 0)
    else
        marker_file = find_file_recursive(extract_dir, "mfgunlocker.dll", 0)
    end

    if not marker_file then
        local downloads_dir = fs.join(get_cache_root(plugin_dir), "_downloads")
        fs.create_directories(downloads_dir)
        local dl_path = fs.join(downloads_dir, rel.assetName)
        local tmp_dir = fs.join(plugin_dir, "data", "tmp")
        local curl_exe = get_curl_exe()
        local dl_cmd = string.format(
            '%s -fsSL --retry 2 --connect-timeout 15 --max-time 240 -H "User-Agent: DLSSMFGManager" -L -o %s %s',
            quote_arg(curl_exe),
            quote_arg(dl_path),
            quote_arg(rel.assetUrl)
        )
        local dcode, _, derr = win32.run_hidden_capture(curl_exe, dl_cmd, tmp_dir, 245000)
        if dcode ~= 0 or not fs.exists(dl_path) then
            return false, nil, "Failed to download " .. rel.assetName .. ": " .. tostring(derr)
        end

        if fs.is_directory(extract_dir) then
            remove_dir_recursive(extract_dir)
        end
        fs.create_directories(extract_dir)

        local ext_ok, ext_err = extract_archive(plugin_dir, dl_path, extract_dir, rel.assetName)
        pcall(fs.remove, dl_path)

        if not ext_ok then
            return false, nil, "Failed to extract " .. rel.assetName .. ": " .. tostring(ext_err)
        end

        if tool_key == "optiscaler" then
            marker_file = find_file_recursive(extract_dir, "optiscaler.dll", 0)
        else
            marker_file = find_file_recursive(extract_dir, "mfgunlocker.dll", 0)
        end
    end

    if not marker_file then
        return false, nil, "Downloaded archive did not contain expected binary for " .. tool_key
    end

    rel.extractedRoot = fs.parent_path(marker_file)
    rel.primaryBinary = marker_file
    if tool_key == "mfg" then
        local sha, sz = register_mfg_binary_hash(plugin_dir, marker_file, rel.tag)
        rel.primarySha256 = sha
        rel.primarySizeBytes = sz
    end
    all_meta[tool_key] = rel
    save_json_file(meta_path, all_meta)
    return true, rel, nil
end

function M.refresh_github_releases(plugin_dir, cfg, force_fetch)
    local ucfg = M.ensure_upscaler_defaults(cfg)
    local meta_path = get_releases_meta_path(plugin_dir)
    local all_meta = load_json_file(meta_path, {})

    local results = {
        optiscaler = type(all_meta.optiscaler) == "table" and all_meta.optiscaler or nil,
        mfg = type(all_meta.mfg) == "table" and all_meta.mfg or nil,
        errors = {},
    }

    if force_fetch then
        local orel, oerr = fetch_github_release(plugin_dir, "optiscaler", ucfg.optiscalerRepo)
        if orel then
            if results.optiscaler and results.optiscaler.tag == orel.tag then
                orel.extractedRoot = results.optiscaler.extractedRoot
                orel.primaryBinary = results.optiscaler.primaryBinary
            end
            all_meta.optiscaler = orel
            results.optiscaler = orel
        elseif oerr then
            results.errors.optiscaler = oerr
        end

        local mrel, merr = fetch_github_release(plugin_dir, "mfg", ucfg.mfgRepo)
        if mrel then
            if results.mfg and results.mfg.tag == mrel.tag then
                mrel.extractedRoot = results.mfg.extractedRoot
                mrel.primaryBinary = results.mfg.primaryBinary
                mrel.primarySha256 = results.mfg.primarySha256
                mrel.primarySizeBytes = results.mfg.primarySizeBytes
            end
            all_meta.mfg = mrel
            results.mfg = mrel
        elseif merr then
            results.errors.mfg = merr
        end

        save_json_file(meta_path, all_meta)
    end

    return results
end

local IGNORED_EXE_SUBSTRINGS = {
    "crashreport",
    "unins0",
    "ue4prereq",
    "ueprereq",
    "unitycrashhandler",
    "start_protected_game",
    "easyanticheat",
    "battleye",
    "beservice",
    "redist",
    "dxsetup",
    "vc_redist",
    "cleanup",
    "touchup",
    "activation",
    "cefprocess",
    "webhelper",
}

local SKIP_SCAN_DIRS = {
    ["_commonredist"] = true,
    ["redist"] = true,
    ["directx"] = true,
    ["__pycache__"] = true,
    ["thirdparty"] = true,
    [".git"] = true,
}

function M.detect_game_binaries(install_dir)
    local candidates = {}
    if type(install_dir) ~= "string" or install_dir == "" or not fs.is_directory(install_dir) then
        return candidates
    end

    local base_len = #norm_path(install_dir)
    local function scan(dir, depth)
        if depth > 4 then
            return
        end
        local ok, entries = pcall(fs.list, dir)
        if not ok or type(entries) ~= "table" then
            return
        end
        for _, e in ipairs(entries) do
            local name = tostring(e.name or "")
            local lower = name:lower()
            if e.is_directory then
                if not SKIP_SCAN_DIRS[lower] and lower ~= "optiscaler" then
                    scan(e.path, depth + 1)
                end
            elseif lower:match("%.exe$") then
                local skip = false
                for _, bad in ipairs(IGNORED_EXE_SUBSTRINGS) do
                    if lower:find(bad, 1, true) then
                        skip = true
                        break
                    end
                end
                if not skip then
                    local rel = norm_path(e.path):sub(base_len + 2)
                    local rel_lower = rel:lower()
                    local ok_sz, sz = pcall(fs.file_size, e.path)
                    local bytes = ok_sz and (tonumber(sz) or 0) or 0
                    local score = math.min(300, math.floor(bytes / (1024 * 1024)))
                    if rel_lower:match("binaries\\win64\\.+%-win64%-shipping%.exe$") then
                        score = score + 1000
                    elseif rel_lower:match("binaries\\win64\\") or rel_lower:match("bin\\x64\\") then
                        score = score + 500
                    end
                    if lower:find("launcher", 1, true) then
                        score = score - 250
                    end
                    candidates[#candidates + 1] = {
                        path = e.path,
                        relPath = rel,
                        name = name,
                        dir = fs.parent_path(e.path),
                        sizeBytes = bytes,
                        score = score,
                    }
                end
            end
        end
    end

    scan(install_dir, 0)
    table.sort(candidates, function(a, b)
        if a.score ~= b.score then
            return a.score > b.score
        end
        return a.sizeBytes > b.sizeBytes
    end)
    return candidates
end

local function update_ini_keys(ini_path, updates)
    local raw = read_text_file(ini_path) or ""
    local eol = raw:find("\r\n", 1, true) and "\r\n" or "\n"
    local lines = {}
    for line in (raw .. "\n"):gmatch("([^\r\n]*)\r?\n") do
        lines[#lines + 1] = line
    end
    if #lines > 0 and lines[#lines] == "" and raw:sub(-1) == "\n" then
        lines[#lines] = nil
    end

    local by_section = {}
    for _, item in ipairs(updates) do
        local sec = item.section
        by_section[sec] = by_section[sec] or {}
        by_section[sec][item.key:lower()] = { key = item.key, value = tostring(item.value), applied = false }
    end

    local out = {}
    local cur_section = ""

    local function flush_section_pending(sec_name)
        local sec_map = by_section[sec_name]
        if not sec_map then return end
        for _, item in ipairs(updates) do
            if item.section == sec_name then
                local st = sec_map[item.key:lower()]
                if st and not st.applied then
                    out[#out + 1] = st.key .. "=" .. st.value
                    st.applied = true
                end
            end
        end
    end

    for _, line in ipairs(lines) do
        local trimmed = line:match("^%s*(.-)%s*$") or ""
        local sec = trimmed:match("^%[([^%]]+)%]$")
        if sec then
            flush_section_pending(cur_section)
            cur_section = sec
            out[#out + 1] = line
        elseif trimmed ~= "" and not trimmed:match("^[;#]") then
            local k = trimmed:match("^([^=]+)=")
            if k then
                local kl = k:match("^%s*(.-)%s*$"):lower()
                local sec_map = by_section[cur_section]
                if sec_map and sec_map[kl] then
                    out[#out + 1] = sec_map[kl].key .. "=" .. sec_map[kl].value
                    sec_map[kl].applied = true
                else
                    out[#out + 1] = line
                end
            else
                out[#out + 1] = line
            end
        else
            out[#out + 1] = line
        end
    end

    flush_section_pending(cur_section)

    for _, item in ipairs(updates) do
        local st = by_section[item.section][item.key:lower()]
        if not st.applied then
            out[#out + 1] = "[" .. item.section .. "]"
            flush_section_pending(item.section)
        end
    end

    return write_text_file(ini_path, table.concat(out, eol) .. eol)
end

local function read_ini_values(ini_path)
    local vals = {}
    local raw = read_text_file(ini_path)
    if not raw then
        return vals
    end
    local cur_sec = ""
    for line in (raw .. "\n"):gmatch("([^\r\n]*)\r?\n") do
        local trimmed = line:match("^%s*(.-)%s*$") or ""
        local sec = trimmed:match("^%[([^%]]+)%]$")
        if sec then
            cur_sec = sec
            vals[cur_sec] = vals[cur_sec] or {}
        elseif trimmed ~= "" and not trimmed:match("^[;#]") then
            local k, v = trimmed:match("^([^=]+)=(.*)$")
            if k then
                local kl = k:match("^%s*(.-)%s*$"):lower()
                local vt = (v:match("^%s*(.-)%s*$") or "")
                vals[cur_sec] = vals[cur_sec] or {}
                vals[cur_sec][kl] = vt
            end
        end
    end
    return vals
end

local function load_manifest(plugin_dir, game_key)
    local m = load_json_file(get_manifest_path(plugin_dir, game_key), {})
    if type(m.optiscaler) ~= "table" then m.optiscaler = nil end
    return m
end

local function save_manifest(plugin_dir, game_key, manifest)
    return save_json_file(get_manifest_path(plugin_dir, game_key), manifest)
end

local function backup_existing_file(plugin_dir, game_key, target_path, rel_key)
    if not fs.exists(target_path) then
        return nil
    end
    local bdir = get_backup_dir(plugin_dir, game_key)
    fs.create_directories(bdir)
    local safe_name = tostring(rel_key or fs.filename(target_path)):gsub("[^A-Za-z0-9_.%-]", "_")
    local bpath = fs.join(bdir, safe_name .. ".bak")
    if not fs.exists(bpath) then
        local ok = pcall(fs.copy, target_path, bpath)
        if not ok then
            return nil
        end
    end
    return {
        originalPath = target_path,
        backupPath = bpath,
    }
end

local function restore_backups_for_section(backups)
    for _, b in ipairs(backups or {}) do
        if type(b) == "table" and type(b.backupPath) == "string" and type(b.originalPath) == "string" then
            if fs.exists(b.backupPath) then
                pcall(fs.remove, b.originalPath)
                local ok = pcall(fs.copy, b.backupPath, b.originalPath)
                if ok then
                    pcall(fs.remove, b.backupPath)
                end
            end
        end
    end
end

local function copy_single_file_tracked(src_path, dst_path, backup_key, plugin_dir, game_key, out_files, out_backups)
    if type(src_path) ~= "string" or src_path == "" or not fs.exists(src_path) then
        return false
    end
    local bak = backup_existing_file(plugin_dir, game_key, dst_path, backup_key or fs.filename(dst_path))
    if bak then
        out_backups[#out_backups + 1] = bak
    end
    pcall(fs.remove, dst_path)
    local ok = pcall(fs.copy, src_path, dst_path)
    if ok then
        out_files[#out_files + 1] = dst_path
        return true
    end
    return false
end

local function has_tracked_file_named(files, filename_lower)
    for _, fp in ipairs(files or {}) do
        if type(fp) == "string" and fs.filename(fp):lower() == filename_lower then
            return true
        end
    end
    return false
end

local function copy_dir_tree_tracked(src_dir, dst_dir, skip_root_dll, target_dll_name, plugin_dir, game_key, out_files, out_dirs, out_backups)
    fs.create_directories(dst_dir)
    local entries = fs.list(src_dir) or {}
    for _, e in ipairs(entries) do
        local name = tostring(e.name or "")
        local lower = name:lower()
        if e.is_directory then
            if lower ~= "setup" and not lower:match("^old") then
                local sub_dst = fs.join(dst_dir, name)
                local existed = fs.is_directory(sub_dst)
                copy_dir_tree_tracked(e.path, sub_dst, false, nil, plugin_dir, game_key, out_files, out_dirs, out_backups)
                if not existed then
                    out_dirs[#out_dirs + 1] = sub_dst
                end
            end
        else
            local is_setup_script = lower:match("%.bat$") or lower:match("%.cmd$") or lower:match("%.sh$")
            if not is_setup_script then
                local dst_name = (skip_root_dll and lower == "optiscaler.dll" and target_dll_name) or name
                local dst_path = fs.join(dst_dir, dst_name)
                copy_single_file_tracked(e.path, dst_path, dst_name, plugin_dir, game_key, out_files, out_backups)
            end
        end
    end
end

local function build_ini_updates_from_config(u)
    local is_vk = u.api == "vulkan"
    local is_new_model = u.model == "new"
    local sk_raw = tostring(u.shortcutKey or "0x08"):lower()
    local sk_val = SHORTCUT_MAP[sk_raw] and ("0x" .. sk_raw:sub(3):upper()) or "0x08"

    local updates = {
        { section = "Menu", key = "ShortcutKey", value = sk_val },
        { section = "Upscalers", key = "Dx12Upscaler", value = is_vk and "auto" or "dlss" },
        { section = "Upscalers", key = "Dx11Upscaler", value = (u.installMode == "dx11") and "dlss" or "auto" },
        { section = "Upscalers", key = "VulkanUpscaler", value = is_vk and "dlss" or "auto" },
        { section = "DLSS", key = "Enabled", value = "true" },
        { section = "DLSS", key = "RenderPresetOverride", value = is_new_model and "true" or "false" },
        { section = "DLSS", key = "RenderPresetForAll", value = is_new_model and "10" or "auto" },
    }
    return updates
end

local function ensure_cached_mfg_hash_indexed(plugin_dir, mfg_st)
    if next(mfg_st.knownHashes) ~= nil then
        return mfg_st
    end
    local meta = load_json_file(get_releases_meta_path(plugin_dir), {})
    local m = type(meta.mfg) == "table" and meta.mfg or nil
    if m and type(m.primaryBinary) == "string" and fs.exists(m.primaryBinary) then
        local sha, sz = register_mfg_binary_hash(plugin_dir, m.primaryBinary, m.tag)
        if sha then
            mfg_st.knownHashes[sha] = {
                tag = tostring(m.tag or "v1.7.3"),
                sizeBytes = sz,
                fileName = fs.filename(m.primaryBinary),
            }
        end
    end
    return mfg_st
end

local function detect_installed_state(plugin_dir, game_key, target_dir, ucfg_game)
    local manifest = load_manifest(plugin_dir, game_key)
    local opt_installed = false
    local opt_version = ""
    local opt_display_version = ""
    local opt_file_count = 0
    local active_dll = ucfg_game.dllName or "dxgi.dll"

    if target_dir ~= "" and fs.is_directory(target_dir) then
        local ini_exists = fs.exists(fs.join(target_dir, "OptiScaler.ini"))
        if manifest.optiscaler and manifest.optiscaler.targetDir and norm_path(manifest.optiscaler.targetDir):lower() == norm_path(target_dir):lower() then
            local main_dll_path = manifest.optiscaler.mainDllPath or fs.join(target_dir, manifest.optiscaler.dllName or active_dll)
            if fs.exists(main_dll_path) or ini_exists then
                opt_installed = true
                opt_version = tostring(manifest.optiscaler.version or "")
                opt_display_version = tostring(manifest.optiscaler.displayVersion or derive_optiscaler_display_tag(manifest.optiscaler.repo, opt_version, ""))
                active_dll = tostring(manifest.optiscaler.dllName or active_dll)
                opt_file_count = #(manifest.optiscaler.files or {})
            end
        elseif ini_exists then
            opt_installed = true
            opt_version = "External"
            opt_display_version = "External"
            for _, cand in ipairs(OPTISCALER_PRESET_DLLS) do
                if fs.exists(fs.join(target_dir, cand)) then
                    active_dll = cand
                    break
                end
            end
        end
    end

    -- Detect MFGUnlocker proxy DLL via manifest + SHA-256 fingerprint
    local mfg_st = ensure_cached_mfg_hash_indexed(plugin_dir, load_mfg_state(plugin_dir))
    local mfg_installed = false
    local mfg_version = ""
    local mfg_proxy_dll = ""
    local mfg_file_path = ""
    local mfg_size_bytes = 0
    local mfg_sha256 = ""
    local rtxmfg_log_count = 0
    local rtxmfg_config_exists = false

    if target_dir ~= "" and fs.is_directory(target_dir) then
        local known_sizes = {}
        for _, info in pairs(mfg_st.knownHashes or {}) do
            if type(info) == "table" and tonumber(info.sizeBytes) and tonumber(info.sizeBytes) > 0 then
                known_sizes[tonumber(info.sizeBytes)] = true
            end
        end

        local game_rec = type(mfg_st.games[game_key]) == "table" and mfg_st.games[game_key] or nil
        if game_rec and game_rec.targetDir and norm_path(game_rec.targetDir):lower() == norm_path(target_dir):lower() then
            local mp = tostring(game_rec.mainFilePath or "")
            if mp ~= "" and fs.exists(mp) then
                local ok_sz, sz = pcall(fs.file_size, mp)
                local bytes = ok_sz and (tonumber(sz) or 0) or 0
                local matches = true
                if game_rec.sizeBytes and tonumber(game_rec.sizeBytes) > 0 and bytes ~= tonumber(game_rec.sizeBytes) then
                    matches = false
                end
                if matches then
                    mfg_installed = true
                    mfg_version = tostring(game_rec.version or "v1.7.3")
                    mfg_proxy_dll = tostring(game_rec.proxyDllName or fs.filename(mp)):lower()
                    mfg_file_path = mp
                    mfg_size_bytes = bytes
                    mfg_sha256 = tostring(game_rec.sha256 or "")
                end
            end
        end

        local tmp_dir = fs.join(plugin_dir, "data", "tmp")
        local ok_list, entries = pcall(fs.list, target_dir)
        if ok_list and type(entries) == "table" then
            for _, e in ipairs(entries) do
                if not e.is_directory then
                    local fname = tostring(e.name or "")
                    local lower = fname:lower()
                    if lower:match("^rtxmfg%-.*%.log$") then
                        rtxmfg_log_count = rtxmfg_log_count + 1
                    elseif lower == "rtxmfg-universal.json" then
                        rtxmfg_config_exists = true
                    elseif not mfg_installed and lower:match("%.dll$") then
                        local is_opti_dll = opt_installed and (lower == active_dll:lower())
                        if not is_opti_dll then
                            local ok_sz, sz = pcall(fs.file_size, e.path)
                            local bytes = ok_sz and (tonumber(sz) or 0) or 0
                            if lower == "mfgunlocker.dll" or known_sizes[bytes] then
                                local sha = win32.compute_file_sha256(e.path, tmp_dir)
                                local matched = sha and mfg_st.knownHashes[sha]
                                if matched or lower == "mfgunlocker.dll" then
                                    mfg_installed = true
                                    mfg_version = (matched and tostring(matched.tag)) or "Detected"
                                    mfg_proxy_dll = lower
                                    mfg_file_path = e.path
                                    mfg_size_bytes = bytes
                                    mfg_sha256 = sha or ""
                                end
                            end
                        end
                    end
                end
            end
        end
    end

    -- Build collision / occupancy map for all MFG candidate DLL names
    local mfg_dll_states = {}
    local check_list = {}
    local seen_dlls = {}
    for _, d in ipairs(MFG_PRESET_DLLS) do
        seen_dlls[d] = true
        check_list[#check_list + 1] = d
    end
    local custom_pref = sanitize_dll_name(ucfg_game.mfgProxyDll, "version.dll")
    if not seen_dlls[custom_pref] then
        seen_dlls[custom_pref] = true
        check_list[#check_list + 1] = custom_pref
    end
    if mfg_proxy_dll ~= "" and not seen_dlls[mfg_proxy_dll] then
        seen_dlls[mfg_proxy_dll] = true
        check_list[#check_list + 1] = mfg_proxy_dll
    end

    for _, dll in ipairs(check_list) do
        local is_active_mfg = mfg_installed and (dll:lower() == mfg_proxy_dll:lower())
        local occupied_by = nil
        if not is_active_mfg then
            if opt_installed and dll:lower() == active_dll:lower() then
                occupied_by = "optiscaler"
            elseif target_dir ~= "" and fs.is_directory(target_dir) and fs.exists(fs.join(target_dir, dll)) then
                occupied_by = "game"
            end
        end
        mfg_dll_states[dll] = {
            name = dll,
            isActiveMfg = is_active_mfg,
            occupiedBy = occupied_by,
        }
    end

    local ini_vals = (target_dir ~= "" and fs.exists(fs.join(target_dir, "OptiScaler.ini")))
        and read_ini_values(fs.join(target_dir, "OptiScaler.ini"))
        or nil

    local shortcut_live = ucfg_game.shortcutKey
    if ini_vals and ini_vals.Menu and ini_vals.Menu.shortcutkey then
        local sk = ini_vals.Menu.shortcutkey:lower()
        if SHORTCUT_MAP[sk] then
            shortcut_live = sk
        end
    end

    return {
        optiscalerInstalled = opt_installed,
        optiscalerVersion = opt_version,
        optiscalerDisplayVersion = opt_display_version,
        optiscalerFileCount = opt_file_count,
        activeDllName = active_dll,
        mfgInstalled = mfg_installed,
        mfgVersion = mfg_version,
        mfgProxyDll = mfg_proxy_dll,
        mfgFilePath = mfg_file_path,
        mfgSizeBytes = mfg_size_bytes,
        mfgSha256 = mfg_sha256,
        mfgDllStates = mfg_dll_states,
        rtxmfgLogCount = rtxmfg_log_count,
        rtxmfgConfigExists = rtxmfg_config_exists,
        shortcutKey = shortcut_live,
    }
end

function M.get_game_status(plugin_dir, cfg, game_key, entry, install_dir, fetch_releases)
    local uglobal = M.ensure_upscaler_defaults(cfg)
    local ugame = M.ensure_game_upscaler_entry(entry)
    local releases = M.refresh_github_releases(plugin_dir, cfg, fetch_releases == true)
    local candidates = M.detect_game_binaries(install_dir)

    local target_exe = ugame.selectedExe
    if target_exe == "" or not fs.exists(target_exe) then
        target_exe = candidates[1] and candidates[1].path or ""
    end
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    local st = detect_installed_state(plugin_dir, game_key, target_dir, ugame)
    local opt_latest_tag = releases.optiscaler and releases.optiscaler.tag or ""
    local opt_latest_display = (releases.optiscaler and (releases.optiscaler.displayTag or releases.optiscaler.tag)) or "v0.10.0-dev"
    local mfg_latest_tag = releases.mfg and releases.mfg.tag or ""

    local opt_update = st.optiscalerInstalled
        and opt_latest_tag ~= ""
        and st.optiscalerVersion ~= ""
        and st.optiscalerVersion ~= "External"
        and st.optiscalerVersion ~= opt_latest_tag
    local mfg_update = st.mfgInstalled
        and mfg_latest_tag ~= ""
        and st.mfgVersion ~= ""
        and st.mfgVersion ~= "Detected"
        and st.mfgVersion ~= mfg_latest_tag

    return {
        ok = true,
        gameKey = game_key,
        installDir = install_dir,
        targetExe = target_exe,
        targetDir = target_dir,
        candidates = candidates,
        settings = {
            selectedExe = ugame.selectedExe,
            installMode = ugame.installMode,
            api = ugame.api,
            model = ugame.model,
            dllName = st.optiscalerInstalled and st.activeDllName or ugame.dllName,
            mfgProxyDll = st.mfgInstalled and st.mfgProxyDll or ugame.mfgProxyDll,
            shortcutKey = st.shortcutKey,
            optiscalerRepo = uglobal.optiscalerRepo,
            mfgRepo = uglobal.mfgRepo,
        },
        status = {
            optiscalerInstalled = st.optiscalerInstalled,
            optiscalerVersion = st.optiscalerVersion,
            optiscalerDisplayVersion = st.optiscalerDisplayVersion,
            optiscalerLatestTag = opt_latest_tag,
            optiscalerLatestDisplay = opt_latest_display,
            optiscalerUpdateAvailable = opt_update,
            optiscalerFileCount = st.optiscalerFileCount,
            activeDllName = st.activeDllName,
            mfgInstalled = st.mfgInstalled,
            mfgVersion = st.mfgVersion,
            mfgLatestTag = mfg_latest_tag,
            mfgUpdateAvailable = mfg_update,
            mfgProxyDll = st.mfgProxyDll,
            mfgFilePath = st.mfgFilePath,
            mfgSizeBytes = st.mfgSizeBytes,
            mfgSha256 = st.mfgSha256,
            mfgDllStates = st.mfgDllStates,
            rtxmfgLogCount = st.rtxmfgLogCount,
            rtxmfgConfigExists = st.rtxmfgConfigExists,
            supportedDlls = OPTISCALER_PRESET_DLLS,
            mfgPresetDlls = MFG_PRESET_DLLS,
        },
        releases = releases,
    }
end

function M.apply_game_settings(plugin_dir, cfg, game_key, entry, install_dir, patch)
    local uglobal = M.ensure_upscaler_defaults(cfg)
    local ugame = M.ensure_game_upscaler_entry(entry)

    if patch.optiscalerRepo ~= nil then
        uglobal.optiscalerRepo = sanitize_repo_slug(patch.optiscalerRepo, DEFAULT_OPTISCALER_REPO)
    end
    if patch.mfgRepo ~= nil then
        uglobal.mfgRepo = sanitize_repo_slug(patch.mfgRepo, DEFAULT_MFG_REPO)
    end
    if patch.selectedExe ~= nil then
        ugame.selectedExe = utils.trim(tostring(patch.selectedExe))
    end
    if patch.installMode ~= nil then
        ugame.installMode = normalize_install_mode(patch.installMode)
        if ugame.installMode == "vulkan" then
            ugame.api = "vulkan"
        elseif ugame.installMode == "dx12" then
            ugame.api = "dx12"
        end
    end
    if patch.api ~= nil then
        ugame.api = (tostring(patch.api):lower() == "vulkan") and "vulkan" or "dx12"
    end
    if patch.model ~= nil then
        ugame.model = (tostring(patch.model):lower() == "old") and "old" or "new"
    end
    if patch.shortcutKey ~= nil then
        local sk = tostring(patch.shortcutKey):lower()
        if SHORTCUT_MAP[sk] then
            ugame.shortcutKey = sk
        end
    end
    if patch.mfgProxyDll ~= nil then
        ugame.mfgProxyDll = sanitize_dll_name(patch.mfgProxyDll, "version.dll")
    end

    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = ugame.selectedExe
    if target_exe == "" or not fs.exists(target_exe) then
        target_exe = candidates[1] and candidates[1].path or ""
    end
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    local st_before = detect_installed_state(plugin_dir, game_key, target_dir, ugame)
    local manifest = load_manifest(plugin_dir, game_key)
    local old_dll = sanitize_dll_name(
        (manifest.optiscaler and manifest.optiscaler.dllName) or st_before.activeDllName or ugame.dllName,
        "dxgi.dll"
    )

    if patch.dllName ~= nil then
        local new_dll = sanitize_dll_name(patch.dllName, old_dll)
        if st_before.mfgInstalled and new_dll:lower() == st_before.mfgProxyDll:lower() then
            local res = M.get_game_status(plugin_dir, cfg, game_key, entry, install_dir, false)
            res.ok = false
            res.error = new_dll .. " is currently occupied by MFG Unlocker. Choose a different DLL name."
            return res
        end
        ugame.dllName = new_dll
        if target_dir ~= "" and fs.is_directory(target_dir) then
            local old_path = fs.join(target_dir, old_dll)
            local new_path = fs.join(target_dir, new_dll)
            if old_dll ~= new_dll and fs.exists(old_path) and st_before.optiscalerInstalled then
                if manifest.optiscaler then
                    local bak = backup_existing_file(plugin_dir, game_key, new_path, new_dll)
                    if bak then
                        manifest.optiscaler.backups = manifest.optiscaler.backups or {}
                        manifest.optiscaler.backups[#manifest.optiscaler.backups + 1] = bak
                    end
                end
                pcall(fs.remove, new_path)
                local renamed_ok = pcall(fs.rename, old_path, new_path)
                if not renamed_ok then
                    pcall(fs.copy, old_path, new_path)
                    pcall(fs.remove, old_path)
                end
                if manifest.optiscaler then
                    manifest.optiscaler.dllName = new_dll
                    manifest.optiscaler.mainDllPath = new_path
                    for i, fp in ipairs(manifest.optiscaler.files or {}) do
                        if norm_path(fp):lower() == norm_path(old_path):lower() then
                            manifest.optiscaler.files[i] = new_path
                        end
                    end
                    if type(manifest.optiscaler.backups) == "table" then
                        local remaining = {}
                        for _, b in ipairs(manifest.optiscaler.backups) do
                            if norm_path(b.originalPath):lower() == norm_path(old_path):lower() and fs.exists(b.backupPath) then
                                local ok_cp = pcall(fs.copy, b.backupPath, b.originalPath)
                                if ok_cp then pcall(fs.remove, b.backupPath) end
                            else
                                remaining[#remaining + 1] = b
                            end
                        end
                        manifest.optiscaler.backups = remaining
                    end
                    save_manifest(plugin_dir, game_key, manifest)
                end
            end
        end
    end

    if target_dir ~= "" and fs.exists(fs.join(target_dir, "OptiScaler.ini")) then
        update_ini_keys(fs.join(target_dir, "OptiScaler.ini"), build_ini_updates_from_config(ugame))
    end

    return M.get_game_status(plugin_dir, cfg, game_key, entry, install_dir, false)
end

function M.install_optiscaler(plugin_dir, cfg, game_key, entry, install_dir)
    local uglobal = M.ensure_upscaler_defaults(cfg)
    local ugame = M.ensure_game_upscaler_entry(entry)
    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = (ugame.selectedExe ~= "" and fs.exists(ugame.selectedExe))
        and ugame.selectedExe
        or (candidates[1] and candidates[1].path or "")
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    if target_dir == "" or not fs.is_directory(target_dir) then
        return false, "Could not locate target game executable folder."
    end

    local dll_name = sanitize_dll_name(ugame.dllName, "dxgi.dll")
    local pre_st = detect_installed_state(plugin_dir, game_key, target_dir, ugame)
    if pre_st.mfgInstalled and dll_name:lower() == pre_st.mfgProxyDll:lower() then
        return false, dll_name .. " is currently occupied by MFG Unlocker. Change OptiScaler's DLL name first."
    end

    local prev_manifest = load_manifest(plugin_dir, game_key)
    if prev_manifest.optiscaler then
        M.remove_optiscaler(plugin_dir, cfg, game_key, entry, install_dir)
    end

    local ok_cache, rel, cerr = ensure_release_cached(plugin_dir, "optiscaler", uglobal.optiscalerRepo, false)
    if not ok_cache or not rel then
        return false, cerr or "Failed to fetch OptiScaler release"
    end

    local files = {}
    local dirs = {}
    local backups = {}

    copy_dir_tree_tracked(rel.extractedRoot, target_dir, true, dll_name, plugin_dir, game_key, files, dirs, backups)

    local archive_root = fs.join(get_cache_root(plugin_dir), "optiscaler", sanitize_tag_folder(rel.tag))
    if fs.is_directory(archive_root) and norm_path(archive_root):lower() ~= norm_path(rel.extractedRoot):lower() then
        local opt_sub_src = fs.join(archive_root, "OptiScaler")
        if fs.is_directory(opt_sub_src) and norm_path(opt_sub_src):lower() ~= norm_path(rel.extractedRoot):lower() then
            local opt_sub_dst = fs.join(target_dir, "OptiScaler")
            local existed = fs.is_directory(opt_sub_dst)
            copy_dir_tree_tracked(opt_sub_src, opt_sub_dst, false, nil, plugin_dir, game_key, files, dirs, backups)
            if not existed then
                dirs[#dirs + 1] = opt_sub_dst
            end
        end
    end

    if not has_tracked_file_named(files, "nvngx_dlss.dll") then
        local dlss_candidates = {
            fs.is_directory(archive_root) and find_file_recursive(archive_root, "nvngx_dlss.dll", 0) or nil,
            fs.join(get_cache_root(plugin_dir), "optiscaler", "nvngx_dlss.dll"),
            fs.join(get_cache_root(plugin_dir), "nvngx_dlss.dll"),
        }
        for _, cand in ipairs(dlss_candidates) do
            if type(cand) == "string" and cand ~= "" and fs.exists(cand) then
                copy_single_file_tracked(
                    cand,
                    fs.join(target_dir, "nvngx_dlss.dll"),
                    "nvngx_dlss.dll",
                    plugin_dir,
                    game_key,
                    files,
                    backups
                )
                break
            end
        end
    end

    local ini_path = fs.join(target_dir, "OptiScaler.ini")
    update_ini_keys(ini_path, build_ini_updates_from_config(ugame))
    local ini_tracked = false
    for _, fp in ipairs(files) do
        if norm_path(fp):lower() == norm_path(ini_path):lower() then
            ini_tracked = true
            break
        end
    end
    if not ini_tracked then
        files[#files + 1] = ini_path
    end

    local manifest = load_manifest(plugin_dir, game_key)
    manifest.optiscaler = {
        version = rel.tag,
        displayVersion = rel.displayTag or derive_optiscaler_display_tag(uglobal.optiscalerRepo, rel.tag, rel.assetName),
        repo = rel.repo or uglobal.optiscalerRepo,
        targetDir = target_dir,
        dllName = dll_name,
        mainDllPath = fs.join(target_dir, dll_name),
        files = files,
        dirs = dirs,
        backups = backups,
        installedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    }
    save_manifest(plugin_dir, game_key, manifest)
    return true, nil
end

function M.remove_optiscaler(plugin_dir, cfg, game_key, entry, install_dir)
    local manifest = load_manifest(plugin_dir, game_key)
    local opt = manifest.optiscaler
    if opt then
        for _, fp in ipairs(opt.files or {}) do
            if type(fp) == "string" and fs.exists(fp) then
                pcall(fs.remove, fp)
            end
        end
        for i = #(opt.dirs or {}), 1, -1 do
            local dp = opt.dirs[i]
            if type(dp) == "string" and fs.is_directory(dp) and fs.is_empty(dp) then
                pcall(fs.remove, dp)
            end
        end
        restore_backups_for_section(opt.backups)
        manifest.optiscaler = nil
        save_manifest(plugin_dir, game_key, manifest)
        return true, nil
    end

    local ugame = M.ensure_game_upscaler_entry(entry)
    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = (ugame.selectedExe ~= "" and fs.exists(ugame.selectedExe))
        and ugame.selectedExe
        or (candidates[1] and candidates[1].path or "")
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir
    if target_dir ~= "" and fs.is_directory(target_dir) then
        pcall(fs.remove, fs.join(target_dir, "OptiScaler.ini"))
        local fallback_dll = fs.join(target_dir, ugame.dllName or "dxgi.dll")
        if fs.exists(fallback_dll) then
            pcall(fs.remove, fallback_dll)
        end
    end
    return true, nil
end

function M.install_mfg(plugin_dir, cfg, game_key, entry, install_dir, requested_dll)
    local uglobal = M.ensure_upscaler_defaults(cfg)
    local ugame = M.ensure_game_upscaler_entry(entry)
    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = (ugame.selectedExe ~= "" and fs.exists(ugame.selectedExe))
        and ugame.selectedExe
        or (candidates[1] and candidates[1].path or "")
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    if target_dir == "" or not fs.is_directory(target_dir) then
        return false, "Could not locate target game executable folder."
    end

    local proxy_dll = sanitize_dll_name(requested_dll or ugame.mfgProxyDll, "version.dll")
    local st = detect_installed_state(plugin_dir, game_key, target_dir, ugame)

    if st.optiscalerInstalled and proxy_dll:lower() == st.activeDllName:lower() then
        return false, proxy_dll .. " is currently occupied by OptiScaler. Choose another proxy DLL name."
    end

    local dst_path = fs.join(target_dir, proxy_dll)
    local replacing_same_mfg = st.mfgInstalled and st.mfgProxyDll:lower() == proxy_dll:lower()
    if fs.exists(dst_path) and not replacing_same_mfg then
        return false, proxy_dll .. " already exists in the game folder (original game file). Choose an unoccupied proxy name."
    end

    if st.mfgInstalled and st.mfgFilePath ~= "" and norm_path(st.mfgFilePath):lower() ~= norm_path(dst_path):lower() then
        pcall(fs.remove, st.mfgFilePath)
    end

    local ok_cache, rel, cerr = ensure_release_cached(plugin_dir, "mfg", uglobal.mfgRepo, false)
    if not ok_cache or not rel then
        return false, cerr or "Failed to fetch MFG-Unlocker release"
    end

    local src_bin = find_file_recursive(rel.extractedRoot, "mfgunlocker.dll", 0) or rel.primaryBinary
    if not src_bin or not fs.exists(src_bin) then
        return false, "MFGUnlocker.dll missing from cached release"
    end

    pcall(fs.remove, dst_path)
    local ok_cp, cp_err = pcall(fs.copy, src_bin, dst_path)
    if not ok_cp or not fs.exists(dst_path) then
        return false, "Failed to copy " .. proxy_dll .. ": " .. tostring(cp_err)
    end

    ugame.mfgProxyDll = proxy_dll
    local sha, size_bytes = register_mfg_binary_hash(plugin_dir, dst_path, rel.tag)
    local mfg_st = load_mfg_state(plugin_dir)
    mfg_st.games[game_key] = {
        targetDir = target_dir,
        proxyDllName = proxy_dll,
        mainFilePath = dst_path,
        sha256 = sha or rel.primarySha256 or "",
        sizeBytes = size_bytes,
        version = rel.tag,
        repo = uglobal.mfgRepo,
        installedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    }
    save_mfg_state(plugin_dir, mfg_st)
    return true, nil
end

function M.rename_mfg(plugin_dir, cfg, game_key, entry, install_dir, requested_dll)
    local ugame = M.ensure_game_upscaler_entry(entry)
    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = (ugame.selectedExe ~= "" and fs.exists(ugame.selectedExe))
        and ugame.selectedExe
        or (candidates[1] and candidates[1].path or "")
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    if target_dir == "" or not fs.is_directory(target_dir) then
        return false, "Could not locate target game executable folder."
    end

    local new_dll = sanitize_dll_name(requested_dll, "version.dll")
    local st = detect_installed_state(plugin_dir, game_key, target_dir, ugame)
    if not st.mfgInstalled or st.mfgFilePath == "" or not fs.exists(st.mfgFilePath) then
        return false, "MFGUnlocker is not currently active in this game folder."
    end
    if st.mfgProxyDll:lower() == new_dll:lower() then
        ugame.mfgProxyDll = new_dll
        return true, nil
    end
    if st.optiscalerInstalled and new_dll:lower() == st.activeDllName:lower() then
        return false, new_dll .. " is currently occupied by OptiScaler. Choose another proxy DLL name."
    end

    local dst_path = fs.join(target_dir, new_dll)
    if fs.exists(dst_path) then
        return false, new_dll .. " already exists in the game folder (original game file). Cannot overwrite."
    end

    local ok_rn = pcall(fs.rename, st.mfgFilePath, dst_path)
    if not ok_rn or not fs.exists(dst_path) then
        local ok_cp, cp_err = pcall(fs.copy, st.mfgFilePath, dst_path)
        if not ok_cp or not fs.exists(dst_path) then
            return false, "Failed to rename MFG proxy DLL: " .. tostring(cp_err)
        end
        pcall(fs.remove, st.mfgFilePath)
    end

    ugame.mfgProxyDll = new_dll
    local mfg_st = load_mfg_state(plugin_dir)
    local rec = type(mfg_st.games[game_key]) == "table" and mfg_st.games[game_key] or {}
    rec.targetDir = target_dir
    rec.proxyDllName = new_dll
    rec.mainFilePath = dst_path
    rec.sha256 = st.mfgSha256 ~= "" and st.mfgSha256 or rec.sha256 or ""
    rec.sizeBytes = st.mfgSizeBytes > 0 and st.mfgSizeBytes or rec.sizeBytes or 0
    rec.version = st.mfgVersion ~= "" and st.mfgVersion or rec.version or "v1.7.3"
    mfg_st.games[game_key] = rec
    save_mfg_state(plugin_dir, mfg_st)
    return true, nil
end

function M.remove_mfg(plugin_dir, cfg, game_key, entry, install_dir, clean_logs)
    local ugame = M.ensure_game_upscaler_entry(entry)
    local candidates = M.detect_game_binaries(install_dir)
    local target_exe = (ugame.selectedExe ~= "" and fs.exists(ugame.selectedExe))
        and ugame.selectedExe
        or (candidates[1] and candidates[1].path or "")
    local target_dir = target_exe ~= "" and fs.parent_path(target_exe) or install_dir

    local st = detect_installed_state(plugin_dir, game_key, target_dir, ugame)
    if st.mfgInstalled and st.mfgFilePath ~= "" and fs.exists(st.mfgFilePath) then
        pcall(fs.remove, st.mfgFilePath)
    end

    local mfg_st = load_mfg_state(plugin_dir)
    local rec = mfg_st.games[game_key]
    if type(rec) == "table" and type(rec.mainFilePath) == "string" and rec.mainFilePath ~= "" and fs.exists(rec.mainFilePath) then
        pcall(fs.remove, rec.mainFilePath)
    end
    mfg_st.games[game_key] = nil
    save_mfg_state(plugin_dir, mfg_st)

    -- Clean optional RTXMFG-*.log files while strictly preserving RTXMFG-Universal.json
    if clean_logs ~= false and target_dir ~= "" and fs.is_directory(target_dir) then
        local ok_list, entries = pcall(fs.list, target_dir)
        if ok_list and type(entries) == "table" then
            for _, e in ipairs(entries) do
                if not e.is_directory then
                    local lower = tostring(e.name or ""):lower()
                    if lower:match("^rtxmfg%-.*%.log$") then
                        pcall(fs.remove, e.path)
                    end
                end
            end
        end
    end

    return true, nil
end

return M
