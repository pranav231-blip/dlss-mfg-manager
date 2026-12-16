import { callable } from '@steambrew/client';

export const NON_STEAM_MIN_ID = 2147483648;
export const NON_STEAM_APP_TYPE = 1073741824;

export interface GameContext {
    appId: number;
    gameKey: string;
    isNonSteam: boolean;
    title: string;
}

export function buildGameKey(appId: number, isNonSteam: boolean): string {
    return isNonSteam ? `shortcut_${appId}` : `steam_${appId}`;
}

export interface UpscalerCandidate {
    path: string;
    relPath: string;
    name: string;
    dir: string;
    sizeBytes: number;
}

export interface UpscalerReleaseInfo {
    repo: string;
    tag: string;
    displayTag?: string;
    publishedAt: string;
    htmlUrl: string;
    assetName: string;
    fetchedAt: string;
    usedFallback?: boolean;
}

export interface MfgDllOccupancy {
    name: string;
    isActiveMfg: boolean;
    occupiedBy: 'optiscaler' | 'game' | null;
}

export interface OptiScalerVersionProfile {
    id: string;
    label: string;
    shortLabel: string;
    description: string;
    tag: string;
    commitHash: string;
    buildTimestamp: string;
    repo: string;
    assetName: string;
    htmlUrl: string;
    cached: boolean;
    cacheSource: 'local-cache' | 'dlss5manager-local' | 'github';
    recommended: boolean;
}

export type InstallModeOption = 'optiscaler' | 'dx12' | 'dx11' | 'dx9' | 'vulkan';

export interface UpscalerGameState {
    ok: boolean;
    gameKey: string;
    installDir: string;
    targetExe: string;
    targetDir: string;
    candidates: UpscalerCandidate[];
    versions: OptiScalerVersionProfile[];
    settings: {
        selectedExe: string;
        selectedVersion: string;
        installMode: InstallModeOption;
        api: 'dx12' | 'vulkan';
        model: 'new' | 'old';
        dllName: string;
        mfgProxyDll: string;
        shortcutKey: string;
        optiscalerRepo: string;
        mfgRepo: string;
    };
    status: {
        optiscalerInstalled: boolean;
        optiscalerVersion: string;
        optiscalerVersionId: string;
        optiscalerCommitHash: string;
        optiscalerBuildTimestamp: string;
        optiscalerDisplayVersion: string;
        optiscalerLatestTag: string;
        optiscalerLatestDisplay: string;
        optiscalerUpdateAvailable: boolean;
        optiscalerFileCount: number;
        activeDllName: string;
        mfgInstalled: boolean;
        mfgVersion: string;
        mfgLatestTag: string;
        mfgUpdateAvailable: boolean;
        mfgProxyDll: string;
        mfgFilePath: string;
        mfgSizeBytes: number;
        mfgSha256: string;
        mfgDllStates: Record<string, MfgDllOccupancy>;
        rtxmfgLogCount: number;
        rtxmfgConfigExists: boolean;
        supportedDlls: string[];
        mfgPresetDlls: string[];
    };
    releases?: {
        optiscaler?: UpscalerReleaseInfo | null;
        mfg?: UpscalerReleaseInfo | null;
        errors?: Record<string, string>;
    };
    error?: string;
}

export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let val = bytes;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
        val /= 1024;
        idx += 1;
    }
    return idx === 0 ? `${Math.round(val)} B` : `${val.toFixed(1)} ${units[idx]}`;
}

function toArray<T>(val: unknown): T[] {
    if (Array.isArray(val)) return val as T[];
    if (val && typeof val === 'object') return Object.values(val) as T[];
    return [];
}

function normalizeInstallMode(raw: unknown): InstallModeOption {
    const val = String(raw ?? 'optiscaler').toLowerCase();
    if (val === 'dx12' || val === 'dx11' || val === 'dx9' || val === 'vulkan') return val;
    return 'optiscaler';
}

function normalizeMfgDllStates(raw: unknown): Record<string, MfgDllOccupancy> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, MfgDllOccupancy> = {};
    for (const [k, v] of Object.entries(raw as Record<string, any>)) {
        const occ = v?.occupiedBy === 'optiscaler' || v?.occupiedBy === 'game' ? v.occupiedBy : null;
        out[k.toLowerCase()] = {
            name: String(v?.name ?? k).toLowerCase(),
            isActiveMfg: Boolean(v?.isActiveMfg),
            occupiedBy: occ,
        };
    }
    return out;
}

