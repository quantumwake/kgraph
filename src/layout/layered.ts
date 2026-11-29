import type { LayoutOptions, XY } from '../types';

/**
 * layered — a dependency-free layered (Sugiyama-style) layout for directed graphs.
 *
 *   1. cycles      DFS back edges are reversed (and their waypoints un-reversed)
 *   2. layers      longest path from the sources; sources pulled down to just
 *                  above their first successor
 *   3. dummies     an edge spanning k layers gets k-1 virtual nodes, so it is
 *                  laid out like a node and routes BETWEEN the real ones
 *   4. ordering    barycenter sweeps, keeping the order with fewest crossings
 *   5. placement   each layer pulled toward its neighbours' centres, then
 *                  packed in order with min separation (balanced both ways)
 *
 * Disconnected components sit side by side; isolated nodes are gathered
 * into a grid at the end. The result is plain data — `organize()` turns it
 * into node position changes and edge waypoints.
 */
export interface LayoutNode {
    id: string;
    width: number;
    height: number;
}

export interface LayoutEdge {
    id: string;
    source: string;
    target: string;
}

export interface GraphLayout {
    /** Top-left of every node. */
    positions: Record<string, XY>;
    /** Pivots for edges spanning several layers (empty when `routeEdges` is false). */
    waypoints: Record<string, XY[]>;
    width: number;
    height: number;
}

interface Vertex {
    id: string;
    /** Size along the layer axis (height for TB) and across it. */
    main: number;
    cross: number;
    dummy: boolean;
    layer: number;
    pos: number;
    preds: number[];
    succs: number[];
}

interface Placed {
    /** Abstract coords: m along the flow, c across it. Nodes: top-left; waypoints: points. */
    nodes: Record<string, { m: number; c: number; main: number }>;
    waypoints: Record<string, Array<{ m: number; c: number }>>;
    mainSize: number;
    crossSize: number;
}

// ============================================================================
// Components
// ============================================================================

function components(nodes: LayoutNode[], edges: LayoutEdge[]): { groups: LayoutNode[][]; singles: LayoutNode[] } {
    const parent = new Map(nodes.map((n) => [n.id, n.id]));
    const find = (x: string): string => {
        let r = x;
        while (parent.get(r) !== r) r = parent.get(r)!;
        parent.set(x, r);
        return r;
    };
    for (const e of edges) parent.set(find(e.source), find(e.target));

    const groups = new Map<string, LayoutNode[]>();
    const degree = new Map<string, number>();
    for (const e of edges) {
        degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
        degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
    }
    const singles: LayoutNode[] = [];
    for (const n of nodes) {
        if (!degree.get(n.id)) {
            singles.push(n);
            continue;
        }
        const root = find(n.id);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root)!.push(n);
    }
    return { groups: [...groups.values()], singles };
}

// ============================================================================
// One component
// ============================================================================

/** Crossings between a layer and the next (every edge spans exactly one layer by now). */
function crossings(V: Vertex[], upper: number[], order: Map<number, number>): number {
    const pairs: Array<[number, number]> = [];
    for (const u of upper) for (const w of V[u].succs) pairs.push([order.get(u)!, order.get(w)!]);
    let count = 0;
    for (let i = 0; i < pairs.length; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
            if ((pairs[i][0] - pairs[j][0]) * (pairs[i][1] - pairs[j][1]) < 0) count++;
        }
    }
    return count;
}

