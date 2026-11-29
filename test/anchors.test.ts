import { describe, expect, it } from 'vitest';
import { anchorModes, fixedAnchor, floatingAnchor, resolveEdgeEnds } from '../src/geometry/anchors';
import type { HandleGeometry, NodeBox } from '../src/geometry/node';
import type { HandlePosition, HandleType } from '../src/types';

/** A 200×100 node with the 8-handle convention (a source + target per side). */
function box(id: string, x: number, y: number, handles = true): NodeBox {
    const w = 200, h = 100;
    const sides: Array<[HandlePosition, number, number, string]> = [
        ['top', w / 2, 0, '1'], ['left', 0, h / 2, '2'], ['right', w, h / 2, '3'], ['bottom', w / 2, h, '4'],
    ];
    const hs: HandleGeometry[] = handles
        ? sides.flatMap(([position, hx, hy, n]) => (['source', 'target'] as HandleType[]).map((type) => ({
            id: `${type}-${n}`, type, position, x: x + hx, y: y + hy,
        })))
        : [];
    return { id, x, y, width: w, height: h, handles: hs };
}

describe('anchorModes', () => {
    it('defaults to fixed and expands a single mode to both ends', () => {
        expect(anchorModes(undefined)).toEqual({ source: 'fixed', target: 'fixed' });
        expect(anchorModes('auto')).toEqual({ source: 'auto', target: 'auto' });
        expect(anchorModes({ target: 'floating' })).toEqual({ source: 'fixed', target: 'floating' });
    });
});

describe('fixed anchors', () => {
    it('uses the named handle', () => {
        expect(fixedAnchor(box('a', 0, 0), 'source-3', 'source')).toEqual({ x: 200, y: 50, position: 'right' });
    });

    it('falls back to the legacy ids, then to the side the id names', () => {
        expect(fixedAnchor(box('a', 0, 0), undefined, 'source')).toEqual({ x: 100, y: 100, position: 'bottom' });
        expect(fixedAnchor(box('a', 0, 0, false), 'target-2', 'target')).toEqual({ x: 0, y: 50, position: 'left' });
    });
});

describe('auto anchors', () => {
    it('connects stacked nodes bottom → top', () => {
        const ends = resolveEdgeEnds({ source: box('a', 0, 0), target: box('b', 0, 300), anchor: 'auto' });
        expect(ends.sourcePosition).toBe('bottom');
        expect(ends.targetPosition).toBe('top');
    });

    it('connects side-by-side nodes right → left, and left → right when reversed', () => {
        const ab = resolveEdgeEnds({ source: box('a', 0, 0), target: box('b', 500, 0), anchor: 'auto' });
        expect([ab.sourcePosition, ab.targetPosition]).toEqual(['right', 'left']);
        const ba = resolveEdgeEnds({ source: box('b', 500, 0), target: box('a', 0, 0), anchor: 'auto' });
        expect([ba.sourcePosition, ba.targetPosition]).toEqual(['left', 'right']);
    });

    it('ignores the stored handle ids', () => {
        const ends = resolveEdgeEnds({
            source: box('a', 0, 0), target: box('b', 0, 300), anchor: 'auto', sourceHandle: 'source-1', targetHandle: 'target-4',
        });
        expect([ends.sourcePosition, ends.targetPosition]).toEqual(['bottom', 'top']);
    });

    it('aims each end at its nearest waypoint', () => {
        // Target is below, but the edge first heads far right.
        const ends = resolveEdgeEnds({
            source: box('a', 0, 0), target: box('b', 0, 300), anchor: 'auto', waypoints: [{ x: 600, y: 50 }, { x: 600, y: 350 }],
        });
        expect(ends.sourcePosition).toBe('right');
        expect(ends.targetPosition).toBe('right');
    });

    it('floats on a node without handles', () => {
        const ends = resolveEdgeEnds({ source: box('a', 0, 0, false), target: box('b', 0, 300), anchor: 'auto' });
        expect(ends.sourcePosition).toBe('bottom');
        expect(ends.sourceY).toBe(100);
    });

    it('mixes modes per end', () => {
        const ends = resolveEdgeEnds({
            source: box('a', 0, 0), target: box('b', 500, 0), anchor: { source: 'fixed', target: 'auto' }, sourceHandle: 'source-4',
        });
        expect(ends.sourcePosition).toBe('bottom');
        expect(ends.targetPosition).toBe('left');
    });
});

describe('floating anchors', () => {
    const r = { x: 0, y: 0, width: 200, height: 100 };

    it('hits the side facing the other point, on the outline', () => {
        expect(floatingAnchor(r, { x: 1000, y: 50 })).toEqual({ x: 200, y: 50, position: 'right' });
        expect(floatingAnchor(r, { x: 100, y: -500 })).toEqual({ x: 100, y: 0, position: 'top' });
    });

    it('attaches anywhere along a side, not just its midpoint', () => {
        const a = floatingAnchor(r, { x: 1100, y: 300 }); // ray from the centre (100,50), slope 1/4
        expect(a).toEqual({ x: 200, y: 75, position: 'right' });
    });

    it('needs no handles: both ends float toward each other', () => {
        const ends = resolveEdgeEnds({ source: box('a', 0, 0, false), target: box('b', 400, 300, false), anchor: 'floating' });
        // Each anchor lies on its own node's outline.
        expect(ends.sourceX === 200 || ends.sourceY === 100).toBe(true);
        expect(ends.targetX === 400 || ends.targetY === 300).toBe(true);
    });
});
