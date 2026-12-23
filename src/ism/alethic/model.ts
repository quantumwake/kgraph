import type { KGraphConnection, KGraphEdge, KGraphNode, XY } from '../../types';

/**
 * The Alethic v5 graph (`Graph` and `Layout` of the engine API, `/api/v1`)
 * and its mapping to kgraph nodes and edges.
 *
 * A state and a processor are nodes; a route is an edge; prompts are not
 * drawn and pass through. Each node and edge keeps its API object whole in
 * `data`, so the mapping back gives the same objects, with any field this
 * library does not know. Only the API's own shapes matter here: the studio
 * types the fields from `api.yaml`.
 */

/** What a processor does (`ProcessorKind`). */
export type AlethicProcessorKind = 'llm' | 'join' | 'expression' | 'wasm' | 'file_source' | 'table_sink';

/** The six kinds, in the order of the API enum. */
export const ALETHIC_PROCESSOR_KINDS: readonly AlethicProcessorKind[] = ['llm', 'join', 'expression', 'wasm', 'file_source', 'table_sink'];

/** A node kind: a state, or a processor of a kind. */
export type AlethicNodeKind = 'state' | AlethicProcessorKind;

export interface AlethicState {
    id: string;
    name: string;
    [field: string]: unknown;
}

export interface AlethicProcessor {
    id: string;
    name: string;
    kind: AlethicProcessorKind;
    /** Absent means true. */
    enabled?: boolean;
    settings: Record<string, unknown>;
    [field: string]: unknown;
}

export interface AlethicRoute {
    id: string;
    /** `input`: the processor reads the state. `output`: the processor writes to the state. */
    direction: 'input' | 'output';
    state_id: string;
    processor_id: string;
    [field: string]: unknown;
}

export interface AlethicPrompt {
    id: string;
    name: string;
    text: string;
    [field: string]: unknown;
}

export interface AlethicGraph {
    states: AlethicState[];
    processors: AlethicProcessor[];
    routes: AlethicRoute[];
    prompts: AlethicPrompt[];
}

export interface AlethicLayout {
    positions: { node_id: string; x: number; y: number }[];
}

/** The API's limits that a canvas edit can reach (`api.yaml`: `Graph`, `Layout`, `ObjectName`). */
export const ALETHIC_LIMITS = {
    states: 1000,
    processors: 1000,
    routes: 5000,
    prompts: 1000,
    positions: 2000,
    nameLength: 200,
    /** A join has at most two input routes. */
    joinInputs: 2,
} as const;

/** The kgraph node types of the mapping. Register the node components under these. */
export const ALETHIC_STATE_TYPE = 'state';
export const ALETHIC_PROCESSOR_TYPE = 'processor';

/** The handle ids of every Alethic node: rows come in at `in` and go out at `out`. */
export const ALETHIC_PORT_IN = 'in';
export const ALETHIC_PORT_OUT = 'out';

/** A run status, shown as a dot and a word. */
export type AlethicNodeStatus = 'idle' | 'queued' | 'running' | 'succeeded' | 'failed' | 'stopped' | 'disabled' | 'invalid';

/** Runtime fields a host sets on `data`; not part of the API object. */
export interface AlethicNodeRuntime {
    status?: AlethicNodeStatus;
    /** Replaces the status word, e.g. "running 3/10". */
    statusLabel?: string;
}

export interface AlethicStateNodeData extends AlethicNodeRuntime {
    state: AlethicState;
    [key: string]: unknown;
}

export interface AlethicProcessorNodeData extends AlethicNodeRuntime {
    processor: AlethicProcessor;
    [key: string]: unknown;
}

export type AlethicNodeData = AlethicStateNodeData | AlethicProcessorNodeData;

export interface AlethicRouteEdgeData {
    route: AlethicRoute;
    [key: string]: unknown;
}

/** `data` keys that are runtime, for `createGraphHistory({ transientDataKeys })`. */
export const ALETHIC_TRANSIENT_DATA_KEYS: readonly string[] = ['status', 'statusLabel'];

