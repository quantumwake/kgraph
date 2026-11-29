import { describe, expect, it } from 'vitest';
import { layoutGraph, type LayoutEdge, type LayoutNode } from '../src/layout/layered';

const node = (id: string, width = 100, height = 40): LayoutNode => ({ id, width, height });
const edge = (source: string, target: string): LayoutEdge => ({ id: `${source}-${target}`, source, target });

function overlaps(positions: Record<string, { x: number; y: number }>, nodes: LayoutNode[]): boolean {
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            const a = { ...positions[nodes[i].id], w: nodes[i].width, h: nodes[i].height };
            const b = { ...positions[nodes[j].id], w: nodes[j].width, h: nodes[j].height };
            if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return true;
        }
    }
    return false;
}

describe('layoutGraph', () => {
    it('stacks a chain into layers top to bottom', () => {
        const nodes = ['a', 'b', 'c'].map((id) => node(id));
        const { positions } = layoutGraph(nodes, [edge('a', 'b'), edge('b', 'c')]);
        expect(positions.a.y).toBeLessThan(positions.b.y);
        expect(positions.b.y).toBeLessThan(positions.c.y);
        expect(positions.a.x).toBe(positions.b.x);
    });

    it('flows in every direction', () => {
        const nodes = [node('a'), node('b')];
        const edges = [edge('a', 'b')];
        const lr = layoutGraph(nodes, edges, { direction: 'LR' }).positions;
        expect(lr.a.x).toBeLessThan(lr.b.x);
        const rl = layoutGraph(nodes, edges, { direction: 'RL' }).positions;
        expect(rl.a.x).toBeGreaterThan(rl.b.x);
        const bt = layoutGraph(nodes, edges, { direction: 'BT' }).positions;
        expect(bt.a.y).toBeGreaterThan(bt.b.y);
    });

    it('starts at the origin', () => {
        const { positions } = layoutGraph([node('a'), node('b')], [edge('a', 'b')], { origin: { x: 100, y: 50 } });
        expect(Math.min(positions.a.x, positions.b.x)).toBe(100);
        expect(positions.a.y).toBe(50);
    });

    it('never overlaps nodes', () => {
        const nodes = 'abcdefghij'.split('').map((id, i) => node(id, 80 + (i % 3) * 40, 30 + (i % 2) * 30));
        const edges = [edge('a', 'b'), edge('a', 'c'), edge('a', 'd'), edge('b', 'e'), edge('c', 'e'), edge('d', 'f'),
            edge('e', 'g'), edge('f', 'g'), edge('g', 'h'), edge('a', 'h'), edge('i', 'j')];
        expect(overlaps(layoutGraph(nodes, edges).positions, nodes)).toBe(false);
        expect(overlaps(layoutGraph(nodes, edges, { direction: 'LR' }).positions, nodes)).toBe(false);
    });

    it('untangles a crossing', () => {
        // a→d and b→c, inputs ordered so the naive layout crosses.
        const nodes = ['a', 'b', 'c', 'd'].map((id) => node(id));
        const { positions: p } = layoutGraph(nodes, [edge('a', 'd'), edge('b', 'c')]);
        expect(Math.sign(p.a.x - p.b.x)).toBe(Math.sign(p.d.x - p.c.x));
    });

    it('survives cycles', () => {
        const nodes = ['a', 'b', 'c'].map((id) => node(id));
        const { positions } = layoutGraph(nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'a')]);
        expect(Object.keys(positions)).toHaveLength(3);
        expect(overlaps(positions, nodes)).toBe(false);
    });

    it('routes long edges through the layer gaps', () => {
        const nodes = ['a', 'b', 'c', 'd'].map((id) => node(id));
        const { waypoints, positions } = layoutGraph(nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'd'), edge('a', 'd')]);
        expect(waypoints['a-d']).toHaveLength(2);
        // Ordered source → target, and beside the column of real nodes.
        expect(waypoints['a-d'][0].y).toBeLessThan(waypoints['a-d'][1].y);
        expect(waypoints['a-d'][0].x).not.toBe(positions.b.x + 50);
        expect(waypoints['a-b']).toBeUndefined();
    });

    it('can skip edge routing', () => {
        const nodes = ['a', 'b', 'c'].map((id) => node(id));
        const { waypoints } = layoutGraph(nodes, [edge('a', 'b'), edge('b', 'c'), edge('a', 'c')], { routeEdges: false });
        expect(waypoints).toEqual({});
    });

    it('puts components side by side and isolated nodes in a grid', () => {
        const nodes = ['a', 'b', 'x', 'y', 'p', 'q', 'r', 's'].map((id) => node(id));
        const { positions } = layoutGraph(nodes, [edge('a', 'b'), edge('x', 'y')]);
        expect(overlaps(positions, nodes)).toBe(false);
        const singlesY = new Set(['p', 'q', 'r', 's'].map((id) => positions[id].y));
        expect(singlesY.size).toBe(2); // 4 singles → a 2×2 grid
    });

    it('ignores self-loops, dangling and duplicate edges', () => {
        const { positions } = layoutGraph([node('a'), node('b')], [edge('a', 'a'), edge('a', 'zzz'), edge('a', 'b'), edge('a', 'b')]);
        expect(positions.a.y).toBeLessThan(positions.b.y);
    });

    it('reports its extent', () => {
        const { width, height } = layoutGraph([node('a', 100, 40), node('b', 100, 40)], [edge('a', 'b')], { layerGap: 60 });
        expect(width).toBe(100);
        expect(height).toBe(140);
    });
});
