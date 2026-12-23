// Studio addon — opt-in node/edge renderers + canvas.
// Import via "@quantumwake/kgraph/ism". Requires the lucide-react peer dep.
export { StudioNode, NODE_WIDTH, NODE_HEIGHT, NODE_COLLAPSED, kindForNodeType, displayType } from './nodes';
export type { StudioNodeKind, StudioNodeData } from './nodes';
export { CleanEdge } from './edges';
export { StudioGraph } from './StudioGraph';
export type { StudioGraphProps } from './StudioGraph';

// Alethic v5 — editable nodes for states and the six processor kinds, and the
// pure mapping between the engine API's graph and kgraph nodes and edges.
export {
    ALETHIC_PROCESSOR_KINDS, ALETHIC_LIMITS, ALETHIC_KINDS, ALETHIC_STATE_TYPE, ALETHIC_PROCESSOR_TYPE,
    ALETHIC_PORT_IN, ALETHIC_PORT_OUT, ALETHIC_TRANSIENT_DATA_KEYS,
    isAlethicProcessorKind, alethicNodeKind, alethicObject,
    checkAlethicName, alethicNameKey, renameAlethicNode,
    alethicToKGraph, kgraphToAlethic, routeToEdge,
    createAlethicNode, checkAlethicAdd, checkAlethicConnection, connectionToAlethicEdge,
    alethicConnectionMessage, describeAlethicConnection,
    isUnknownAlethicKind,
} from './alethic/model';
export type {
    AlethicProcessorKind, AlethicNodeKind, AlethicState, AlethicProcessor, AlethicRoute, AlethicPrompt,
    AlethicGraph, AlethicLayout, AlethicNodeStatus, AlethicNodeRuntime, AlethicStateNodeData,
    AlethicProcessorNodeData, AlethicNodeData, AlethicRouteEdgeData, AlethicKindInfo, AlethicNameProblem,
    AlethicToKGraphOptions, AlethicKGraph, AlethicMappingProblem, KGraphToAlethicResult, NewAlethicNode,
    AlethicAddProblem, AlethicConnectionProblem,
} from './alethic/model';
export {
    AlethicNode, AlethicNodeContext, AlethicNodeProvider, alethicNodeTypes, alethicNodeStatus, alethicPaletteItems,
    ALETHIC_NODE_WIDTH, ALETHIC_KIND_ICONS, ALETHIC_STATUS_WORDS,
} from './alethic/AlethicNode';
export type { AlethicNodeContextValue, AlethicPaletteData } from './alethic/AlethicNode';
