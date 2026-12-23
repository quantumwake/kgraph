import React, { useMemo, useRef, useState } from 'react';
import type { KGraphTheme } from '../types';
import { useKGraphTheme } from '../theme';
import { setNodeDrag, type NodeDragPayload } from './drag';

/** One entry of a palette: what it shows, and the payload it drags. */
export interface PaletteItem<D extends Record<string, unknown> = Record<string, unknown>> extends NodeDragPayload<D> {
    /** React key and stable id (default: `type` + `label`). */
    id?: string;
    label: string;
    /** A short help text, shown under the label. */
    description?: string;
    icon?: React.ReactNode;
    /** Items with the same group are shown together under its name, in order of first appearance. */
    group?: string;
    /** Shown, focusable and announced, but neither drags nor activates. */
    disabled?: boolean;
}

export interface NodePaletteProps<D extends Record<string, unknown> = Record<string, unknown>> {
    items: PaletteItem<D>[];
    /**
     * Enter, Space or a click on an item. This is the way to add a node
     * without a pointer drag — e.g. add it at the centre of the view.
     */
    onActivate?: (item: PaletteItem<D>) => void;
    /** The accessible name of the palette (default "Node palette"). */
    label?: string;
    /** A visible heading above the items. */
    heading?: React.ReactNode;
    /** Colours for a palette outside a canvas (inside one it uses the canvas theme). */
    theme?: Partial<KGraphTheme>;
    className?: string;
    style?: React.CSSProperties;
}

const itemKey = (item: PaletteItem<any>, i: number) => item.id ?? `${item.type}:${item.label}:${i}`;

/**
 * NodePalette — a vertical toolbar of node kinds. Drag an item onto a canvas
 * (the payload is `NodeDragPayload` under `NODE_DRAG_TYPE`; read it with
 * `useNodeDrop` or `readNodeDrag`), or focus it and press Enter or Space.
 * Arrow keys, Home and End move between items; one item is in the tab order.
 */
export function NodePalette<D extends Record<string, unknown> = Record<string, unknown>>({
    items, onActivate, label = 'Node palette', heading, theme: themeOverride, className = '', style,
}: NodePaletteProps<D>) {
    const base = useKGraphTheme();
    const theme = useMemo(() => ({ ...base, ...themeOverride }), [base, themeOverride]);
    const [active, setActive] = useState(0);
    const [hover, setHover] = useState<number | null>(null);
    const refs = useRef<(HTMLDivElement | null)[]>([]);

    const groups = useMemo(() => {
        const order: (string | undefined)[] = [];
        const byGroup = new Map<string | undefined, { item: PaletteItem<D>; index: number }[]>();
        items.forEach((item, index) => {
            if (!byGroup.has(item.group)) {
                byGroup.set(item.group, []);
                order.push(item.group);
            }
            byGroup.get(item.group)!.push({ item, index });
        });
        return order.map((g) => ({ name: g, entries: byGroup.get(g)! }));
    }, [items]);

    // Visual order: grouped. Keyboard order follows it.
    const visual = useMemo(() => groups.flatMap((g) => g.entries.map((e) => e.index)), [groups]);
    const current = Math.min(active, Math.max(visual.length - 1, 0));

    const focusAt = (pos: number) => {
        const next = (pos + visual.length) % visual.length;
        setActive(next);
        refs.current[visual[next]]?.focus();
    };

    const activate = (item: PaletteItem<D>) => {
        if (!item.disabled) onActivate?.(item);
    };

    const onKeyDown = (e: React.KeyboardEvent, item: PaletteItem<D>, pos: number) => {
        switch (e.key) {
            case 'ArrowDown':
            case 'ArrowRight':
                e.preventDefault();
                focusAt(pos + 1);
                break;
            case 'ArrowUp':
            case 'ArrowLeft':
                e.preventDefault();
                focusAt(pos - 1);
                break;
            case 'Home':
                e.preventDefault();
                focusAt(0);
                break;
            case 'End':
                e.preventDefault();
                focusAt(visual.length - 1);
                break;
            case 'Enter':
            case ' ':
                e.preventDefault();
                activate(item);
                break;
        }
    };

    return (
        <div
            role="toolbar"
            aria-label={label}
            aria-orientation="vertical"
            className={`kgraph-palette ${className}`}
            style={{
                display: 'flex', flexDirection: 'column', gap: 8, padding: 8, minWidth: 160,
                background: theme.surface, border: `1px solid ${theme.surfaceBorder}`, borderRadius: 8,
                color: theme.text, fontFamily: theme.fontFamily, fontSize: 12,
                ...style,
            }}
            // A press inside the palette is not a press on the canvas below it.
            onMouseDown={(e) => e.stopPropagation()}
        >
            {heading != null && (
                <div style={{ fontSize: 11, fontWeight: 600, color: theme.textMuted, padding: '0 4px' }}>{heading}</div>
            )}
            {groups.map((group, g) => {
                const list = group.entries.map(({ item, index }) => {
                    const pos = visual.indexOf(index);
                    const isHover = hover === index && !item.disabled;
                    return (
                        <div
                            key={itemKey(item, index)}
                            ref={(el) => {
                                refs.current[index] = el;
                            }}
                            role="button"
                            tabIndex={pos === current ? 0 : -1}
                            aria-disabled={item.disabled || undefined}
                            draggable={!item.disabled}
                            data-kgraph-palette-item={item.type}
                            onDragStart={(e) => {
                                if (item.disabled) {
                                    e.preventDefault();
                                    return;
                                }
                                setNodeDrag(e.dataTransfer, { type: item.type, label: item.label, data: item.data });
                            }}
                            onClick={() => {
                                setActive(pos);
                                activate(item);
                            }}
                            onFocus={() => setActive(pos)}
                            onKeyDown={(e) => onKeyDown(e, item, pos)}
                            onMouseEnter={() => setHover(index)}
                            onMouseLeave={() => setHover((h) => (h === index ? null : h))}
                            style={{
                                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6,
                                border: `1px solid ${isHover ? theme.accent : theme.surfaceBorder}`,
                                background: isHover ? theme.surfaceHover : 'transparent',
                                color: item.disabled ? theme.textMuted : theme.text,
                                opacity: item.disabled ? 0.6 : 1,
                                cursor: item.disabled ? 'not-allowed' : 'grab',
                                userSelect: 'none',
                                outlineColor: theme.accentStrong,
                            }}
                        >
                            {item.icon != null && <span aria-hidden="true" style={{ display: 'flex', flexShrink: 0, color: theme.accent }}>{item.icon}</span>}
                            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                <span style={{ fontWeight: 500 }}>{item.label}</span>
                                {item.description && <span style={{ fontSize: 11, color: theme.textMuted }}>{item.description}</span>}
                            </span>
                        </div>
                    );
                });
                return group.name === undefined ? (
                    <div key={`g-${g}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{list}</div>
                ) : (
                    <div key={`g-${g}`} role="group" aria-label={group.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div aria-hidden="true" style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: theme.textMuted, padding: '0 4px' }}>
                            {group.name}
                        </div>
                        {list}
                    </div>
                );
            })}
        </div>
    );
}

export default NodePalette;
