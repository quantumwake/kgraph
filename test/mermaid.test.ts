import { describe, expect, it } from 'vitest';
import { MermaidParseError, parseFlowchart, tryParseFlowchart } from '../src/mermaid/parse';
import { linkText, serializeFlowchart } from '../src/mermaid/serialize';
import { NODE_SHAPES, type FlowGraph } from '../src/mermaid/model';
import { ensurePositions, estimateSize, subgraphFrames } from '../src/mermaid/bridge';
import { nodeStyles } from '../src/mermaid/styles';

const edgesOf = (g: FlowGraph) => g.edges.map((e) => `${e.source}${linkText(e)}${e.label !== undefined ? `|${e.label}|` : ''}${e.target}`);
const roundTrip = (text: string) => {
    const g = parseFlowchart(text);
    expect(parseFlowchart(serializeFlowchart(g))).toEqual(g);
    return g;
};

describe('header', () => {
    it('reads keyword and direction', () => {
        expect(parseFlowchart('graph LR\nA').direction).toBe('LR');
        expect(parseFlowchart('flowchart TD\nA').keyword).toBe('flowchart');
        expect(parseFlowchart('flowchart\nA').direction).toBe('TB');
    });

    it('rejects other diagram types with a position', () => {
        const r = tryParseFlowchart('sequenceDiagram\nA->>B: hi');
        expect(r.ok).toBe(false);
        if (!r.ok) expect([r.error.line, r.error.column]).toEqual([1, 1]);
    });

    it('keeps front-matter and init directives as preamble', () => {
        const g = roundTrip('---\ntitle: Demo\n---\n%%{init: {"theme":"dark"}}%%\nflowchart LR\nA --> B');
        expect(g.preamble).toEqual(['---', 'title: Demo', '---', '%%{init: {"theme":"dark"}}%%']);
    });
});

describe('nodes', () => {
    it('parses every bracket shape', () => {
        const g = roundTrip(`flowchart TD
    a[rect]
    b(round)
    c([stadium])
    d[[sub]]
    e[(db)]
    f((circle))
    g(((double)))
    h{decide}
    i{{hex}}
    j[/lean/]
    k[\\lean\\]
    l[/trap\\]
    m[\\trap/]
    n>flag]`);
        expect(g.nodes.map((n) => n.shape)).toEqual(NODE_SHAPES);
        expect(g.nodes.map((n) => n.label)).toEqual(['rect', 'round', 'stadium', 'sub', 'db', 'circle', 'double', 'decide', 'hex', 'lean', 'lean', 'trap', 'trap', 'flag']);
    });

    it('reads quoted, markdown and unicode labels', () => {
        const g = roundTrip('flowchart TD\nA["Has [brackets] & (parens)"]\nB["`**bold**`"]\nC[Café ☕]\nD["say #quot;hi#quot;"]');
        expect(g.nodes.map((n) => n.label)).toEqual(['Has [brackets] & (parens)', '`**bold**`', 'Café ☕', 'say "hi"']);
    });

    it('reads the v11 @{ shape } form', () => {
        const g = parseFlowchart('flowchart TD\nA@{ shape: diam, label: "Ok?" }\nB@{ shape: cyl }');
        expect(g.nodes).toMatchObject([{ id: 'A', shape: 'rhombus', label: 'Ok?' }, { id: 'B', shape: 'cylinder', label: 'B' }]);
    });

    it('keeps classes, and a later bare mention keeps the shape', () => {
        const g = roundTrip('flowchart TD\nA{Ok?}:::warn\nA --> B');
        expect(g.nodes[0]).toMatchObject({ shape: 'rhombus', label: 'Ok?', classes: ['warn'] });
    });

    it('allows dashes inside ids without eating links', () => {
        expect(edgesOf(parseFlowchart('flowchart TD\nmy-node-->other-node'))).toEqual(['my-node-->other-node']);
    });
});

