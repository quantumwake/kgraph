import type { EdgeEnd, FlowDirection, FlowEdge, FlowGraph, FlowLayout, FlowNode, LineStyle, NodeShape } from './model';
import { emptyGraph } from './model';

/**
 * parse — Mermaid flowchart text → FlowGraph.
 *
 * Covers: `flowchart`/`graph` + direction, every classic node shape and the
 * v11 `A@{ shape: … }` form, quoted / markdown labels, `:::class`, chains
 * (`A --> B --> C`), `&` groups, all link kinds (solid, dotted, thick,
 * invisible; arrow / circle / cross ends, both ends, extra length), link
 * labels in both `-- text -->` and `-->|text|` forms, edge ids (`e1@-->`),
 * subgraphs (nested, titled, with their own `direction`), `;` separators.
 *
 * Statements it does not model — classDef, class, style, linkStyle, click,
 * accTitle, accDescr, comments — are kept verbatim in `extras`; anything
 * before the header (front-matter, `%%{init}%%`) in `preamble`. The
 * `%% @kgraph {…}` comment carries canvas layout.
 */
export class MermaidParseError extends Error {
    constructor(message: string, readonly line: number, readonly column: number) {
        super(`${message} (line ${line}, column ${column})`);
        this.name = 'MermaidParseError';
    }
}

export type ParseResult = { ok: true; graph: FlowGraph } | { ok: false; error: MermaidParseError };

const DIRECTIONS = new Set(['TB', 'TD', 'BT', 'LR', 'RL']);
const PASSTHROUGH = /^(classDef|class|style|linkStyle|click|accTitle|accDescr)\b/;
const LAYOUT_COMMENT = /^%%\s*@kgraph\s+(.*)$/;

/** v11 `@{ shape: … }` names → shapes. */
const SHAPE_NAMES: Record<string, NodeShape> = {
    rect: 'rect', rectangle: 'rect', proc: 'rect', process: 'rect',
    rounded: 'round', event: 'round',
    stadium: 'stadium', pill: 'stadium', terminal: 'stadium',
    subproc: 'subroutine', subroutine: 'subroutine', 'framed-rectangle': 'subroutine',
    cyl: 'cylinder', cylinder: 'cylinder', database: 'cylinder', db: 'cylinder',
    circle: 'circle', circ: 'circle',
    'dbl-circ': 'doublecircle', 'double-circle': 'doublecircle',
    diam: 'rhombus', diamond: 'rhombus', decision: 'rhombus', question: 'rhombus',
    hex: 'hexagon', hexagon: 'hexagon', prepare: 'hexagon',
    'lean-r': 'parallelogram', 'lean-right': 'parallelogram', 'in-out': 'parallelogram',
    'lean-l': 'parallelogram-alt', 'lean-left': 'parallelogram-alt', 'out-in': 'parallelogram-alt',
    'trap-b': 'trapezoid', trapezoid: 'trapezoid', priority: 'trapezoid',
    'trap-t': 'trapezoid-alt', 'inv-trapezoid': 'trapezoid-alt', manual: 'trapezoid-alt',
    odd: 'asymmetric',
};

/** Bracket forms, longest opener first. `[/` and `[\` close two ways. */
const SHAPE_FORMS: Array<{ open: string; close: Array<[string, NodeShape]> }> = [
    { open: '(((', close: [[')))', 'doublecircle']] },
    { open: '((', close: [['))', 'circle']] },
    { open: '([', close: [['])', 'stadium']] },
    { open: '[[', close: [[']]', 'subroutine']] },
    { open: '[(', close: [[')]', 'cylinder']] },
    { open: '{{', close: [['}}', 'hexagon']] },
    { open: '[/', close: [['/]', 'parallelogram'], ['\\]', 'trapezoid']] },
    { open: '[\\', close: [['\\]', 'parallelogram-alt'], ['/]', 'trapezoid-alt']] },
    { open: '[', close: [[']', 'rect']] },
    { open: '(', close: [[')', 'round']] },
    { open: '{', close: [['}', 'rhombus']] },
    { open: '>', close: [[']', 'asymmetric']] },
];

