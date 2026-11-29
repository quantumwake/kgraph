import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ContextMenuItem } from '../types';
import { useKGraphTheme } from '../theme';

export interface ContextMenuProps {
    /** Position inside the nearest positioned ancestor (px). */
    x: number;
    y: number;
    items: ContextMenuItem[];
    onClose: () => void;
}

type ActionItem = Extract<ContextMenuItem, { onSelect: () => void }>;
const isAction = (item: ContextMenuItem): item is ActionItem => item.type === undefined || item.type === 'item';

/**
 * A themed menu: arrow keys move, Enter selects, Escape / outside click /
 * scroll closes. The canvas renders one for its `contextMenu` prop; hosts
 * can also render it themselves.
 */
const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
    const theme = useKGraphTheme();
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState({ x, y });
    const [active, setActive] = useState(-1);

    // Keep the whole menu inside its container.
    useLayoutEffect(() => {
        const el = ref.current;
        const parent = el?.offsetParent as HTMLElement | null;
        if (!el || !parent) return;
        setPos({
            x: Math.max(4, Math.min(x, parent.clientWidth - el.offsetWidth - 4)),
            y: Math.max(4, Math.min(y, parent.clientHeight - el.offsetHeight - 4)),
        });
        el.focus({ preventScroll: true });
    }, [x, y]);

    useEffect(() => {
        const onPointer = (e: MouseEvent) => {
            if (!ref.current?.contains(e.target as Node)) onClose();
        };
        const close = () => onClose();
        window.addEventListener('mousedown', onPointer, true);
        window.addEventListener('wheel', close, { passive: true });
        window.addEventListener('blur', close);
        window.addEventListener('resize', close);
        return () => {
            window.removeEventListener('mousedown', onPointer, true);
            window.removeEventListener('wheel', close);
            window.removeEventListener('blur', close);
            window.removeEventListener('resize', close);
        };
    }, [onClose]);

    const enabled = items.map((item, i) => (isAction(item) && !item.disabled ? i : -1)).filter((i) => i >= 0);
    const select = (item: ActionItem) => {
        if (item.disabled) return;
        onClose();
        item.onSelect();
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        e.stopPropagation();
        const at = enabled.indexOf(active);
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setActive(enabled[(at + 1) % enabled.length] ?? -1);
                break;
            case 'ArrowUp':
                e.preventDefault();
                setActive(enabled[(at - 1 + enabled.length) % enabled.length] ?? -1);
                break;
            case 'Enter':
            case ' ': {
                e.preventDefault();
                const item = items[active];
                if (item && isAction(item)) select(item);
                break;
            }
            case 'Escape':
            case 'Tab':
                e.preventDefault();
                onClose();
                break;
        }
    };

    return (
        <div
            ref={ref}
            role="menu"
            tabIndex={-1}
            className="kgraph-context-menu"
            onKeyDown={onKeyDown}
            onMouseDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            style={{
                position: 'absolute',
                left: pos.x,
                top: pos.y,
                zIndex: 50,
                minWidth: 184,
                padding: 4,
                background: theme.surface,
                border: `1px solid ${theme.surfaceBorder}`,
                borderRadius: 8,
                boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
                fontFamily: theme.fontFamily,
                fontSize: 13,
                color: theme.text,
                outline: 'none',
                userSelect: 'none',
            }}
        >
            {items.map((item, i) => {
                if (item.type === 'separator') {
                    return <div key={i} role="separator" style={{ height: 1, margin: '4px 6px', background: theme.surfaceBorder }} />;
                }
                if (item.type === 'label') {
                    return (
                        <div key={i} style={{ padding: '6px 10px 2px', fontSize: 11, fontWeight: 600, letterSpacing: '0.03em', color: theme.textMuted }}>
                            {item.label}
                        </div>
                    );
                }
                const isActive = i === active;
                const color = item.disabled ? theme.textMuted : item.danger ? theme.danger : theme.text;
                return (
                    <button
                        key={i}
                        type="button"
                        role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                        aria-checked={item.checked}
                        aria-disabled={item.disabled}
                        tabIndex={-1}
                        onMouseEnter={() => setActive(item.disabled ? -1 : i)}
                        onClick={() => select(item)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            width: '100%',
                            padding: '6px 10px',
                            border: 'none',
                            borderRadius: 4,
                            background: isActive ? theme.surfaceHover : 'transparent',
                            color,
                            font: 'inherit',
                            textAlign: 'left',
                            cursor: item.disabled ? 'default' : 'pointer',
                            opacity: item.disabled ? 0.5 : 1,
                        }}
                    >
                        <span style={{ width: 14, flexShrink: 0, textAlign: 'center', color: theme.accentStrong }}>
                            {item.checked ? '✓' : item.icon}
                        </span>
                        <span style={{ flex: 1 }}>{item.label}</span>
                        {item.shortcut && <span style={{ color: theme.textMuted, fontSize: 11 }}>{item.shortcut}</span>}
                    </button>
                );
            })}
        </div>
    );
};

export default ContextMenu;
