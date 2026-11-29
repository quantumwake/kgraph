import type { Rect, XY } from '../types';
import { layoutGraph } from '../layout/layered';
import { type FlowGraph, type FlowNode, toLayoutDirection } from './model';

/**
 * bridge — the pure geometry between a FlowGraph and the canvas: sizes
 * before measurement, positions for nodes that have none, and the frames
 * of subgraphs (derived from their members, never stored).
 */
export type Size = { width: number; height: number };

const FRAME_PAD = 20;
const FRAME_TITLE = 30;

/** A node's size before the canvas has measured it — close to what MermaidNode renders. */
export function estimateSize(n: Pick<FlowNode, 'label' | 'shape'>): Size {
    const lines = n.label.split('\n');
    const text = Math.min(228, Math.max(...lines.map((l) => l.length)) * 7.4);
    const h = lines.length * 17;
    switch (n.shape) {
        case 'circle':
        case 'doublecircle': {
            const d = Math.max(64, text + 28, h + 28);
            return { width: d, height: d };
        }
        case 'rhombus':
            return { width: Math.max(120, text + 80), height: Math.max(72, h + 48) };
        case 'cylinder':
            return { width: Math.max(96, text + 36), height: h + 36 };
        default:
            return { width: Math.max(96, text + (n.shape === 'rect' || n.shape === 'round' || n.shape === 'stadium' ? 32 : 60)), height: Math.max(42, h + 20) };
    }
}

/** Every subgraph id nested in `id` (itself included). */
export function subgraphTree(g: FlowGraph, id: string): Set<string> {
    const out = new Set([id]);
    let grew = true;
    while (grew) {
        grew = false;
        for (const s of g.subgraphs) {
            if (s.parent && out.has(s.parent) && !out.has(s.id)) {
                out.add(s.id);
                grew = true;
            }
        }
    }
    return out;
}

/** Node ids inside a subgraph, at any depth. */
export function subgraphMembers(g: FlowGraph, id: string): string[] {
    const tree = subgraphTree(g, id);
    return g.nodes.filter((n) => n.subgraph && tree.has(n.subgraph)).map((n) => n.id);
}

/** Frames of the non-empty subgraphs: members' bounds plus padding and a title strip. */
export function subgraphFrames(g: FlowGraph, rectOf: (id: string) => Rect | undefined): Record<string, Rect> {
    const frames: Record<string, Rect> = {};
    const depth = (id: string): number => {
        let d = 0;
        let cur = g.subgraphs.find((s) => s.id === id);
        while (cur?.parent && d < 32) {
            d++;
            cur = g.subgraphs.find((s) => s.id === cur!.parent);
        }
        return d;
    };
    // Innermost first, so a parent can wrap its children's frames.
    const ordered = [...g.subgraphs].sort((a, b) => depth(b.id) - depth(a.id));
    for (const s of ordered) {
        const rects: Rect[] = [];
        for (const n of g.nodes) if (n.subgraph === s.id) { const r = rectOf(n.id); if (r) rects.push(r); }
        for (const c of g.subgraphs) if (c.parent === s.id && frames[c.id]) rects.push(frames[c.id]);
        if (rects.length === 0) continue;
        const minX = Math.min(...rects.map((r) => r.x));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxX = Math.max(...rects.map((r) => r.x + r.width));
        const maxY = Math.max(...rects.map((r) => r.y + r.height));
        frames[s.id] = {
            x: minX - FRAME_PAD,
            y: minY - FRAME_PAD - FRAME_TITLE,
            width: maxX - minX + 2 * FRAME_PAD,
            height: maxY - minY + 2 * FRAME_PAD + FRAME_TITLE,
        };
    }
    return frames;
}

const overlaps = (a: Rect, b: Rect, gap: number) =>
    a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/**
 * Edges between nodes, for layout. An edge to a subgraph lands on its entry
 * members (no incoming edge from inside it); one from a subgraph leaves from
 * its exit members — so `commit --> ci` ranks commit before the CI stage.
 */
