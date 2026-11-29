import React, { useEffect, useRef, useState } from 'react';
import type { EdgeComponentProps, HandlePosition, NodeComponentProps, Rect } from '../types';
import Handle from '../nodes/Handle';
import { getEdgePath } from '../geometry/paths';
import { routeEdge } from '../geometry/routing';
import { useKGraphTheme } from '../theme';
import type { EdgeEnd, LineStyle, NodeShape } from './model';
import type { NodeStyle } from './styles';

// ============================================================================
// Data carried on canvas nodes / edges
// ============================================================================

export interface MermaidNodeData {
    label: string;
    shape: NodeShape;
    style?: NodeStyle;
    /** Commit an edited label (double-click the node to edit). */
    onLabelChange?: (label: string) => void;
}

export interface MermaidSubgraphData {
    label: string;
    width: number;
    height: number;
    style?: NodeStyle;
    onLabelChange?: (label: string) => void;
}

export interface MermaidEdgeData {
    label?: string;
    line: LineStyle;
    head: EdgeEnd;
    tail: EdgeEnd;
    /** Nodes near the edge it should go around (curved edges without pivots only). */
    obstacles?: Rect[];
}

// ============================================================================
// Inline label editor
// ============================================================================

function useLabelEditor(label: string, onCommit?: (label: string) => void) {
    const [draft, setDraft] = useState<string | null>(null);
    const editing = draft !== null;
    const start = () => onCommit && setDraft(label);
    const commit = () => {
        if (draft !== null && draft !== label) onCommit?.(draft);
        setDraft(null);
    };
    const field = editing ? (
        <LabelInput value={draft} onChange={setDraft} onCommit={commit} onCancel={() => setDraft(null)} />
    ) : null;
    return { editing, start, field };
}

function LabelInput({ value, onChange, onCommit, onCancel }: {
    value: string; onChange: (v: string) => void; onCommit: () => void; onCancel: () => void;
}) {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => {
        ref.current?.focus();
        ref.current?.select();
    }, []);
    return (
        <input
            ref={ref}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onCommit}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') onCommit();
                if (e.key === 'Escape') onCancel();
            }}
            style={{
                width: `${Math.max(4, value.length + 1)}ch`, maxWidth: 320, font: 'inherit', color: 'inherit', textAlign: 'center',
                background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', outline: 'none', padding: 0,
            }}
        />
    );
}

// ============================================================================
// Node shapes
// ============================================================================

/** Polygons in a 0–100 box, stretched to the node. */
const POLYGON: Partial<Record<NodeShape, string>> = {
    rhombus: '50,0 100,50 50,100 0,50',
    hexagon: '12,0 88,0 100,50 88,100 12,100 0,50',
    parallelogram: '14,0 100,0 86,100 0,100',
    'parallelogram-alt': '0,0 86,0 100,100 14,100',
    trapezoid: '14,0 86,0 100,100 0,100',
    'trapezoid-alt': '0,0 100,0 86,100 14,100',
    asymmetric: '0,0 100,0 100,100 0,100 14,50',
};

const PADDING: Partial<Record<NodeShape, string>> = {
    rhombus: '24px 40px',
    hexagon: '10px 30px',
    parallelogram: '10px 30px',
    'parallelogram-alt': '10px 30px',
    trapezoid: '10px 30px',
    'trapezoid-alt': '10px 30px',
    asymmetric: '10px 20px 10px 32px',
    cylinder: '22px 18px 14px',
    subroutine: '10px 26px',
    circle: '14px',
    doublecircle: '14px',
};

const RADIUS: Partial<Record<NodeShape, number | string>> = {
    rect: 3, subroutine: 3, round: 12, stadium: 999, circle: '50%', doublecircle: '50%',
};

const SIDES: HandlePosition[] = ['top', 'right', 'bottom', 'left'];