function layoutComponent(
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    vertical: boolean,
    opts: Required<Pick<LayoutOptions, 'nodeGap' | 'layerGap' | 'iterations' | 'routeEdges'>>,
    presetLayer?: (index: number) => number,
): Placed {
    const V: Vertex[] = nodes.map((n) => ({
        id: n.id,
        main: vertical ? n.height : n.width,
        cross: vertical ? n.width : n.height,
        dummy: false, layer: 0, pos: 0, preds: [], succs: [],
    }));
    const idx = new Map(V.map((v, i) => [v.id, i]));

    // 1. cycles — reverse DFS back edges.
    const out = new Map<number, Array<{ e: LayoutEdge; to: number }>>();
    for (const e of edges) {
        const s = idx.get(e.source)!;
        if (!out.has(s)) out.set(s, []);
        out.get(s)!.push({ e, to: idx.get(e.target)! });
    }
    const reversed = new Set<string>();
    const state = new Uint8Array(V.length); // 0 new, 1 on stack, 2 done
    for (let root = 0; root < V.length; root++) {
        if (state[root]) continue;
        const stack: Array<{ v: number; i: number }> = [{ v: root, i: 0 }];
        state[root] = 1;
        while (stack.length) {
            const top = stack[stack.length - 1];
            const next = out.get(top.v)?.[top.i++];
            if (!next) {
                state[top.v] = 2;
                stack.pop();
            } else if (state[next.to] === 1) {
                reversed.add(next.e.id);
            } else if (state[next.to] === 0) {
                state[next.to] = 1;
                stack.push({ v: next.to, i: 0 });
            }
        }
    }
    const dag = edges.map((e) => {
        const r = reversed.has(e.id);
        return { id: e.id, from: idx.get(r ? e.target : e.source)!, to: idx.get(r ? e.source : e.target)!, reversed: r };
    });

    // 2. layers — longest path over a topological order, then pull sources down.
    if (presetLayer) {
        V.forEach((v, i) => { v.layer = presetLayer(i); });
    } else {
        const indeg = new Array(V.length).fill(0);
        const succ: number[][] = V.map(() => []);
        for (const e of dag) {
            indeg[e.to]++;
            succ[e.from].push(e.to);
        }
        const topo: number[] = [];
        const queue = V.map((_, i) => i).filter((i) => indeg[i] === 0);
        while (queue.length) {
            const v = queue.shift()!;
            topo.push(v);
            for (const w of succ[v]) if (--indeg[w] === 0) queue.push(w);
        }
        for (const v of topo) for (const w of succ[v]) V[w].layer = Math.max(V[w].layer, V[v].layer + 1);
        const hasPred = new Set(dag.map((e) => e.to));
        for (let k = topo.length - 1; k >= 0; k--) {
            const v = topo[k];
            if (hasPred.has(v) || succ[v].length === 0) continue;
            V[v].layer = Math.min(...succ[v].map((w) => V[w].layer)) - 1;
        }
    }

    // 3. dummies — one virtual vertex per layer an edge passes through.
    const chains = new Map<string, number[]>();
    const link = (a: number, b: number) => {
        V[a].succs.push(b);
        V[b].preds.push(a);
    };
    for (const e of dag) {
        let prev = e.from;
        const chain: number[] = [];
        for (let l = V[e.from].layer + 1; l < V[e.to].layer; l++) {
            const d = V.push({ id: `\0${e.id}:${l}`, main: 0, cross: 0, dummy: true, layer: l, pos: 0, preds: [], succs: [] }) - 1;
            link(prev, d);
            chain.push(d);
            prev = d;
        }
        link(prev, e.to);
        if (chain.length) chains.set(e.id, chain);
    }

    const depth = Math.max(0, ...V.map((v) => v.layer)) + 1;
    const layers: number[][] = Array.from({ length: depth }, () => []);
    V.forEach((v, i) => layers[v.layer].push(i));

    // 4. ordering — barycenter sweeps, best by crossing count.
    const orderOf = (ls: number[][]) => {
        const m = new Map<number, number>();
        ls.forEach((l) => l.forEach((v, i) => m.set(v, i)));
        return m;
    };
    const totalCrossings = (ls: number[][]) => {
        const order = orderOf(ls);
        let c = 0;
        for (let l = 0; l < ls.length - 1; l++) c += crossings(V, ls[l], order);
        return c;
    };
    let best = layers.map((l) => [...l]);
    let bestCrossings = totalCrossings(best);
    for (let it = 0; it < opts.iterations && bestCrossings > 0; it++) {
        const down = it % 2 === 0;
        const order = orderOf(layers);
        const range = down ? [...Array(depth).keys()].slice(1) : [...Array(depth).keys()].reverse().slice(1);
        for (const l of range) {
            const bary = new Map<number, number>();
            for (const v of layers[l]) {
                const ns = down ? V[v].preds : V[v].succs;
                bary.set(v, ns.length ? ns.reduce((s, n) => s + order.get(n)!, 0) / ns.length : order.get(v)!);
            }
            layers[l].sort((a, b) => bary.get(a)! - bary.get(b)!);
            layers[l].forEach((v, i) => order.set(v, i));
        }
        const c = totalCrossings(layers);
        if (c < bestCrossings) {
            bestCrossings = c;
            best = layers.map((l) => [...l]);
        }
    }

    // 5. placement — pack, then pull toward neighbours.
    const gapBetween = (a: Vertex, b: Vertex) => (a.dummy || b.dummy ? opts.nodeGap / 2 : opts.nodeGap);
    const sep = (layer: number[], i: number) => {
        const a = V[layer[i - 1]];
        const b = V[layer[i]];
        return (a.cross + b.cross) / 2 + gapBetween(a, b);
    };
    for (const layer of best) {
        let p = 0;
        layer.forEach((v, i) => {
            if (i > 0) p += sep(layer, i);
            V[v].pos = p;
        });
        const mid = p / 2;
        for (const v of layer) V[v].pos -= mid;
    }
    const place = (layer: number[], desired: number[]) => {
        const n = layer.length;
        const a = new Array<number>(n);
        const b = new Array<number>(n);
        for (let i = 0; i < n; i++) a[i] = i === 0 ? desired[0] : Math.max(desired[i], a[i - 1] + sep(layer, i));
        for (let i = n - 1; i >= 0; i--) b[i] = i === n - 1 ? desired[i] : Math.min(desired[i], b[i + 1] - sep(layer, i + 1));
        for (let i = 0; i < n; i++) V[layer[i]].pos = (a[i] + b[i]) / 2;
    };
    const mean = (vs: number[]) => vs.reduce((s, v) => s + V[v].pos, 0) / vs.length;
    for (let round = 0; round < 6; round++) {
        const down = round % 2 === 0;
        const range = down ? [...Array(depth).keys()].slice(1) : [...Array(depth).keys()].reverse().slice(1);
        for (const l of range) {
            const layer = best[l];
            place(layer, layer.map((v) => {
                const ns = down ? V[v].preds : V[v].succs;
                return ns.length ? mean(ns) : V[v].pos;
            }));
        }
    }

    // Layer offsets along the flow.
    const layerSize = best.map((l) => Math.max(0, ...l.map((v) => V[v].main)));
    const layerStart: number[] = [];
    let m = 0;
    for (let l = 0; l < depth; l++) {
        layerStart.push(m);
        m += layerSize[l] + opts.layerGap;
    }
    const mainSize = m - opts.layerGap;

    let minC = Infinity, maxC = -Infinity;
    for (const v of V) {
        minC = Math.min(minC, v.pos - v.cross / 2);
        maxC = Math.max(maxC, v.pos + v.cross / 2);
    }

    const placed: Placed = { nodes: {}, waypoints: {}, mainSize, crossSize: maxC - minC };
    for (const v of V) {
        if (v.dummy) continue;
        placed.nodes[v.id] = { m: layerStart[v.layer] + (layerSize[v.layer] - v.main) / 2, c: v.pos - v.cross / 2 - minC, main: v.main };
    }
    if (opts.routeEdges) {
        for (const e of dag) {
            const chain = chains.get(e.id);
            if (!chain) continue;
            const pts = chain.map((d) => ({ m: layerStart[V[d].layer] + layerSize[V[d].layer] / 2, c: V[d].pos - minC }));
            placed.waypoints[e.id] = e.reversed ? pts.reverse() : pts;
        }
    }
    return placed;
}

