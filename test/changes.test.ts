import { describe, expect, it } from 'vitest';
import { applyEdgeChanges, applyNodeChanges } from '../src/core/applyChanges';
import { insertWaypoint, moveWaypoint, removeWaypoint, snapPoint } from '../src/geometry/waypoints';
import type { KGraphEdge, KGraphNode } from '../src/types';

const nodes: KGraphNode[] = [
    { id: 'a', type: 'default', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', type: 'default', position: { x: 0, y: 100 }, data: {} },
];
const edges: KGraphEdge[] = [{ id: 'e', source: 'a', target: 'b' }];

describe('applyNodeChanges', () => {
    it('moves, selects, sizes and removes immutably', () => {
        const next = applyNodeChanges([
            { type: 'position', id: 'a', position: { x: 5, y: 5 }, dragging: false },
            { type: 'select', id: 'b', selected: true },
            { type: 'dimensions', id: 'b', dimensions: { width: 10, height: 20 } },
        ], nodes);
        expect(next[0].position).toEqual({ x: 5, y: 5 });
        expect(next[1]).toMatchObject({ selected: true, width: 10, height: 20 });
        expect(nodes[0].position).toEqual({ x: 0, y: 0 });
        expect(applyNodeChanges([{ type: 'remove', id: 'a' }], nodes).map((n) => n.id)).toEqual(['b']);
    });
});

describe('applyEdgeChanges', () => {
    it('merges an update patch', () => {
        const next = applyEdgeChanges([{ type: 'update', id: 'e', patch: { path: 'step', anchor: 'auto' } }], edges);
        expect(next[0]).toEqual({ id: 'e', source: 'a', target: 'b', path: 'step', anchor: 'auto' });
        expect(edges[0].path).toBeUndefined();
    });

    it('clears waypoints with an undefined patch', () => {
        const withPivots = [{ ...edges[0], waypoints: [{ x: 1, y: 1 }] }];
        expect(applyEdgeChanges([{ type: 'update', id: 'e', patch: { waypoints: undefined } }], withPivots)[0].waypoints).toBeUndefined();
    });
});

describe('waypoints', () => {
    const S = { x: 0, y: 0 };
    const T = { x: 300, y: 0 };

    it('inserts on the nearest leg', () => {
        const pivots = [{ x: 100, y: 0 }, { x: 200, y: 0 }];
        expect(insertWaypoint(pivots, S, T, { x: 150, y: 10 })).toEqual([{ x: 100, y: 0 }, { x: 150, y: 10 }, { x: 200, y: 0 }]);
        expect(insertWaypoint(pivots, S, T, { x: 20, y: -5 })[0]).toEqual({ x: 20, y: -5 });
        expect(insertWaypoint(pivots, S, T, { x: 290, y: 5 })[2]).toEqual({ x: 290, y: 5 });
        expect(insertWaypoint([], S, T, { x: 150, y: 50 })).toEqual([{ x: 150, y: 50 }]);
    });

    it('moves, removes and snaps', () => {
        const pivots = [{ x: 1, y: 1 }, { x: 2, y: 2 }];
        expect(moveWaypoint(pivots, 1, { x: 9, y: 9 })).toEqual([{ x: 1, y: 1 }, { x: 9, y: 9 }]);
        expect(removeWaypoint(pivots, 0)).toEqual([{ x: 2, y: 2 }]);
        expect(snapPoint({ x: 23, y: 9 }, [16, 16])).toEqual({ x: 16, y: 16 });
        expect(snapPoint({ x: 23, y: 9 }, null)).toEqual({ x: 23, y: 9 });
    });
});
