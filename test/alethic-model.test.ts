import { describe, expect, it } from 'vitest';
import {
    ALETHIC_KINDS, ALETHIC_LIMITS, ALETHIC_PROCESSOR_KINDS, alethicNameKey, alethicNodeKind, alethicObject, alethicToKGraph,
    checkAlethicAdd, checkAlethicConnection, checkAlethicName, connectionToAlethicEdge, createAlethicNode, kgraphToAlethic,
    renameAlethicNode,
    type AlethicGraph, type AlethicLayout,
} from '../src/ism/alethic/model';
import type { KGraphEdge, KGraphNode } from '../src/types';

// IDs in the API's form: UUID version 7, lower case.
const id = (n: number) => `0193e000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

/** One graph with each of the six kinds and every optional part of a route. */
const graph: AlethicGraph = {
    states: [
        { id: id(1), name: 'questions', columns: [{ name: 'text', type: 'text', required: true }], key: ['text'], on_duplicate: 'skip' },
        { id: id(2), name: 'answers', columns_mode: 'fixed', columns: [{ name: 'answer', type: 'text' }] },
        { id: id(3), name: 'left' },
        { id: id(4), name: 'pairs' },
        { id: id(5), name: 'files out' },
    ],
    processors: [
        { id: id(11), name: 'answer', kind: 'llm', enabled: false, input: { mode: 'batch', batch_max_rows: 8 }, output: { carry: { mode: 'only', columns: ['text'] } }, limits: { concurrency: 4, concurrency_key: { by: 'user' } }, settings: { model: 'm', user_prompt_id: id(41), system_prompt_id: id(42), temperature: 0.2 } },
        { id: id(12), name: 'join', kind: 'join', settings: { key: ['text'], window: { max_age_ms: 15000 } } },
        { id: id(13), name: 'filter', kind: 'expression', settings: { filter: 'row.a > 0', columns: [{ name: 'double', expression: 'row.a * 2' }] } },
        { id: id(14), name: 'script', kind: 'wasm', settings: { code: { type: 'lua', source: 'return row' } } },
        { id: id(15), name: 'files', kind: 'file_source', settings: { read_as: 'text', chunk: { by: 'size', max_characters: 4000, overlap_characters: 200 } } },
        { id: id(16), name: 'sink', kind: 'table_sink', settings: { table: 't', index_columns: ['answer'] } },
    ],
    routes: [
        { id: id(21), direction: 'input', state_id: id(1), processor_id: id(11), start: 'manual', condition: 'row.text != ""' },
        { id: id(22), direction: 'output', state_id: id(2), processor_id: id(11), check: { max_rounds: 3, code: { type: 'expression', expression: 'true' } } },
        { id: id(23), direction: 'input', state_id: id(2), processor_id: id(12) },
        { id: id(24), direction: 'input', state_id: id(3), processor_id: id(12) },
        { id: id(25), direction: 'output', state_id: id(4), processor_id: id(12) },
        { id: id(26), direction: 'output', state_id: id(5), processor_id: id(15) },
        { id: id(27), direction: 'input', state_id: id(4), processor_id: id(16) },
    ],
    prompts: [
        { id: id(41), name: 'question', text: 'Answer in one sentence.' },
        { id: id(42), name: 'system', text: 'You are a helper.' },
    ],
};

const layout: AlethicLayout = {
    positions: [...graph.states, ...graph.processors].map((o, i) => ({ node_id: o.id, x: i * 10.5, y: -i })),
};

const json = (v: unknown) => JSON.stringify(v);

describe('Alethic kinds', () => {
    it('has the six processor kinds of the API, and a state', () => {
        expect(ALETHIC_PROCESSOR_KINDS).toEqual(['llm', 'join', 'expression', 'wasm', 'file_source', 'table_sink']);
        expect(Object.keys(ALETHIC_KINDS).sort()).toEqual(['state', ...ALETHIC_PROCESSOR_KINDS].sort());
    });

    it('has no input port on a file source, no output port on a table sink, and two inputs at most on a join', () => {
        expect(ALETHIC_KINDS.file_source).toMatchObject({ input: false, output: true });
        expect(ALETHIC_KINDS.table_sink).toMatchObject({ input: true, output: false });
        expect(ALETHIC_KINDS.join.maxInputs).toBe(2);
    });
});

describe('alethicToKGraph / kgraphToAlethic', () => {
    it('round-trips a graph and its layout without loss', () => {
        const { nodes, edges, prompts } = alethicToKGraph(graph, layout);
        const back = kgraphToAlethic(nodes, edges, prompts);
        expect(back.problems).toEqual([]);
        expect(back.graph).toEqual(graph);
        // Byte for byte too: same objects, same key order.
        expect(json(back.graph)).toBe(json(graph));
        expect(back.layout).toEqual(layout);
    });

    it('round-trips the empty graph', () => {
        const empty: AlethicGraph = { states: [], processors: [], routes: [], prompts: [] };
        const { nodes, edges, prompts } = alethicToKGraph(empty, { positions: [] });
        expect(kgraphToAlethic(nodes, edges, prompts)).toEqual({ graph: empty, layout: { positions: [] }, problems: [] });
    });

    it('makes states and processors nodes, routes edges in the flow direction', () => {
        const { nodes, edges } = alethicToKGraph(graph, layout);
        expect(nodes.map((n) => alethicNodeKind(n))).toEqual(['state', 'state', 'state', 'state', 'state', 'llm', 'join', 'expression', 'wasm', 'file_source', 'table_sink']);
        const input = edges.find((e) => e.id === id(21))!;
        expect(input).toMatchObject({ source: id(1), target: id(11), sourceHandle: 'out', targetHandle: 'in' });
        const output = edges.find((e) => e.id === id(22))!;
        expect(output).toMatchObject({ source: id(11), target: id(2), sourceHandle: 'out', targetHandle: 'in' });
        expect(alethicObject(nodes[0])).toBe(graph.states[0]);
    });

    it('places a node with no position, and leaves out positions of unknown IDs', () => {
        const partial: AlethicLayout = { positions: [{ node_id: id(1), x: 5, y: 7 }, { node_id: id(999), x: 1, y: 1 }] };
        const { nodes } = alethicToKGraph(graph, partial, { place: (_id, i) => ({ x: -1, y: i }) });
        expect(nodes[0].position).toEqual({ x: 5, y: 7 });
        expect(nodes[1].position).toEqual({ x: -1, y: 0 });
        expect(nodes[2].position).toEqual({ x: -1, y: 1 });
        const back = kgraphToAlethic(nodes, []);
        expect(back.layout.positions.map((p) => p.node_id)).not.toContain(id(999));
        expect(back.layout.positions).toHaveLength(nodes.length);
    });

    it('takes a rename and a moved node back to the API form', () => {
        const { nodes, edges, prompts } = alethicToKGraph(graph, layout);
        const renamed = nodes.map((n) => (n.id === id(11) ? { ...renameAlethicNode(n, 'ask'), position: { x: 1, y: 2 } } : n));
        const back = kgraphToAlethic(renamed, edges, prompts);
        expect(back.graph.processors[0]).toEqual({ ...graph.processors[0], name: 'ask' });
        expect(graph.processors[0].name).toBe('answer'); // not changed in place
        expect(back.layout.positions.find((p) => p.node_id === id(11))).toEqual({ node_id: id(11), x: 1, y: 2 });
    });

    it('makes a route of a new edge from its ends', () => {
        const { nodes, edges } = alethicToKGraph(graph, layout);
        const fresh: KGraphEdge = { id: id(30), source: id(13), target: id(3) };
        const back = kgraphToAlethic(nodes, [...edges, fresh]);
        expect(back.graph.routes.at(-1)).toEqual({ id: id(30), direction: 'output', state_id: id(3), processor_id: id(13) });
    });

    it('leaves out nodes of other types, and reports edges it cannot map', () => {
        const { nodes, edges } = alethicToKGraph(graph, layout);
        const note: KGraphNode = { id: 'note', type: 'note', position: { x: 0, y: 0 }, data: {} };
        const bad: KGraphEdge[] = [
            { id: 'e1', source: id(1), target: id(2) },   // state → state
            { id: 'e2', source: id(11), target: id(12) }, // processor → processor
            { id: 'e3', source: id(1), target: 'note' },  // to a node that is not Alethic
            { id: 'e4', source: 'note', target: id(11) },
            { id: 'e5', source: 'note', target: 'gone' },
        ];
        const back = kgraphToAlethic([...nodes, note], [...edges, ...bad]);
        expect(back.graph.states).toHaveLength(5);
        expect(back.graph.routes).toHaveLength(edges.length);
        const n = edges.length;
        expect(back.problems).toEqual([
            { path: `edges[${n}]`, code: 'route_not_permitted' },
            { path: `edges[${n + 1}]`, code: 'route_not_permitted' },
            { path: `edges[${n + 2}]`, code: 'processor_unknown' },
            { path: `edges[${n + 3}]`, code: 'state_unknown' },
            { path: `edges[${n + 4}]`, code: 'route_not_permitted' },
        ]);
    });
});

describe('checkAlethicName', () => {
    it('accepts names the API accepts', () => {
        for (const name of ['a', 'questions', 'pairs out', 'Ünïcode name', '名前', 'x'.repeat(200), 'a\u00a0b']) {
            expect(checkAlethicName(name)).toBeNull();
        }
    });

    it('refuses what the API refuses, with its code', () => {
        expect(checkAlethicName('')).toBe('field_missing');
        expect(checkAlethicName('x'.repeat(201))).toBe('text_too_long');
        expect(checkAlethicName(' lead')).toBe('name_invalid');
        expect(checkAlethicName('trail ')).toBe('name_invalid');
        expect(checkAlethicName('a\tb')).toBe('name_invalid');
        expect(checkAlethicName('a\u0000b')).toBe('name_invalid');
        expect(checkAlethicName('\u200b')).toBe('name_invalid');
        expect(checkAlethicName('\u3000x')).toBe('name_invalid');
    });

    it('counts characters, not UTF-16 units', () => {
        expect(checkAlethicName('😀'.repeat(200))).toBeNull();
        expect(checkAlethicName('😀'.repeat(201))).toBe('text_too_long');
    });

    it('keys names the API counts as equal', () => {
        expect(alethicNameKey('Answers')).toBe(alethicNameKey('answers'));
        expect(alethicNameKey('caf\u00e9')).toBe(alethicNameKey('cafe\u0301'));
        expect(alethicNameKey('a\u200bb')).toBe(alethicNameKey('ab'));
    });
});

describe('createAlethicNode / checkAlethicAdd', () => {
    it('makes a state and each processor kind', () => {
        const s = createAlethicNode('state', { id: id(1), name: 's', position: { x: 1, y: 2 } });
        expect(s).toEqual({ id: id(1), type: 'state', position: { x: 1, y: 2 }, data: { state: { id: id(1), name: 's' } } });
        for (const kind of ALETHIC_PROCESSOR_KINDS) {
            const p = createAlethicNode(kind, { id: id(2), name: kind, position: { x: 0, y: 0 } });
            expect(alethicNodeKind(p)).toBe(kind);
        }
        expect(createAlethicNode('file_source', { id: id(3), name: 'f', position: { x: 0, y: 0 } }).data.processor.settings).toEqual({ read_as: 'rows' });
    });

    it('refuses a state or a processor past the API limit', () => {
        const many = Array.from({ length: ALETHIC_LIMITS.states }, (_, i) => createAlethicNode('state', { id: String(i), name: String(i), position: { x: 0, y: 0 } }));
        expect(checkAlethicAdd('state', many)).toBe('list_too_long');
        expect(checkAlethicAdd('llm', many)).toBeNull();
        expect(checkAlethicAdd('state', many.slice(1))).toBeNull();
    });
});

describe('checkAlethicConnection', () => {
    const { nodes, edges } = alethicToKGraph(graph, layout);
    const c = (source: string, target: string) => ({ source, target, sourceHandle: 'out', targetHandle: 'in' });

    it('allows state → processor and processor → state', () => {
        expect(checkAlethicConnection(c(id(3), id(13)), nodes, edges)).toBeNull();
        expect(checkAlethicConnection(c(id(13), id(3)), nodes, [])).toBeNull();
    });

    it('refuses an end that is not an Alethic node', () => {
        expect(checkAlethicConnection(c('gone', id(13)), nodes, edges)).toBe('node_unknown');
    });

    it('refuses state → state, processor → processor and a node to itself', () => {
        expect(checkAlethicConnection(c(id(1), id(3)), nodes, edges)).toBe('route_not_permitted');
        expect(checkAlethicConnection(c(id(13), id(14)), nodes, edges)).toBe('route_not_permitted');
        expect(checkAlethicConnection(c(id(13), id(13)), nodes, edges)).toBe('route_not_permitted');
    });

    it('refuses a route into a file source and out of a table sink', () => {
        expect(checkAlethicConnection(c(id(3), id(15)), nodes, edges)).toBe('route_not_permitted');
        expect(checkAlethicConnection(c(id(16), id(3)), nodes, edges)).toBe('route_not_permitted');
    });

    it('refuses a second route between the same state and processor in one direction', () => {
        expect(checkAlethicConnection(c(id(1), id(11)), nodes, edges)).toBe('route_duplicate');
    });

    it('refuses a third input to a join', () => {
        expect(checkAlethicConnection(c(id(5), id(12)), nodes, edges)).toBe('join_inputs_too_many');
    });

    it('refuses a route that closes a cycle', () => {
        // questions → answer → answers → join → pairs; pairs → answer closes it.
        expect(checkAlethicConnection(c(id(4), id(11)), nodes, edges)).toBe('graph_cycle');
    });

    it('refuses a route past the API limit', () => {
        const states = Array.from({ length: 2 }, (_, i) => createAlethicNode('state', { id: `s${i}`, name: `s${i}`, position: { x: 0, y: 0 } }));
        const procs = Array.from({ length: 2600 }, (_, i) => createAlethicNode('expression', { id: `p${i}`, name: `p${i}`, position: { x: 0, y: 0 } }));
        const full: KGraphEdge[] = procs.flatMap((p, i) => [{ id: `i${i}`, source: 's0', target: p.id }, { id: `o${i}`, source: p.id, target: 's1' }]).slice(0, ALETHIC_LIMITS.routes);
        const extra = createAlethicNode('expression', { id: 'px', name: 'px', position: { x: 0, y: 0 } });
        expect(checkAlethicConnection(c('s0', 'px'), [...states, ...procs, extra], full)).toBe('list_too_long');
    });

    it('makes the edge of an allowed connection, and none of a refused one', () => {
        const e = connectionToAlethicEdge(c(id(3), id(13)), id(31), nodes, edges);
        expect(e).toEqual({ id: id(31), source: id(3), target: id(13), sourceHandle: 'out', targetHandle: 'in', data: { route: { id: id(31), direction: 'input', state_id: id(3), processor_id: id(13) } } });
        expect(connectionToAlethicEdge(c(id(1), id(3)), id(32), nodes, edges)).toBeNull();
    });
});