const ID = /[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*/uy;

const END_OF: Record<string, EdgeEnd> = { '>': 'arrow', '<': 'arrow', o: 'circle', x: 'cross' };

interface Link {
    line: LineStyle;
    head: EdgeEnd;
    tail: EdgeEnd;
    length: number;
    label?: string;
}

// ============================================================================
// Scanner over one line
// ============================================================================

class Scanner {
    pos = 0;
    constructor(readonly text: string, readonly lineNo: number) {}

    get done() { return this.pos >= this.text.length; }
    peek(n = 1) { return this.text.slice(this.pos, this.pos + n); }
    rest() { return this.text.slice(this.pos); }
    skipWs() { while (!this.done && /\s/.test(this.text[this.pos])) this.pos++; }
    startsWith(s: string) { return this.text.startsWith(s, this.pos); }

    fail(message: string, at = this.pos): never {
        throw new MermaidParseError(message, this.lineNo, at + 1);
    }

    match(re: RegExp): RegExpExecArray | null {
        const sticky = new RegExp(re.source, re.flags.includes('y') ? re.flags : re.flags + 'y');
        sticky.lastIndex = this.pos;
        const m = sticky.exec(this.text);
        if (m) this.pos += m[0].length;
        return m;
    }

    /** A quoted string at the cursor (the cursor is on the opening quote). */
    quoted(): string {
        const start = this.pos;
        const end = this.text.indexOf('"', this.pos + 1);
        if (end < 0) this.fail('Unterminated string', start);
        this.pos = end + 1;
        return this.text.slice(start + 1, end).replace(/#quot;/g, '"');
    }
}

// ============================================================================
// Pieces
// ============================================================================

function parseShape(s: Scanner): { label: string; shape: NodeShape } | null {
    for (const form of SHAPE_FORMS) {
        if (!s.startsWith(form.open)) continue;
        const start = s.pos;
        s.pos += form.open.length;
        s.skipWs();
        if (s.peek() === '"') {
            const label = s.quoted();
            s.skipWs();
            for (const [close, shape] of form.close) {
                if (s.startsWith(close)) {
                    s.pos += close.length;
                    return { label, shape };
                }
            }
            s.fail(`Expected "${form.close[0][0]}" to close the node`);
        }
        // Unquoted: up to the nearest closer.
        let best: { at: number; close: string; shape: NodeShape } | null = null;
        for (const [close, shape] of form.close) {
            const at = s.text.indexOf(close, s.pos);
            if (at >= 0 && (!best || at < best.at)) best = { at, close, shape };
        }
        if (!best) s.fail(`Expected "${form.close[0][0]}" to close the node`, start);
        const label = s.text.slice(s.pos, best.at).trim();
        s.pos = best.at + best.close.length;
        return { label, shape: best.shape };
    }
    return null;
}

/** `@{ shape: diam, label: "Ok?" }` */
function parseShapeObject(s: Scanner): { label?: string; shape?: NodeShape } {
    const start = s.pos;
    s.pos += 2; // @{
    const close = s.text.indexOf('}', s.pos);
    if (close < 0) s.fail('Unterminated "@{"', start);
    const body = s.text.slice(s.pos, close);
    s.pos = close + 1;
    const out: { label?: string; shape?: NodeShape } = {};
    for (const m of body.matchAll(/(\w+)\s*:\s*("([^"]*)"|[^,]+)/g)) {
        const value = (m[3] ?? m[2]).trim();
        if (m[1] === 'shape') out.shape = SHAPE_NAMES[value] ?? 'rect';
        else if (m[1] === 'label') out.label = value;
    }
    return out;
}

/** A link at the cursor, or null. */
function parseLink(s: Scanner): Link | null {
    const start = s.pos;
    // An end marker counts only when it isn't the start of a node id.
    const endChar = (c: string | undefined) => {
        if (c === '>') return '>';
        if ((c === 'o' || c === 'x') && !/[\p{L}\p{N}_]/u.test(s.text[s.pos + 1] ?? '')) return c;
        return undefined;
    };

    let link: Link;
    const invisible = s.match(/~{3,}/);
    if (invisible) {
        link = { line: 'invisible', head: 'none', tail: 'none', length: invisible[0].length - 3 };
    } else {
        const tailM = s.match(/[<ox](?=[-=])/);
        const tail: EdgeEnd = tailM ? END_OF[tailM[0]] : 'none';

        const dotted = s.match(/-(\.+)-/);
        const thick = dotted ? null : s.match(/={2,}/);
        const solid = dotted || thick ? null : s.match(/-{2,}/);
        if (dotted) {
            const h = endChar(s.peek());
            if (h) s.pos++;
            link = { line: 'dotted', head: h ? END_OF[h] : 'none', tail, length: dotted[1].length - 1 };
        } else if (thick || solid) {
            const run = (thick ?? solid)![0];
            const h = endChar(s.peek());
            if (h) s.pos++;
            const line: LineStyle = thick ? 'thick' : 'solid';
            if (!h && run.length === 2) {
                // `-- text -->` / `== text ==>`
                link = inlineLabel(s, line, tail, thick ? '=' : '-');
            } else {
                link = { line, head: h ? END_OF[h] : 'none', tail, length: run.length - (h ? 2 : 3) };
            }
        } else if (s.match(/-\.(?=\s)/)) {
            link = inlineLabel(s, 'dotted', tail, '.');
        } else {
            s.pos = start;
            return null;
        }
    }

    // `-->|label|`
    const save = s.pos;
    s.skipWs();
    if (s.peek() === '|') {
        s.pos++;
        let label: string;
        if (s.peek() === '"') {
            label = s.quoted();
            if (s.peek() !== '|') s.fail('Expected "|" after the link label');
        } else {
            const end = s.text.indexOf('|', s.pos);
            if (end < 0) s.fail('Unterminated link label');
            label = s.text.slice(s.pos, end).trim();
            s.pos = end;
        }
        s.pos++;
        link.label = label;
    } else {
        s.pos = save;
    }
    return link;
}

function inlineLabel(s: Scanner, line: LineStyle, tail: EdgeEnd, ch: '-' | '=' | '.'): Link {
    const closer = ch === '.'
        ? /\.+-([>ox])?/g
        : ch === '=' ? /(={2,})([>ox])?/g : /(-{2,})([>ox])?/g;
    closer.lastIndex = s.pos;
    let m: RegExpExecArray | null;
    while ((m = closer.exec(s.text))) {
        // A closer needs a head or (for --- / ===) a run of at least three.
        if (ch === '.' || m[2] || m[1].length >= 3) break;
    }
    if (!m) s.fail('Unterminated link text');
    const label = s.text.slice(s.pos, m.index).trim();
    s.pos = m.index + m[0].length;
    const headChar = ch === '.' ? m[1] : m[2];
    const run = ch === '.' ? m[0].length - 1 - (headChar ? 1 : 0) : m[1].length;
    const length = ch === '.' ? run - 1 : run - (headChar ? 2 : 3);
    return { line, head: headChar ? END_OF[headChar] : 'none', tail, length: Math.max(0, length), label };
}

// ============================================================================
// Parser
// ============================================================================

class FlowParser {
    graph = emptyGraph();
    private nodes = new Map<string, FlowNode & { declared: boolean }>();
    private stack: string[] = [];
    private edgeCounts = new Map<string, number>();

    node(id: string, s: Scanner): FlowNode & { declared: boolean } {
        let n = this.nodes.get(id);
        if (!n) {
            n = { id, label: id, shape: 'rect', declared: false, subgraph: this.stack[this.stack.length - 1] };
            this.nodes.set(id, n);
        }
        // Shape / label / class suffixes.
        const shape = parseShape(s);
        if (shape) Object.assign(n, shape, { declared: true });
        if (s.startsWith('@{')) {
            const o = parseShapeObject(s);
            if (o.shape) n.shape = o.shape;
            if (o.label !== undefined) n.label = o.label;
            n.declared = true;
        }
        let cls: RegExpExecArray | null;
        while ((cls = s.match(/:::([\w-]+)/))) n.classes = [...(n.classes ?? []), cls[1]];
        return n;
    }

    nodeGroup(s: Scanner): string[] {
        const ids: string[] = [];
        for (;;) {
            s.skipWs();
            const m = s.match(ID);
            if (!m) s.fail(s.done ? 'Expected a node' : `Unexpected "${s.peek()}"`);
            if (m[0] === 'end' || m[0] === 'subgraph') s.fail(`"${m[0]}" cannot be a node id`, s.pos - m[0].length);
            ids.push(this.node(m[0], s).id);
            s.skipWs();
            if (s.peek() !== '&') return ids;
            s.pos++;
        }
    }

    edge(source: string, target: string, link: Link, explicitId?: string): FlowEdge {
        const key = `${source}->${target}`;
        const n = this.edgeCounts.get(key) ?? 0;
        this.edgeCounts.set(key, n + 1);
        const e: FlowEdge = {
            id: explicitId ?? `${key}#${n}`,
            source, target,
            line: link.line, head: link.head, tail: link.tail, length: link.length,
        };
        if (explicitId) e.explicitId = true;
        if (link.label !== undefined) e.label = link.label;
        return e;
    }

    /** `A --> B & C -- x --> D ; E` */
    statement(s: Scanner) {
        let left = this.nodeGroup(s);
        for (;;) {
            s.skipWs();
            if (s.done || s.peek() === ';') return;
            const idM = s.match(/([\w-]+)@(?=[-=~<ox])/);
            const link = parseLink(s);
            if (!link) s.fail(`Expected a link, found "${s.rest().slice(0, 12)}"`);
            const right = this.nodeGroup(s);
            const many = left.length * right.length > 1;
            for (const a of left) {
                for (const b of right) this.graph.edges.push(this.edge(a, b, link, idM && !many ? idM[1] : undefined));
            }
            left = right;
        }
    }

    subgraph(rest: string, lineNo: number) {
        let id: string;
        let label: string;
        let m: RegExpMatchArray | null;
        if ((m = rest.match(/^([\p{L}\p{N}_-]+)\s*\[\s*(?:"([^"]*)"|(.*?))\s*\]$/u))) {
            id = m[1];
            label = m[2] ?? m[3];
        } else if ((m = rest.match(/^"([^"]*)"$/))) {
            label = m[1];
            id = slug(label);
        } else if (rest) {
            label = rest;
            id = /^[\p{L}\p{N}_-]+$/u.test(rest) ? rest : slug(rest);
        } else {
            throw new MermaidParseError('A subgraph needs an id or a title', lineNo, 10);
        }
        this.graph.subgraphs.push({ id, label, parent: this.stack[this.stack.length - 1] });
        this.stack.push(id);
    }

    parse(text: string): FlowGraph {
        const lines = text.split(/\r?\n/);
        let headerSeen = false;
        let frontMatter = false;
        let block: string[] | null = null; // multi-line accDescr { … }

        lines.forEach((raw, i) => {
            const lineNo = i + 1;
            const line = raw.trim();

            if (block) {
                block.push(raw);
                if (line.includes('}')) {
                    this.graph.extras.push(block.join('\n'));
                    block = null;
                }
                return;
            }
            if (!headerSeen) {
                if (line === '---') frontMatter = !frontMatter;
                if (frontMatter || line === '---' || line === '' || line.startsWith('%%')) {
                    if (line !== '' || this.graph.preamble.length) this.graph.preamble.push(raw);
                    return;
                }
                const h = line.match(/^(flowchart|graph)(?:\s+(\w+))?\s*;?\s*$/);
                if (!h) throw new MermaidParseError('Expected "flowchart" or "graph" (only flowcharts are supported)', lineNo, 1);
                if (h[2] && !DIRECTIONS.has(h[2])) throw new MermaidParseError(`Unknown direction "${h[2]}"`, lineNo, line.indexOf(h[2]) + 1);
                this.graph.keyword = h[1] as 'flowchart' | 'graph';
                this.graph.direction = (h[2] ?? 'TB') as FlowDirection;
                headerSeen = true;
                return;
            }
            if (line === '') return;

            const layout = line.match(LAYOUT_COMMENT);
            if (layout) {
                this.graph.layout = readLayout(layout[1]);
                return;
            }
            if (line.startsWith('%%')) {
                this.graph.extras.push(line);
                return;
            }
            if (PASSTHROUGH.test(line)) {
                if (/^accDescr\s*\{/.test(line) && !line.includes('}')) block = [raw];
                else this.graph.extras.push(line);
                return;
            }
            const sub = line.match(/^subgraph\b\s*(.*?)\s*;?$/);
            if (sub) return this.subgraph(sub[1], lineNo);
            if (/^end\s*;?$/.test(line)) {
                if (!this.stack.pop()) throw new MermaidParseError('"end" without a subgraph', lineNo, 1);
                return;
            }
            const dir = line.match(/^direction\s+(\w+)\s*;?$/);
            if (dir) {
                if (!DIRECTIONS.has(dir[1])) throw new MermaidParseError(`Unknown direction "${dir[1]}"`, lineNo, 11);
                const current = this.stack[this.stack.length - 1];
                const sg = this.graph.subgraphs.find((g) => g.id === current);
                if (sg) sg.direction = dir[1] as FlowDirection;
                else this.graph.direction = dir[1] as FlowDirection;
                return;
            }

            // Node / edge statements, possibly several separated by `;`.
            const offset = raw.indexOf(line);
            const s = new Scanner(raw, lineNo);
            s.pos = offset;
            while (!s.done) {
                s.skipWs();
                if (s.done) break;
                if (s.peek() === ';') {
                    s.pos++;
                    continue;
                }
                this.statement(s);
            }
        });

        if (!headerSeen) throw new MermaidParseError('Expected "flowchart" or "graph"', lines.length, 1);
        if (block) throw new MermaidParseError('Unterminated accDescr block', lines.length, 1);
        if (this.stack.length) throw new MermaidParseError(`Subgraph "${this.stack[this.stack.length - 1]}" is missing "end"`, lines.length, 1);

        // An id that names a subgraph is the subgraph, not a node.
        const subgraphIds = new Set(this.graph.subgraphs.map((g) => g.id));
        for (const n of this.nodes.values()) {
            if (subgraphIds.has(n.id) && !n.declared) continue;
            const { declared: _declared, ...node } = n;
            if (!node.subgraph) delete node.subgraph;
            this.graph.nodes.push(node);
        }
        return this.graph;
    }
}

function slug(label: string): string {
    return label.trim().replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'subgraph';
}

function readLayout(json: string): FlowLayout {
    try {
        const v = JSON.parse(json) as Partial<FlowLayout>;
        return { positions: v.positions ?? {}, edges: v.edges ?? {} };
    } catch {
        return { positions: {}, edges: {} };
    }
}

/** Parse a flowchart; throws `MermaidParseError` with line and column. */
export function parseFlowchart(text: string): FlowGraph {
    return new FlowParser().parse(text);
}

/** Parse without throwing. */
export function tryParseFlowchart(text: string): ParseResult {
    try {
        return { ok: true, graph: parseFlowchart(text) };
    } catch (e) {
        if (e instanceof MermaidParseError) return { ok: false, error: e };
        throw e;
    }
}