// ============================================================================
// Kinds: ports and limits
// ============================================================================

export interface AlethicKindInfo {
    kind: AlethicNodeKind;
    /** A short word for the card and the palette. */
    label: string;
    description: string;
    /** Whether routes can come in / go out. */
    input: boolean;
    output: boolean;
    /** The most input routes (undefined: no limit but the graph's). */
    maxInputs?: number;
}

/**
 * Ports and limits of each kind, from the API: no route goes into a
 * `file_source` or out of a `table_sink`; a join has at most two inputs.
 */
export const ALETHIC_KINDS: Readonly<Record<AlethicNodeKind, AlethicKindInfo>> = {
    state: { kind: 'state', label: 'State', description: 'A named set of rows with the same columns.', input: true, output: true },
    llm: { kind: 'llm', label: 'LLM', description: 'Sends each job to a language model.', input: true, output: true },
    join: { kind: 'join', label: 'Join', description: 'Makes pairs of rows from two states.', input: true, output: true, maxInputs: ALETHIC_LIMITS.joinInputs },
    expression: { kind: 'expression', label: 'Expression', description: 'Filters rows and adds columns with expressions.', input: true, output: true },
    wasm: { kind: 'wasm', label: 'Script', description: 'Runs Lua or a module in the runner.', input: true, output: true },
    file_source: { kind: 'file_source', label: 'File source', description: 'Reads files and makes rows.', input: false, output: true },
    table_sink: { kind: 'table_sink', label: 'Table sink', description: 'Writes rows to a table of a database.', input: true, output: false },
};

export function isAlethicProcessorKind(value: unknown): value is AlethicProcessorKind {
    return typeof value === 'string' && (ALETHIC_PROCESSOR_KINDS as readonly string[]).includes(value);
}

/** The kind of an Alethic node, or undefined for any other node. */
export function alethicNodeKind(node: Pick<KGraphNode, 'type' | 'data'>): AlethicNodeKind | undefined {
    if (node.type === ALETHIC_STATE_TYPE && node.data?.state) return 'state';
    if (node.type === ALETHIC_PROCESSOR_TYPE && isAlethicProcessorKind(node.data?.processor?.kind)) return node.data.processor.kind;
    return undefined;
}

/**
 * What an Alethic node is to the API: a state, or a processor of any kind,
 * also one this version does not know (from a newer engine). Undefined for
 * any other node.
 */
function alethicRole(node: Pick<KGraphNode, 'type' | 'data'>): 'state' | 'processor' | undefined {
    if (node.type === ALETHIC_STATE_TYPE && isObject(node.data?.state)) return 'state';
    if (node.type === ALETHIC_PROCESSOR_TYPE && isObject(node.data?.processor)) return 'processor';
    return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for a processor node whose kind this version does not know. Its API object passes through unchanged. */
export function isUnknownAlethicKind(node: Pick<KGraphNode, 'type' | 'data'>): boolean {
    return alethicRole(node) === 'processor' && !alethicNodeKind(node);
}

/** The API object of an Alethic node. */
export function alethicObject(node: Pick<KGraphNode, 'type' | 'data'>): AlethicState | AlethicProcessor | undefined {
    const kind = alethicNodeKind(node);
    if (!kind) return undefined;
    return kind === 'state' ? node.data.state : node.data.processor;
}

// ============================================================================
// Names
// ============================================================================

// `ObjectName` of api.yaml, as is: no control character, no space at the ends,
// and one character that shows something. The classes list single code points.
/* eslint-disable no-misleading-character-class */
const OBJECT_NAME = new RegExp(
    '^([^\\x00-\\x20\\x7f-\\xa0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000][^\\x00-\\x1f\\x7f-\\x9f]*)?'
    + '[^\\x00-\\x20\\x7f-\\xa0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\xad\\u034F\\u061C\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\u3164\\uFE00-\\uFE0F\\uFEFF\\uFFA0]'
    + '([^\\x00-\\x1f\\x7f-\\x9f]*[^\\x00-\\x20\\x7f-\\xa0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000])?$',
);
/* eslint-enable no-misleading-character-class */

/** Why a name is refused, with the API's codes. */
export type AlethicNameProblem = 'field_missing' | 'text_too_long' | 'name_invalid';

/**
 * Check a name of a state or a processor as the API does, except for
 * uniqueness (`name_duplicate`), which needs the whole graph. Null when valid.
 */
export function checkAlethicName(name: string): AlethicNameProblem | null {
    if (name.length === 0) return 'field_missing';
    if (Array.from(name).length > ALETHIC_LIMITS.nameLength) return 'text_too_long';
    if (!OBJECT_NAME.test(name)) return 'name_invalid';
    return null;
}

// Cf, Variation_Selector and Other_Default_Ignorable_Code_Point together are
// Default_Ignorable_Code_Point plus Cf plus Variation_Selector (JS has no
// Other_Default_Ignorable_Code_Point; the rest of Default_Ignorable is in it).
const SHOWS_NOTHING = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Variation_Selector}]/gu;