export function layoutEdges(g: FlowGraph): Array<{ id: string; source: string; target: string }> {
    const ids = new Set(g.nodes.map((n) => n.id));
    const isSubgraph = new Set(g.subgraphs.map((s) => s.id));
    const ends = (id: string, side: 'entry' | 'exit'): string[] => {
        if (ids.has(id)) return [id];
        if (!isSubgraph.has(id)) return [];
        const members = new Set(subgraphMembers(g, id));
        const inner = g.edges.filter((e) => members.has(e.source) && members.has(e.target));
        const out = [...members].filter((m) => !inner.some((e) => (side === 'entry' ? e.target : e.source) === m));
        return out.length ? out : [...members];
    };
    const out: Array<{ id: string; source: string; target: string }> = [];
    for (const e of g.edges) {
        const sources = ends(e.source, 'exit');
        const targets = ends(e.target, 'entry');
        const direct = sources.length === 1 && targets.length === 1 && sources[0] === e.source && targets[0] === e.target;
        for (const s of sources) {
            for (const t of targets) if (s !== t) out.push({ id: direct ? e.id : `${e.id}|${s}|${t}`, source: s, target: t });
        }
    }
    return out;
}

/**
 * Subgraphs laid out as blocks, Mermaid-style: each subgraph's members are
 * laid out on their own (in the subgraph's `direction` when it has one),
 * then the subgraph takes part in its parent's layout as one node the size
 * of its frame. Edges are lifted to the outermost block each end sits in at
 * that level, so a link into a subgraph pulls the whole block.
 */
function compoundLayout(g: FlowGraph, sizeOf: (n: FlowNode) => Size): FlowGraph['layout'] {
    const parentOf = new Map(g.subgraphs.map((s) => [s.id, s.parent]));
    const scopeOfNode = new Map(g.nodes.map((n) => [n.id, n.subgraph && parentOf.has(n.subgraph) ? n.subgraph : undefined]));
    const real = new Set(g.edges.map((e) => e.id));
    type Block = { positions: Record<string, XY>; waypoints: Record<string, XY[]>; width: number; height: number };

    /** The item at `scope`'s level containing node or subgraph `id` (or null when outside the scope). */
    const itemAt = (id: string, scope: string | undefined): string | null => {
        let item = id;
        let up = scopeOfNode.has(id) ? scopeOfNode.get(id) : parentOf.get(id);
        for (let i = 0; i < 64; i++) {
            if (up === scope) return item;
            if (up === undefined) return null;
            item = up;
            up = parentOf.get(up);
        }
        return null;
    };

    const block = (scope: string | undefined): Block => {
        const nodes = g.nodes.filter((n) => scopeOfNode.get(n.id) === scope);
        const subs = g.subgraphs.filter((s) => (s.parent && parentOf.has(s.parent) ? s.parent : undefined) === scope);
        const inner = new Map(subs.map((s) => [s.id, block(s.id)]));
        const items = [
            ...nodes.map((n) => ({ id: n.id, ...sizeOf(n) })),
            ...subs.filter((s) => inner.get(s.id)!.width > 0).map((s) => {
                const b = inner.get(s.id)!;
                return { id: s.id, width: b.width + 2 * FRAME_PAD, height: b.height + 2 * FRAME_PAD + FRAME_TITLE };
            }),
        ];
        if (items.length === 0) return { positions: {}, waypoints: {}, width: 0, height: 0 };

        const seen = new Set<string>();
        const edges: Array<{ id: string; source: string; target: string }> = [];
        for (const e of g.edges) {
            const a = itemAt(e.source, scope);
            const b = itemAt(e.target, scope);
            if (!a || !b || a === b || seen.has(`${a}>${b}`)) continue;
            seen.add(`${a}>${b}`);
            edges.push({ id: a === e.source && b === e.target ? e.id : `${e.id}|${a}|${b}`, source: a, target: b });
        }
        const own = scope ? g.subgraphs.find((s) => s.id === scope)?.direction : undefined;
        const layout = layoutGraph(items, edges, { direction: toLayoutDirection(own ?? g.direction), nodeGap: 48, layerGap: 72 });

        const positions: Record<string, XY> = {};
        const waypoints: Record<string, XY[]> = {};
        for (const n of nodes) positions[n.id] = layout.positions[n.id];
        // Pivots for this block's own edges; nested blocks' are shifted with their members.
        for (const [id, pts] of Object.entries(layout.waypoints)) if (real.has(id)) waypoints[id] = pts;
        for (const [id, b] of inner) {
            const at = layout.positions[id];
            if (!at) continue;
            const shift = (p: XY): XY => ({ x: at.x + FRAME_PAD + p.x, y: at.y + FRAME_PAD + FRAME_TITLE + p.y });
            for (const [nid, p] of Object.entries(b.positions)) positions[nid] = shift(p);
            for (const [eid, pts] of Object.entries(b.waypoints)) waypoints[eid] = pts.map(shift);
        }
        return { positions, waypoints, width: layout.width, height: layout.height };
    };

    const top = block(undefined);
    const edges = { ...g.layout.edges };
    for (const [id, waypoints] of Object.entries(top.waypoints)) edges[id] = { ...edges[id], waypoints };
    return { positions: top.positions, edges };
}

