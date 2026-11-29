import type { EdgeEnd, FlowEdge, FlowGraph, FlowNode, FlowSubgraph, NodeShape } from './model';

/**
 * serialize — FlowGraph → Mermaid text, in one canonical form:
 *
 *   preamble
 *   flowchart TB
 *       node declarations (top level)
 *       subgraph … end        (nested, members declared inside)
 *       edges                 (one per line, labels as |text|)
 *       extras                (classDef, style, comments … verbatim)
 *   %% @kgraph {…}           (positions, edge paths and pivots)
 *
 * `parseFlowchart(serializeFlowchart(g))` reproduces `g`.
 */
const WRAP: Record<NodeShape, [string, string]> = {
    rect: ['[', ']'],
    round: ['(', ')'],
    stadium: ['([', '])'],
    subroutine: ['[[', ']]'],
    cylinder: ['[(', ')]'],
    circle: ['((', '))'],
    doublecircle: ['(((', ')))'],
    rhombus: ['{', '}'],
    hexagon: ['{{', '}}'],
    parallelogram: ['[/', '/]'],
    'parallelogram-alt': ['[\\', '\\]'],
    trapezoid: ['[/', '\\]'],
    'trapezoid-alt': ['[\\', '/]'],
    asymmetric: ['>', ']'],
};

const HEAD: Record<EdgeEnd, string> = { none: '', arrow: '>', circle: 'o', cross: 'x' };
const TAIL: Record<EdgeEnd, string> = { none: '', arrow: '<', circle: 'o', cross: 'x' };
const INDENT = '    ';

/** Labels with Mermaid syntax characters (or edge spaces) must be quoted. */
function text(label: string): string {
    if (label === '' || /[[\](){}<>|"/\\;&@:]|^\s|\s$|^`/.test(label)) return `"${label.replace(/"/g, '#quot;')}"`;
    return label;
}

export function nodeDeclaration(n: FlowNode): string {
    const classes = (n.classes ?? []).map((c) => `:::${c}`).join('');
    if (n.shape === 'rect' && n.label === n.id) return n.id + classes;
    const [open, close] = WRAP[n.shape];
    return `${n.id}${open}${text(n.label)}${close}${classes}`;
}

export function linkText(e: Pick<FlowEdge, 'line' | 'head' | 'tail' | 'length'>): string {
    const head = HEAD[e.head];
    const tail = TAIL[e.tail];
    switch (e.line) {
        case 'invisible':
            return '~'.repeat(3 + e.length);
        case 'dotted':
            return `${tail}-${'.'.repeat(1 + e.length)}-${head}`;
        case 'thick':
        case 'solid': {
            const ch = e.line === 'thick' ? '=' : '-';
            return tail + ch.repeat(2 + e.length + (head ? 0 : 1)) + head;
        }
    }
}

export function edgeStatement(e: FlowEdge): string {
    const id = e.explicitId ? `${e.id}@` : '';
    const label = e.label !== undefined
        ? `|${e.label.includes('|') || /^\s|\s$/.test(e.label) ? `"${e.label.replace(/"/g, '#quot;')}"` : e.label}|`
        : '';
    return `${e.source} ${id}${linkText(e)}${label} ${e.target}`;
}

export function serializeFlowchart(g: FlowGraph): string {
    const out: string[] = [...g.preamble, `${g.keyword} ${g.direction}`];

    const bySubgraph = new Map<string | undefined, FlowNode[]>();
    for (const n of g.nodes) {
        const key = n.subgraph && g.subgraphs.some((s) => s.id === n.subgraph) ? n.subgraph : undefined;
        bySubgraph.set(key, [...(bySubgraph.get(key) ?? []), n]);
    }
    const children = new Map<string | undefined, FlowSubgraph[]>();
    for (const s of g.subgraphs) {
        const key = s.parent && g.subgraphs.some((p) => p.id === s.parent) ? s.parent : undefined;
        children.set(key, [...(children.get(key) ?? []), s]);
    }

    const emit = (parent: string | undefined, depth: number) => {
        const pad = INDENT.repeat(depth);
        for (const n of bySubgraph.get(parent) ?? []) out.push(pad + nodeDeclaration(n));
        for (const s of children.get(parent) ?? []) {
            out.push(`${pad}subgraph ${s.id}${s.label !== s.id ? ` [${text(s.label)}]` : ''}`);
            if (s.direction) out.push(`${pad}${INDENT}direction ${s.direction}`);
            emit(s.id, depth + 1);
            out.push(`${pad}end`);
        }
    };
    emit(undefined, 1);

    for (const e of g.edges) out.push(INDENT + edgeStatement(e));
    for (const x of g.extras) out.push(x.includes('\n') ? x : INDENT + x);

    const positions = Object.keys(g.layout.positions).length > 0;
    const edges = Object.values(g.layout.edges).some((v) => v.path || v.anchor || v.waypoints?.length);
    if (positions || edges) {
        const round = (n: number) => Math.round(n);
        const layout: Partial<FlowGraph['layout']> = {};
        if (positions) {
            layout.positions = Object.fromEntries(Object.entries(g.layout.positions).map(([k, p]) => [k, { x: round(p.x), y: round(p.y) }]));
        }
        if (edges) {
            layout.edges = Object.fromEntries(Object.entries(g.layout.edges)
                .filter(([, v]) => v.path || v.anchor || v.waypoints?.length)
                .map(([k, v]) => [k, { ...v, waypoints: v.waypoints?.map((p) => ({ x: round(p.x), y: round(p.y) })) }]));
        }
        out.push(`%% @kgraph ${JSON.stringify(layout)}`);
    }
    return out.join('\n') + '\n';
}