describe('links', () => {
    it('parses every line style, end and length', () => {
        const g = roundTrip(`flowchart LR
    A --> B
    A --- B
    A -.-> B
    A -.- B
    A ==> B
    A === B
    A ~~~ B
    A --o B
    A --x B
    A <--> B
    A o--o B
    A x--x B
    A ---> B
    A ----> B
    A -..-> B
    A ===> B`);
        expect(edgesOf(g)).toEqual([
            'A-->B', 'A---B', 'A-.->B', 'A-.-B', 'A==>B', 'A===B', 'A~~~B', 'A--oB', 'A--xB',
            'A<-->B', 'Ao--oB', 'Ax--xB', 'A--->B', 'A---->B', 'A-..->B', 'A===>B',
        ]);
    });

    it('reads labels in both forms', () => {
        const g = roundTrip('flowchart LR\nA -- yes --> B\nA -->|no| C\nA -. maybe .-> D\nA == sure ==> E\nA ---|"a|b"| F');
        expect(edgesOf(g)).toEqual(['A-->|yes|B', 'A-->|no|C', 'A-.->|maybe|D', 'A==>|sure|E', 'A---|a|b|F']);
    });

    it('expands chains and & groups', () => {
        const g = parseFlowchart('flowchart LR\nA --> B --> C\nD & E --> F & G');
        expect(edgesOf(g)).toEqual(['A-->B', 'B-->C', 'D-->F', 'D-->G', 'E-->F', 'E-->G']);
    });

    it('keeps explicit edge ids and numbers duplicates', () => {
        const g = roundTrip('flowchart LR\nA e1@--> B\nA --> B\nA --> B');
        expect(g.edges.map((e) => e.id)).toEqual(['e1', 'A->B#1', 'A->B#2']);
    });

    it('does not take a node id starting with o / x for an end marker', () => {
        expect(edgesOf(parseFlowchart('flowchart LR\nA ---oNode'))).toEqual(['A---oNode']);
    });

    it('splits statements on semicolons', () => {
        expect(edgesOf(parseFlowchart('flowchart LR\nA-->B; B-->C;'))).toEqual(['A-->B', 'B-->C']);
    });
});

describe('subgraphs', () => {
    it('nests, titles and directs subgraphs; members follow first mention', () => {
        const g = roundTrip(`flowchart TB
    A
    subgraph one [First group]
        direction LR
        B --> C
        subgraph two
            D
        end
    end
    subgraph "Third one"
        E
    end
    A --> one
    C --> D`);
        expect(g.subgraphs).toEqual([
            { id: 'one', label: 'First group', direction: 'LR' },
            { id: 'two', label: 'two', parent: 'one' },
            { id: 'Third_one', label: 'Third one' },
        ]);
        expect(Object.fromEntries(g.nodes.map((n) => [n.id, n.subgraph]))).toEqual({ A: undefined, B: 'one', C: 'one', D: 'two', E: 'Third_one' });
        // `one` is the subgraph, not a node.
        expect(g.nodes.find((n) => n.id === 'one')).toBeUndefined();
        expect(edgesOf(g)).toContain('A-->one');
    });

    it('reports a missing end and a stray end', () => {
        expect(() => parseFlowchart('flowchart TB\nsubgraph s\nA')).toThrow(/missing "end"/);
        expect(() => parseFlowchart('flowchart TB\nA\nend')).toThrow(MermaidParseError);
    });
});

describe('extras and layout', () => {
    it('keeps unmodelled statements verbatim', () => {
        const g = roundTrip(`flowchart LR
    A --> B
    %% a note
    classDef warn fill:#f96,stroke:#333
    class A warn
    style B fill:#bbf
    click A "https://example.com" "tip"
    linkStyle 0 stroke:#f00
    accDescr {
        multi line
    }`);
        expect(g.extras).toEqual([
            '%% a note', 'classDef warn fill:#f96,stroke:#333', 'class A warn', 'style B fill:#bbf',
            'click A "https://example.com" "tip"', 'linkStyle 0 stroke:#f00', '    accDescr {\n        multi line\n    }',
        ]);
    });

    it('stores positions and edge paths in a @kgraph comment', () => {
        const g = parseFlowchart('flowchart LR\nA --> B');
        g.layout.positions = { A: { x: 0, y: 0 }, B: { x: 200.4, y: 10 } };
        g.layout.edges = { 'A->B#0': { path: 'step', waypoints: [{ x: 100, y: 50 }] } };
        const text = serializeFlowchart(g);
        expect(text).toContain('%% @kgraph {"positions":{"A":{"x":0,"y":0},"B":{"x":200,"y":10}},"edges":{"A->B#0":{"path":"step","waypoints":[{"x":100,"y":50}]}}}');
        expect(parseFlowchart(text).layout.edges['A->B#0'].path).toBe('step');
    });

    it('ignores a broken @kgraph comment', () => {
        expect(parseFlowchart('flowchart LR\nA\n%% @kgraph {nope').layout).toEqual({ positions: {}, edges: {} });
    });
});

describe('errors', () => {
    it('points at the problem', () => {
        const r = tryParseFlowchart('flowchart LR\nA --> B\nA[unclosed');
        expect(r.ok).toBe(false);
        if (!r.ok) {
            expect(r.error.line).toBe(3);
            expect(r.error.message).toMatch(/Expected "\]"/);
        }
        expect(() => parseFlowchart('flowchart LR\nA ?? B')).toThrow(/Expected a link/);
        expect(() => parseFlowchart('flowchart LR\nA --> ')).toThrow(/Expected a node/);
    });
});


