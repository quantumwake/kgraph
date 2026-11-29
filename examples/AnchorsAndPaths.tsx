/**
 * Anchors & Paths Example
 *
 * How edge ends attach (fixed / auto / floating) and the path shapes
 * (bezier / straight / step / smoothstep), including edges with pivots.
 * Nodes with 8 handles sit next to nodes with no handles at all — `floating`
 * (and `auto`, which falls back to floating) connects either.
 */
import React, { useState } from 'react';
import { KGraphCanvas, Handle, applyNodeChanges, applyEdgeChanges } from '@quantumwake/kgraph';
import type {
    AnchorMode, EdgePathType, HandlePosition, KGraphEdge, KGraphNode, NodeComponentProps,
} from '@quantumwake/kgraph';

const SIDES: Array<[HandlePosition, string]> = [['top', '1'], ['left', '2'], ['right', '3'], ['bottom', '4']];

/** A card with a source + target handle on every side. */
const PortNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        padding: '12px 22px', borderRadius: 6, minWidth: 120, textAlign: 'center',
        border: `2px solid ${selected ? '#a78bfa' : '#4c1d95'}`,
        background: '#1e1b4b', color: '#e2e8f0', fontSize: 13, position: 'relative',
    }}>
        {SIDES.map(([position, n]) => (
            <React.Fragment key={position}>
                <Handle id={`target-${n}`} type="target" position={position} />
                <Handle id={`source-${n}`} type="source" position={position} style={{ opacity: 0 }} />
            </React.Fragment>
        ))}
        {data.label}
        <div style={{ fontSize: 10, color: '#8b5cf6' }}>8 handles</div>
    </div>
);

/** No handles: edges can only attach with `floating` (or `auto`). */
const PlainNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        width: 110, height: 110, borderRadius: '50%', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', fontSize: 13, color: '#e2e8f0',
        border: `2px solid ${selected ? '#34d399' : '#065f46'}`, background: '#022c22',
    }}>
        {data.label}
        <div style={{ fontSize: 10, color: '#34d399' }}>no handles</div>
    </div>
);

const nodeTypes = { port: PortNode, plain: PlainNode };

const initialNodes: KGraphNode[] = [
    { id: 'a', type: 'port', position: { x: 0, y: 0 }, data: { label: 'Alpha' } },
    { id: 'b', type: 'port', position: { x: 360, y: 160 }, data: { label: 'Beta' } },
    { id: 'c', type: 'plain', position: { x: 20, y: 300 }, data: { label: 'Gamma' } },
    { id: 'd', type: 'port', position: { x: 520, y: 420 }, data: { label: 'Delta' } },
    { id: 'e', type: 'plain', position: { x: 760, y: 40 }, data: { label: 'Epsilon' } },
];

const initialEdges: KGraphEdge[] = [
    { id: 'a-b', source: 'a', target: 'b', sourceHandle: 'source-4', targetHandle: 'target-1' },
    { id: 'a-c', source: 'a', target: 'c' },
    { id: 'b-d', source: 'b', target: 'd' },
    { id: 'c-d', source: 'c', target: 'd' },
    { id: 'b-e', source: 'b', target: 'e' },
    // Its own path type and pivots override the canvas defaults.
    {
        id: 'a-e', source: 'a', target: 'e', anchor: 'floating', path: 'straight',
        waypoints: [{ x: 240, y: -80 }, { x: 600, y: -80 }],
    },
];

const ANCHORS: AnchorMode[] = ['fixed', 'auto', 'floating'];
const PATHS: EdgePathType[] = ['bezier', 'straight', 'step', 'smoothstep'];

function Segmented<T extends string>({ label, options, value, onChange }: {
    label: string; options: T[]; value: T; onChange: (v: T) => void;
}) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.04em', width: 52 }}>{label}</span>
            {options.map((o) => (
                <button
                    key={o}
                    onClick={() => onChange(o)}
                    style={{
                        padding: '4px 10px', borderRadius: 4, fontSize: 12, cursor: 'pointer',
                        border: `1px solid ${o === value ? '#7c3aed' : '#27272a'}`,
                        background: o === value ? '#2e1065' : '#18181b',
                        color: o === value ? '#c4b5fd' : '#a1a1aa',
                    }}
                >
                    {o}
                </button>
            ))}
        </div>
    );
}

export default function AnchorsAndPaths() {
    const [nodes, setNodes] = useState(initialNodes);
    const [edges, setEdges] = useState(initialEdges);
    const [anchor, setAnchor] = useState<AnchorMode>('auto');
    const [path, setPath] = useState<EdgePathType>('bezier');

    return (
        <KGraphCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={{ anchor, path }}
            contextMenu
            fitView
        >
            <div style={{
                position: 'absolute', top: 10, left: 10, zIndex: 50, display: 'flex', flexDirection: 'column', gap: 8,
                background: '#111113ee', border: '1px solid #27272a', borderRadius: 8, padding: 10, backdropFilter: 'blur(8px)',
            }}>
                <Segmented label="Anchor" options={ANCHORS} value={anchor} onChange={setAnchor} />
                <Segmented label="Path" options={PATHS} value={path} onChange={setPath} />
                <div style={{ fontSize: 11, color: '#71717a', lineHeight: 1.5, maxWidth: 360 }}>
                    Select an edge to drag its pivots · double-click an edge to add a pivot ·
                    double-click a pivot to remove it · right-click an edge to set its own path and anchors.
                </div>
            </div>
        </KGraphCanvas>
    );
}
