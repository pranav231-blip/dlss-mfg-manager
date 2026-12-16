export const STYLE_ID = 'dmm-styles';

export const DMM_CSS = `
/* PlayBar Controls Container (Right next to Rig Shield / Save Vault / Pre-Flight) */
.dmm-controls {
    display: inline-flex !important;
    align-items: center !important;
    gap: 8px !important;
    margin-right: 10px !important;
    flex-shrink: 0 !important;
    visibility: visible !important;
    opacity: 1 !important;
    position: relative !important;
    z-index: 2 !important;
}

.dmm-bar-btn {
    position: relative !important;
    z-index: 2 !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 6px !important;
    height: 38px !important;
    padding: 0 12px !important;
    box-sizing: border-box !important;
    border-radius: 11px !important;
    font-family: var(--aika-font-mono, ui-monospace, monospace) !important;
    font-size: 11.5px !important;
    font-weight: 700 !important;
    letter-spacing: 0.04em !important;
    white-space: nowrap !important;
    cursor: pointer !important;
    flex-shrink: 0 !important;
    visibility: visible !important;
    opacity: 1 !important;
    backdrop-filter: blur(12px) saturate(150%) !important;
    -webkit-backdrop-filter: blur(12px) saturate(150%) !important;
    transition:
        transform 120ms ease,
        box-shadow 160ms ease,
        border-color 160ms ease,
        background 160ms ease,
        color 160ms ease !important;
}

.dmm-bar-btn:hover {
    transform: translateY(-1px) !important;
}

.dmm-bar-btn:active {
    transform: translateY(1px) !important;
    box-shadow:
        0 2px 6px rgba(0, 0, 0, 0.5),
        inset 0 1px 0 rgba(255, 255, 255, 0.22) !important;
}

.dmm-bar-btn--idle {
    border: 1.5px solid rgba(255, 255, 255, 0.22) !important;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.14) 0%, rgba(28, 36, 52, 0.82) 48%, rgba(14, 19, 29, 0.94) 100%) !important;
    color: #cbd5e1 !important;
    box-shadow:
        0 4px 12px rgba(0, 0, 0, 0.5),
        inset 0 1px 0 rgba(255, 255, 255, 0.3),
        inset 0 -2px 0 rgba(0, 0, 0, 0.55) !important;
}

.dmm-bar-btn--idle:hover {
    border-color: rgba(255, 255, 255, 0.36) !important;
    color: #f8fafc !important;
    box-shadow:
        0 6px 16px rgba(0, 0, 0, 0.58),
        inset 0 1px 0 rgba(255, 255, 255, 0.38),
        inset 0 -2px 0 rgba(0, 0, 0, 0.55) !important;
}

.dmm-bar-btn--active {
    border: 1.5px solid rgba(52, 211, 153, 0.82) !important;
    background: linear-gradient(180deg, rgba(16, 185, 129, 0.32) 0%, rgba(12, 48, 40, 0.86) 52%, rgba(8, 28, 24, 0.95) 100%) !important;
    color: #6ee7b7 !important;
    box-shadow:
        0 4px 12px rgba(0, 0, 0, 0.5),
        0 0 14px rgba(16, 185, 129, 0.42),
        inset 0 1px 0 rgba(167, 243, 208, 0.42),
        inset 0 -2px 0 rgba(0, 0, 0, 0.55) !important;
}

.dmm-bar-btn--active:hover {
    border-color: rgba(110, 231, 183, 0.96) !important;
    color: #a7f3d0 !important;
    box-shadow:
        0 6px 16px rgba(0, 0, 0, 0.6),
        0 0 19px rgba(16, 185, 129, 0.58),
        inset 0 1px 0 rgba(209, 250, 229, 0.52),
        inset 0 -2px 0 rgba(0, 0, 0, 0.55) !important;
}

.dmm-bar-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
    background: rgba(148, 163, 184, 0.42);
    transition: background-color 180ms ease, box-shadow 180ms ease;
}

.dmm-bar-dot--active {
    background: #22c55e;
    box-shadow: 0 0 7px rgba(34, 197, 94, 0.9);
}

/* Modal Backdrop & Shared Shell */
.dmm-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    -webkit-app-region: no-drag;
    background: rgba(5, 7, 6, 0.76);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    box-sizing: border-box;
    font-family: var(--aika-font-ui, "Inter", "Segoe UI", system-ui, sans-serif);
    color: var(--aika-fg, #ede9e3);
}

.dmm-modal {
    width: min(560px, 94vw);
    max-height: 88vh;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: #101311;
    background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.03) 0%, rgba(16, 19, 17, 0.98) 100%);
    border: 1px solid rgba(52, 211, 153, 0.28);
    box-shadow:
        0 24px 64px rgba(0, 0, 0, 0.82),
        0 0 38px rgba(16, 185, 129, 0.12),
        inset 0 1px 0 rgba(255, 255, 255, 0.06);
    overflow: hidden;
}

.dmm-modal--mfg {
    width: min(640px, 94vw);
    background: var(--aika-bg-elevated, #0e0d0c);
    background-image: linear-gradient(180deg, rgba(139, 127, 240, 0.045) 0%, rgba(14, 13, 12, 0.98) 100%);
    border: 1px solid rgba(139, 127, 240, 0.34);
    box-shadow:
        0 24px 64px rgba(0, 0, 0, 0.82),
        0 0 40px rgba(139, 127, 240, 0.14),
        inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

/* DLSS 5 Reference Header */
.dmm-dlss-header {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 18px 20px 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    background: rgba(255, 255, 255, 0.02);
    flex-shrink: 0;
}

.dmm-dlss-header-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.dmm-dlss-title {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    color: #f4f3ef;
    letter-spacing: -0.01em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.dmm-dlss-header-sub {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.dmm-dlss-header-left {
    display: flex;
    align-items: center;
    gap: 8px;
}

.dmm-close-red-btn {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    border: 1px solid rgba(239, 68, 68, 0.36);
    background: rgba(185, 28, 28, 0.22);
    color: #fca5a5;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.dmm-close-red-btn:hover {
    background: rgba(220, 38, 38, 0.34);
    border-color: rgba(248, 113, 113, 0.65);
    color: #fee2e2;
}

.dmm-icon-pill-btn {
    width: 30px;
    height: 30px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05);
    color: #cbd5e1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.dmm-icon-pill-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.11);
    border-color: rgba(255, 255, 255, 0.28);
    color: #ffffff;
}

.dmm-icon-pill-btn:disabled {
    opacity: 0.45;
    cursor: default;
}

.dmm-adv-badge {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid rgba(167, 139, 250, 0.36);
    background: rgba(139, 92, 246, 0.12);
    color: #ddd6fe;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
}

.dmm-repo-pill-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.05);
    color: #e2e8f0;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.dmm-repo-pill-btn:hover {
    background: rgba(255, 255, 255, 0.11);
    border-color: rgba(255, 255, 255, 0.32);
    color: #ffffff;
}

/* Modal Body */
.dmm-modal-body {
    padding: 14px 20px 18px;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 12px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
}

.dmm-modal-body::-webkit-scrollbar {
    width: 6px;
}

.dmm-modal-body::-webkit-scrollbar-track {
    background: transparent;
}

.dmm-modal-body::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.16);
    border-radius: 999px;
}

.dmm-card {
    display: flex;
    flex-direction: column;
    gap: 11px;
    padding: 13px 15px;
    border-radius: 13px;
    background: rgba(255, 255, 255, 0.028);
    border: 1px solid rgba(255, 255, 255, 0.08);
}

.dmm-card-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: rgba(237, 233, 227, 0.48);
}

.dmm-exe-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.dmm-exe-meta {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
}

.dmm-exe-path {
    font-size: 12.5px;
    color: #e7e5e4;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
}

.dmm-exe-select-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
}

.dmm-exe-select-btn {
    width: 30px;
    height: 30px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.15);
    background: rgba(255, 255, 255, 0.07);
    color: #cbd5e1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}

.dmm-exe-select-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
}

.dmm-exe-select-native option,
.dmm-select option {
    color: #090d16;
    background-color: #ffffff;
    font-weight: 600;
}

.dmm-divider {
    height: 1px;
    background: rgba(255, 255, 255, 0.06);
}

.dmm-nightly-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.dmm-nightly-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}

.dmm-nightly-sub {
    font-size: 11.5px;
    color: rgba(237, 233, 227, 0.62);
    font-family: var(--aika-font-mono, ui-monospace, monospace);
}

.dmm-nightly-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid rgba(52, 211, 153, 0.42);
    background: rgba(16, 185, 129, 0.14);
    color: #6ee7b7;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
}

.dmm-version-wrap {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.dmm-version-badges {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}

.dmm-badge-cached {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid rgba(52, 211, 153, 0.48);
    background: rgba(16, 185, 129, 0.16);
    color: #6ee7b7;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 10.5px;
    font-weight: 700;
}

.dmm-badge-download {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid rgba(56, 189, 248, 0.42);
    background: rgba(56, 189, 248, 0.12);
    color: #7dd3fc;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 10.5px;
    font-weight: 700;
}

.dmm-badge-commit {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05);
    color: #d6d3cd;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 10.5px;
    font-weight: 600;
}

/* Install Mode Card */
.dmm-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
}

.dmm-tags-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}

.dmm-tag-pill {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.13);
    background: rgba(255, 255, 255, 0.05);
    color: #d6d3cd;
    font-size: 11px;
    font-weight: 500;
}

.dmm-seg-track {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    padding: 3px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.34);
    border: 1px solid rgba(255, 255, 255, 0.09);
    gap: 3px;
}

.dmm-seg-tab {
    height: 30px;
    padding: 0 6px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: rgba(237, 233, 227, 0.62);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

.dmm-seg-tab:hover:not(:disabled) {
    color: #ffffff;
}

.dmm-seg-tab--active {
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.08) 100%);
    color: #ffffff;
    box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.24),
        0 2px 6px rgba(0, 0, 0, 0.35);
}

.dmm-switch-row {
    display: flex;
    align-items: center;
    gap: 12px;
}

.dmm-switch-label {
    width: 56px;
    flex-shrink: 0;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: rgba(237, 233, 227, 0.5);
}

.dmm-switch-track {
    flex: 1;
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 3px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.34);
    border: 1px solid rgba(255, 255, 255, 0.09);
    gap: 3px;
}

.dmm-switch-pill {
    position: relative;
    height: 30px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: rgba(237, 233, 227, 0.62);
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.dmm-switch-pill:hover:not(:disabled) {
    color: #ffffff;
}

.dmm-switch-pill--active {
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.07) 100%);
    color: #ffffff;
    box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.22),
        0 2px 6px rgba(0, 0, 0, 0.35);
}

.dmm-green-dot {
    position: absolute;
    top: 4px;
    right: 8px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #22c55e;
    box-shadow: 0 0 8px rgba(34, 197, 94, 0.95);
    pointer-events: none;
}

.dmm-caption {
    font-size: 11.5px;
    color: rgba(237, 233, 227, 0.56);
    line-height: 1.4;
}

/* Change Key Card */
.dmm-card-icon-head {
    display: flex;
    align-items: center;
    gap: 9px;
}

.dmm-green-icon-box {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(16, 185, 129, 0.16);
    border: 1px solid rgba(52, 211, 153, 0.36);
    color: #34d399;
    flex-shrink: 0;
}

.dmm-key-inner-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.28);
    border: 1px solid rgba(255, 255, 255, 0.07);
}

.dmm-key-name {
    font-size: 12.5px;
    font-weight: 500;
    color: #e7e5e4;
}

.dmm-key-pill-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 3px 10px 3px 4px;
    border-radius: 999px;
    border: 1px solid rgba(34, 197, 94, 0.45);
    background: rgba(16, 185, 129, 0.09);
}

.dmm-key-cap {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 600;
}

.dmm-key-change-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #4ade80;
    text-transform: uppercase;
}

.dmm-key-select-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
}

/* Accordion: Change the DLL name */
.dmm-accordion-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    text-align: left;
}

.dmm-accordion-title-wrap {
    display: flex;
    align-items: center;
    gap: 9px;
}

.dmm-accordion-icon {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #cbd5e1;
}

.dmm-accordion-title {
    font-size: 13px;
    font-weight: 600;
    color: #f4f3ef;
}

.dmm-now-badge {
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05);
    color: #d6d3cd;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11px;
    font-weight: 600;
}

.dmm-dll-form-row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.dmm-select {
    height: 36px;
    padding: 0 10px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.13);
    background: rgba(0, 0, 0, 0.34);
    color: #f4f3ef;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 12.5px;
    outline: none;
}

.dmm-custom-input-wrap {
    flex: 1;
    display: flex;
    align-items: center;
    height: 36px;
    padding: 0 6px 0 12px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.13);
    background: rgba(0, 0, 0, 0.34);
    gap: 8px;
    box-sizing: border-box;
}

.dmm-custom-input-wrap:focus-within {
    border-color: rgba(52, 211, 153, 0.55);
}

.dmm-custom-input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: #f4f3ef;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 12.5px;
    outline: none;
}

.dmm-dll-ext-pill {
    padding: 3px 8px;
    border-radius: 7px;
    border: 1px solid rgba(34, 197, 94, 0.55);
    background: rgba(16, 185, 129, 0.14);
    color: #4ade80;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11px;
    font-weight: 700;
}

/* Status Pill Bar */
.dmm-status-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 14px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.028);
    border: 1px solid rgba(255, 255, 255, 0.08);
}

.dmm-status-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.dmm-status-text--ok {
    font-size: 12.5px;
    font-weight: 600;
    color: #4ade80;
}

.dmm-status-text--idle {
    font-size: 12.5px;
    font-weight: 500;
    color: rgba(237, 233, 227, 0.62);
}

.dmm-details-drawer {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.07);
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11px;
    color: rgba(237, 233, 227, 0.68);
    word-break: break-all;
}

/* Footer Bar */
.dmm-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 20px 16px;
    border-top: 1px solid rgba(255, 255, 255, 0.07);
    background: rgba(0, 0, 0, 0.22);
    flex-shrink: 0;
}

.dmm-footer-left,
.dmm-footer-right {
    display: flex;
    align-items: center;
    gap: 8px;
}

.dmm-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 34px;
    padding: 0 13px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.07);
    color: #e7e5e4;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease, box-shadow 140ms ease;
}

.dmm-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.13);
    border-color: rgba(255, 255, 255, 0.26);
    color: #ffffff;
}

.dmm-btn:disabled {
    opacity: 0.45;
    cursor: default;
}

.dmm-btn--icon-sq {
    width: 34px;
    padding: 0;
}

.dmm-btn--sm {
    height: 28px;
    padding: 0 11px;
    font-size: 11px;
    border-radius: 8px;
}

.dmm-btn--install {
    background: linear-gradient(180deg, rgba(244, 243, 239, 0.22) 0%, rgba(214, 211, 205, 0.14) 100%);
    border-color: rgba(255, 255, 255, 0.28);
    color: #ffffff;
    padding: 0 18px;
}

.dmm-btn--install:hover:not(:disabled) {
    background: linear-gradient(180deg, rgba(52, 211, 153, 0.34) 0%, rgba(16, 185, 129, 0.22) 100%);
    border-color: rgba(52, 211, 153, 0.65);
}

.dmm-btn--emerald {
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.32), rgba(5, 150, 105, 0.26));
    border-color: rgba(52, 211, 153, 0.58);
    color: #a7f3d0;
    box-shadow: 0 0 16px rgba(16, 185, 129, 0.22);
}

.dmm-btn--emerald:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.44), rgba(5, 150, 105, 0.36));
    border-color: rgba(110, 231, 183, 0.8);
    color: #ecfdf5;
}

.dmm-btn--danger {
    background: rgba(185, 28, 28, 0.22);
    border-color: rgba(239, 68, 68, 0.46);
    color: #fca5a5;
}

.dmm-btn--danger:hover:not(:disabled) {
    background: rgba(220, 38, 38, 0.34);
    border-color: rgba(248, 113, 113, 0.72);
    color: #fee2e2;
}

.dmm-btn--accent {
    background: rgba(108, 92, 231, 0.32);
    border-color: rgba(139, 127, 240, 0.56);
    color: #ede9fe;
}

.dmm-btn--accent:hover:not(:disabled) {
    background: rgba(108, 92, 231, 0.46);
    border-color: rgba(167, 139, 250, 0.78);
}

.dmm-error-banner {
    padding: 9px 12px;
    border-radius: 10px;
    background: rgba(239, 68, 68, 0.14);
    border: 1px solid rgba(239, 68, 68, 0.38);
    color: #fca5a5;
    font-size: 12px;
    line-height: 1.4;
}

.dmm-info-banner {
    padding: 9px 12px;
    border-radius: 10px;
    background: rgba(16, 185, 129, 0.13);
    border: 1px solid rgba(52, 211, 153, 0.36);
    color: #86efac;
    font-size: 12px;
    line-height: 1.4;
}

/* MFG Manager Custom Elevated UI */
.dmm-mfg-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    background: rgba(255, 255, 255, 0.025);
    flex-shrink: 0;
}

.dmm-mfg-header-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    flex: 1;
}

.dmm-mfg-icon-badge {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.18), rgba(139, 127, 240, 0.18));
    border: 1px solid rgba(255, 255, 255, 0.14);
}

.dmm-mfg-title-wrap {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}

.dmm-mfg-title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #f4f3ef;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.dmm-mfg-sub {
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11.5px;
    color: #948f88;
}

.dmm-mfg-header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
}

.dmm-mfg-hero {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
    border-radius: 13px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: linear-gradient(135deg, rgba(56, 189, 248, 0.08), rgba(139, 127, 240, 0.06));
}

.dmm-mfg-hero--active {
    border-color: rgba(52, 211, 153, 0.45);
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(6, 182, 212, 0.08));
    box-shadow: 0 0 22px rgba(16, 185, 129, 0.12);
}

.dmm-mfg-hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
}

.dmm-mfg-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 4px 11px;
    border-radius: 999px;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
}

.dmm-mfg-status-pill--active {
    background: rgba(16, 185, 129, 0.22);
    border: 1px solid rgba(52, 211, 153, 0.55);
    color: #6ee7b7;
}

.dmm-mfg-status-pill--safe {
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.36);
    color: #7dd3fc;
}

.dmm-mfg-hero-details {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11.5px;
    color: rgba(237, 233, 227, 0.78);
}

.dmm-mfg-exe-strip {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.dmm-chip-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
}

.dmm-proxy-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 11px;
    border-radius: 9px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.04);
    color: #e2e8f0;
    font-family: var(--aika-font-mono, ui-monospace, monospace);
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.dmm-proxy-chip:hover:not(:disabled) {
    border-color: rgba(139, 127, 240, 0.55);
    background: rgba(139, 127, 240, 0.14);
}

.dmm-proxy-chip--selected {
    border-color: rgba(167, 139, 250, 0.85);
    background: rgba(139, 92, 246, 0.24);
    color: #ffffff;
    box-shadow: 0 0 12px rgba(139, 92, 246, 0.24);
}

.dmm-proxy-chip--active-mfg {
    border-color: rgba(52, 211, 153, 0.75);
    background: rgba(16, 185, 129, 0.2);
    color: #6ee7b7;
}

.dmm-proxy-chip--occupied {
    opacity: 0.48;
    cursor: not-allowed;
    border-style: dashed;
    border-color: rgba(245, 158, 11, 0.38);
}

.dmm-occ-tag {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    background: rgba(245, 158, 11, 0.2);
    color: #fcd34d;
    border: 1px solid rgba(245, 158, 11, 0.4);
}

.dmm-occ-tag--active {
    background: rgba(16, 185, 129, 0.25);
    color: #6ee7b7;
    border-color: rgba(52, 211, 153, 0.5);
}

.dmm-checkbox-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: rgba(237, 233, 227, 0.72);
    cursor: pointer;
    user-select: none;
}

.dmm-checkbox-row input {
    accent-color: #34d399;
    cursor: pointer;
}

.dmm-spin {
    animation: dmm-rotate 0.8s linear infinite;
}

@keyframes dmm-rotate {
    to { transform: rotate(360deg); }
}

.dmm-settings-note {
    font-size: 12px;
    opacity: 0.82;
    line-height: 1.45;
}
`;

export function injectStyles(doc: Document, extraCss = ''): void {
    const fullCss = extraCss ? `${DMM_CSS}\n${extraCss}` : DMM_CSS;
    let styleEl = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.id = STYLE_ID;
        (doc.head ?? doc.documentElement).appendChild(styleEl);
    }
    if (styleEl.textContent !== fullCss) {
        styleEl.textContent = fullCss;
    }
}
