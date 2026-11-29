import { useMemo } from 'react';
import type { EdgeChange, KGraphEdge, KGraphNode, NodeChange } from '../types';

export interface SelectionSource {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    onNodesChange?: (changes: NodeChange[]) => void;
    onEdgesChange?: (changes: EdgeChange[]) => void;
}

export interface Selection {
    /** Select one node (`additive`: toggle it, keep the rest). */
    selectNode: (id: string, additive: boolean) => void;
    selectEdge: (id: string, additive: boolean) => void;
    selectAll: () => void;
    clear: () => void;
    /** Remove nodes and edges — and every edge left dangling by a removed node. */
    remove: (nodeIds: string[], edgeIds: string[]) => void;
    removeSelected: () => void;
}

const select = <T extends { id: string; selected?: boolean }>(items: T[], pick: (item: T) => boolean) =>
    items.filter((i) => !!i.selected !== pick(i)).map((i) => ({ type: 'select' as const, id: i.id, selected: pick(i) }));

/** Selection as change batches, reading the latest graph from `sourceRef`. */
export function useSelection(sourceRef: { readonly current: SelectionSource }): Selection {
    return useMemo(() => {
        const emit = (nodeChanges: NodeChange[], edgeChanges: EdgeChange[]) => {
            const s = sourceRef.current;
            if (nodeChanges.length) s.onNodesChange?.(nodeChanges);
            if (edgeChanges.length) s.onEdgesChange?.(edgeChanges);
        };
        const remove = (nodeIds: string[], edgeIds: string[]) => {
            const { edges } = sourceRef.current;
            const gone = new Set(nodeIds);
            const edgeGone = new Set(edgeIds);
            for (const e of edges) if (gone.has(e.source) || gone.has(e.target)) edgeGone.add(e.id);
            emit(
                nodeIds.map((id) => ({ type: 'remove', id })),
                [...edgeGone].map((id) => ({ type: 'remove', id })),
            );
        };
        return {
            selectNode: (id, additive) => {
                const { nodes, edges } = sourceRef.current;
                if (additive) {
                    const node = nodes.find((n) => n.id === id);
                    emit(node ? [{ type: 'select', id, selected: !node.selected }] : [], []);
                } else {
                    emit(select(nodes, (n) => n.id === id), select(edges, () => false));
                }
            },
            selectEdge: (id, additive) => {
                const { nodes, edges } = sourceRef.current;
                if (additive) {
                    const edge = edges.find((e) => e.id === id);
                    emit([], edge ? [{ type: 'select', id, selected: !edge.selected }] : []);
                } else {
                    emit(select(nodes, () => false), select(edges, (e) => e.id === id));
                }
            },
            selectAll: () => {
                const { nodes, edges } = sourceRef.current;
                emit(select(nodes, (n) => !n.hidden), select(edges, (e) => !e.hidden));
            },
            clear: () => {
                const { nodes, edges } = sourceRef.current;
                emit(select(nodes, () => false), select(edges, () => false));
            },
            remove,
            removeSelected: () => {
                const { nodes, edges } = sourceRef.current;
                remove(nodes.filter((n) => n.selected).map((n) => n.id), edges.filter((e) => e.selected).map((e) => e.id));
            },
        };
    }, [sourceRef]);
}
