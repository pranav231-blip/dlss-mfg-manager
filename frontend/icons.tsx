import * as React from 'react';

export const PluginNavIcon: React.FC = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="10.5" cy="13.5" r="6.5" />
        <circle cx="10.5" cy="13.5" r="2.5" fill="currentColor" stroke="none" />
        <path d="M18.5 2.5l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4z" fill="currentColor" stroke="none" />
    </svg>
);

export const DlssTensorIcon: React.FC<{ active?: boolean; size?: number }> = ({
    active = false,
    size = 15,
}) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle
            cx="10.5"
            cy="13.5"
            r="6.8"
            fill={active ? '#10b981' : '#38bdf8'}
            fillOpacity={active ? 0.28 : 0.14}
            stroke={active ? '#6ee7b7' : '#cbd5e1'}
            strokeWidth="1.85"
        />
        <circle
            cx="10.5"
            cy="13.5"
            r="2.6"
            fill={active ? '#6ee7b7' : '#38bdf8'}
        />
        <path
            d="M18.5 2.5l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4z"
            fill={active ? '#a7f3d0' : '#7dd3fc'}
        />
    </svg>
);

export const MfgFramesIcon: React.FC<{ active?: boolean; size?: number }> = ({
    active = false,
    size = 15,
}) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
            x="2.5"
            y="3.5"
            width="11"
            height="9"
            rx="2"
            stroke={active ? '#34d399' : '#94a3b8'}
            strokeWidth="1.65"
            strokeOpacity="0.65"
        />
        <rect
            x="6.5"
            y="7.5"
            width="11"
            height="9"
            rx="2"
            fill={active ? '#10b981' : '#38bdf8'}
            fillOpacity={active ? 0.18 : 0.12}
            stroke={active ? '#6ee7b7' : '#cbd5e1'}
            strokeWidth="1.7"
        />
        <rect
            x="10.5"
            y="11.5"
            width="11"
            height="9"
            rx="2"
            fill={active ? '#10b981' : '#38bdf8'}
            fillOpacity={active ? 0.34 : 0.2}
            stroke={active ? '#a7f3d0' : '#e2e8f0'}
            strokeWidth="1.85"
        />
    </svg>
);

export const RefreshIcon: React.FC<{ spinning?: boolean; size?: number }> = ({ spinning, size = 14 }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={spinning ? 'dmm-spin' : undefined}
        aria-hidden="true"
    >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <polyline points="21 3 21 9 15 9" />
    </svg>
);

export const OpenFolderIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9l1.9 2.2H18.5A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11z" />
    </svg>
);

export const KeyboardIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="5.5" width="19" height="13" rx="2.4" fill="currentColor" fillOpacity="0.16" />
        <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />
    </svg>
);

export const FileDocIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="currentColor" fillOpacity="0.14" />
        <polyline points="14 3 14 8 19 8" />
    </svg>
);

export const PlayTriangleIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
);

export const ShieldGuardIcon: React.FC<{ active?: boolean; size?: number }> = ({ active = false, size = 18 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
            d="M12 2.8L4.5 5.8v5.5c0 5.1 3.2 9.4 7.5 10.8 4.3-1.4 7.5-5.7 7.5-10.8V5.8L12 2.8z"
            fill={active ? '#10b981' : '#38bdf8'}
            fillOpacity={active ? 0.24 : 0.14}
            stroke={active ? '#6ee7b7' : '#94a3b8'}
            strokeWidth="1.8"
            strokeLinejoin="round"
        />
        {active ? (
            <path d="M8.7 12.1l2.2 2.3 4.6-4.7" stroke="#6ee7b7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
            <circle cx="12" cy="12" r="2.2" fill="#7dd3fc" />
        )}
    </svg>
);

export const ExternalLinkIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        <polyline points="15 3 21 3 21 9" />
        <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
);