// ============================================================================
// Public
// ============================================================================

export function layoutGraph(nodes: LayoutNode[], edges: LayoutEdge[], options: LayoutOptions = {}): GraphLayout {
    const direction = options.direction ?? 'TB';
    const vertical = direction === 'TB' || direction === 'BT';
    const opts = {
        nodeGap: options.nodeGap ?? 40,
        layerGap: options.layerGap ?? 80,
        iterations: options.iterations ?? 12,
        routeEdges: options.routeEdges ?? true,
    };
    const componentGap = options.componentGap ?? 80;
    const origin = options.origin ?? { x: 0, y: 0 };

    const ids = new Set(nodes.map((n) => n.id));
    const seen = new Set<string>();
    const valid = edges.filter((e) => {
        if (!ids.has(e.source) || !ids.has(e.target) || e.source === e.target || seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
    });

    const { groups, singles } = components(nodes, valid);
    const parts: Placed[] = groups.map((g) => {
        const inGroup = new Set(g.map((n) => n.id));
        return layoutComponent(g, valid.filter((e) => inGroup.has(e.source)), vertical, opts);
    });
    if (singles.length) {
        const cols = Math.ceil(Math.sqrt(singles.length));
        parts.push(layoutComponent(singles, [], vertical, { ...opts, layerGap: opts.nodeGap }, (i) => Math.floor(i / cols)));
    }

    // Components side by side across the flow, then mapped to x/y.
    let crossOffset = 0;
    const mainSize = Math.max(0, ...parts.map((p) => p.mainSize));
    const positions: Record<string, XY> = {};
    const waypoints: Record<string, XY[]> = {};
    const flip = direction === 'BT' || direction === 'RL';
    const toXY = (m: number, c: number): XY => {
        const mm = flip ? mainSize - m : m;
        return vertical ? { x: origin.x + c, y: origin.y + mm } : { x: origin.x + mm, y: origin.y + c };
    };
    for (const part of parts) {
        for (const [id, n] of Object.entries(part.nodes)) {
            // A flipped node's top-left is the far end of its box.
            positions[id] = toXY(flip ? n.m + n.main : n.m, n.c + crossOffset);
        }
        for (const [id, pts] of Object.entries(part.waypoints)) {
            waypoints[id] = pts.map((p) => toXY(p.m, p.c + crossOffset));
        }
        crossOffset += part.crossSize + componentGap;
    }
    const crossSize = Math.max(0, crossOffset - componentGap);
    return {
        positions,
        waypoints,
        width: vertical ? crossSize : mainSize,
        height: vertical ? mainSize : crossSize,
    };
}
