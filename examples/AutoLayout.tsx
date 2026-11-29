/**
 * Auto Layout Example
 *
 * A tangled DAG (long-span edges, one cycle) that `useKGraph().organize()`
 * lays out in layers. Edges spanning several layers get waypoints through the
 * gaps; `anchor: 'auto'` lets every edge pick the handles facing the flow.
 * Right-click the pane for the same commands.
 */
import React, { useState } from 'react';
import { KGraphCanvas, Handle, applyNodeChanges, applyEdgeChanges, useKGraph } from '@quantumwake/kgraph';
import type { HandlePosition, KGraphEdge, KGraphNode, LayoutDirection, NodeComponentProps } from '@quantumwake/kgraph';

const SIDES: Array<[HandlePosition, string]> = [['top', '1'], ['left', '2'], ['right', '3'], ['bottom', '4']];

const StepNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        padding: '8px 16px', borderRadius: 6, minWidth: 96, textAlign: 'center',
        border: `2px solid ${selected ? '#a78bfa' : '#3f3f46'}`,
        background: '#18181b', color: '#e4e4e7', fontSize: 13, position: 'relative',
    }}>
        {SIDES.map(([position, n]) => (
            <React.Fragment key={position}>
                <Handle id={`target-${n}`} type="target" position={position} style={{ opacity: 0.4 }} />
                <Handle id={`source-${n}`} type="source" position={position} style={{ opacity: 0 }} />
            </React.Fragment>
        ))}
        {data.label}
    </div>
);

const labels = ['ingest', 'parse', 'validate', 'dedupe', 'enrich', 'geo', 'score', 'rank', 'cache', 'index', 'notify', 'audit', 'archive', 'report'];

// Scattered on purpose: organize() fixes it.
const initialNodes: KGraphNode[] = labels.map((label, i) => ({
    id: label,
    type: 'step',
    position: { x: ((i * 397) % 900), y: ((i * 251) % 600) },
    data: { label },
}));

const links: Array<[string, string]> = [
    ['ingest', 'parse'], ['parse', 'validate'], ['validate', 'dedupe'], ['dedupe', 'enrich'],
    ['enrich', 'geo'], ['enrich', 'score'], ['geo', 'score'], ['score', 'rank'], ['rank', 'cache'],
    ['rank', 'index'], ['index', 'notify'], ['cache', 'notify'], ['validate', 'audit'],
    ['audit', 'archive'], ['notify', 'report'], ['archive', 'report'],
    ['ingest', 'archive'], // long span
    ['parse', 'index'], // long span
    ['report', 'audit'], // closes a cycle
];

const initialEdges: KGraphEdge[] = links.map(([source, target]) => ({ id: `${source}-${target}`, source, target }));

function Toolbar() {
    const { organize } = useKGraph();
    const directions: Array<[LayoutDirection, string]> = [['TB', '↓ Top → bottom'], ['LR', '→ Left → right'], ['BT', '↑ Bottom → top'], ['RL', '← Right → left']];
    return (
        <div style={{
            position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 50, display: 'flex', gap: 6,
            background: '#111113ee', border: '1px solid #27272a', borderRadius: 8, padding: 8, backdropFilter: 'blur(8px)',
        }}>
            {directions.map(([direction, label]) => (
                <button
                    key={direction}
                    onClick={() => organize({ direction })}
                    style={{ padding: '6px 12px', borderRadius: 4, border: '1px solid #3f3f46', background: '#18181b', color: '#e4e4e7', fontSize: 12, cursor: 'pointer' }}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

export default function AutoLayout() {
    const [nodes, setNodes] = useState(initialNodes);
    const [edges, setEdges] = useState(initialEdges);

    return (
        <KGraphCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ step: StepNode }}
            defaultEdgeOptions={{ anchor: 'auto' }}
            layoutOptions={{ nodeGap: 32, layerGap: 64 }}
            contextMenu
            fitView
        >
            <Toolbar />
        </KGraphCanvas>
    );
}
