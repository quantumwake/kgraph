import type { EdgeAnchor, EdgePathType, LayoutDirection, XY } from '../types';

/**
 * model — a Mermaid flowchart as data: what the parser produces, what the
 * serializer prints, and what the canvas bridge maps to nodes and edges.
 * Nothing here knows about text or React.
 */

/** Flowchart directions; `TD` is Mermaid's alias for `TB`. */
export type FlowDirection = 'TB' | 'TD' | 'BT' | 'LR' | 'RL';

export type NodeShape =
    | 'rect'            // A[text]
    | 'round'           // A(text)
    | 'stadium'         // A([text])
    | 'subroutine'      // A[[text]]
    | 'cylinder'        // A[(text)]
    | 'circle'          // A((text))
    | 'doublecircle'    // A(((text)))
    | 'rhombus'         // A{text}
    | 'hexagon'         // A{{text}}
    | 'parallelogram'   // A[/text/]
    | 'parallelogram-alt' // A[\text\]
    | 'trapezoid'       // A[/text\]
    | 'trapezoid-alt'   // A[\text/]
    | 'asymmetric';     // A>text]

export const NODE_SHAPES: NodeShape[] = [
    'rect', 'round', 'stadium', 'subroutine', 'cylinder', 'circle', 'doublecircle',
    'rhombus', 'hexagon', 'parallelogram', 'parallelogram-alt', 'trapezoid', 'trapezoid-alt', 'asymmetric',
];

export interface FlowNode {
    id: string;
    /** Display text (defaults to the id). */
    label: string;
    shape: NodeShape;
    /** `:::name` classes. */
    classes?: string[];
    /** Id of the innermost subgraph the node was first declared in. */
    subgraph?: string;
}

export type LineStyle = 'solid' | 'dotted' | 'thick' | 'invisible';
export type EdgeEnd = 'none' | 'arrow' | 'circle' | 'cross';

export interface FlowEdge {
    /** Stable key: the Mermaid edge id (`e1@-->`) or `source->target#n`. */
    id: string;
    /** True when the id came from the source (`e1@-->`) and must be printed. */
    explicitId?: boolean;
    source: string;
    target: string;
    label?: string;
    line: LineStyle;
    /** Marker at the target end / at the source end. */
    head: EdgeEnd;
    tail: EdgeEnd;
    /** Extra rank length: `--->` is 1, `---->` is 2 (Mermaid's minimum-length hint). */
    length: number;
}

export interface FlowSubgraph {
    id: string;
    label: string;
    parent?: string;
    direction?: FlowDirection;
}

/** Canvas-only state kept in the `%% @kgraph` comment. */
export interface FlowLayout {
    positions: Record<string, XY>;
    /** Per edge id: path type, anchor mode and pivots. */
    edges: Record<string, { path?: EdgePathType; anchor?: EdgeAnchor; waypoints?: XY[] }>;
}

export interface FlowGraph {
    /** Lines before the header (front-matter, `%%{init}%%`), verbatim. */
    preamble: string[];
    /** `flowchart` or the legacy `graph` keyword. */
    keyword: 'flowchart' | 'graph';
    direction: FlowDirection;
    nodes: FlowNode[];
    edges: FlowEdge[];
    subgraphs: FlowSubgraph[];
    /**
     * Statements kept verbatim (classDef, class, style, linkStyle, click,
     * accTitle, accDescr, comments), in source order.
     */
    extras: string[];
    layout: FlowLayout;
}

export function emptyGraph(direction: FlowDirection = 'TB'): FlowGraph {
    return { preamble: [], keyword: 'flowchart', direction, nodes: [], edges: [], subgraphs: [], extras: [], layout: { positions: {}, edges: {} } };
}

export function toLayoutDirection(d: FlowDirection): LayoutDirection {
    return d === 'TD' ? 'TB' : d;
}
