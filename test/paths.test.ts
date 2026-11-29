import { describe, expect, it } from 'vitest';
import {
    getBezierPath, getEdgePath, getPolylinePath, getSmoothStepPath, getSplinePath, getStepPath, getStraightPath, simplify,
} from '../src/geometry/paths';

/** Every absolute coordinate pair in a path string. */
function points(d: string): Array<[number, number]> {
    return [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

/** Path vertices (M/L targets only), for checking orthogonality. */
function vertices(d: string): Array<[number, number]> {
    return [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

describe('getBezierPath', () => {
    it('matches the ReactFlow control-point algorithm', () => {
        const [d, lx, ly] = getBezierPath({ sourceX: 0, sourceY: 0, sourcePosition: 'bottom', targetX: 100, targetY: 200, targetPosition: 'top' });
        expect(d).toBe('M0,0 C0,100 100,100 100,200');
        expect([lx, ly]).toEqual([50, 100]);
    });

    it('loops gently when the target is behind the handle', () => {
        const [d] = getBezierPath({ sourceX: 0, sourceY: 100, sourcePosition: 'bottom', targetX: 0, targetY: 0, targetPosition: 'top' });
        // offset = 0.25 * 25 * sqrt(100) = 62.5
        expect(d).toBe('M0,100 C0,162.5 0,-62.5 0,0');
    });
});

describe('straight and polyline', () => {
    it('is one segment without pivots', () => {
        const [d, lx, ly] = getStraightPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 0 });
        expect(d).toBe('M0,0 L100,0');
        expect([lx, ly]).toEqual([50, 0]);
    });

    it('goes through every pivot, label halfway along', () => {
        const [d, lx, ly] = getPolylinePath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]);
        expect(d).toBe('M0,0 L100,0 L100,100');
        expect([lx, ly]).toEqual([100, 0]);
    });

    it('rounds pivots with a radius', () => {
        const [d] = getPolylinePath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 10);
        expect(d).toBe('M0,0 L90,0 Q100,0 100,10 L100,100');
    });

    it('simplify drops duplicates and collinear midpoints, keeps U-turns', () => {
        expect(simplify([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }])).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
        expect(simplify([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 0 }])).toHaveLength(3);
    });
});

describe('step paths', () => {
    const isOrthogonal = (d: string) => vertices(d).every((p, i, all) => i === 0 || p[0] === all[i - 1][0] || p[1] === all[i - 1][1]);

    it('takes one vertical channel between facing handles', () => {
        const [d] = getStepPath({ sourceX: 0, sourceY: 0, sourcePosition: 'right', targetX: 200, targetY: 100, targetPosition: 'left' });
        expect(d).toBe('M0,0 L100,0 L100,100 L200,100');
    });

    it('stays orthogonal for every pair of sides', () => {
        const sides = ['top', 'right', 'bottom', 'left'] as const;
        for (const sp of sides) {
            for (const tp of sides) {
                for (const [tx, ty] of [[300, 200], [-300, 200], [300, -200], [-300, -200], [0, 300]]) {
                    const [d] = getStepPath({ sourceX: 0, sourceY: 0, sourcePosition: sp, targetX: tx, targetY: ty, targetPosition: tp });
                    expect(isOrthogonal(d), `${sp}→${tp} to ${tx},${ty}: ${d}`).toBe(true);
                    const v = vertices(d);
                    expect(v[0]).toEqual([0, 0]);
                    expect(v[v.length - 1]).toEqual([tx, ty]);
                }
            }
        }
    });

    it('smoothstep rounds the corners', () => {
        const [d] = getSmoothStepPath({ sourceX: 0, sourceY: 0, sourcePosition: 'right', targetX: 200, targetY: 100, targetPosition: 'left' });
        expect(d).toContain('Q100,0');
    });

    it('runs out past both ends when the handles face the same way', () => {
        const [d] = getStepPath({ sourceX: 0, sourceY: 0, sourcePosition: 'right', targetX: 100, targetY: 200, targetPosition: 'right' });
        expect(vertices(d)).toEqual([[0, 0], [120, 0], [120, 200], [100, 200]]);
    });
});

describe('getEdgePath with waypoints', () => {
    const base = { sourceX: 0, sourceY: 0, sourcePosition: 'bottom' as const, targetX: 200, targetY: 200, targetPosition: 'top' as const };
    const waypoints = [{ x: 100, y: 50 }, { x: 150, y: 150 }];

    it('straight: a polyline through the pivots', () => {
        const [d] = getEdgePath({ ...base, path: 'straight', waypoints });
        expect(d).toBe('M0,0 L100,50 L150,150 L200,200');
    });

    it('bezier: a spline that passes through every pivot', () => {
        const [d] = getEdgePath({ ...base, path: 'bezier', waypoints });
        const segmentEnds = [...d.matchAll(/C[^C]*? (-?[\d.]+),(-?[\d.]+)(?= C|$)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        expect(segmentEnds).toEqual([[100, 50], [150, 150], [200, 200]]);
    });

    it('spline leaves along the source normal', () => {
        const [d] = getSplinePath([{ x: 0, y: 0 }, { x: 100, y: 100 }], 'right', 'left');
        const [, c1] = points(d);
        expect(c1[1]).toBe(0); // first control point level with the source → leaves horizontally
        expect(c1[0]).toBeGreaterThan(0);
    });

    it('step: orthogonal legs through the pivots', () => {
        const [d] = getEdgePath({ ...base, path: 'step', waypoints });
        const v = vertices(d);
        expect(v.every((p, i) => i === 0 || p[0] === v[i - 1][0] || p[1] === v[i - 1][1])).toBe(true);
        expect(v).toContainEqual([100, 50]);
        expect(v).toContainEqual([150, 150]);
    });

    it('defaults to the plain bezier', () => {
        expect(getEdgePath(base)[0]).toBe(getBezierPath(base)[0]);
    });
});