function normalizeVersionProfiles(raw: unknown): OptiScalerVersionProfile[] {
    return toArray<OptiScalerVersionProfile>(raw).map((v) => {
        const src = String(v?.cacheSource ?? 'github');
        const cacheSource: OptiScalerVersionProfile['cacheSource'] =
            src === 'local-cache' || src === 'dlss5manager-local' ? src : 'github';
        return {
            id: String(v?.id ?? ''),
            label: String(v?.label ?? v?.id ?? ''),
            shortLabel: String(v?.shortLabel ?? v?.label ?? ''),
            description: String(v?.description ?? ''),
            tag: String(v?.tag ?? ''),
            commitHash: String(v?.commitHash ?? ''),
            buildTimestamp: String(v?.buildTimestamp ?? ''),
            repo: String(v?.repo ?? 'optiscaler/OptiScaler-nightly'),
            assetName: String(v?.assetName ?? ''),
            htmlUrl: String(v?.htmlUrl ?? 'https://github.com/optiscaler/OptiScaler-nightly/releases'),
            cached: Boolean(v?.cached),
            cacheSource,
            recommended: Boolean(v?.recommended),
        };
    });
}

function normalizeUpscalerState(raw: any, game: GameContext): UpscalerGameState {
    const st = raw?.status ?? {};
    const cfg = raw?.settings ?? {};
    return {
        ok: Boolean(raw?.ok),
        gameKey: String(raw?.gameKey ?? game.gameKey),
        installDir: String(raw?.installDir ?? ''),
        targetExe: String(raw?.targetExe ?? ''),
        targetDir: String(raw?.targetDir ?? ''),
        candidates: toArray<UpscalerCandidate>(raw?.candidates).map((c) => ({
            path: String(c?.path ?? ''),
            relPath: String(c?.relPath ?? ''),
            name: String(c?.name ?? ''),
            dir: String(c?.dir ?? ''),
            sizeBytes: Number(c?.sizeBytes) || 0,
        })),
        versions: normalizeVersionProfiles(raw?.versions),
        settings: {
            selectedExe: String(cfg?.selectedExe ?? ''),
            selectedVersion: String(cfg?.selectedVersion ?? '47e134cb-20260913'),
            installMode: normalizeInstallMode(cfg?.installMode),
            api: String(cfg?.api ?? 'dx12').toLowerCase() === 'vulkan' ? 'vulkan' : 'dx12',
            model: String(cfg?.model ?? 'new').toLowerCase() === 'old' ? 'old' : 'new',
            dllName: String(cfg?.dllName ?? 'dxgi.dll'),
            mfgProxyDll: String(cfg?.mfgProxyDll ?? 'version.dll'),
            shortcutKey: String(cfg?.shortcutKey ?? '0x08').toLowerCase(),
            optiscalerRepo: String(cfg?.optiscalerRepo ?? 'optiscaler/OptiScaler-nightly'),
            mfgRepo: String(cfg?.mfgRepo ?? 'dashdogy/MFG-Unlocker'),
        },
        status: {
            optiscalerInstalled: Boolean(st?.optiscalerInstalled),
            optiscalerVersion: String(st?.optiscalerVersion ?? ''),
            optiscalerVersionId: String(st?.optiscalerVersionId ?? ''),
            optiscalerCommitHash: String(st?.optiscalerCommitHash ?? ''),
            optiscalerBuildTimestamp: String(st?.optiscalerBuildTimestamp ?? ''),
            optiscalerDisplayVersion: String(st?.optiscalerDisplayVersion ?? ''),
            optiscalerLatestTag: String(st?.optiscalerLatestTag ?? ''),
            optiscalerLatestDisplay: String(st?.optiscalerLatestDisplay ?? 'OptiScaler v10.0.0-dev (47e134cb) · 20260913_161523'),
            optiscalerUpdateAvailable: Boolean(st?.optiscalerUpdateAvailable),
            optiscalerFileCount: Number(st?.optiscalerFileCount) || 0,
            activeDllName: String(st?.activeDllName ?? 'dxgi.dll'),
            mfgInstalled: Boolean(st?.mfgInstalled),
            mfgVersion: String(st?.mfgVersion ?? ''),
            mfgLatestTag: String(st?.mfgLatestTag ?? ''),
            mfgUpdateAvailable: Boolean(st?.mfgUpdateAvailable),
            mfgProxyDll: String(st?.mfgProxyDll ?? ''),
            mfgFilePath: String(st?.mfgFilePath ?? ''),
            mfgSizeBytes: Number(st?.mfgSizeBytes) || 0,
            mfgSha256: String(st?.mfgSha256 ?? ''),
            mfgDllStates: normalizeMfgDllStates(st?.mfgDllStates),
            rtxmfgLogCount: Number(st?.rtxmfgLogCount) || 0,
            rtxmfgConfigExists: Boolean(st?.rtxmfgConfigExists),
            supportedDlls: toArray<string>(st?.supportedDlls).map(String),
            mfgPresetDlls: toArray<string>(st?.mfgPresetDlls).map(String),
        },
        releases: raw?.releases,
        error: typeof raw?.error === 'string' ? raw.error : undefined,
    };
}

