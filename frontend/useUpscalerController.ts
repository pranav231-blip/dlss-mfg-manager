import * as React from 'react';
import {
    GameContext,
    getGameUpscalerStatus,
    openPathFolder,
    pickFileDialog,
    saveGameUpscalerConfig,
    UpscalerGameState,
} from './types';

export function useUpscalerController(
    doc: Document,
    game: GameContext,
    propState: UpscalerGameState | null,
    onClose: () => void,
    onUpdated: (next: UpscalerGameState) => void,
) {
    const [state, setState] = React.useState<UpscalerGameState | null>(propState);
    const [loading, setLoading] = React.useState(propState === null);
    const [busyAction, setBusyAction] = React.useState<string | null>(null);
    const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
    const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

    React.useEffect(() => {
        if (propState) {
            setState(propState);
        }
    }, [propState]);

    React.useEffect(() => {
        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                ev.preventDefault();
                ev.stopPropagation();
                onClose();
            }
        };
        doc.addEventListener('keydown', onKeyDown, true);
        return () => doc.removeEventListener('keydown', onKeyDown, true);
    }, [doc, onClose]);

    const loadStatus = React.useCallback(async (fetchReleases: boolean) => {
        if (fetchReleases) {
            setBusyAction('fetch');
        } else if (!state) {
            setLoading(true);
        }
        setErrorMsg(null);
        try {
            const res = await getGameUpscalerStatus(game, fetchReleases);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                const errMap = res.releases?.errors;
                if (fetchReleases && errMap && (errMap.optiscaler || errMap.mfg)) {
                    setErrorMsg(errMap.optiscaler || errMap.mfg || 'GitHub release lookup failed.');
                } else if (fetchReleases) {
                    setInfoMsg('GitHub release metadata refreshed.');
                }
            } else {
                setErrorMsg(res.error ?? 'Failed to inspect game directory.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to inspect game directory.');
        } finally {
            setLoading(false);
            setBusyAction(null);
        }
    }, [game, onUpdated]);

    React.useEffect(() => {
        void loadStatus(false);
    }, [game.gameKey]);

    const applyPatch = async (patch: Partial<UpscalerGameState['settings']>, label?: string) => {
        setBusyAction('config');
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const res = await saveGameUpscalerConfig(game, patch);
            if (res.ok) {
                setState(res);
                onUpdated(res);
                if (label) setInfoMsg(label);
            } else {
                setErrorMsg(res.error ?? 'Failed to save setting.');
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to save setting.');
        } finally {
            setBusyAction(null);
        }
    };

    const handleBrowseExe = async () => {
        setErrorMsg(null);
        const startDir = state?.targetDir || state?.installDir || '';
        const res = await pickFileDialog(`Select ${game.title} Game Executable`, startDir, 'exe');
        if (!res.ok) {
            setErrorMsg(res.error ?? 'Failed to open Windows file picker.');
            return;
        }
        if (!res.cancelled && res.path?.trim()) {
            await applyPatch({ selectedExe: res.path.trim() }, 'Updated target game executable.');
        }
    };

    const handleOpenTargetFolder = async () => {
        const dir = state?.targetDir || state?.installDir;
        if (!dir) {
            setErrorMsg('Target game folder could not be resolved.');
            return;
        }
        const res = await openPathFolder(dir);
        if (!res.ok) {
            setErrorMsg(res.error ?? 'Failed to open folder in Explorer.');
        }
    };

    return {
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
    };
}
