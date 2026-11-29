/**
 * Basic Graph Example
 *
 * Simplest KGraph usage: nodes, edges, drag & drop, and the built-in context menu.
 */
import React, { useState, useCallback } from 'react';
import { KGraphCanvas, Handle, applyNodeChanges, applyEdgeChanges } from '@quantumwake/kgraph';
import type { KGraphNode, KGraphEdge, NodeComponentProps, XY } from '@quantumwake/kgraph';
import NodePalette from './src/NodePalette';
import { nodeActions } from './src/menu';

const BasicNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        padding: '10px 20px', borderRadius: 6,
        border: `2px solid ${selected ? '#a78bfa' : '#4c1d95'}`,
        background: '#1e1b4b', color: '#e2e8f0', fontSize: 14,
        position: 'relative', minWidth: 120,
    }}>
        <Handle id="target-1" type="target" position="top" />
        {data.label}
        <Handle id="source-4" type="source" position="bottom" />
    </div>
);

const palette = [
    { type: 'basic', label: 'Start', color: '#22c55e' },
    { type: 'basic', label: 'Process', color: '#3b82f6' },
    { type: 'basic', label: 'End', color: '#ef4444' },
];

const initialNodes: KGraphNode[] = [
    { id: '1', type: 'basic', position: { x: 100, y: 50 }, data: { label: 'Start' } },
    { id: '2', type: 'basic', position: { x: 100, y: 200 }, data: { label: 'Process' } },
    { id: '3', type: 'basic', position: { x: 100, y: 350 }, data: { label: 'End' } },
];

const initialEdges: KGraphEdge[] = [
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e2-3', source: '2', target: '3' },
];

export default function BasicGraph() {
    const [nodes, setNodes] = useState(initialNodes);
    const [edges, setEdges] = useState(initialEdges);

    const addNode = useCallback((label: string, position: XY) => {
        setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: 'basic', position, data: { label } }]);
    }, []);

    const onDrop = useCallback((e: React.DragEvent, position: XY) => {
        const raw = e.dataTransfer.getData('application/kgraph-node');
        if (raw) addNode(JSON.parse(raw).label, position);
    }, [addNode]);

    return (
        <KGraphCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ basic: BasicNode }}
            onDrop={onDrop}
            contextMenu={(target, defaults) => {
                if (target.kind === 'pane') {
                    return [
                        { type: 'label', label: 'Add node' },
                        ...palette.map((p) => ({ label: p.label, onSelect: () => addNode(p.label, target.position) })),
                        { type: 'separator' },
                        ...defaults,
                    ];
                }
                if (target.kind === 'node') return [...nodeActions(target.node, setNodes), ...defaults];
                return defaults;
            }}
            fitView
        >
            <NodePalette items={palette} />
        </KGraphCanvas>
    );
}
