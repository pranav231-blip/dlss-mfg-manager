import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { definePlugin, Field, findClassModule } from '@steambrew/client';
import { Dlss5Modal } from './Dlss5Modal';
import { DlssTensorIcon, MfgFramesIcon, PluginNavIcon } from './icons';
import { MfgModal } from './MfgModal';
import { injectStyles } from './styles';
import {
    buildGameKey,
    GameContext,
    getGameUpscalerStatus,
    NON_STEAM_APP_TYPE,
    NON_STEAM_MIN_ID,
    UpscalerGameState,
} from './types';

const CONTROLS_ATTR = 'data-dmm-controls';
const RS_CONTROLS_ATTR = 'data-rs-controls';
const PSV_CONTROLS_ATTR = 'data-psv-controls';

interface MountedEntry {
    root: Root;
    gameKey: string;
    title: string;
}

interface VisibleButtonsTarget {
    container: HTMLElement;
    firstNativeBtn: HTMLElement | null;
    anchorHost: HTMLElement | null;
}

const upscalerStateCache = new Map<string, UpscalerGameState>();
const stateSubscribers = new Map<string, Set<() => void>>();

function notifyGameSubscribers(gameKey: string): void {
    stateSubscribers.get(gameKey)?.forEach((fn) => {
        try {
            fn();
        } catch {
            // ignore subscriber error
        }
    });
}

function getGameContextFromDoc(win: Window): GameContext | null {
    const g = globalThis as Record<string, any>;
    const desktopPath: string | undefined = g.MainWindowBrowserManager?.m_lastLocation?.pathname;
    const gamepadPath: string | undefined = win?.opener?.location?.pathname;
    const rawPath = desktopPath ?? gamepadPath;
    if (!rawPath) return null;

    const normalized = rawPath.replace(/^\/routes/, '');
    const match = normalized.match(/^\/library\/app\/(\d+)/);
    if (!match) return null;

    const appId = Number(match[1]);
    if (!Number.isFinite(appId)) return null;

    const overview = g.appStore?.GetAppOverviewByAppID?.(appId);
    const isNonSteam = appId >= NON_STEAM_MIN_ID || overview?.app_type === NON_STEAM_APP_TYPE;
    const title = typeof overview?.display_name === 'string' && overview.display_name
        ? overview.display_name
        : `App ${appId}`;

    return {
        appId,
        gameKey: buildGameKey(appId, isNonSteam),
        isNonSteam,
        title,
    };
}

function isVisibleInPageContainer(el: HTMLElement): boolean {
    if (!el.isConnected) return false;
    if (el.closest('[class*="StickyHeader"]')) return false;
    if (el.offsetParent === null) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}

function findVisiblePlayBarButtonsContainers(doc: Document): VisibleButtonsTarget[] {
    const overviewMod = findClassModule?.((m: Record<string, any>) =>
        Boolean(m.AppButtonsContainer && m.GameInfoButton && m.InPage),
    ) as Record<string, string> | undefined;

    const inPageClass = overviewMod?.InPage;
    const buttonsClass = overviewMod?.AppButtonsContainer;
    const menuBtnClass = overviewMod?.MenuButton;

    const results: VisibleButtonsTarget[] = [];
    const seen = new Set<HTMLElement>();

    const collectFrom = (container: HTMLElement) => {
        if (seen.has(container) || !isVisibleInPageContainer(container)) return;
        seen.add(container);
        const firstNativeBtn = menuBtnClass
            ? container.querySelector<HTMLElement>(`.${menuBtnClass}`)
            : container.querySelector<HTMLElement>('.MenuButton, button, [role="button"]');
        const rsHost = container.querySelector<HTMLElement>(`:scope > [${RS_CONTROLS_ATTR}]`);
        const psvHost = container.querySelector<HTMLElement>(`:scope > [${PSV_CONTROLS_ATTR}]`);
        const anchorHost = rsHost ?? psvHost;
        results.push({ container, firstNativeBtn, anchorHost });
    };

    if (inPageClass && buttonsClass) {
        const inPageEls = doc.querySelectorAll(`.${inPageClass}`);
        for (const inPageEl of inPageEls) {
            const containers = inPageEl.querySelectorAll<HTMLElement>(`.${buttonsClass}`);
            for (const c of containers) {
                collectFrom(c);
            }
        }
    }

    if (results.length === 0) {
        const fallback = doc.querySelectorAll<HTMLElement>('.Container.InPage .AppButtonsContainer');
        for (const c of fallback) {
            collectFrom(c);
        }
    }

    return results;
}