/**
 * The graph with a position for every node. With none placed yet, the whole
 * graph is laid out (layered, in the chart's direction, long edges routed);
 * otherwise each newcomer goes beside a placed neighbour, along the flow,
 * nudged across it until it overlaps nothing.
 */
export function ensurePositions(g: FlowGraph, sizeOf: (n: FlowNode) => Size): FlowGraph {
    const missing = g.nodes.filter((n) => !g.layout.positions[n.id]);
    if (missing.length === 0) return g;
    const direction = toLayoutDirection(g.direction);
    const nodeEdges = layoutEdges(g);

    if (missing.length === g.nodes.length) return { ...g, layout: compoundLayout(g, sizeOf) };

    const positions: Record<string, XY> = { ...g.layout.positions };
    const placed: Rect[] = g.nodes.filter((n) => positions[n.id]).map((n) => ({ ...positions[n.id], ...sizeOf(n) }));
    const vertical = direction === 'TB' || direction === 'BT';
    const sign = direction === 'BT' || direction === 'RL' ? -1 : 1;

    for (const n of missing) {
        const size = sizeOf(n);
        const neighbour = nodeEdges
            .map((e) => (e.target === n.id ? e.source : e.source === n.id ? e.target : null))
            .find((id) => id && positions[id]);
        let at: XY;
        if (neighbour) {
            const p = positions[neighbour];
            const ns = sizeOf(g.nodes.find((x) => x.id === neighbour)!);
            const downstream = nodeEdges.some((e) => e.source === neighbour && e.target === n.id);
            const step = (vertical ? ns.height : ns.width) + 72;
            const k = (downstream ? 1 : -1) * sign;
            at = vertical ? { x: p.x, y: p.y + k * step } : { x: p.x + k * step, y: p.y };
        } else {
            const right = placed.length ? Math.max(...placed.map((r) => r.x + r.width)) : 0;
            const top = placed.length ? Math.min(...placed.map((r) => r.y)) : 0;
            at = { x: right + 72, y: top };
        }
        // Slide across the flow until clear.
        for (let i = 0; i < 64 && placed.some((r) => overlaps({ ...at, ...size }, r, 24)); i++) {
            at = vertical ? { x: at.x + size.width + 32, y: at.y } : { x: at.x, y: at.y + size.height + 32 };
        }
        positions[n.id] = at;
        placed.push({ ...at, ...size });
    }
    return { ...g, layout: { ...g.layout, positions } };
}
