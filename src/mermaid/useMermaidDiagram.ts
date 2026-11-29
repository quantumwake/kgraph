import { useCallback, useMemo, useState } from 'react';
import type {
    EdgeChange, KGraphCanvasProps, KGraphConnection, KGraphEdge, KGraphNode, NodeChange, Rect, XY,
} from '../types';
import { useLatest } from '../core/hooks';
import { MermaidEdge, MermaidNode, MermaidSubgraph } from './components';
import type { MermaidEdgeData, MermaidNodeData, MermaidSubgraphData } from './components';
import { type Size, ensurePositions, estimateSize, subgraphFrames, subgraphMembers, subgraphTree } from './bridge';
import {
    type FlowDirection, type FlowEdge, type FlowGraph, type FlowNode, type FlowSubgraph, type NodeShape, emptyGraph, toLayoutDirection,
} from './model';
import { MermaidParseError, tryParseFlowchart } from './parse';
import { serializeFlowchart } from './serialize';
import { nodeStyles } from './styles';

export const MERMAID_NODE = 'mermaid-node';
export const MERMAID_SUBGRAPH = 'mermaid-subgraph';
export const MERMAID_EDGE = 'mermaid-edge';

const nodeTypes = { [MERMAID_NODE]: MermaidNode, [MERMAID_SUBGRAPH]: MermaidSubgraph };
const edgeTypes = { [MERMAID_EDGE]: MermaidEdge };
const defaultEdgeOptions = { anchor: 'auto' as const };
const isFrame = (n: KGraphNode) => n.type === MERMAID_SUBGRAPH;

export interface MermaidDiagram {
    /** The Mermaid source. Typing into it updates the diagram; editing the diagram rewrites it. */
    text: string;
    setText: (text: string) => void;
    /** The last parse error, while the text does not parse (the diagram keeps its last good state). */
    error: MermaidParseError | null;
    graph: FlowGraph;
    /** Spread onto `<KGraphCanvas>`. */
    canvasProps: Pick<KGraphCanvasProps,
        'nodes' | 'edges' | 'onNodesChange' | 'onEdgesChange' | 'onConnect'
        | 'nodeTypes' | 'edgeTypes' | 'defaultEdgeOptions' | 'layoutOptions'>;
    /** Add a node with its top-left at `position`; returns its id. */
    addNode: (shape: NodeShape, position: XY, label?: string) => string;
    updateNode: (id: string, patch: Partial<Pick<FlowNode, 'label' | 'shape'>>) => void;
    updateEdge: (id: string, patch: Partial<Pick<FlowEdge, 'label' | 'line' | 'head' | 'tail'>>) => void;
    /** Wrap nodes in a new subgraph; returns its id. */
    groupNodes: (ids: string[], label?: string) => string;
    updateSubgraph: (id: string, patch: Partial<Pick<FlowSubgraph, 'label' | 'direction'>>) => void;
    /** Remove a subgraph, keeping its members (they move to its parent). */
    ungroup: (id: string) => void;
    setDirection: (direction: FlowDirection) => void;
    /**
     * Forget every position and lay the chart out again (subgraph-aware:
     * edges to a subgraph rank against its members), optionally in a new direction.
     */
    relayout: (direction?: FlowDirection) => void;
}

interface State {
    graph: FlowGraph;
    text: string;
    error: MermaidParseError | null;
}

function freshId(taken: (id: string) => boolean, prefix: string): string {
    for (let i = 1; ; i++) if (!taken(prefix + i)) return prefix + i;
}

/**
 * useMermaidDiagram — a Mermaid flowchart you can edit as text or on the
 * canvas, each view updating the other. Positions, edge paths and pivots
 * ride along in a `%% @kgraph` comment, so the text alone restores the
 * diagram exactly (and stays valid Mermaid).
 *
 *   const diagram = useMermaidDiagram(source);
 *   <textarea value={diagram.text} onChange={(e) => diagram.setText(e.target.value)} />
 *   <KGraphCanvas {...diagram.canvasProps} contextMenu fitView />
 */
