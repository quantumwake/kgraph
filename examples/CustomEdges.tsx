/**
 * Custom Edges Example
 *
 * Labeled, animated, and success edge styles with arrow markers. Each one draws
 * its path with getEdgePath(props), so it honours the edge's path type and waypoints.
 */
import React, { useState, useCallback } from 'react';
import {
    KGraphCanvas,
    Handle,
    EdgeLabel,
    getEdgePath,
    useKGraph,
    applyNodeChanges,
    applyEdgeChanges,
} from '@quantumwake/kgraph';
import type { KGraphNode, KGraphEdge, NodeComponentProps, EdgeComponentProps } from '@quantumwake/kgraph';
import NodePalette from './src/NodePalette';
import { nodeActions } from './src/menu';

const LabeledEdge: React.FC<EdgeComponentProps> = (props) => {
    const { selected } = props;
    const [path, labelX, labelY] = getEdgePath(props);
    const { getViewport } = useKGraph();
    return (
        <g>
            <path d={path} fill="none" stroke="transparent" strokeWidth={20} />
            <path d={path} fill="none" stroke={selected ? '#60a5fa' : '#475569'} strokeWidth={selected ? 2.5 : 1.5} markerEnd={selected ? 'url(#kgraph-arrow-selected)' : 'url(#kgraph-arrow)'} />
            <foreignObject x={0} y={0} width={1} height={1} overflow="visible">
                <EdgeLabel x={labelX} y={labelY} zoom={getViewport().zoom}>
                    <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 4, padding: '2px 8px', fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap' }}>transforms</div>
                </EdgeLabel>
            </foreignObject>
        </g>
    );
};

const AnimatedEdge: React.FC<EdgeComponentProps> = (props) => {
    const { selected } = props;
    const [path] = getEdgePath(props);
    return (
        <g>
            <path d={path} fill="none" stroke="transparent" strokeWidth={20} />
            <path d={path} fill="none" stroke={selected ? '#a78bfa' : '#7c3aed'} strokeWidth={2} strokeDasharray="8 4" markerEnd={selected ? 'url(#kgraph-arrow-selected)' : 'url(#kgraph-arrow)'}>
                <animate attributeName="stroke-dashoffset" from="24" to="0" dur="1s" repeatCount="indefinite" />
            </path>
        </g>
    );
};

const SuccessEdge: React.FC<EdgeComponentProps> = (props) => {
    const { selected } = props;
    const [path] = getEdgePath(props);
    return (
        <g>
            <path d={path} fill="none" stroke="transparent" strokeWidth={20} />
            <path d={path} fill="none" stroke={selected ? '#4ade80' : '#22c55e'} strokeWidth={selected ? 3 : 2} markerEnd={selected ? 'url(#kgraph-arrow-selected)' : 'url(#kgraph-arrow)'} />
        </g>
    );
};

const edgeTypes = { labeled: LabeledEdge, animated: AnimatedEdge, success: SuccessEdge };

const SimpleNode: React.FC<NodeComponentProps> = ({ data, selected }) => (
    <div style={{
        padding: '10px 20px', borderRadius: 6,
        border: `2px solid ${selected ? '#60a5fa' : '#334155'}`,
        background: '#1e293b', color: '#e2e8f0', fontSize: 14, position: 'relative',
    }}>
        <Handle id="target-1" type="target" position="top" />
        {data.label}
        <Handle id="source-4" type="source" position="bottom" />
    </div>
);

const palette = [{ type: 'simple', label: 'Node', color: '#60a5fa' }];

const initialNodes: KGraphNode[] = [
    { id: 'a', type: 'simple', position: { x: 100, y: 50 }, data: { label: 'Source' } },
    { id: 'b', type: 'simple', position: { x: 0, y: 200 }, data: { label: 'Transform' } },
    { id: 'c', type: 'simple', position: { x: 200, y: 200 }, data: { label: 'Validate' } },
    { id: 'd', type: 'simple', position: { x: 100, y: 380 }, data: { label: 'Output' } },
];

const initialEdges: KGraphEdge[] = [
    { id: 'e-ab', source: 'a', target: 'b', type: 'labeled' },
    { id: 'e-ac', source: 'a', target: 'c', type: 'animated' },
    { id: 'e-bd', source: 'b', target: 'd', type: 'success', path: 'smoothstep' },
    { id: 'e-cd', source: 'c', target: 'd', type: 'success' },
];

export default function CustomEdges() {
    const [nodes, setNodes] = useState(initialNodes);
    const [edges, setEdges] = useState(initialEdges);

    const onDrop = useCallback((e: React.DragEvent, position: { x: number; y: number }) => {
        const raw = e.dataTransfer.getData('application/kgraph-node');
        if (!raw) return;
        setNodes(prev => [...prev, { id: `n-${Date.now()}`, type: 'simple', position, data: { label: 'New Node' } }]);
    }, []);

    return (
        <KGraphCanvas
            nodes={nodes} edges={edges}
            onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
            onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
            onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
            nodeTypes={{ simple: SimpleNode }}
            edgeTypes={edgeTypes}
            onDrop={onDrop}
            contextMenu={(target, defaults) => {
                if (target.kind === 'pane') {
                    return [
                        { type: 'label', label: 'Add node' },
                        { label: 'Node', onSelect: () => setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: 'simple', position: target.position, data: { label: 'New Node' } }]) },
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