const rpcGetGameUpscalerStatus = callable<[{ payload: string }], string>('GetGameUpscalerStatus');
const rpcSaveGameUpscalerConfig = callable<[{ payload: string }], string>('SaveGameUpscalerConfig');
const rpcInstallOptiScaler = callable<[{ payload: string }], string>('InstallOptiScaler');
const rpcRemoveOptiScaler = callable<[{ payload: string }], string>('RemoveOptiScaler');
const rpcInstallMfgUnlocker = callable<[{ payload: string }], string>('InstallMfgUnlocker');
const rpcRenameMfgProxyDll = callable<[{ payload: string }], string>('RenameMfgProxyDll');
const rpcRemoveMfgUnlocker = callable<[{ payload: string }], string>('RemoveMfgUnlocker');
const rpcPickFileDialog = callable<[{ payload: string }], string>('PickFileDialog');
const rpcOpenPathFolder = callable<[{ payload: string }], string>('OpenPathFolder');
const rpcLaunchSteamUri = callable<[{ payload: string }], string>('LaunchSteamUri');
const rpcOpenUrlInChrome = callable<[{ payload: string }], string>('OpenUrlInChrome');

export async function getGameUpscalerStatus(
    game: GameContext,
    fetchReleases = false,
): Promise<UpscalerGameState> {
    const raw = await rpcGetGameUpscalerStatus({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            fetchReleases,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function saveGameUpscalerConfig(
    game: GameContext,
    patch: Partial<UpscalerGameState['settings']>,
): Promise<UpscalerGameState> {
    const raw = await rpcSaveGameUpscalerConfig({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            ...patch,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function installOptiScaler(
    game: GameContext,
    versionId?: string,
): Promise<UpscalerGameState> {
    const raw = await rpcInstallOptiScaler({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            versionId,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function removeOptiScaler(game: GameContext): Promise<UpscalerGameState> {
    const raw = await rpcRemoveOptiScaler({
        payload: JSON.stringify({ gameKey: game.gameKey, title: game.title, isNonSteam: game.isNonSteam }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function installMfgUnlocker(game: GameContext, proxyDll?: string): Promise<UpscalerGameState> {
    const raw = await rpcInstallMfgUnlocker({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            proxyDll,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function renameMfgProxyDll(game: GameContext, proxyDll: string): Promise<UpscalerGameState> {
    const raw = await rpcRenameMfgProxyDll({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            proxyDll,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function removeMfgUnlocker(game: GameContext, cleanLogs = true): Promise<UpscalerGameState> {
    const raw = await rpcRemoveMfgUnlocker({
        payload: JSON.stringify({
            gameKey: game.gameKey,
            title: game.title,
            isNonSteam: game.isNonSteam,
            cleanLogs,
        }),
    });
    return normalizeUpscalerState(JSON.parse(raw), game);
}

export async function pickFileDialog(
    title: string,
    initialDir?: string,
    filterMode: 'exe' | 'all' = 'exe',
): Promise<{ ok: boolean; cancelled?: boolean; path?: string; error?: string }> {
    const raw = await rpcPickFileDialog({
        payload: JSON.stringify({
            title,
            initialDir: initialDir ?? '',
            filterMode,
        }),
    });
    return JSON.parse(raw) as { ok: boolean; cancelled?: boolean; path?: string; error?: string };
}

export async function openPathFolder(
    targetPath: string,
): Promise<{ ok: boolean; path?: string; error?: string }> {
    const raw = await rpcOpenPathFolder({
        payload: JSON.stringify({ path: targetPath }),
    });
    return JSON.parse(raw) as { ok: boolean; path?: string; error?: string };
}

export async function launchSteamUri(uri: string): Promise<{ ok: boolean; error?: string }> {
    const raw = await rpcLaunchSteamUri({
        payload: JSON.stringify({ uri }),
    });
    return JSON.parse(raw) as { ok: boolean; error?: string };
}

export async function openUrlInChrome(url: string): Promise<{ ok: boolean; error?: string }> {
    const raw = await rpcOpenUrlInChrome({
        payload: JSON.stringify({ url }),
    });
    return JSON.parse(raw) as { ok: boolean; error?: string };
}
