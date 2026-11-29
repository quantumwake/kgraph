// Mermaid flowcharts on the kgraph canvas — opt-in via "@quantumwake/kgraph/mermaid".
// Parse and print the text, render every flowchart shape, and keep text and
// canvas in sync both ways with useMermaidDiagram.
export { useMermaidDiagram, MERMAID_NODE, MERMAID_SUBGRAPH, MERMAID_EDGE } from './useMermaidDiagram';
export type { MermaidDiagram } from './useMermaidDiagram';
export { parseFlowchart, tryParseFlowchart, MermaidParseError } from './parse';
export type { ParseResult } from './parse';
export { serializeFlowchart, nodeDeclaration, edgeStatement, linkText } from './serialize';
export { MermaidNode, MermaidSubgraph, MermaidEdge } from './components';
export type { MermaidNodeData, MermaidSubgraphData, MermaidEdgeData } from './components';
export { nodeStyles } from './styles';
export type { NodeStyle } from './styles';
export { estimateSize, ensurePositions, subgraphFrames } from './bridge';
export { NODE_SHAPES, emptyGraph } from './model';
export type {
    FlowGraph, FlowNode, FlowEdge, FlowSubgraph, FlowLayout, FlowDirection, NodeShape, LineStyle, EdgeEnd,
} from './model';
