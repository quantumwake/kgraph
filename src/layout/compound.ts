import type { GraphLayout, LayoutDirection, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions, XY } from '../types';
import { layoutGraph } from './layered';

/**
 * compound — layout for nodes nested in nodes (`parentId`), as blocks:
 * each parent's children are laid out on their own, then the parent takes
 * part in ITS parent's layout as one box the size of that block plus a
 * frame. Edges are lifted to the outermost box each end sits in at that
 * level, so a link into a group pulls the whole group.
 *
 * Any `LayoutFunction` lays out each block (layered by default), so a
 * force or radial layout nests the same way.
 */
export interface CompoundOptions extends LayoutOptions {
    /** Space between a parent's frame and its children (default 20). */
    groupPadding?: number;
    /** Strip at the top of a parent for its title (default 32). */
    groupHeader?: number;
    /** Lays out each block (default `layoutGraph`). */
    layout?: LayoutFunction<any>;
    /** A block's own flow direction (default: `direction`). */
    directionOf?: (parentId: string | undefined) => LayoutDirection | undefined;
    [option: string]: unknown;
}

type Block = { positions: Record<string, XY>; waypoints: Record<string, XY[]>; width: number; height: number };

export const layoutCompound: LayoutFunction<CompoundOptions> = (nodes: LayoutNode[], edges: LayoutEdge[], options: CompoundOptions = {}): GraphLayout => {
    const { groupPadding: pad = 20, groupHeader: header = 32, layout = layoutGraph, directionOf, origin = { x: 0, y: 0 }, ...rest } = options;
    const byId = new Map(nodes.map((n) => [n.id, n]));

    // Parents that exist and are reachable from the top; a parent cycle falls back to the top level.
    const declared = (id: string) => {
        const p = byId.get(id)?.parentId;
        return p && p !== id && byId.has(p) ? p : undefined;
    };
    const parent = new Map<string, string | undefined>();
    for (const n of nodes) {
        const chain = new Set<string>([n.id]);
        let up = declared(n.id);
        while (up && !chain.has(up)) {
            chain.add(up);
            up = declared(up);
        }
        parent.set(n.id, up ? undefined : declared(n.id));
    }
    if (![...parent.values()].some(Boolean)) return layout(nodes, edges, { ...rest, origin });

    const children = new Map<string | undefined, LayoutNode[]>();
    for (const n of nodes) {
        const key = parent.get(n.id);
        children.set(key, [...(children.get(key) ?? []), n]);
    }

    /** The box at `scope`'s level that contains `id` (itself, or an ancestor), or null outside it. */
    const itemAt = (id: string, scope: string | undefined): string | null => {
        let item = id;
        let up = parent.get(id);
        for (let i = 0; i <= nodes.length; i++) {
            if (up === scope) return item;
            if (up === undefined) return null;
            item = up;
            up = parent.get(up);
        }
        return null;
    };

    const real = new Set(edges.map((e) => e.id));
    const sizes: Record<string, { width: number; height: number }> = {};

    const block = (scope: string | undefined): Block => {
        const members = children.get(scope) ?? [];
        if (members.length === 0) return { positions: {}, waypoints: {}, width: 0, height: 0 };
        const inner = new Map<string, Block>();
        for (const m of members) if (children.has(m.id)) inner.set(m.id, block(m.id));

        const items: LayoutNode[] = members.map((m) => {
            const b = inner.get(m.id);
            if (!b) return { id: m.id, width: m.width, height: m.height };
            const size = { width: b.width + 2 * pad, height: b.height + 2 * pad + header };
            sizes[m.id] = size;
            return { id: m.id, ...size };
        });

        const seen = new Set<string>();
        const lifted: LayoutEdge[] = [];
        for (const e of edges) {
            const a = itemAt(e.source, scope);
            const b = itemAt(e.target, scope);
            if (!a || !b || a === b || seen.has(`${a}>${b}`)) continue;
            seen.add(`${a}>${b}`);
            lifted.push({ id: a === e.source && b === e.target ? e.id : `${e.id}|${a}|${b}`, source: a, target: b });
        }

        const direction = directionOf?.(scope) ?? rest.direction;
        const placed = layout(items, lifted, { ...rest, direction, origin: { x: 0, y: 0 } });

        const positions: Record<string, XY> = {};
        const waypoints: Record<string, XY[]> = {};
        for (const m of members) positions[m.id] = placed.positions[m.id] ?? { x: 0, y: 0 };
        // Pivots of this block's own edges; a lifted edge's pivots belong to no real edge.
        for (const [id, pts] of Object.entries(placed.waypoints)) if (real.has(id)) waypoints[id] = pts;
        for (const [id, b] of inner) {
            const at = positions[id];
            const shift = (p: XY): XY => ({ x: at.x + pad + p.x, y: at.y + pad + header + p.y });
            for (const [nid, p] of Object.entries(b.positions)) positions[nid] = shift(p);
            for (const [eid, pts] of Object.entries(b.waypoints)) waypoints[eid] = pts.map(shift);
        }
        return { positions, waypoints, width: placed.width, height: placed.height };
    };

    const top = block(undefined);
    const move = (p: XY): XY => ({ x: p.x + origin.x, y: p.y + origin.y });
    return {
        positions: Object.fromEntries(Object.entries(top.positions).map(([id, p]) => [id, move(p)])),
        waypoints: Object.fromEntries(Object.entries(top.waypoints).map(([id, pts]) => [id, pts.map(move)])),
        sizes,
        width: top.width,
        height: top.height,
    };
};
