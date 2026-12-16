import * as React from 'react';
import { createPortal } from 'react-dom';
import {
    ExternalLinkIcon,
    FileDocIcon,
    KeyboardIcon,
    OpenFolderIcon,
    PlayTriangleIcon,
    RefreshIcon,
} from './icons';
import {
    formatBytes,
    GameContext,
    installOptiScaler,
    InstallModeOption,
    launchSteamUri,
    openUrlInChrome,
    OptiScalerVersionProfile,
    removeOptiScaler,
    UpscalerGameState,
} from './types';
import { useUpscalerController } from './useUpscalerController';

const OPTISCALER_NIGHTLY_RELEASES_URL = 'https://github.com/optiscaler/OptiScaler-nightly/releases';

const FALLBACK_VERSIONS: OptiScalerVersionProfile[] = [
    {
        id: '47e134cb-20260913',
        label: 'OptiScaler v10.0.0-dev (47e134cb) · Build 20260913_161523 (Recommended)',
        shortLabel: 'OptiScaler v10.0.0-dev (47e134cb) · 20260913_161523',
        description: 'Classic 2-Column UI · Neural Rendering · RTX 40 MFG unlock (2X-6X)',
        tag: 'nightly-20260913',
        commitHash: '47e134cb',
        buildTimestamp: '20260913_161523',
        repo: 'optiscaler/OptiScaler-nightly',
        assetName: 'OptiScaler_v10.0.0-pre1_20260913.7z',
        htmlUrl: 'https://github.com/optiscaler/OptiScaler-nightly/releases/tag/nightly-20260913',
        cached: false,
        cacheSource: 'github',
        recommended: true,
    },
    {
        id: 'nightly-latest',
        label: 'Latest Nightly (v10.0.0-dev · Tabbed UI)',
        shortLabel: 'OptiScaler v10.0.0-dev (Latest Nightly)',
        description: 'OptiScaler-nightly · Latest Build (20261212+ Tabbed UI)',
        tag: 'nightly-latest',
        commitHash: 'latest',
        buildTimestamp: '20261212+',
        repo: 'optiscaler/OptiScaler-nightly',
        assetName: '',
        htmlUrl: OPTISCALER_NIGHTLY_RELEASES_URL,
        cached: false,
        cacheSource: 'github',
        recommended: false,
    },
    {
        id: 'v0.9.5-final',
        label: 'v0.9.5-final (Stable)',
        shortLabel: 'OptiScaler v0.9.5-final (Stable)',
        description: 'OptiScaler v0.9.5-final (Stable Maintenance Release)',
        tag: 'v0.9.5',
        commitHash: 'v0.9.5',
        buildTimestamp: '20261116',
        repo: 'optiscaler/OptiScaler',
        assetName: 'Optiscaler_0.9.5-final.20261116.7z',
        htmlUrl: 'https://github.com/optiscaler/OptiScaler/releases/tag/v0.9.5',
        cached: false,
        cacheSource: 'github',
        recommended: false,
    },
];

const INSTALL_MODES: Array<{ value: InstallModeOption; label: string }> = [
    { value: 'optiscaler', label: 'OptiScaler' },
    { value: 'dx12', label: 'DX12' },
    { value: 'dx11', label: 'DX11 - 10' },
    { value: 'dx9', label: 'DX9' },
    { value: 'vulkan', label: 'Vulkan' },
];

const SHORTCUT_OPTIONS = [
    { value: '0x08', label: 'Backspace' },
    { value: '0x2d', label: 'Insert' },
    { value: '0x24', label: 'Home' },
    { value: '0x23', label: 'End' },
    { value: '0x79', label: 'F10' },
];

const PRESET_DLL_OPTIONS = [
    'dxgi.dll',
    'version.dll',
    'winmm.dll',
    'd3d12.dll',
    'dbghelp.dll',
    'winhttp.dll',
];

function getShortcutLabel(code: string | undefined): string {
    const norm = String(code || '0x08').toLowerCase();
    const match = SHORTCUT_OPTIONS.find((opt) => opt.value === norm);
    return match ? match.label : 'Backspace';
}

