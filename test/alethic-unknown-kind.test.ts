// A processor of a kind this version does not know (from a newer engine) is
// kept whole by the mapping and refused as a new route end.
import { describe, expect, it } from 'vitest';
import {
    alethicToKGraph, checkAlethicAdd, checkAlethicConnection, isUnknownAlethicKind, kgraphToAlethic,
    type AlethicGraph, type AlethicLayout,
} from '../src/ism/index';

describe('unknown kinds pass through kgraphToAlethic', () => {
    const newer: AlethicGraph = {
        states: [{ id: 's1', name: 'docs' }, { id: 's2', name: 'hits' }],
        processors: [
            { id: 'v1', name: 'index', kind: 'vector_index' as never, settings: { dims: 768, metric: 'cosine' } },
            { id: 'v2', name: 'search', kind: 'vector_index' as never, settings: { top_k: 5 }, enabled: false } as never,
            { id: 'p1', name: 'step', kind: 'expression', settings: {} },
        ],
        routes: [
            { id: 'r1', direction: 'input', state_id: 's1', processor_id: 'v1', start: 'latest' } as never,
            { id: 'r2', direction: 'output', state_id: 's2', processor_id: 'v2', check: { rows: 1 } } as never,
            { id: 'r3', direction: 'input', state_id: 's2', processor_id: 'p1' },
        ],
        prompts: [],
    };
    const newerLayout: AlethicLayout = { positions: [{ node_id: 's1', x: 0, y: 0 }, { node_id: 's2', x: 0, y: 200 }, { node_id: 'v1', x: 300, y: 0 }, { node_id: 'v2', x: 300, y: 200 }, { node_id: 'p1', x: 600, y: 0 }] };

    it('gives back the same graph and layout, byte for byte, and lists each unknown processor', () => {
        const k = alethicToKGraph(newer, newerLayout);
        const back = kgraphToAlethic(k.nodes, k.edges, k.prompts);
        expect(JSON.stringify(back.graph)).toBe(JSON.stringify(newer));
        expect(JSON.stringify(back.layout)).toBe(JSON.stringify(newerLayout));
        expect(back.problems).toEqual([{ path: 'nodes[2]', code: 'kind_unknown' }, { path: 'nodes[3]', code: 'kind_unknown' }]);
        expect(k.nodes.filter(isUnknownAlethicKind).map((n) => n.id)).toEqual(['v1', 'v2']);
    });

    it('counts unknown processors for the limit and refuses new routes to them', () => {
        const k = alethicToKGraph(newer, newerLayout);
        expect(checkAlethicConnection({ source: 's1', target: 'v2' }, k.nodes, k.edges)).toBe('kind_unknown');
        expect(checkAlethicConnection({ source: 'v1', target: 's2' }, k.nodes, k.edges)).toBe('kind_unknown');
        // The API's limit is on all processors, unknown kinds included.
        const many = Array.from({ length: 998 }, (_, i) => ({ id: `x${i}`, type: 'processor', position: { x: 0, y: 0 }, data: { processor: { id: `x${i}`, name: `x${i}`, kind: 'expression', settings: {} } } }));
        expect(checkAlethicAdd('expression', [...k.nodes, ...many.slice(0, 996)])).toBeNull();
        expect(checkAlethicAdd('expression', [...k.nodes, ...many.slice(0, 997)])).toBe('list_too_long');
    });
});
