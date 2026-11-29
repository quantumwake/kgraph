import type React from 'react';
import type { ContextMenuItem, KGraphNode } from '@quantumwake/kgraph';

type SetNodes = React.Dispatch<React.SetStateAction<KGraphNode[]>>;

/** Rename + Duplicate for a right-clicked node — shared by the examples. */
export function nodeActions(node: KGraphNode, setNodes: SetNodes): ContextMenuItem[] {
    return [
        {
            label: 'Rename…',
            icon: '✎',
            onSelect: () => {
                const label = prompt('Label:', node.data.label);
                if (label) setNodes((ns) => ns.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, label } } : n)));
            },
        },
        {
            label: 'Duplicate',
            icon: '⧉',
            onSelect: () => setNodes((ns) => [
                ...ns,
                { ...node, id: `n-${Date.now()}`, position: { x: node.position.x + 32, y: node.position.y + 32 }, selected: false },
            ]),
        },
        { type: 'separator' },
    ];
}
