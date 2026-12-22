import { createContext, useContext } from 'react';
import type { KGraphTheme } from './types';

/** The dark violet look kgraph has always had. */
export const defaultTheme: KGraphTheme = {
    background: '#0e0e10',
    grid: 'rgba(255, 255, 255, 0.15)',
    accent: '#8b5cf6',
    accentStrong: '#a78bfa',
    accentMuted: '#6d28d9',
    nodeBackground: '#1a1a2e',
    nodeText: '#ffffff',
    surface: '#18181b',
    surfaceBorder: '#303033',
    surfaceHover: '#27272a',
    text: '#e4e4e7',
    textMuted: '#71717a',
    danger: '#f87171',
    success: '#34d399',
    warning: '#fbbf24',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

export const ThemeContext = createContext<KGraphTheme>(defaultTheme);

/** The canvas theme — use it in custom nodes and edges to match the canvas. */
export function useKGraphTheme(): KGraphTheme {
    return useContext(ThemeContext);
}
