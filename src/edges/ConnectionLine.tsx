import React from 'react';
import type { HandlePosition } from '../types';
import { getBezierPath } from '../geometry/paths';
import { useKGraphTheme } from '../theme';

interface ConnectionLineProps {
    sourceX: number;
    sourceY: number;
    sourcePosition: HandlePosition;
    targetX: number;
    targetY: number;
}

/** The dashed line from a source handle to the cursor while connecting. */
const ConnectionLine: React.FC<ConnectionLineProps> = ({ sourceX, sourceY, sourcePosition, targetX, targetY }) => {
    const theme = useKGraphTheme();
    // Arrive from whichever side faces the source.
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const targetPosition: HandlePosition = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'left' : 'right')
        : (dy > 0 ? 'top' : 'bottom');
    const [path] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });

    return (
        <g className="kgraph-connection-line" style={{ pointerEvents: 'none' }}>
            <path d={path} fill="none" stroke={theme.accent} strokeWidth={2} strokeDasharray="6 3" opacity={0.8} />
            <circle cx={targetX} cy={targetY} r={6} fill={theme.accent} opacity={0.6} />
        </g>
    );
};

export default ConnectionLine;
