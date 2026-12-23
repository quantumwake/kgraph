import React, { useContext, useState } from 'react';
import type { HandlePosition, HandleProps } from '../types';
import { useKGraphTheme } from '../theme';
import { InteractionContext, NodeIdContext } from './NodeContext';

const PLACEMENT: Record<HandlePosition, React.CSSProperties> = {
    top: { top: 0, left: '50%', transform: 'translate(-50%, -50%)' },
    bottom: { bottom: 0, left: '50%', transform: 'translate(-50%, 50%)' },
    left: { left: 0, top: '50%', transform: 'translate(-50%, -50%)' },
    right: { right: 0, top: '50%', transform: 'translate(50%, -50%)' },
};

/**
 * A connection point on a node. Its measured centre is where `fixed` edges
 * attach and what `auto` edges choose between; drag from a `source` handle
 * to draw a new connection. Override `style` to move or restyle it — the
 * canvas measures where it actually sits.
 */
const Handle: React.FC<HandleProps> = ({ id, type, position, label, style, className = '' }) => {
    const [hovered, setHovered] = useState(false);
    const nodeId = useContext(NodeIdContext);
    const { connectable, startConnection } = useContext(InteractionContext);
    const theme = useKGraphTheme();

    const isSource = type === 'source';
    const canStart = isSource && connectable && nodeId !== null;
    const base = isSource ? theme.accent : theme.accentMuted;
    const ring = isSource ? theme.accentStrong : theme.accent;

    const onMouseDown = (e: React.MouseEvent) => {
        if (!canStart || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        startConnection(nodeId, id, e);
    };

    return (
        <div
            className={`kgraph-handle kgraph-handle-${type} kgraph-handle-${position} ${className}`}
            style={{
                position: 'absolute',
                zIndex: 20,
                width: hovered ? 12 : 8,
                height: hovered ? 12 : 8,
                borderRadius: '50%',
                background: hovered ? ring : base,
                border: `2px solid ${ring}`,
                cursor: canStart ? 'crosshair' : 'default',
                transition: 'width 0.15s, height 0.15s, background 0.15s, box-shadow 0.15s',
                boxShadow: hovered ? `0 0 6px ${ring}88` : 'none',
                ...PLACEMENT[position],
                ...style,
            }}
            data-handleid={id}
            data-handletype={type}
            data-handleposition={position}
            data-handlelabel={label}
            title={label}
            data-nodeid={nodeId ?? undefined}
            onMouseDown={onMouseDown}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
        />
    );
};

export default Handle;