export function useMermaidDiagram(initialText: string): MermaidDiagram {
    const [sizes, setSizes] = useState<Record<string, Size>>({});
    const [selection, setSelection] = useState<{ nodes: Set<string>; edges: Set<string> }>(() => ({ nodes: new Set(), edges: new Set() }));
    const sizesRef = useLatest(sizes);
    const sizeOf = useCallback((n: FlowNode) => sizesRef.current[n.id] ?? estimateSize(n), [sizesRef]);

    const [state, setState] = useState<State>(() => {
        const r = tryParseFlowchart(initialText);
        if (!r.ok) return { graph: emptyGraph(), text: initialText, error: r.error };
        return { graph: ensurePositions(r.graph, estimateSize), text: initialText, error: null };
    });
    const { graph } = state;

    /** Change the graph from the canvas: the text is re-printed from it. */
    const commit = useCallback((fn: (g: FlowGraph) => FlowGraph) => {
        setState((s) => {
            const next = ensurePositions(fn(s.graph), sizeOf);
            return next === s.graph ? s : { graph: next, text: serializeFlowchart(next), error: null };
        });
    }, [sizeOf]);

    /** Change the text: parse it, keep the positions of nodes that survive. */
    const setText = useCallback((text: string) => {
        setState((s) => {
            const r = tryParseFlowchart(text);
            if (!r.ok) return { ...s, text, error: r.error };
            const p = r.graph;
            const positions: Record<string, XY> = {};
            for (const n of p.nodes) {
                const at = p.layout.positions[n.id] ?? s.graph.layout.positions[n.id];
                if (at) positions[n.id] = at;
            }
            const edges = { ...p.layout.edges };
            for (const e of p.edges) if (!edges[e.id] && s.graph.layout.edges[e.id]) edges[e.id] = s.graph.layout.edges[e.id];
            return { text, error: null, graph: ensurePositions({ ...p, layout: { positions, edges } }, sizeOf) };
        });
    }, [sizeOf]);

    // ── canvas view ──────────────────────────────────────────────────────────
    const rectOf = useCallback((id: string): Rect | undefined => {
        const at = graph.layout.positions[id];
        const n = graph.nodes.find((x) => x.id === id);
        return at && n ? { ...at, ...(sizes[id] ?? estimateSize(n)) } : undefined;
    }, [graph, sizes]);
    const frames = useMemo(() => subgraphFrames(graph, rectOf), [graph, rectOf]);
    const framesRef = useLatest(frames);
    const styles = useMemo(() => nodeStyles(graph), [graph]);

    const updateNode = useCallback((id: string, patch: Partial<Pick<FlowNode, 'label' | 'shape'>>) => {
        commit((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));
    }, [commit]);

    const updateSubgraph = useCallback((id: string, patch: Partial<Pick<FlowSubgraph, 'label' | 'direction'>>) => {
        commit((g) => ({ ...g, subgraphs: g.subgraphs.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
    }, [commit]);

    const nodes = useMemo<KGraphNode[]>(() => {
        const depth = (id: string) => subgraphTree(graph, id).size; // larger trees are outer frames
        const frameNodes = graph.subgraphs
            .filter((s) => frames[s.id])
            .sort((a, b) => depth(b.id) - depth(a.id))
            .map((s): KGraphNode => {
                const f = frames[s.id];
                const data: MermaidSubgraphData = {
                    label: s.label, width: f.width, height: f.height, style: styles[s.id],
                    onLabelChange: (label) => updateSubgraph(s.id, { label }),
                };
                return {
                    id: s.id, type: MERMAID_SUBGRAPH, position: { x: f.x, y: f.y }, data,
                    width: f.width, height: f.height, selected: selection.nodes.has(s.id),
                    style: { pointerEvents: 'none' },
                };
            });
        const flowNodes = graph.nodes.map((n): KGraphNode => {
            const data: MermaidNodeData = {
                label: n.label, shape: n.shape, style: styles[n.id],
                onLabelChange: (label) => updateNode(n.id, { label }),
            };
            return {
                id: n.id, type: MERMAID_NODE, position: graph.layout.positions[n.id] ?? { x: 0, y: 0 }, data,
                width: sizes[n.id]?.width, height: sizes[n.id]?.height, selected: selection.nodes.has(n.id),
            };
        });
        return [...frameNodes, ...flowNodes];
    }, [graph, frames, styles, sizes, selection, updateNode, updateSubgraph]);

    const edges = useMemo<KGraphEdge[]>(() => {
        const rects = graph.nodes.map((n) => [n.id, rectOf(n.id)] as const).filter((r): r is readonly [string, Rect] => !!r[1]);
        const boxOf = (id: string) => rects.find(([rid]) => rid === id)?.[1] ?? frames[id];
        return graph.edges.map((e): KGraphEdge => {
            const meta = graph.layout.edges[e.id];
            const a = boxOf(e.source);
            const b = boxOf(e.target);
            // Obstacles: the other nodes inside the box spanned by the two ends — a detour stays local.
            // An edge into a subgraph does not avoid the subgraph's own members.
            const inside = new Set([...(frames[e.source] ? subgraphMembers(graph, e.source) : []), ...(frames[e.target] ? subgraphMembers(graph, e.target) : [])]);
            const obstacles = a && b ? rects
                .filter(([id, r]) => id !== e.source && id !== e.target && !inside.has(id)
                    && r.x < Math.max(a.x + a.width, b.x + b.width) && r.x + r.width > Math.min(a.x, b.x)
                    && r.y < Math.max(a.y + a.height, b.y + b.height) && r.y + r.height > Math.min(a.y, b.y))
                .map(([, r]) => r) : [];
            const data: MermaidEdgeData = { label: e.label, line: e.line, head: e.head, tail: e.tail, obstacles };
            return {
                id: e.id, source: e.source, target: e.target, type: MERMAID_EDGE, data,
                selected: selection.edges.has(e.id),
                path: meta?.path, anchor: meta?.anchor, waypoints: meta?.waypoints,
            };
        });
    }, [graph, selection, rectOf, frames]);

    // ── canvas → graph ───────────────────────────────────────────────────────
    const onNodesChange = useCallback((changes: NodeChange[]) => {
        const moves = changes.filter((c) => c.type === 'position' && c.position);
        if (moves.length) {
            commit((g) => {
                const positions = { ...g.layout.positions };
                for (const c of moves) {
                    if (c.type !== 'position' || !c.position) continue;
                    const frame = framesRef.current[c.id];
                    if (frame) {
                        // Dragging a frame carries its members.
                        const dx = c.position.x - frame.x;
                        const dy = c.position.y - frame.y;
                        for (const id of subgraphMembers(g, c.id)) {
                            const p = positions[id];
                            if (p) positions[id] = { x: p.x + dx, y: p.y + dy };
                        }
                    } else {
                        positions[c.id] = c.position;
                    }
                }
                return { ...g, layout: { ...g.layout, positions } };
            });
        }

        const dims = changes.filter((c) => c.type === 'dimensions');
        if (dims.length) {
            setSizes((prev) => {
                const next = { ...prev };
                for (const c of dims) if (c.type === 'dimensions' && !framesRef.current[c.id]) next[c.id] = c.dimensions;
                return next;
            });
        }

        const selects = changes.filter((c) => c.type === 'select');
        if (selects.length) {
            setSelection((s) => {
                const nodes = new Set(s.nodes);
                for (const c of selects) {
                    if (c.type !== 'select') continue;
                    if (c.selected) nodes.add(c.id);
                    else nodes.delete(c.id);
                }
                return { ...s, nodes };
            });
        }

        const removed = new Set(changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id));
        if (removed.size) {
            commit((g) => {
                // A removed subgraph releases its members to its parent.
                const parentOf = new Map(g.subgraphs.map((s) => [s.id, s.parent]));
                const lift = (id?: string): string | undefined => (id && removed.has(id) ? lift(parentOf.get(id)) : id);
                const positions = { ...g.layout.positions };
                for (const id of removed) delete positions[id];
                return {
                    ...g,
                    nodes: g.nodes.filter((n) => !removed.has(n.id)).map((n) => (n.subgraph && removed.has(n.subgraph) ? { ...n, subgraph: lift(n.subgraph) } : n)),
                    subgraphs: g.subgraphs.filter((s) => !removed.has(s.id)).map((s) => ({ ...s, parent: lift(s.parent) })),
                    edges: g.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target)),
                    layout: { ...g.layout, positions },
                };
            });
        }
    }, [commit, framesRef]);

    const onEdgesChange = useCallback((changes: EdgeChange[]) => {
        const selects = changes.filter((c) => c.type === 'select');
        if (selects.length) {
            setSelection((s) => {
                const edgeSet = new Set(s.edges);
                for (const c of selects) {
                    if (c.type !== 'select') continue;
                    if (c.selected) edgeSet.add(c.id);
                    else edgeSet.delete(c.id);
                }
                return { ...s, edges: edgeSet };
            });
        }
        const other = changes.filter((c) => c.type === 'update' || c.type === 'remove');
        if (!other.length) return;
        commit((g) => {
            const meta = { ...g.layout.edges };
            let list = g.edges;
            for (const c of other) {
                if (c.type === 'remove') {
                    list = list.filter((e) => e.id !== c.id);
                    delete meta[c.id];
                } else if (c.type === 'update') {
                    const { path, anchor, waypoints } = c.patch;
                    const cur = { ...meta[c.id] };
                    if ('path' in c.patch) cur.path = path;
                    if ('anchor' in c.patch) cur.anchor = anchor;
                    if ('waypoints' in c.patch) cur.waypoints = waypoints;
                    meta[c.id] = cur;
                }
            }
            return { ...g, edges: list, layout: { ...g.layout, edges: meta } };
        });
    }, [commit]);

    const onConnect = useCallback((c: KGraphConnection) => {
        commit((g) => {
            let n = 0;
            while (g.edges.some((e) => e.id === `${c.source}->${c.target}#${n}`)) n++;
            const id = `${c.source}->${c.target}#${n}`;
            return { ...g, edges: [...g.edges, { id, source: c.source, target: c.target, line: 'solid', head: 'arrow', tail: 'none', length: 0 }] };
        });
    }, [commit]);

    // ── commands ─────────────────────────────────────────────────────────────
    const latestGraph = useLatest(graph);

    const addNode = useCallback((shape: NodeShape, position: XY, label?: string) => {
        const g = latestGraph.current;
        const taken = new Set([...g.nodes.map((n) => n.id), ...g.subgraphs.map((s) => s.id)]);
        const id = freshId((x) => taken.has(x), 'N');
        commit((cur) => ({
            ...cur,
            nodes: [...cur.nodes, { id, label: label ?? id, shape }],
            layout: { ...cur.layout, positions: { ...cur.layout.positions, [id]: position } },
        }));
        return id;
    }, [commit, latestGraph]);

    const updateEdge = useCallback((id: string, patch: Partial<Pick<FlowEdge, 'label' | 'line' | 'head' | 'tail'>>) => {
        commit((g) => ({ ...g, edges: g.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
    }, [commit]);

    const groupNodes = useCallback((ids: string[], label?: string) => {
        const g = latestGraph.current;
        const taken = new Set([...g.nodes.map((n) => n.id), ...g.subgraphs.map((s) => s.id)]);
        const id = freshId((x) => taken.has(x), 'group');
        const members = new Set(ids);
        commit((cur) => {
            // The new group sits where its members' common parent was.
            const parents = new Set(cur.nodes.filter((n) => members.has(n.id)).map((n) => n.subgraph));
            const parent = parents.size === 1 ? [...parents][0] : undefined;
            return {
                ...cur,
                subgraphs: [...cur.subgraphs, { id, label: label ?? id, parent }],
                nodes: cur.nodes.map((n) => (members.has(n.id) ? { ...n, subgraph: id } : n)),
            };
        });
        return id;
    }, [commit, latestGraph]);

    const ungroup = useCallback((id: string) => onNodesChange([{ type: 'remove', id }]), [onNodesChange]);

    const setDirection = useCallback((direction: FlowDirection) => commit((g) => ({ ...g, direction })), [commit]);

    const relayout = useCallback((direction?: FlowDirection) => {
        commit((g) => ({
            ...g,
            direction: direction ?? g.direction,
            layout: { positions: {}, edges: Object.fromEntries(Object.entries(g.layout.edges).map(([k, v]) => [k, { ...v, waypoints: undefined }])) },
        }));
    }, [commit]);

    const canvasProps = useMemo(() => ({
        nodes, edges, onNodesChange, onEdgesChange, onConnect, nodeTypes, edgeTypes, defaultEdgeOptions,
        layoutOptions: { direction: toLayoutDirection(graph.direction), ignore: isFrame },
    }), [nodes, edges, onNodesChange, onEdgesChange, onConnect, graph.direction]);

    return {
        text: state.text, setText, error: state.error, graph, canvasProps,
        addNode, updateNode, updateEdge, groupNodes, updateSubgraph, ungroup, setDirection, relayout,
    };
}