describe('canvas bridge', () => {
    it('lays out a chart with no positions in its own direction, routing long edges', () => {
        const g = ensurePositions(parseFlowchart('flowchart LR\nA --> B --> C\nA --> C'), estimateSize);
        const p = g.layout.positions;
        expect(p.A.x).toBeLessThan(p.B.x);
        expect(p.B.x).toBeLessThan(p.C.x);
        expect(g.layout.edges['A->C#0'].waypoints).toHaveLength(1);
    });

    it('places a newcomer beside its neighbour without overlapping', () => {
        const g = parseFlowchart('flowchart TB\nA --> B\nA --> C');
        g.layout.positions = { A: { x: 0, y: 0 }, B: { x: 0, y: 120 } };
        const p = ensurePositions(g, () => ({ width: 100, height: 40 })).layout.positions;
        expect(p.C.y).toBe(112); // below A, along the flow
        expect(Math.abs(p.C.x - p.B.x)).toBeGreaterThanOrEqual(100); // slid clear of B
    });

    it('returns the same graph when nothing is missing', () => {
        const g = parseFlowchart('flowchart TB\nA');
        g.layout.positions = { A: { x: 0, y: 0 } };
        expect(ensurePositions(g, estimateSize)).toBe(g);
    });

    it('frames nested subgraphs around their members', () => {
        const g = parseFlowchart('flowchart TB\nsubgraph outer\nA\nsubgraph inner\nB\nend\nend');
        const rects: Record<string, { x: number; y: number; width: number; height: number }> = {
            A: { x: 0, y: 0, width: 100, height: 40 },
            B: { x: 0, y: 200, width: 100, height: 40 },
        };
        const f = subgraphFrames(g, (id) => rects[id]);
        expect(f.inner).toEqual({ x: -20, y: 150, width: 140, height: 110 });
        expect(f.outer.y).toBe(-50);
        expect(f.outer.y + f.outer.height).toBeGreaterThan(f.inner.y + f.inner.height);
    });

    it('sizes shapes plausibly', () => {
        const c = estimateSize({ label: 'x', shape: 'circle' });
        expect(c.width).toBe(c.height);
        expect(estimateSize({ label: 'decide', shape: 'rhombus' }).width).toBeGreaterThan(estimateSize({ label: 'decide', shape: 'rect' }).width);
    });
});

describe('styles', () => {
    it('combines classDef default, classes, class statements and style', () => {
        const g = parseFlowchart(`flowchart TB
    A:::warn --> B
    C
    classDef default fill:#111
    classDef warn fill:#f96,stroke:#333,stroke-width:3px
    class B,C warn
    style C color:#fff,stroke-dasharray: 5 5`);
        const s = nodeStyles(g);
        expect(s.A).toEqual({ fill: '#f96', stroke: '#333', strokeWidth: 3 });
        expect(s.B).toEqual(s.A);
        expect(s.C).toEqual({ fill: '#f96', stroke: '#333', strokeWidth: 3, color: '#fff', strokeDasharray: '5 5' });
    });
});

describe('layout edges through subgraphs', () => {
    it('ranks a node that points at a subgraph before its members', () => {
        const g = ensurePositions(parseFlowchart('flowchart LR\nstart --> ci\nsubgraph ci\nlint --> test\nend\ntest --> done\nfix -.-> start\ndone --> fix'), estimateSize);
        const p = g.layout.positions;
        expect(p.start.x).toBeLessThan(p.lint.x);
        expect(p.lint.x).toBeLessThan(p.test.x);
    });
});

describe('compound layout', () => {
    const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

    it('keeps non-members out of subgraph frames and honours a subgraph direction', () => {
        const g = ensurePositions(parseFlowchart(`flowchart TB
    web --> gw
    subgraph svc [Services]
        direction LR
        auth ~~~ orders ~~~ catalog
    end
    gw --> auth & orders & catalog
    orders --> db
    catalog --> cache
    subgraph inner
        x --> y
    end
    db --> x`), estimateSize);
        const p = g.layout.positions;
        const rect = (id: string) => ({ ...p[id], ...estimateSize(g.nodes.find((n) => n.id === id)!) });
        const frames = subgraphFrames(g, rect);
        for (const n of g.nodes) {
            for (const [id, f] of Object.entries(frames)) {
                const member = n.subgraph === id;
                if (!member) expect(overlap(rect(n.id), f), `${n.id} vs ${id}`).toBe(false);
            }
        }
        // direction LR inside the subgraph: members side by side.
        expect(p.auth.y).toBe(p.orders.y);
        expect(p.auth.x).toBeLessThan(p.orders.x);
        // The block sits below the gateway.
        expect(frames.svc.y).toBeGreaterThan(p.gw.y);
    });
});
