import type { KGraphNode } from '../types';

/**
 * hierarchy — the `parentId` tree. A node whose parent is missing, or whose
 * parent chain loops, counts as top level.
 */

/** `nodes` plus every descendant of each (hidden ones too: a collapsed group's members move with it). */
export function withDescendants(nodes: KGraphNode[], all: KGraphNode[]): KGraphNode[] {
    if (!all.some((n) => n.parentId)) return nodes;
    const children = new Map<string, KGraphNode[]>();
    for (const n of all) if (n.parentId) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
    const out = new Map(nodes.map((n) => [n.id, n]));
    const queue = [...nodes];
    while (queue.length) {
        for (const c of children.get(queue.pop()!.id) ?? []) {
            if (out.has(c.id)) continue;
            out.set(c.id, c);
            queue.push(c);
        }
    }
    return [...out.values()];
}

/** Parents before their children, otherwise in the given order — the paint order. */
export function parentsFirst(nodes: KGraphNode[]): KGraphNode[] {
    if (!nodes.some((n) => n.parentId)) return nodes;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const depth = new Map<string, number>();
    const depthOf = (n: KGraphNode): number => {
        const known = depth.get(n.id);
        if (known !== undefined) return known;
        let d = 0;
        const seen = new Set([n.id]);
        let p = n.parentId ? byId.get(n.parentId) : undefined;
        while (p && !seen.has(p.id)) {
            seen.add(p.id);
            d++;
            p = p.parentId ? byId.get(p.parentId) : undefined;
        }
        depth.set(n.id, d);
        return d;
    };
    return nodes
        .map((n, i) => ({ n, i, d: depthOf(n) }))
        .sort((a, b) => a.d - b.d || a.i - b.i)
        .map((x) => x.n);
}
