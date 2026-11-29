/**
 * Drag & Drop Example
 *
 * Node palette with drag-to-canvas, the built-in context menu, and directed arrows.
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

const TaskNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const colors: Record<string, string> = { source: '#22c55e', transform: '#3b82f6', filter: '#f59e0b', output: '#ef4444' };
    const color = colors[data.category] || '#8b5cf6';
    return (
        <div style={{
            padding: '10px 16px', borderRadius: 6,
            border: `2px solid ${selected ? color : color + '66'}`,
            background: `${color}15`, color: '#e2e8f0', fontSize: 13, minWidth: 140, position: 'relative',
        }}>
            <Handle id="target-1" type="target" position="top" style={{ background: color, borderColor: color }} />
            <div style={{ fontSize: 10, color, marginBottom: 2 }}>{data.category?.toUpperCase()}</div>
            <div>{data.label}</div>
            <Handle id="source-4" type="source" position="bottom" style={{ background: color, borderColor: color }} />
        </div>
    );
};

const palette = [
    { type: 'task', label: 'Data Source', color: '#22c55e' },
    { type: 'task', label: 'Transform', color: '#3b82f6' },
    { type: 'task', label: 'Filter', color: '#f59e0b' },
    { type: 'task', label: 'Output', color: '#ef4444' },
];

const categoryMap: Record<string, string> = { 'Data Source': 'source', 'Transform': 'transform', 'Filter': 'filter', 'Output': 'output' };

export default function DragAndDrop() {
    const [nodes, setNodes] = useState<KGraphNode[]>([]);
    const [edges, setEdges] = useState<KGraphEdge[]>([]);

    const onDrop = useCallback((e: React.DragEvent, position: { x: number; y: number }) => {
        const raw = e.dataTransfer.getData('application/kgraph-node');
        if (!raw) return;
        const item = JSON.parse(raw);
        setNodes(prev => [...prev, {
            id: `n-${Date.now()}`, type: 'task', position,
            data: { label: item.label, category: categoryMap[item.label] || 'source' },
        }]);
    }, []);

    return (
        <KGraphCanvas
            nodes={nodes} edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ task: TaskNode }}
            onDrop={onDrop}
            contextMenu={(target, defaults) => {
                if (target.kind === 'pane') {
                    return [
                        { type: 'label', label: 'Add node' },
                        ...palette.map((p) => ({ label: p.label, onSelect: () => setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: 'task', position: target.position, data: { label: p.label, category: categoryMap[p.label] || 'source' } }]) })),
                        { type: 'separator' },
                        ...defaults,
                    ];
                }
                if (target.kind === 'node') return [...nodeActions(target.node, setNodes), ...defaults];
                return defaults;
            }}
            showMiniMap={false}
        >
            <NodePalette items={palette} />
        </KGraphCanvas>
    );
}