let cachedPlayBarCompatCss: string | null = null;

function buildSteamPlayBarCompatCss(): string {
    if (cachedPlayBarCompatCss !== null) {
        return cachedPlayBarCompatCss;
    }
    const statsMod = findClassModule?.((m: Record<string, any>) =>
        Boolean(m.GameStatsSection && m.PlayBarCloudStatusContainer && m.SuperimposedGridItems && m.Visible),
    ) as Record<string, string> | undefined;

    const cloudContainer = statsMod?.PlayBarCloudStatusContainer;
    const gridItem = statsMod?.SuperimposedGridItems;
    const visible = statsMod?.Visible;
    if (!cloudContainer || !gridItem || !visible) {
        return '';
    }

    cachedPlayBarCompatCss = `.${cloudContainer} {
    align-self: stretch !important;
    max-height: 100% !important;
}
.${cloudContainer} > .${gridItem}:not(.${visible}) {
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    border-top-width: 0 !important;
    border-bottom-width: 0 !important;
    height: 0 !important;
    min-height: 0 !important;
    overflow: hidden !important;
}`;
    return cachedPlayBarCompatCss;
}

function isInternalMutationTarget(target: Node): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest(`[${CONTROLS_ATTR}], .dmm-modal-backdrop`));
}

class ControlsErrorBoundary extends React.Component<
    { children: React.ReactNode },
    { hasError: boolean }
> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false };
    }
    static getDerivedStateFromError(): { hasError: boolean } {
        return { hasError: true };
    }
    componentDidCatch(err: unknown): void {
        console.error('[DLSS-MFG] Render error:', err);
    }
    render(): React.ReactNode {
        if (this.state.hasError) return null;
        return this.props.children;
    }
}

const PlayBarUpscalerButtons: React.FC<{
    doc: Document;
    game: GameContext;
}> = ({ doc, game }) => {
    const [upscalerState, setUpscalerState] = React.useState<UpscalerGameState | null>(
        () => upscalerStateCache.get(game.gameKey) ?? null,
    );
    const [modalFocus, setModalFocus] = React.useState<'none' | 'dlss5' | 'mfg'>('none');
    const serializedRef = React.useRef<string>('');
    const activeKeyRef = React.useRef<string>(game.gameKey);
    const gameRef = React.useRef<GameContext>(game);
    gameRef.current = game;

    const commitState = React.useCallback((targetKey: string, next: UpscalerGameState) => {
        upscalerStateCache.set(targetKey, next);
        notifyGameSubscribers(targetKey);
        if (activeKeyRef.current !== targetKey) return;
        const sig = JSON.stringify(next);
        if (sig === serializedRef.current) return;
        serializedRef.current = sig;
        setUpscalerState(next);
    }, []);

    const refreshStatus = React.useCallback(async () => {
        const target = gameRef.current;
        try {
            const res = await getGameUpscalerStatus(target, false);
            if (res.ok) {
                commitState(target.gameKey, res);
            }
        } catch {
            // ignore transient backend error
        }
    }, [commitState]);

    React.useEffect(() => {
        activeKeyRef.current = game.gameKey;
        const cached = upscalerStateCache.get(game.gameKey) ?? null;
        serializedRef.current = cached ? JSON.stringify(cached) : '';
        setUpscalerState(cached);
        setModalFocus('none');
        void refreshStatus();

        let set = stateSubscribers.get(game.gameKey);
        if (!set) {
            set = new Set();
            stateSubscribers.set(game.gameKey, set);
        }
        const listener = () => {
            const latest = upscalerStateCache.get(game.gameKey);
            if (latest && activeKeyRef.current === game.gameKey) {
                const sig = JSON.stringify(latest);
                if (sig !== serializedRef.current) {
                    serializedRef.current = sig;
                    setUpscalerState(latest);
                }
            }
        };
        set.add(listener);
        return () => {
            set?.delete(listener);
        };
    }, [game.gameKey, refreshStatus]);

    const optOn = Boolean(upscalerState?.status?.optiscalerInstalled);
    const mfgOn = Boolean(upscalerState?.status?.mfgInstalled);

    const openModal = (which: 'dlss5' | 'mfg') => {
        void refreshStatus();
        setModalFocus(which);
    };

    const closeModal = () => {
        setModalFocus('none');
        void refreshStatus();
    };

    return (
        <>
            <button
                type="button"
                className={`dmm-bar-btn ${optOn ? 'dmm-bar-btn--active' : 'dmm-bar-btn--idle'}`}
                title={
                    optOn
                        ? `DLSS 5 Active · ${upscalerState?.status?.optiscalerDisplayVersion || upscalerState?.status?.optiscalerVersion || 'Installed'} (${upscalerState?.status?.activeDllName || 'dxgi.dll'})\nClick to configure, switch build, or remove`
                        : 'DLSS 5 (OptiScaler): Not installed — click to install or configure'
                }
                aria-label="Open DLSS 5 Manager"
                onClick={(ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    openModal('dlss5');
                }}
            >
                <DlssTensorIcon active={optOn} size={15} />
                <span>DLSS 5</span>
                <span className={`dmm-bar-dot ${optOn ? 'dmm-bar-dot--active' : ''}`} />
            </button>

            <button
                type="button"
                className={`dmm-bar-btn ${mfgOn ? 'dmm-bar-btn--active' : 'dmm-bar-btn--idle'}`}
                title={
                    mfgOn
                        ? `MFG Active · ${upscalerState?.status?.mfgVersion || 'v1.7.3'} (${upscalerState?.status?.mfgProxyDll || 'version.dll'})\nClick to configure or remove for online play`
                        : 'MFG Unlocker: Not injected (Online Safe) — click to inject or configure'
                }
                aria-label="Open MFG Manager"
                onClick={(ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    openModal('mfg');
                }}
            >
                <MfgFramesIcon active={mfgOn} size={15} />
                <span>MFG</span>
                <span className={`dmm-bar-dot ${mfgOn ? 'dmm-bar-dot--active' : ''}`} />
            </button>

            {modalFocus === 'dlss5' && (
                <Dlss5Modal
                    doc={doc}
                    game={game}
                    upscalerState={upscalerState}
                    onClose={closeModal}
                    onUpdated={(next) => commitState(game.gameKey, next)}
                />
            )}

            {modalFocus === 'mfg' && (
                <MfgModal
                    doc={doc}
                    game={game}
                    upscalerState={upscalerState}
                    onClose={closeModal}
                    onUpdated={(next) => commitState(game.gameKey, next)}
                />
            )}
        </>
    );
};