/** The simple (one code point) lower case of one code point, as Go's unicode.ToLower. */
function simpleLower(cp: string): string {
    const full = cp.toLowerCase();
    // Only U+0130 has a longer full mapping ("i" + U+0307); its simple one is the first code point.
    return full.length > cp.length ? String.fromCodePoint(full.codePointAt(0)!) : full;
}

/**
 * Names that the API counts as equal map to the same key, as the engine
 * makes it: NFC, simple lower case of each code point, NFC again, then the
 * characters that show nothing (Cf, variation selectors, other default
 * ignorables) removed. So "İstanbul" and "istanbul" are equal.
 */
export function alethicNameKey(name: string): string {
    let lower = '';
    for (const cp of name.normalize('NFC')) lower += simpleLower(cp);
    return lower.normalize('NFC').replace(SHOWS_NOTHING, '');
}

/** A copy of an Alethic node with a new name (the node's data is not changed in place). */
export function renameAlethicNode(node: KGraphNode, name: string): KGraphNode {
    const kind = alethicNodeKind(node);
    if (!kind) return node;
    const key = kind === 'state' ? 'state' : 'processor';
    return { ...node, data: { ...node.data, [key]: { ...node.data[key], name } } };
}

// ============================================================================
// Mapping: API graph ⇄ kgraph
// ============================================================================

export interface AlethicToKGraphOptions {
    /** Where a node with no layout position goes (default: a grid below the laid-out nodes). */
    place?: (id: string, index: number) => XY;
}

export interface AlethicKGraph {
    /** States first, then processors, each in the graph's order. */
    nodes: KGraphNode[];
    /** One per route, in the graph's order. */
    edges: KGraphEdge[];
    /** Passed through as they are. */
    prompts: AlethicPrompt[];
}

function stateNode(state: AlethicState, position: XY): KGraphNode {
    return { id: state.id, type: ALETHIC_STATE_TYPE, position, data: { state } };
}

function processorNode(processor: AlethicProcessor, position: XY): KGraphNode {
    return { id: processor.id, type: ALETHIC_PROCESSOR_TYPE, position, data: { processor } };
}

/** The edge of a route: input routes run state → processor, output routes processor → state. */
export function routeToEdge(route: AlethicRoute): KGraphEdge {
    const input = route.direction === 'input';
    return {
        id: route.id,
        source: input ? route.state_id : route.processor_id,
        target: input ? route.processor_id : route.state_id,
        sourceHandle: ALETHIC_PORT_OUT,
        targetHandle: ALETHIC_PORT_IN,
        data: { route },
    };
}

/**
 * The graph and its layout as kgraph nodes and edges. Nodes take their
 * layout position; a node without one goes to `place`. Positions of IDs not
 * in the graph name nothing and are left out.
 */
