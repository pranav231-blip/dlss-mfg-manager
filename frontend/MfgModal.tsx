import * as React from 'react';
import { createPortal } from 'react-dom';
import { DedicatedUpscalerModalProps } from './Dlss5Modal';
import { ExternalLinkIcon, OpenFolderIcon, RefreshIcon, ShieldGuardIcon } from './icons';
import {
    formatBytes,
    installMfgUnlocker,
    openUrlInChrome,
    removeMfgUnlocker,
    renameMfgProxyDll,
} from './types';
import { useUpscalerController } from './useUpscalerController';

const MFG_RELEASES_URL = 'https://github.com/dashdogy/MFG-Unlocker/releases';

const MFG_CHIP_PRESETS = [
    'version.dll',
    'winmm.dll',
    'dbghelp.dll',
    'winhttp.dll',
    'dsound.dll',
    'd3d12.dll',
    'dxgi.dll',
];

function sanitizeCustomDll(raw: string): string {
    const cleaned = raw
        .trim()
        .replace(/[<>:"/\\|?*]/g, '')
        .replace(/\.dll$/i, '');
    if (!cleaned) return '';
    return `${cleaned.toLowerCase()}.dll`;
}

export const MfgModal: React.FC<DedicatedUpscalerModalProps> = ({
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

    const [selectedProxy, setSelectedProxy] = React.useState<string>(
        propState?.status?.mfgProxyDll || propState?.settings?.mfgProxyDll || 'version.dll',
    );
    const [customDllText, setCustomDllText] = React.useState<string>('');
    const [cleanLogsOnRemove, setCleanLogsOnRemove] = React.useState<boolean>(true);

    React.useEffect(() => {
        if (!state) return;
        const current = (state.status.mfgProxyDll || state.settings.mfgProxyDll || 'version.dll').toLowerCase();
        setSelectedProxy(current);
        if (!MFG_CHIP_PRESETS.includes(current)) {
            setCustomDllText(current.replace(/\.dll$/i, ''));
        }
    }, [state?.status.mfgProxyDll, state?.settings.mfgProxyDll]);

    const st = state?.status;
    const isBusy = busyAction !== null;
    const activeProxy = (st?.mfgProxyDll || '').toLowerCase();
    const dllStates = st?.mfgDllStates ?? {};

    const customNormalized = sanitizeCustomDll(customDllText);
    const effectiveTargetDll = (customNormalized || selectedProxy || 'version.dll').toLowerCase();
    const effectiveOccupancy = dllStates[effectiveTargetDll];
    const isEffectiveOccupied = Boolean(
        effectiveOccupancy?.occupiedBy && !effectiveOccupancy.isActiveMfg,
    );
    const isEffectiveOccupiedByOpti =
        isEffectiveOccupied ||
        (Boolean(st?.optiscalerInstalled) &&
            effectiveTargetDll === (st?.activeDllName || '').toLowerCase());

    const handleInject = async () => {
        if (isEffectiveOccupiedByOpti) {
            setErrorMsg(`${effectiveTargetDll} is occupied. Select another unoccupied proxy filename.`);
            return;
        }
        setBusyAction('install_mfg');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await installMfgUnlocker(game, effectiveTargetDll);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                setInfoMsg(
                    `Injected MFGUnlocker (${res.status.mfgVersion || 'v1.7.3'}) as ${res.status.mfgProxyDll} into ${res.targetDir}`,
                );
            } else {
                setErrorMsg(res.error ?? 'Failed to inject MFG Unlocker.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to inject MFG Unlocker.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleRename = async () => {
        if (isEffectiveOccupiedByOpti) {
            setErrorMsg(`${effectiveTargetDll} is occupied. Select another unoccupied proxy filename.`);
            return;
        }
        setBusyAction('rename_mfg');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await renameMfgProxyDll(game, effectiveTargetDll);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                setInfoMsg(`Renamed MFG proxy DLL in place to ${res.status.mfgProxyDll}.`);
            } else {
                setErrorMsg(res.error ?? 'Failed to rename MFG proxy DLL.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to rename MFG proxy DLL.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleRemove = async () => {
        setBusyAction('remove_mfg');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await removeMfgUnlocker(game, cleanLogsOnRemove);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                setInfoMsg('Removed MFG Unlocker cleanly (RTXMFG-Universal.json preserved). Folder is Online Safe.');
            } else {
                setErrorMsg(res.error ?? 'Failed to remove MFG Unlocker.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to remove MFG Unlocker.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleOpenRepo = async () => {
        const url = state?.releases?.mfg?.htmlUrl || MFG_RELEASES_URL;
        const res = await openUrlInChrome(url);
        if (!res.ok) {
            setErrorMsg(res.error ?? 'Failed to open link in Google Chrome.');
        }
    };

    const subtitleVersion = st?.mfgLatestTag ? `MFG Unlocker · ${st.mfgLatestTag}` : 'MFG Unlocker · v1.7.3+';

    return createPortal(
        <div
            className="dmm-modal-backdrop"
            onClick={(ev) => {
                if (ev.target === ev.currentTarget) onClose();
            }}
        >
            <div className="dmm-modal dmm-modal--mfg" role="dialog" aria-modal="true" aria-label="MFG Manager">
                {/* Header */}
                <div className="dmm-mfg-header">
                    <div className="dmm-mfg-header-left">
                        <span className="dmm-mfg-icon-badge">
                            <ShieldGuardIcon active={Boolean(st?.mfgInstalled)} size={19} />
                        </span>
                        <div className="dmm-mfg-title-wrap">
                            <h2 className="dmm-mfg-title">{game.title}</h2>
                            <div className="dmm-mfg-sub">{subtitleVersion} · Proxy Injector &amp; Online Guard</div>
                        </div>
                    </div>

                    <div className="dmm-mfg-header-actions">
                        <button
                            type="button"
                            className="dmm-icon-pill-btn"
                            disabled={isBusy}
                            onClick={() => void loadStatus(true)}
                            title="Check dashdogy/MFG-Unlocker releases on GitHub"
                            aria-label="Refresh MFG releases"
                        >
                            <RefreshIcon spinning={busyAction === 'fetch'} size={14} />
                        </button>
                        <button
                            type="button"
                            className="dmm-repo-pill-btn"
                            onClick={() => void handleOpenRepo()}
                            title="Open dashdogy/MFG-Unlocker releases in Google Chrome"
                        >
                            <span>Repo</span>
                            <ExternalLinkIcon size={11} />
                        </button>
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
                </div>

                {/* Body */}
                <div className="dmm-modal-body">
                    {errorMsg && <div className="dmm-error-banner">{errorMsg}</div>}
                    {infoMsg && <div className="dmm-info-banner">{infoMsg}</div>}

                    {/* Live Injection Status Hero Card */}
                    <div className={`dmm-mfg-hero ${st?.mfgInstalled ? 'dmm-mfg-hero--active' : ''}`}>
                        <div className="dmm-mfg-hero-top">
                            <span
                                className={`dmm-mfg-status-pill ${
                                    st?.mfgInstalled ? 'dmm-mfg-status-pill--active' : 'dmm-mfg-status-pill--safe'
                                }`}
                            >
                                <span
                                    className={`dmm-bar-dot ${st?.mfgInstalled ? 'dmm-bar-dot--active' : ''}`}
                                    style={!st?.mfgInstalled ? { background: '#38bdf8' } : undefined}
                                />
                                {st?.mfgInstalled ? 'ACTIVE / INJECTED' : 'NOT INJECTED · ONLINE SAFE'}
                            </span>

                            {st?.mfgInstalled && st.mfgVersion && (
                                <span className="dmm-nightly-badge">{st.mfgVersion}</span>
                            )}
                        </div>

                        {st?.mfgInstalled ? (
                            <div className="dmm-mfg-hero-details">
                                <span>Proxy: <strong>{st.mfgProxyDll}</strong></span>
                                <span>Size: <strong>{formatBytes(st.mfgSizeBytes)}</strong></span>
                                <span title={state?.targetDir}>Folder: {state?.targetDir}</span>
                            </div>
                        ) : (
                            <div className="dmm-caption">
                                {loading
                                    ? 'Scanning target executable folder with SHA-256 fingerprint…'
                                    : 'No MFGUnlocker proxy DLL found in the target folder. Ready for online play.'}
                            </div>
                        )}
                    </div>

                    {/* Target Executable Strip */}
                    <div className="dmm-card">
                        <div className="dmm-card-head">
                            <span className="dmm-card-label">TARGET EXECUTABLE</span>
                            <div className="dmm-footer-left">
                                <button
                                    type="button"
                                    className="dmm-btn dmm-btn--sm"
                                    disabled={!state?.targetDir && !state?.installDir}
                                    onClick={() => void handleOpenTargetFolder()}
                                >
                                    <OpenFolderIcon size={13} />
                                    <span>Open Folder</span>
                                </button>
                                <button
                                    type="button"
                                    className="dmm-btn dmm-btn--sm"
                                    disabled={isBusy}
                                    onClick={() => void handleBrowseExe()}
                                >
                                    Change .exe
                                </button>
                            </div>
                        </div>

                        <div className="dmm-mfg-exe-strip">
                            {(state?.candidates.length ?? 0) > 0 ? (
                                <select
                                    className="dmm-select"
                                    style={{ width: '100%' }}
                                    value={state?.targetExe || ''}
                                    disabled={isBusy}
                                    onChange={(ev) =>
                                        void applyPatch(
                                            { selectedExe: ev.target.value },
                                            'Updated target game executable.',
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
                            ) : (
                                <div className="dmm-exe-path">
                                    {state?.targetExe || 'No game executable detected — click Change .exe'}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Proxy DLL Name Selector & Collision Guard */}
                    <div className="dmm-card">
                        <div className="dmm-card-head">
                            <span className="dmm-card-label">PROXY DLL NAME &amp; COLLISION GUARD</span>
                            <span className="dmm-now-badge">Selected: {effectiveTargetDll}</span>
                        </div>

                        <div className="dmm-chip-grid">
                            {MFG_CHIP_PRESETS.map((dll) => {
                                const occ = dllStates[dll];
                                const isActiveMfg = Boolean(occ?.isActiveMfg) || (Boolean(st?.mfgInstalled) && activeProxy === dll);
                                const occBy = occ?.occupiedBy ?? (Boolean(st?.optiscalerInstalled) && (st?.activeDllName || '').toLowerCase() === dll ? 'optiscaler' : null);
                                const isOccupied = Boolean(occBy) && !isActiveMfg;
                                const isSelected = !customNormalized && selectedProxy === dll;

                                return (
                                    <button
                                        key={dll}
                                        type="button"
                                        disabled={isBusy || isOccupied}
                                        className={`dmm-proxy-chip ${
                                            isActiveMfg
                                                ? 'dmm-proxy-chip--active-mfg'
                                                : isOccupied
                                                    ? 'dmm-proxy-chip--occupied'
                                                    : isSelected
                                                        ? 'dmm-proxy-chip--selected'
                                                        : ''
                                        }`}
                                        title={
                                            isActiveMfg
                                                ? `Currently active MFG proxy (${dll})`
                                                : occBy === 'optiscaler'
                                                    ? `Occupied by OptiScaler (${dll})`
                                                    : occBy === 'game'
                                                        ? `Occupied by existing game DLL (${dll})`
                                                        : `Select ${dll}`
                                        }
                                        onClick={() => {
                                            setCustomDllText('');
                                            setSelectedProxy(dll);
                                        }}
                                    >
                                        <span>{dll}</span>
                                        {isActiveMfg && <span className="dmm-occ-tag dmm-occ-tag--active">Active</span>}
                                        {isOccupied && (
                                            <span className="dmm-occ-tag">
                                                {occBy === 'optiscaler' ? 'Occupied · Opti' : 'Occupied'}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="dmm-dll-form-row">
                            <div className="dmm-custom-input-wrap">
                                <input
                                    type="text"
                                    className="dmm-custom-input"
                                    placeholder="custom proxy name (optional)"
                                    value={customDllText}
                                    disabled={isBusy}
                                    onChange={(ev) => setCustomDllText(ev.target.value)}
                                />
                                <span className="dmm-dll-ext-pill">.dll</span>
                            </div>
                        </div>

                        {isEffectiveOccupiedByOpti && (
                            <div className="dmm-error-banner">
                                <strong>{effectiveTargetDll}</strong> is already occupied in this folder. Pick an
                                unoccupied proxy name so existing files are never overwritten.
                            </div>
                        )}

                        {st?.mfgInstalled && (
                            <label className="dmm-checkbox-row">
                                <input
                                    type="checkbox"
                                    checked={cleanLogsOnRemove}
                                    onChange={(ev) => setCleanLogsOnRemove(ev.target.checked)}
                                />
                                <span>
                                    Also clean <code>RTXMFG-*.log</code> files on removal
                                    {st.rtxmfgLogCount > 0 ? ` (${st.rtxmfgLogCount} found)` : ''} — keeps{' '}
                                    <code>RTXMFG-Universal.json</code>
                                </span>
                            </label>
                        )}
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="dmm-footer">
                    <div className="dmm-footer-left">
                        <span className="dmm-caption">
                            {st?.rtxmfgConfigExists ? 'RTXMFG-Universal.json detected' : 'Press Backspace in-game for menu'}
                        </span>
                    </div>

                    <div className="dmm-footer-right">
                        {st?.mfgInstalled && effectiveTargetDll !== activeProxy && (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--accent"
                                disabled={isBusy || isEffectiveOccupiedByOpti}
                                onClick={() => void handleRename()}
                            >
                                {busyAction === 'rename_mfg'
                                    ? 'Renaming…'
                                    : `Rename to ${effectiveTargetDll}`}
                            </button>
                        )}

                        {st?.mfgInstalled && st.mfgUpdateAvailable && (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--emerald"
                                disabled={isBusy || !state?.targetDir}
                                onClick={() => void handleInject()}
                            >
                                {busyAction === 'install_mfg'
                                    ? 'Updating…'
                                    : `Update (${st.mfgLatestTag})`}
                            </button>
                        )}

                        {st?.mfgInstalled ? (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--danger"
                                disabled={isBusy}
                                onClick={() => void handleRemove()}
                            >
                                {busyAction === 'remove_mfg' ? 'Removing…' : 'Remove MFG (Online Safe)'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="dmm-btn dmm-btn--emerald"
                                disabled={isBusy || !state?.targetDir || isEffectiveOccupiedByOpti}
                                onClick={() => void handleInject()}
                            >
                                {busyAction === 'install_mfg'
                                    ? 'Injecting…'
                                    : `Inject ${effectiveTargetDll}`}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        doc.body,
    );
};