export default definePlugin(() => {
    const mountedHosts = new Map<HTMLElement, MountedEntry>();
    const cleanups: Array<() => void> = [];
    let disposed = false;

    const unmountHost = (host: HTMLElement, entry?: MountedEntry) => {
        const target = entry ?? mountedHosts.get(host);
        if (target) {
            try {
                target.root.unmount();
            } catch {
                // ignore unmount race
            }
            mountedHosts.delete(host);
        }
        if (host.isConnected) {
            host.remove();
        }
    };

    const syncDocument = (doc: Document, win: Window) => {
        if (disposed) return;

        for (const [host, entry] of mountedHosts) {
            if (!host.isConnected) {
                try {
                    entry.root.unmount();
                } catch {
                    // ignore
                }
                mountedHosts.delete(host);
            }
        }

        const game = getGameContextFromDoc(win);
        if (!game) {
            for (const [host, entry] of mountedHosts) {
                if (host.ownerDocument === doc) {
                    unmountHost(host, entry);
                }
            }
            return;
        }

        injectStyles(doc, buildSteamPlayBarCompatCss());

        const targets = findVisiblePlayBarButtonsContainers(doc);
        if (targets.length === 0) return;

        for (const target of targets) {
            const existingHost = target.container.querySelector<HTMLElement>(`:scope > [${CONTROLS_ATTR}]`);
            if (existingHost) {
                if (target.anchorHost && existingHost.previousElementSibling !== target.anchorHost) {
                    target.anchorHost.after(existingHost);
                }
                const existingEntry = mountedHosts.get(existingHost);
                if (existingEntry && existingEntry.gameKey === game.gameKey && existingEntry.title === game.title) {
                    continue;
                }
                if (existingEntry) {
                    existingEntry.gameKey = game.gameKey;
                    existingEntry.title = game.title;
                    existingEntry.root.render(
                        <ControlsErrorBoundary>
                            <PlayBarUpscalerButtons doc={doc} game={game} />
                        </ControlsErrorBoundary>,
                    );
                    continue;
                }
                const adoptedRoot = createRoot(existingHost);
                mountedHosts.set(existingHost, { root: adoptedRoot, gameKey: game.gameKey, title: game.title });
                adoptedRoot.render(
                    <ControlsErrorBoundary>
                        <PlayBarUpscalerButtons doc={doc} game={game} />
                    </ControlsErrorBoundary>,
                );
                continue;
            }

            const host = doc.createElement('div');
            host.setAttribute(CONTROLS_ATTR, 'true');
            host.className = 'dmm-controls';

            if (target.anchorHost) {
                target.anchorHost.after(host);
            } else if (target.firstNativeBtn && target.firstNativeBtn.parentElement === target.container) {
                target.container.insertBefore(host, target.firstNativeBtn);
            } else {
                target.container.prepend(host);
            }

            const root = createRoot(host);
            mountedHosts.set(host, { root, gameKey: game.gameKey, title: game.title });
            root.render(
                <ControlsErrorBoundary>
                    <PlayBarUpscalerButtons doc={doc} game={game} />
                </ControlsErrorBoundary>,
            );
        }
    };

    const attachToPopup = (popup: any) => {
        const win: Window | undefined = popup?.window;
        const doc: Document | undefined = win?.document;
        if (!win || !doc) return;
        const name: string = win.name ?? '';
        if (!name.startsWith('SP Desktop_') && !name.startsWith('SP BPM_')) return;

        let lastPath = '';
        let rafId: number | null = null;

        const scheduleSync = () => {
            if (rafId !== null || disposed) return;
            rafId = win.requestAnimationFrame(() => {
                rafId = null;
                syncDocument(doc, win);
            });
        };

        const observer = new MutationObserver((records) => {
            const hasExternalMutation = records.some((rec) => !isInternalMutationTarget(rec.target));
            if (!hasExternalMutation) return;
            scheduleSync();
        });
        observer.observe(doc.body ?? doc.documentElement, { childList: true, subtree: true });

        const navPoll = win.setInterval(() => {
            const g = globalThis as Record<string, any>;
            const currentPath: string =
                g.MainWindowBrowserManager?.m_lastLocation?.pathname ??
                win?.opener?.location?.pathname ??
                '';
            if (currentPath !== lastPath) {
                lastPath = currentPath;
                scheduleSync();
                return;
            }

            const game = getGameContextFromDoc(win);
            if (!game) return;
            const targets = findVisiblePlayBarButtonsContainers(doc);
            const missingControls = targets.some((t) => !t.container.querySelector(`:scope > [${CONTROLS_ATTR}]`));
            if (missingControls) {
                scheduleSync();
            }
        }, 500);

        syncDocument(doc, win);

        cleanups.push(() => {
            observer.disconnect();
            if (rafId !== null) {
                win.cancelAnimationFrame(rafId);
                rafId = null;
            }
            win.clearInterval(navPoll);
            for (const [host, entry] of mountedHosts) {
                if (host.ownerDocument === doc) {
                    unmountHost(host, entry);
                }
            }
        });
    };

    const g = globalThis as Record<string, any>;
    const popupManager = g.g_PopupManager;
    const desktop = popupManager?.GetExistingPopup?.('SP Desktop_uid0');
    const gamepad = popupManager?.GetExistingPopup?.('SP BPM_uid0');
    if (desktop) attachToPopup(desktop);
    if (gamepad) attachToPopup(gamepad);
    if (popupManager?.AddPopupCreatedCallback) {
        const reg = popupManager.AddPopupCreatedCallback(attachToPopup);
        if (reg?.Unregister) {
            cleanups.push(() => reg.Unregister());
        }
    }

    return {
        title: 'DLSS 5 & MFG Manager',
        icon: <PluginNavIcon />,
        content: (
            <Field
                label="DLSS 5 & MFG Manager (v1.0.0)"
                description="Standalone PlayBar manager for OptiScaler Nightly (v0.10.0-dev) and MFGUnlocker proxy DLL injection with collision guard and online-safe removal."
            >
                <div className="dmm-settings-note">
                    Click DLSS 5 or MFG on any game&apos;s PlayBar to inspect, install, rename proxy DLLs, or cleanly remove files for online play. Active installations illuminate their corresponding PlayBar button automatically.
                </div>
            </Field>
        ),
        onDismount() {
            disposed = true;
            for (const fn of cleanups) {
                try {
                    fn();
                } catch {
                    // ignore cleanup errors on unload
                }
            }
            for (const [host, entry] of mountedHosts) {
                unmountHost(host, entry);
            }
            mountedHosts.clear();
        },
    } as ReturnType<Parameters<typeof definePlugin>[0]>;
});