export function alethicToKGraph(graph: AlethicGraph, layout?: AlethicLayout, options: AlethicToKGraphOptions = {}): AlethicKGraph {
    const at = new Map<string, XY>();
    for (const p of layout?.positions ?? []) at.set(p.node_id, { x: p.x, y: p.y });
    const placed = [...at.values()];
    const bottom = placed.length ? Math.max(...placed.map((p) => p.y)) + 200 : 0;
    let unplaced = 0;
    const place = options.place ?? ((_id: string, i: number) => ({ x: (i % 6) * 260, y: bottom + Math.floor(i / 6) * 160 }));
    const positionOf = (id: string): XY => at.get(id) ?? place(id, unplaced++);

    const nodes = [
        ...graph.states.map((s) => stateNode(s, positionOf(s.id))),
        ...graph.processors.map((p) => processorNode(p, positionOf(p.id))),
    ];
    return { nodes, edges: graph.routes.map(routeToEdge), prompts: graph.prompts };
}

/** A node or edge that `kgraphToAlethic` could not map. `path` names it in the kgraph lists (`nodes[i]`, `edges[i]`). */
export interface AlethicMappingProblem {
    path: string;
    /**
     * `id_mismatch`: a node whose `id` is not the ID of its API object (it is left out).
     * `kind_unknown`: a processor of a kind this version does not know. It is NOT left
     * out: it and its routes pass through unchanged. Show it; do not let it be edited.
     */
    code: 'route_not_permitted' | 'state_unknown' | 'processor_unknown' | 'id_mismatch' | 'kind_unknown';
}

export interface KGraphToAlethicResult {
    graph: AlethicGraph;
    layout: AlethicLayout;
    /** Nodes and edges left out of the graph, and why. Empty for a graph drawn with these nodes. */
    problems: AlethicMappingProblem[];
}

/**
 * The API graph and layout of kgraph nodes and edges — the inverse of
 * `alethicToKGraph`. Each node's API object is taken whole (with the name a
 * rename gave it). A route's `id`, `direction`, `state_id` and `processor_id`
 * come from the edge and its ends; its other fields (`start`, `condition`,
 * `check`) from `edge.data.route`; when the direction changed, the fields of
 * the old direction are dropped. Nodes of other types are not part of the
 * graph and are left out; an edge to one is a problem. A node whose `id` is
 * not its API object's ID is left out as `id_mismatch`. A processor of a kind
 * this version does not know passes through unchanged with its routes, and is
 * listed as `kind_unknown`. It never throws.
 */