/** Every Mermaid flowchart shape, label editable in place, four connection points. */
export const MermaidNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const d = data as MermaidNodeData;
    const theme = useKGraphTheme();
    const [hover, setHover] = useState(false);
    const { editing, start, field } = useLabelEditor(d.label, d.onLabelChange);

    const fill = d.style?.fill ?? theme.nodeBackground;
    const stroke = d.style?.stroke ?? (selected ? theme.accentStrong : theme.accent);
    const strokeWidth = d.style?.strokeWidth ?? (selected ? 2 : 1.5);
    const polygon = POLYGON[d.shape];
    const svgShape = polygon || d.shape === 'cylinder';
    const round = d.shape === 'circle' || d.shape === 'doublecircle';
    const handle = { opacity: hover || selected ? 0.9 : 0, width: 7, height: 7 };

    return (
        <div
            className="kgraph-mermaid-node"
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            onDoubleClick={(e) => {
                e.stopPropagation();
                start();
            }}
            style={{
                position: 'relative',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: round ? 64 : d.shape === 'rhombus' ? 120 : 96,
                minHeight: d.shape === 'rhombus' ? 72 : 42,
                aspectRatio: round ? '1' : undefined,
                padding: PADDING[d.shape] ?? '10px 16px',
                color: d.style?.color ?? theme.nodeText,
                fontFamily: theme.fontFamily,
                fontSize: 13,
                lineHeight: 1.3,
                textAlign: 'center',
                whiteSpace: 'pre-wrap',
                maxWidth: 260,
                background: svgShape ? 'transparent' : fill,
                border: svgShape ? 'none' : `${strokeWidth}px ${d.style?.strokeDasharray ? 'dashed' : 'solid'} ${stroke}`,
                borderRadius: RADIUS[d.shape] ?? 0,
                outline: d.shape === 'doublecircle' ? `${strokeWidth}px solid ${stroke}` : undefined,
                outlineOffset: d.shape === 'doublecircle' ? 3 : undefined,
                filter: selected ? `drop-shadow(0 0 6px ${theme.accent})` : undefined,
                transition: 'filter 120ms',
            }}
        >
            {svgShape && (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
                    {polygon ? (
                        <polygon points={polygon} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={d.style?.strokeDasharray} vectorEffect="non-scaling-stroke" />
                    ) : (
                        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke">
                            <path d="M0,10 A50,10 0 0 1 100,10 V90 A50,10 0 0 1 0,90 Z" vectorEffect="non-scaling-stroke" />
                            <path d="M0,10 A50,10 0 0 0 100,10" fill="none" vectorEffect="non-scaling-stroke" />
                        </g>
                    )}
                </svg>
            )}
            {d.shape === 'subroutine' && (
                <>
                    <span style={{ position: 'absolute', top: 0, bottom: 0, left: 8, borderLeft: `${strokeWidth}px solid ${stroke}` }} />
                    <span style={{ position: 'absolute', top: 0, bottom: 0, right: 8, borderLeft: `${strokeWidth}px solid ${stroke}` }} />
                </>
            )}
            <span style={{ position: 'relative' }}>{editing ? field : d.label}</span>
            {SIDES.map((side) => (
                <React.Fragment key={side}>
                    <Handle id={`target-${side}`} type="target" position={side} style={handle} />
                    <Handle id={`source-${side}`} type="source" position={side} style={handle} />
                </React.Fragment>
            ))}
        </div>
    );
};

// ============================================================================
// Subgraph frame
// ============================================================================

/**
 * A subgraph: a titled frame around its members. Only the title bar takes
 * the pointer (drag it to move the group); the body lets clicks through to
 * the edges and pane beneath.
 */
