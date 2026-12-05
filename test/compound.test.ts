import { describe, expect, it } from 'vitest';
import { layoutCompound } from '../src/layout/compound';
import { parentsFirst, withDescendants } from '../src/core/hierarchy';
import type { KGraphNode, LayoutNode } from '../src/types';

const box = (id: string, parentId?: string): LayoutNode => ({ id, width: 100, height: 40, parentId });
const inside = (outer: { x: number; y: number; width: number; height: number }, inner: { x: number; y: number; width: number; height: number }) =>
    inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

describe('layoutCompound', () => {
    it('falls through to the plain layout without parents', () => {
        const l = layoutCompound([box('a'), box('b')], [{ id: 'e', source: 'a', target: 'b' }], {});
        expect(l.positions.b.y).toBeGreaterThan(l.positions.a.y);
        expect(l.sizes).toBeUndefined();
    });

    it('sizes parents around their children and keeps children inside', () => {
        const nodes = [box('vpc'), box('subnet', 'vpc'), box('nat', 'vpc'), box('app')];
        const l = layoutCompound(nodes, [
            { id: 'e1', source: 'subnet', target: 'nat' },
            { id: 'e2', source: 'nat', target: 'app' },
        ], { groupPadding: 10, groupHeader: 20 });
        const frame = { ...l.positions.vpc, ...l.sizes!.vpc };
        for (const id of ['subnet', 'nat']) expect(inside(frame, { ...l.positions[id], width: 100, height: 40 })).toBe(true);
        // The edge out of the group pulled the whole group above `app`.
        expect(l.positions.app.y).toBeGreaterThanOrEqual(frame.y + frame.height);
        expect(inside(frame, { ...l.positions.app, width: 100, height: 40 })).toBe(false);
    });

    it('nests to any depth and survives a parent cycle', () => {
        const nodes = [box('root'), box('mid', 'root'), box('leaf', 'mid'), box('x', 'y'), box('y', 'x')];
        const l = layoutCompound(nodes, [], {});
        const root = { ...l.positions.root, ...l.sizes!.root };
        const mid = { ...l.positions.mid, ...l.sizes!.mid };
        expect(inside(root, mid)).toBe(true);
        expect(inside(mid, { ...l.positions.leaf, width: 100, height: 40 })).toBe(true);
        expect(l.positions.x).toBeDefined();
        expect(l.positions.y).toBeDefined();
    });

    it('uses a per-block direction', () => {
        const nodes = [box('g'), box('a', 'g'), box('b', 'g')];
        const l = layoutCompound(nodes, [{ id: 'e', source: 'a', target: 'b' }], { direction: 'TB', directionOf: (p) => (p === 'g' ? 'LR' : undefined) });
        expect(l.positions.b.x).toBeGreaterThan(l.positions.a.x);
        expect(l.positions.b.y).toBe(l.positions.a.y);
    });
});

describe('hierarchy', () => {
    const n = (id: string, parentId?: string): KGraphNode => ({ id, type: 'x', position: { x: 0, y: 0 }, data: {}, parentId });
    const all = [n('c', 'b'), n('a'), n('b', 'a'), n('z')];

    it('collects descendants', () => {
        expect(withDescendants([all[1]], all).map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
    });

    it('paints parents first, otherwise stable', () => {
        expect(parentsFirst(all).map((x) => x.id)).toEqual(['a', 'z', 'b', 'c']);
    });
});