export function kgraphToAlethic(nodes: KGraphNode[], edges: KGraphEdge[], prompts: AlethicPrompt[] = []): KGraphToAlethicResult {
    const states: AlethicState[] = [];
    const processors: AlethicProcessor[] = [];
    const positions: AlethicLayout['positions'] = [];
    const kinds = new Map<string, 'state' | 'processor'>();
    const problems: AlethicMappingProblem[] = [];
    const statePositions: AlethicLayout['positions'] = [];
    const processorPositions: AlethicLayout['positions'] = [];
    nodes.forEach((n, i) => {
        const kind = alethicRole(n);
        if (!kind) return;
        const object = kind === 'state' ? n.data.state : n.data.processor;
        if (kind === 'processor' && !alethicNodeKind(n)) problems.push({ path: `nodes[${i}]`, code: 'kind_unknown' });
        // The node and its API object must agree on the ID, or routes and positions would name the wrong one.
        if (object.id !== n.id) {
            problems.push({ path: `nodes[${i}]`, code: 'id_mismatch' });
            return;
        }
        kinds.set(n.id, kind);
        const position = { node_id: n.id, x: n.position.x, y: n.position.y };
        if (kind === 'state') {
            states.push(object);
            statePositions.push(position);
        } else {
            processors.push(object);
            processorPositions.push(position);
        }
    });
    // Layout in the graph's order: states, then processors.
    positions.push(...statePositions, ...processorPositions);

    const routes: AlethicRoute[] = [];
    edges.forEach((e, i) => {
        const s = kinds.get(e.source);
        const t = kinds.get(e.target);
        if (!s || !t) {
            // The end that is there tells what the other one should be.
            const known = s ?? t;
            const code = !known ? 'route_not_permitted' : known === 'state' ? 'processor_unknown' : 'state_unknown';
            problems.push({ path: `edges[${i}]`, code });
            return;
        }
        if ((s === 'state') === (t === 'state')) {
            problems.push({ path: `edges[${i}]`, code: 'route_not_permitted' });
            return;
        }
        const old = (e.data?.route ?? {}) as Partial<AlethicRoute>;
        const input = s === 'state';
        const ends = {
            id: e.id,
            direction: input ? 'input' : 'output',
            state_id: input ? e.source : e.target,
            processor_id: input ? e.target : e.source,
        } as const;
        const same = old.id === ends.id && old.direction === ends.direction && old.state_id === ends.state_id && old.processor_id === ends.processor_id;
        // The same object when nothing changed, so a byte-for-byte compare still matches.
        if (same) {
            routes.push(old as AlethicRoute);
            return;
        }
        const route: Record<string, unknown> = { ...old, ...ends };
        // `start` and `condition` are for input routes, `check` for output routes: drop the old direction's.
        if (old.direction !== undefined && old.direction !== ends.direction) {
            delete route.start;
            delete route.condition;
            delete route.check;
        }
        routes.push(route as AlethicRoute);
    });

    return { graph: { states, processors, routes, prompts }, layout: { positions }, problems };
}

// ============================================================================
// New nodes and connections
// ============================================================================

export interface NewAlethicNode {
    /** A UUID version 7 in lower case — the host makes it (the API refuses another form). */
    id: string;
    name: string;
    position: XY;
    /** For a processor: its first settings (default `{}`, or `{ read_as: 'rows' }` for a file source). */
    settings?: Record<string, unknown>;
}

/** A new node of a kind, for a palette drop. The settings are a draft: a save checks them. */
export function createAlethicNode(kind: AlethicNodeKind, init: NewAlethicNode): KGraphNode {
    if (kind === 'state') return stateNode({ id: init.id, name: init.name }, init.position);
    const settings = init.settings ?? (kind === 'file_source' ? { read_as: 'rows' } : {});
    return processorNode({ id: init.id, name: init.name, kind, settings }, init.position);
}

/** Why a new state or processor is refused. */
export type AlethicAddProblem = 'list_too_long';

/** Whether the graph has room for one more node of a kind (`ALETHIC_LIMITS`). */
export function checkAlethicAdd(kind: AlethicNodeKind, nodes: KGraphNode[]): AlethicAddProblem | null {
    let count = 0;
    for (const n of nodes) {
        // Processors of an unknown kind count too: the API's limit is on all of them.
        const role = alethicRole(n);
        if (role && (role === 'state') === (kind === 'state')) count++;
    }
    const max = kind === 'state' ? ALETHIC_LIMITS.states : ALETHIC_LIMITS.processors;
    return count >= max ? 'list_too_long' : null;
}

/** Why a connection is refused, with the API's codes where it has one. */
export type AlethicConnectionProblem =
    | 'node_unknown'          // an end is not an Alethic node
    | 'kind_unknown'          // an end is a processor of a kind this version does not know
    | 'route_not_permitted'   // state→state, processor→processor, into a file source, out of a table sink, or to itself
    | 'route_duplicate'       // the same state and processor in the same direction
    | 'join_inputs_too_many'  // a third input to a join
    | 'graph_cycle'           // the route closes a cycle
    | 'list_too_long';        // the graph has ALETHIC_LIMITS.routes routes

