import React, { useMemo, useState } from 'react';
import type { EdgeComponentProps, Rect } from '../types';
import { getEdgePath } from '../geometry/paths';
import { routeEdge } from '../geometry/routing';
import { useKGraphTheme } from '../theme';

/**
 * LabeledEdge — a styled, optionally labelled edge driven by `edge.data`,
 * so a host can express a whole relation vocabulary (colour · width · dash ·
 * label) as data instead of one edge component per relation.
 *
 * Labels are the crowding problem on a dense canvas: `labelMode` decides when
 * the pill is drawn — always, only while hovered or selected, only while
 * selected, or never. `dim` fades an edge that is outside the current focus.
 *
 * The path follows the edge's `path` type and `waypoints`. With
 * `route: 'auto'` and `obstacles` (the rects of the other nodes) and no
 * waypoints, the edge goes AROUND nodes instead of through them (see
 * routing.ts); when no clear path exists it dims itself and shows its label
 * only on hover.
 */
export type LabelMode = 'always' | 'hover' | 'selected' | 'never';

export interface LabeledEdgeData {
    /** Stroke colour (default: the theme accent). */
    stroke?: string;
    /** Stroke colour while selected (default near-white). */
    selectedStroke?: string;
    width?: number;
    /** SVG dash pattern, e.g. "5 4". */
    dash?: string;
    label?: string;
    labelMode?: LabelMode;
    /** Fade the edge out of focus. */
    dim?: boolean;
    /** Host-side selection (ORed with the canvas's own). */
    selected?: boolean;
    /** Extra class on the visible path (e.g. a flow animation). */
    className?: string;
    onClick?: (e: React.MouseEvent) => void;
    /** 'auto' routes around `obstacles` (ignored when the edge has waypoints). */
    route?: 'bezier' | 'auto';
    /** Node rects the edge must not cross (its own ends excluded). */
    obstacles?: Rect[];
    /** Clearance from obstacles (default 6). */
    margin?: number;
    /** Fans parallel routed edges out: the preferred channel shifts by lane × 10px. */
    lane?: number;
}

const DEFAULT_SELECTED = '#f5f5f7';

export const LabeledEdge: React.FC<EdgeComponentProps> = ({
    id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data, path: pathType, waypoints,
}) => {
    const [hover, setHover] = useState(false);
    const theme = useKGraphTheme();
    const d = (data || {}) as LabeledEdgeData;
    const obstacles = d.route === 'auto' && !waypoints?.length ? d.obstacles : undefined;
    const { path, labelX: lx, labelY: ly, clear } = useMemo(() => {
        if (!obstacles) {
            const [p, x, y] = getEdgePath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, path: pathType, waypoints });
            return { path: p, labelX: x, labelY: y, clear: true };
        }
        return routeEdge({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, obstacles, margin: d.margin, lane: d.lane });
    }, [sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, pathType, waypoints, obstacles, d.margin, d.lane]);
    const isSelected = !!(selected || d.selected);
    const stroke = isSelected ? (d.selectedStroke || DEFAULT_SELECTED) : (d.stroke || theme.accent);
    const width = (d.width ?? 1.4) + (isSelected ? 1 : 0);
    // A blocked edge (no clear route) steps back: dimmed, label on hover.
    const mode: LabelMode = !clear && (d.labelMode || 'always') === 'always' ? 'hover' : (d.labelMode || 'always');
    const showLabel = !!d.label && (
        mode === 'always'
        || (mode === 'hover' && (hover || isSelected))
        || (mode === 'selected' && isSelected)
    );
    const opacity = (d.dim || !clear) && !hover && !isSelected ? 0.3 : 1;
    const clickable = !!d.onClick;
    const labelW = d.label ? d.label.length * 6.4 + 16 : 0;

    return (
        <g
            onClick={d.onClick}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            style={{ cursor: clickable ? 'pointer' : 'default', opacity, transition: 'opacity 150ms' }}
        >
            <defs>
                <marker id={`kgraph-le-${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={stroke} />
                </marker>
            </defs>
            {/* a wide invisible stroke makes a thin edge hoverable and clickable */}
            <path d={path} fill="none" stroke="transparent" strokeWidth={14} />
            <path
                d={path}
                fill="none"
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={d.dash}
                markerEnd={`url(#kgraph-le-${id})`}
                className={d.className}
            />
            {showLabel && (
                <g transform={`translate(${lx}, ${ly})`}>
                    <rect x={-labelW / 2} y={-8} width={labelW} height={16} rx={2} fill={theme.surface} stroke={stroke} strokeWidth={0.8} />
                    <text textAnchor="middle" dominantBaseline="middle" fontSize={9} fontFamily="ui-monospace, monospace" fill={stroke}>{d.label}</text>
                </g>
            )}
        </g>
    );
};

export default LabeledEdge;