export interface DedicatedUpscalerModalProps {
    doc: Document;
    game: GameContext;
    upscalerState: UpscalerGameState | null;
    onClose: () => void;
    onUpdated: (next: UpscalerGameState) => void;
}

export const Dlss5Modal: React.FC<DedicatedUpscalerModalProps> = ({
    doc,
    game,
    upscalerState: propState,
    onClose,
    onUpdated,
}) => {
    const ctrl = useUpscalerController(doc, game, propState, onClose, onUpdated);
    const {
        state,
        setState,
        loading,
        busyAction,
        setBusyAction,
        infoMsg,
        setInfoMsg,
        errorMsg,
        setErrorMsg,
        loadStatus,
        applyPatch,
        handleBrowseExe,
        handleOpenTargetFolder,
    } = ctrl;

    const [dllAccordionOpen, setDllAccordionOpen] = React.useState(false);
    const [showDetails, setShowDetails] = React.useState(false);
    const [presetDllDraft, setPresetDllDraft] = React.useState(
        propState?.status?.activeDllName || propState?.settings?.dllName || 'dxgi.dll',
    );
    const [customDllInput, setCustomDllInput] = React.useState('');

    React.useEffect(() => {
        if (!state) return;
        const active = (state.status.activeDllName || state.settings.dllName || 'dxgi.dll').toLowerCase();
        if (PRESET_DLL_OPTIONS.includes(active)) {
            setPresetDllDraft(active);
        } else {
            setPresetDllDraft('dxgi.dll');
        }
    }, [state?.status.activeDllName, state?.settings.dllName]);

    const versions = state?.versions && state.versions.length > 0 ? state.versions : FALLBACK_VERSIONS;
    const selectedVersionId = state?.settings?.selectedVersion || '47e134cb-20260913';
    const selectedProfile = versions.find((v) => v.id === selectedVersionId) ?? versions[0];

    const handleInstall = async (targetVersionId = selectedVersionId) => {
        setBusyAction('install_opti');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await installOptiScaler(game, targetVersionId);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                setInfoMsg(
                    `Installed ${res.status.optiscalerDisplayVersion || res.status.optiscalerVersion} (${res.status.activeDllName}) into ${res.targetDir}`,
                );
            } else {
                setErrorMsg(res.error ?? 'Failed to install OptiScaler.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to install OptiScaler.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleRemove = async () => {
        setBusyAction('remove_opti');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await removeOptiScaler(game);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                setInfoMsg('Removed DLSS 5 (OptiScaler) cleanly and restored any original files.');
            } else {
                setErrorMsg(res.error ?? 'Failed to remove OptiScaler.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to remove OptiScaler.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleLaunchGame = async () => {
        const res = await launchSteamUri(`steam://rungameid/${game.appId}`);
        if (!res.ok) {
            setErrorMsg(res.error ?? 'Failed to launch game via Steam.');
        }
    };

    const handleOpenRepo = async () => {
        const url = selectedProfile?.htmlUrl || state?.releases?.optiscaler?.htmlUrl || OPTISCALER_NIGHTLY_RELEASES_URL;
        const res = await openUrlInChrome(url);
        if (!res.ok) {
            setErrorMsg(res.error ?? 'Failed to open link in Google Chrome.');
        }
    };

    const st = state?.status;
    const cfg = state?.settings;
    const isBusy = busyAction !== null;
    const activeApiLabel = cfg?.api === 'vulkan' ? 'Vulkan' : 'DirectX 12';
    const activeDll = st?.activeDllName || cfg?.dllName || 'dxgi.dll';

    const installedLabel = st?.optiscalerInstalled
        ? st.optiscalerDisplayVersion ||
          (st.optiscalerCommitHash
              ? `OptiScaler v10.0.0-dev (${st.optiscalerCommitHash})${st.optiscalerBuildTimestamp ? ` · ${st.optiscalerBuildTimestamp}` : ''}`
              : st.optiscalerVersion || 'OptiScaler')
        : '';

    const versionMismatch =
        Boolean(st?.optiscalerInstalled) &&
        Boolean(selectedProfile) &&
        st?.optiscalerVersionId !== selectedProfile.id;

    const commitTagBadge = selectedProfile
        ? selectedProfile.commitHash && selectedProfile.buildTimestamp
            ? `${selectedProfile.commitHash} · ${selectedProfile.buildTimestamp}`
            : selectedProfile.tag || selectedProfile.id
        : '47e134cb · 20260913_161523';

    return createPortal(
        <div
            className="dmm-modal-backdrop"
            onClick={(ev) => {
                if (ev.target === ev.currentTarget) onClose();
            }}
        >
            <div className="dmm-modal" role="dialog" aria-modal="true" aria-label="DLSS 5 Manager">
                {/* Header */}
                <div className="dmm-dlss-header">
                    <div className="dmm-dlss-header-top">
                        <h2 className="dmm-dlss-title">{game.title}</h2>
                        <button
                            type="button"
                            className="dmm-close-red-btn"
                            onClick={onClose}
                            title="Close"
                            aria-label="Close"
                        >
                            ✕
                        </button>
                    </div>
                    <div className="dmm-dlss-header-sub">
                        <div className="dmm-dlss-header-left">
                            <button
                                type="button"
                                className="dmm-icon-pill-btn"
                                disabled={isBusy}
                                onClick={() => void loadStatus(true)}
                                title="Refresh OptiScaler releases from GitHub"
                                aria-label="Refresh nightly releases"
                            >
                                <RefreshIcon spinning={busyAction === 'fetch'} size={14} />
                            </button>
                            <span className="dmm-adv-badge">ADVANCED MODE</span>
                        </div>

                        <button
                            type="button"
                            className="dmm-repo-pill-btn"
                            onClick={() => void handleOpenRepo()}
                            title="Open OptiScaler release page in Google Chrome"
                        >
                            <span>Repo</span>
                            <ExternalLinkIcon size={11} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="dmm-modal-body">
                    {errorMsg && <div className="dmm-error-banner">{errorMsg}</div>}
                    {infoMsg && <div className="dmm-info-banner">{infoMsg}</div>}

                    {/* Game Executable Card */}
                    <div className="dmm-card">
                        <div className="dmm-exe-row">
                            <div className="dmm-exe-meta">
                                <span className="dmm-card-label">GAME EXECUTABLE</span>
                                <div className="dmm-exe-path" title={state?.targetExe || ''}>
                                    {loading
                                        ? 'Scanning game directory…'
                                        : state?.targetExe || 'No executable detected — click Change .exe below'}
                                </div>
                            </div>
                            {(state?.candidates.length ?? 0) > 0 && (
                                <div className="dmm-exe-select-wrap" title="Switch detected game executable">
                                    <span className="dmm-exe-select-btn" aria-hidden="true">▾</span>
                                    <select
                                        className="dmm-exe-select-native"
                                        value={state?.targetExe || ''}
                                        disabled={isBusy}
                                        onChange={(ev) =>
                                            void applyPatch(
                                                { selectedExe: ev.target.value },
                                                'Switched target game executable.',
                                            )
                                        }
                                    >
                                        {state?.candidates.map((c) => (
                                            <option key={c.path} value={c.path}>
                                                {c.relPath} ({formatBytes(c.sizeBytes)})
                                            </option>
                                        ))}
                                        {state?.targetExe &&
                                            !state.candidates.some(
                                                (c) => c.path.toLowerCase() === state.targetExe.toLowerCase(),
                                            ) && <option value={state.targetExe}>{state.targetExe}</option>}
                                    </select>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Interactive OPTISCALER VERSION Selector Card */}
                    <div className="dmm-card">
                        <div className="dmm-card-head">
                            <span className="dmm-card-label">OPTISCALER VERSION</span>
                            <div className="dmm-version-badges">
                                <span className={selectedProfile?.cached ? 'dmm-badge-cached' : 'dmm-badge-download'}>
                                    {selectedProfile?.cached ? 'Cached' : 'GitHub Download'}
                                </span>
                                <span className="dmm-badge-commit" title={selectedProfile?.assetName || ''}>
                                    {commitTagBadge}
                                </span>
                            </div>
                        </div>

                        <div className="dmm-version-wrap">
                            <select
                                className="dmm-select"
                                style={{ width: '100%' }}
                                value={selectedProfile?.id || selectedVersionId}
                                disabled={isBusy}
                                onChange={(ev) => {
                                    const nextId = ev.target.value;
                                    const picked = versions.find((v) => v.id === nextId);
                                    void applyPatch(
                                        { selectedVersion: nextId },
                                        picked ? `Selected ${picked.shortLabel}` : 'Updated OptiScaler build profile.',
                                    );
                                }}
                            >
                                {versions.map((ver) => (
                                    <option key={ver.id} value={ver.id}>
                                        {ver.label}
                                    </option>
                                ))}
                            </select>

                            {selectedProfile?.description && (
                                <div className="dmm-caption">{selectedProfile.description}</div>
                            )}
                        </div>
                    </div>

                    {/* Install Mode & Pill Switches Card */}
                    <div className="dmm-card">
                        <div className="dmm-card-head">
                            <span className="dmm-card-label">INSTALL MODE</span>
                            <div className="dmm-tags-row">
                                <span className="dmm-tag-pill">{activeApiLabel}</span>
                                <span className="dmm-tag-pill">64-bit</span>
                                <span className="dmm-tag-pill">DLSS</span>
                            </div>
                        </div>

                        <div className="dmm-seg-track">
                            {INSTALL_MODES.map((mode) => {
                                const isActive = (cfg?.installMode || 'optiscaler') === mode.value;
                                return (
                                    <button
                                        key={mode.value}
                                        type="button"
                                        className={`dmm-seg-tab ${isActive ? 'dmm-seg-tab--active' : ''}`}
                                        disabled={isBusy}
                                        onClick={() =>
                                            void applyPatch(
                                                { installMode: mode.value },
                                                `Install mode set to ${mode.label}`,
                                            )
                                        }
                                    >
                                        {mode.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="dmm-switch-row">
                            <span className="dmm-switch-label">API</span>
                            <div className="dmm-switch-track">
                                <button
                                    type="button"
                                    className={`dmm-switch-pill ${cfg?.api !== 'vulkan' ? 'dmm-switch-pill--active' : ''}`}
                                    disabled={isBusy}
                                    onClick={() => void applyPatch({ api: 'dx12' }, 'Set API to DirectX 12')}
                                >
                                    <span>DirectX 12</span>
                                    {cfg?.api !== 'vulkan' && <span className="dmm-green-dot" />}
                                </button>
                                <button
                                    type="button"
                                    className={`dmm-switch-pill ${cfg?.api === 'vulkan' ? 'dmm-switch-pill--active' : ''}`}
                                    disabled={isBusy}
                                    onClick={() => void applyPatch({ api: 'vulkan' }, 'Set API to Vulkan')}
                                >
                                    <span>Vulkan</span>
                                    {cfg?.api === 'vulkan' && <span className="dmm-green-dot" />}
                                </button>
                            </div>
                        </div>

                        <div className="dmm-switch-row">
                            <span className="dmm-switch-label">MODEL</span>
                            <div className="dmm-switch-track">
                                <button
                                    type="button"
                                    className={`dmm-switch-pill ${cfg?.model !== 'old' ? 'dmm-switch-pill--active' : ''}`}
                                    disabled={isBusy}
                                    onClick={() =>
                                        void applyPatch({ model: 'new' }, 'DLSS Model set to New (Preset Override)')
                                    }
                                >
                                    <span>New</span>
                                    {cfg?.model !== 'old' && <span className="dmm-green-dot" />}
                                </button>
                                <button
                                    type="button"
                                    className={`dmm-switch-pill ${cfg?.model === 'old' ? 'dmm-switch-pill--active' : ''}`}
                                    disabled={isBusy}
                                    onClick={() => void applyPatch({ model: 'old' }, 'DLSS Model set to Old (Auto)')}
                                >
                                    <span>Old</span>
                                    {cfg?.model === 'old' && <span className="dmm-green-dot" />}
                                </button>
                            </div>
                        </div>

                        <div className="dmm-caption">
                            OptiScaler hooks the game directly. ReShade is not used.
                        </div>
                    </div>

                    {/* Change Key Card */}
                    <div className="dmm-card">
                        <div className="dmm-card-icon-head">
                            <span className="dmm-green-icon-box">
                                <KeyboardIcon size={15} />
                            </span>
                            <span className="dmm-card-label">CHANGE KEY</span>
                        </div>

                        <div className="dmm-key-inner-row">
                            <span className="dmm-key-name">OptiScaler menu</span>
                            <div className="dmm-key-pill-wrap">
                                <span className="dmm-key-cap">{getShortcutLabel(cfg?.shortcutKey)}</span>
                                <span className="dmm-key-change-label">CHANGE ⌄</span>
                                <select
                                    className="dmm-key-select-native"
                                    value={SHORTCUT_OPTIONS.some((o) => o.value === cfg?.shortcutKey) ? cfg?.shortcutKey : '0x08'}
                                    disabled={isBusy}
                                    onChange={(ev) =>
                                        void applyPatch(
                                            { shortcutKey: ev.target.value },
                                            `ShortcutKey updated to ${getShortcutLabel(ev.target.value)}`,
                                        )
                                    }
                                >
                                    {SHORTCUT_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Collapsible Change the DLL name Accordion */}
                    <div className="dmm-card">
                        <button
                            type="button"
                            className="dmm-accordion-head"
                            onClick={() => setDllAccordionOpen((v) => !v)}
                        >
                            <span className="dmm-accordion-title-wrap">
                                <span className="dmm-accordion-icon">
                                    <FileDocIcon size={14} />
                                </span>
                                <span className="dmm-accordion-title">Change the DLL name</span>
                            </span>
                            <span className="dmm-caption">{dllAccordionOpen ? '▲' : '▼'}</span>
                        </button>

                        {dllAccordionOpen && (
                            <>
                                <div className="dmm-caption">
                                    The name OptiScaler, ReShade or the AMD payload is loaded as. The install picks it
                                    automatically - change it only if the game or another tool needs a different one.
                                </div>

                                <div className="dmm-card-head">
                                    <span className="dmm-card-label">OPTISCALER</span>
                                    <span className="dmm-now-badge">Now {activeDll}</span>
                                </div>

                                <div className="dmm-dll-form-row">
                                    <select
                                        className="dmm-select"
                                        style={{ flex: 1 }}
                                        value={presetDllDraft}
                                        disabled={isBusy}
                                        onChange={(ev) => setPresetDllDraft(ev.target.value)}
                                    >
                                        {PRESET_DLL_OPTIONS.map((dll) => (
                                            <option key={dll} value={dll}>
                                                {dll}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        className="dmm-btn"
                                        disabled={isBusy}
                                        onClick={() =>
                                            void applyPatch(
                                                { dllName: presetDllDraft },
                                                `OptiScaler DLL set to ${presetDllDraft}`,
                                            )
                                        }
                                    >
                                        Apply
                                    </button>
                                </div>

                                <span className="dmm-caption">Your own name</span>

                                <form
                                    className="dmm-dll-form-row"
                                    onSubmit={(ev) => {
                                        ev.preventDefault();
                                        const raw = customDllInput.trim().replace(/\.dll$/i, '');
                                        if (!raw) {
                                            setErrorMsg('Type a custom DLL name before clicking Apply.');
                                            return;
                                        }
                                        const finalName = `${raw}.dll`;
                                        void applyPatch(
                                            { dllName: finalName },
                                            `OptiScaler DLL set to ${finalName}`,
                                        );
                                        setCustomDllInput('');
                                    }}
                                >
                                    <div className="dmm-custom-input-wrap">
                                        <input
                                            type="text"
                                            className="dmm-custom-input"
                                            placeholder="type a name"
                                            value={customDllInput}
                                            disabled={isBusy}
                                            onChange={(ev) => setCustomDllInput(ev.target.value)}
                                        />
                                        <span className="dmm-dll-ext-pill">.dll</span>
                                    </div>
                                    <button
                                        type="submit"
                                        className="dmm-btn"
                                        disabled={isBusy || customDllInput.trim().length === 0}
                                    >
                                        Apply
                                    </button>
                                </form>
                            </>
                        )}
                    </div>

                    {/* Status Bar */}
                    <div className="dmm-status-card">
                        <div className="dmm-status-row">
                            <span className={st?.optiscalerInstalled ? 'dmm-status-text--ok' : 'dmm-status-text--idle'}>
                                {st?.optiscalerInstalled
                                    ? `Installed: ${installedLabel} as ${activeDll}`
                                    : `${activeApiLabel} · OptiScaler not installed`}
                            </span>
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--sm"
                                onClick={() => setShowDetails((v) => !v)}
                            >
                                DETAILS
                            </button>
                        </div>

                        {showDetails && (
                            <div className="dmm-details-drawer">
                                <div>Target Dir: {state?.targetDir || state?.installDir || 'Unavailable'}</div>
                                <div>Installed Build: {st?.optiscalerInstalled ? installedLabel : 'Not installed'}</div>
                                <div>Version ID: {st?.optiscalerVersionId || (st?.optiscalerInstalled ? 'External' : 'None')}</div>
                                <div>
                                    Commit / Build: {st?.optiscalerCommitHash || '—'}
                                    {st?.optiscalerBuildTimestamp ? ` · ${st.optiscalerBuildTimestamp}` : ''}
                                </div>
                                <div>Active Proxy DLL: {activeDll}</div>
                                <div>Tracked Files: {st?.optiscalerFileCount ?? 0}</div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom Footer */}
                <div className="dmm-footer">
                    <div className="dmm-footer-left">
                        <button
                            type="button"
                            className="dmm-btn dmm-btn--icon-sq"
                            disabled={!state?.targetDir && !state?.installDir}
                            onClick={() => void handleOpenTargetFolder()}
                            title="Open game folder in Windows Explorer"
                            aria-label="Open Folder"
                        >
                            <OpenFolderIcon size={15} />
                        </button>
                        <button
                            type="button"
                            className="dmm-btn"
                            disabled={isBusy}
                            onClick={() => void handleBrowseExe()}
                        >
                            Change .exe
                        </button>
                        <button
                            type="button"
                            className="dmm-btn"
                            onClick={() => void handleLaunchGame()}
                        >
                            <span style={{ color: '#4ade80', display: 'inline-flex' }}>
                                <PlayTriangleIcon size={11} />
                            </span>
                            <span>Launch</span>
                        </button>
                    </div>

                    <div className="dmm-footer-right">
                        {st?.optiscalerInstalled && versionMismatch && (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--emerald"
                                disabled={isBusy || !state?.targetDir}
                                onClick={() => void handleInstall(selectedVersionId)}
                                title={`Switch to ${selectedProfile?.shortLabel || selectedVersionId}`}
                            >
                                {busyAction === 'install_opti' ? 'Switching…' : 'Switch Build'}
                            </button>
                        )}
                        {st?.optiscalerInstalled ? (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--danger"
                                disabled={isBusy}
                                onClick={() => void handleRemove()}
                            >
                                {busyAction === 'remove_opti' ? 'Removing…' : 'Remove DLSS 5'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--install"
                                disabled={isBusy || !state?.targetDir}
                                onClick={() => void handleInstall(selectedVersionId)}
                            >
                                {busyAction === 'install_opti' ? 'Installing…' : 'Install'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        doc.body,
    );
};