/**
 * Check a connection as the API checks a route. Null when it is allowed.
 * Pass it to `KGraphCanvas` as `isValidConnection={(c) => !checkAlethicConnection(c, nodes, edges)}`.
 */
export function checkAlethicConnection(connection: KGraphConnection, nodes: KGraphNode[], edges: KGraphEdge[]): AlethicConnectionProblem | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const source = byId.get(connection.source);
    const target = byId.get(connection.target);
    if (!source || !target || !alethicRole(source) || !alethicRole(target)) return 'node_unknown';
    // Its ports and rules are not known here, so a new route to it is not checked but refused.
    if (isUnknownAlethicKind(source) || isUnknownAlethicKind(target)) return 'kind_unknown';
    const s = alethicNodeKind(source)!;
    const t = alethicNodeKind(target)!;
    if (connection.source === connection.target || (s === 'state') === (t === 'state')) return 'route_not_permitted';
    if (!ALETHIC_KINDS[s].output || !ALETHIC_KINDS[t].input) return 'route_not_permitted';

    const routes = edges.filter((e) => {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        return a && b && alethicRole(a) && alethicRole(b);
    });
    if (routes.some((e) => e.source === connection.source && e.target === connection.target)) return 'route_duplicate';
    const maxInputs = ALETHIC_KINDS[t].maxInputs;
    if (maxInputs !== undefined && routes.filter((e) => e.target === connection.target).length >= maxInputs) return 'join_inputs_too_many';
    if (routes.length >= ALETHIC_LIMITS.routes) return 'list_too_long';

    // A cycle: the target already reaches the source.
    const next = new Map<string, string[]>();
    for (const e of routes) {
        const list = next.get(e.source);
        if (list) list.push(e.target);
        else next.set(e.source, [e.target]);
    }
    const seen = new Set<string>();
    const stack = [connection.target];
    while (stack.length) {
        const id = stack.pop()!;
        if (id === connection.source) return 'graph_cycle';
        if (seen.has(id)) continue;
        seen.add(id);
        stack.push(...(next.get(id) ?? []));
    }
    return null;
}

const CONNECTION_MESSAGES: Record<AlethicConnectionProblem, string> = {
    node_unknown: 'One end is not a state or a processor.',
    kind_unknown: 'One end is a processor of a kind this editor does not know, so its routes cannot be changed here.',
    route_not_permitted: 'A route joins one state and one processor, never goes into a file source and never comes out of a table sink.',
    route_duplicate: 'This state and processor already have a route in this direction.',
    join_inputs_too_many: 'A join has at most two inputs.',
    graph_cycle: 'This route would make a cycle.',
    list_too_long: `A graph has at most ${ALETHIC_LIMITS.routes} routes.`,
};

/** A sentence for a refused connection, for a person. */
export function alethicConnectionMessage(problem: AlethicConnectionProblem): string {
    return CONNECTION_MESSAGES[problem];
}

/**
 * Why a connection is refused, in words, or null when it is allowed — for
 * `KGraphCanvas` `connectionRefusalReason`, so a keyboard user hears why.
 */
export function describeAlethicConnection(connection: KGraphConnection, nodes: KGraphNode[], edges: KGraphEdge[]): string | null {
    const problem = checkAlethicConnection(connection, nodes, edges);
    return problem ? alethicConnectionMessage(problem) : null;
}

/**
 * The edge for an allowed connection, with its route in `data`. `id` is the
 * route's new ID (a UUID version 7). Null when the connection is refused.
 */
export function connectionToAlethicEdge(connection: KGraphConnection, id: string, nodes: KGraphNode[], edges: KGraphEdge[]): KGraphEdge | null {
    if (checkAlethicConnection(connection, nodes, edges)) return null;
    const source = nodes.find((n) => n.id === connection.source)!;
    const input = alethicNodeKind(source) === 'state';
    return routeToEdge({
        id,
        direction: input ? 'input' : 'output',
        state_id: input ? connection.source : connection.target,
        processor_id: input ? connection.target : connection.source,
    });
}
