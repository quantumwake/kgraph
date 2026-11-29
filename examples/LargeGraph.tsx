/**
 * Large Graph Example
 *
 * Procedurally generated grid for performance testing, with drag & drop and the built-in context menu.
 */
import React, { useState, useMemo, useCallback } from 'react';
import {
    KGraphCanvas,
    Handle,
    applyNodeChanges,
    applyEdgeChanges,
} from '@quantumwake/kgraph';
import type { KGraphNode, KGraphEdge, NodeComponentProps } from '@quantumwake/kgraph';
import NodePalette from './src/NodePalette';
import { nodeActions } from './src/menu';

const CompactNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        padding: '6px 12px', borderRadius: 4,
        border: `1px solid ${selected ? '#60a5fa' : '#334155'}`,
        background: '#1e293b', color: '#cbd5e1', fontSize: 11, position: 'relative', minWidth: 80, textAlign: 'center',
    }}>
        <Handle id="target-1" type="target" position="top" />
        {data.label}
        <Handle id="source-4" type="source" position="bottom" />
    </div>
);

function generateGraph(rows: number, cols: number) {
    const nodes: KGraphNode[] = [];
    const edges: KGraphEdge[] = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const id = `n-${r}-${c}`;
            nodes.push({ id, type: 'compact', position: { x: c * 160, y: r * 100 }, data: { label: `${r},${c}` } });
            if (r > 0) edges.push({ id: `e-${r}-${c}-up`, source: `n-${r - 1}-${c}`, target: id });
            if (c > 0 && r % 2 === 0) edges.push({ id: `e-${r}-${c}-left`, source: `n-${r}-${c - 1}`, target: id });
        }
    }
    return { nodes, edges };
}

const palette = [{ type: 'compact', label: 'Node', color: '#60a5fa' }];

export default function LargeGraph() {
    const { nodes: init, edges: initEdges } = useMemo(() => generateGraph(10, 8), []);
    const [nodes, setNodes] = useState(init);
    const [edges, setEdges] = useState(initEdges);

    const onDrop = useCallback((e: React.DragEvent, position: { x: number; y: number }) => {
        const raw = e.dataTransfer.getData('application/kgraph-node');
        if (!raw) return;
        setNodes(prev => [...prev, { id: `n-${Date.now()}`, type: 'compact', position, data: { label: 'new' } }]);
    }, []);

    return (
        <KGraphCanvas
            nodes={nodes} edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ compact: CompactNode }}
            onDrop={onDrop}
            contextMenu={(target, defaults) => {
                if (target.kind === 'pane') {
                    return [
                        { type: 'label', label: 'Add node' },
                        { label: 'Node', onSelect: () => setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: 'compact', position: target.position, data: { label: 'new' } }]) },
                        { type: 'separator' },
                        ...defaults,
                    ];
                }
                if (target.kind === 'node') return [...nodeActions(target.node, setNodes), ...defaults];
                return defaults;
            }}
            fitView
            snapToGrid={false}
        >
            <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 50, background: '#0f172aee', border: '1px solid #1e293b', borderRadius: 6, padding: '6px 14px', fontSize: 12, color: '#94a3b8', backdropFilter: 'blur(8px)' }}>
                {nodes.length} nodes, {edges.length} edges
            </div>
            <NodePalette items={palette} />
        </KGraphCanvas>
    );
}