export const MermaidSubgraph: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const d = data as MermaidSubgraphData;
    const theme = useKGraphTheme();
    const { editing, start, field } = useLabelEditor(d.label, d.onLabelChange);
    const stroke = d.style?.stroke ?? (selected ? theme.accentStrong : theme.surfaceBorder);
    return (
        <div
            className="kgraph-mermaid-subgraph"
            style={{
                width: d.width,
                height: d.height,
                boxSizing: 'border-box',
                border: `1.5px dashed ${stroke}`,
                borderRadius: 10,
                background: d.style?.fill ?? `color-mix(in srgb, ${theme.accent} 5%, transparent)`,
                pointerEvents: 'none',
                fontFamily: theme.fontFamily,
            }}
        >
            <div
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    start();
                }}
                style={{
                    pointerEvents: 'auto',
                    display: 'inline-block',
                    padding: '5px 10px',
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: '0.04em',
                    textTransform: editing ? 'none' : 'uppercase',
                    color: d.style?.color ?? (selected ? theme.accentStrong : theme.textMuted),
                    cursor: 'grab',
                }}
            >
                {editing ? field : d.label}
            </div>
        </div>
    );
};

// ============================================================================
// Edges
// ============================================================================

function Marker({ id, end, color, start }: { id: string; end: EdgeEnd; color: string; start?: boolean }) {
    if (end === 'none') return null;
    return (
        <marker id={id} viewBox="0 0 10 10" refX={end === 'cross' ? 10 : 9} refY="5" markerWidth="7" markerHeight="7" orient={start ? 'auto-start-reverse' : 'auto'}>
            {end === 'arrow' && <path d="M0,0 L10,5 L0,10 z" fill={color} />}
            {end === 'circle' && <circle cx="5" cy="5" r="4" fill={color} />}
            {end === 'cross' && <path d="M1,1 L9,9 M9,1 L1,9" stroke={color} strokeWidth="2" />}
        </marker>
    );
}

/** A Mermaid link: solid / dotted / thick / invisible, any end markers, a label. */
export const MermaidEdge: React.FC<EdgeComponentProps> = (props) => {
    const { id, selected, data } = props;
    const d = (data ?? { line: 'solid', head: 'arrow', tail: 'none' }) as MermaidEdgeData;
    const theme = useKGraphTheme();
    const [hover, setHover] = useState(false);
    // A plain curve that would cross a node detours around it instead.
    const routed = d.obstacles?.length && !props.waypoints?.length && props.path === 'bezier';
    let path: string, lx: number, ly: number;
    if (routed) {
        const r = routeEdge({ ...props, obstacles: d.obstacles, margin: 8 });
        [path, lx, ly] = [r.path, r.labelX, r.labelY];
    } else {
        [path, lx, ly] = getEdgePath(props);
    }

    const color = selected ? theme.accentStrong : hover ? theme.accentStrong : theme.accent;
    const invisible = d.line === 'invisible';
    const width = d.line === 'thick' ? 3.5 : selected ? 2.2 : 1.6;
    const key = id.replace(/[^\w-]/g, '_');
    const label = d.label;
    const labelW = label ? Math.min(240, label.length * 6.6 + 14) : 0;

    return (
        <g onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
            <defs>
                <Marker id={`kgm-${key}-head`} end={d.head} color={color} />
                <Marker id={`kgm-${key}-tail`} end={d.tail} color={color} start />
            </defs>
            <path d={path} fill="none" stroke="transparent" strokeWidth={16} style={{ cursor: 'pointer' }} />
            <path
                d={path}
                fill="none"
                stroke={color}
                strokeWidth={width}
                strokeDasharray={d.line === 'dotted' ? '3 4' : invisible ? '2 6' : undefined}
                opacity={invisible ? (selected || hover ? 0.5 : 0) : 1}
                markerEnd={d.head !== 'none' ? `url(#kgm-${key}-head)` : undefined}
                markerStart={d.tail !== 'none' ? `url(#kgm-${key}-tail)` : undefined}
                style={{ pointerEvents: 'none' }}
            />
            {label && (
                <g transform={`translate(${lx}, ${ly})`} style={{ pointerEvents: 'none' }}>
                    <rect x={-labelW / 2} y={-10} width={labelW} height={20} rx={4} fill={theme.surface} stroke={theme.surfaceBorder} />
                    <text textAnchor="middle" dominantBaseline="central" fontSize={11} fontFamily={theme.fontFamily} fill={theme.text}>
                        {label.length > 36 ? label.slice(0, 35) + '…' : label}
                    </text>
                </g>
            )}
        </g>
    );
};
