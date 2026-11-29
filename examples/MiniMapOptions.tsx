/**
 * MiniMap & Background Example
 *
 * Category-colored pipeline with minimap navigation, drag & drop, and the built-in context menu.
 */
import React, { useState, useCallback } from 'react';
import {
    KGraphCanvas,
    Handle,
    applyNodeChanges,
    applyEdgeChanges,
} from '@quantumwake/kgraph';
import type { KGraphNode, KGraphEdge, NodeComponentProps } from '@quantumwake/kgraph';
import NodePalette from './src/NodePalette';
import { nodeActions } from './src/menu';

const colors: Record<string, string> = { source: '#22c55e', transform: '#3b82f6', sink: '#ef4444' };

const CategoryNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const color = colors[data.category] || '#8b5cf6';
    return (
        <div style={{
            padding: '10px 18px', borderRadius: 6,
            border: `2px solid ${selected ? color : color + '66'}`,
            background: `${color}15`, color: '#e2e8f0', fontSize: 13, position: 'relative',
        }}>
            <Handle id="target-1" type="target" position="top" style={{ background: color, borderColor: color }} />
            <div style={{ fontSize: 10, color, marginBottom: 2 }}>{data.category}</div>
            {data.label}
            <Handle id="source-4" type="source" position="bottom" style={{ background: color, borderColor: color }} />
        </div>
    );
};

const palette = [
    { type: 'cat', label: 'Source', color: '#22c55e' },
    { type: 'cat', label: 'Transform', color: '#3b82f6' },
    { type: 'cat', label: 'Sink', color: '#ef4444' },
];
const catMap: Record<string, string> = { Source: 'source', Transform: 'transform', Sink: 'sink' };

const initialNodes: KGraphNode[] = [
    { id: 's1', type: 'cat', position: { x: 0, y: 0 }, data: { label: 'API', category: 'source' } },
    { id: 's2', type: 'cat', position: { x: 250, y: 0 }, data: { label: 'Files', category: 'source' } },
    { id: 't1', type: 'cat', position: { x: 50, y: 180 }, data: { label: 'Parse', category: 'transform' } },
    { id: 't2', type: 'cat', position: { x: 300, y: 180 }, data: { label: 'Enrich', category: 'transform' } },
    { id: 't3', type: 'cat', position: { x: 180, y: 340 }, data: { label: 'Merge', category: 'transform' } },
    { id: 'k1', type: 'cat', position: { x: 50, y: 500 }, data: { label: 'Database', category: 'sink' } },
    { id: 'k2', type: 'cat', position: { x: 320, y: 500 }, data: { label: 'Webhook', category: 'sink' } },
];

const initialEdges: KGraphEdge[] = [
    { id: 'e1', source: 's1', target: 't1' },
    { id: 'e2', source: 's2', target: 't2' },
    { id: 'e3', source: 't1', target: 't3' },
    { id: 'e4', source: 't2', target: 't3' },
    { id: 'e5', source: 't3', target: 'k1' },
    { id: 'e6', source: 't3', target: 'k2' },
];

export default function MiniMapOptions() {
    const [nodes, setNodes] = useState(initialNodes);
    const [edges, setEdges] = useState(initialEdges);

    const onDrop = useCallback((e: React.DragEvent, position: { x: number; y: number }) => {
        const raw = e.dataTransfer.getData('application/kgraph-node');
        if (!raw) return;
        const item = JSON.parse(raw);
        setNodes(prev => [...prev, { id: `n-${Date.now()}`, type: 'cat', position, data: { label: item.label, category: catMap[item.label] || 'transform' } }]);
    }, []);

    return (
        <KGraphCanvas
            nodes={nodes} edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ cat: CategoryNode }}
            onDrop={onDrop}
            contextMenu={(target, defaults) => {
                if (target.kind === 'pane') {
                    return [
                        { type: 'label', label: 'Add node' },
                        ...palette.map((p) => ({ label: p.label, onSelect: () => setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: 'cat', position: target.position, data: { label: p.label, category: catMap[p.label] || 'transform' } }]) })),
                        { type: 'separator' },
                        ...defaults,
                    ];
                }
                if (target.kind === 'node') return [...nodeActions(target.node, setNodes), ...defaults];
                return defaults;
            }}
            fitView
            showMiniMap
            showBackground
            backgroundGap={24}
        >
            <NodePalette items={palette} />
        </KGraphCanvas>
    );
}
