import React, { memo, useMemo, useSyncExternalStore } from 'react';
import type { DefaultEdgeOptions, EdgeComponentProps, KGraphEdge, KGraphNode } from '../types';
import { resolveEdgeEnds, type EdgeEnds } from '../geometry/anchors';
import { nodeBox } from '../geometry/node';
import { useCanvasInternals, useKGraphContext } from '../core/KGraphProvider';
import { useKGraphTheme } from '../theme';
import DefaultEdge from './DefaultEdge';

/** Own keys only: an edge type named "constructor" or "toString" is not a component. */
const has = (map: object, key: string) => Object.prototype.hasOwnProperty.call(map, key);

/** Canvas callbacks for edges — stable for the canvas's lifetime. */
export interface EdgeEvents {
    onClick: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onMouseEnter: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onMouseLeave: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onDoubleClick: (event: React.MouseEvent, edge: KGraphEdge, ends: EdgeEnds) => void;
    onWaypointMouseDown: (event: React.MouseEvent, edge: KGraphEdge, index: number) => void;
    onWaypointDoubleClick: (event: React.MouseEvent, edge: KGraphEdge, index: number) => void;
}

interface EdgeRendererProps {
    edges: KGraphEdge[];
    nodes: KGraphNode[];
    edgeTypes: Record<string, React.ComponentType<EdgeComponentProps>>;
    defaultEdgeOptions?: DefaultEdgeOptions;
    events: EdgeEvents;
    waypointsEditable: boolean;
}

/** Draggable pivots of a selected edge, a constant size on screen. */
function WaypointHandles({ edge, events }: { edge: KGraphEdge; events: EdgeEvents }) {
    const { viewport } = useKGraphContext();
    const theme = useKGraphTheme();
    const z = viewport.zoom;
    return (
        <g className="kgraph-waypoints">
            {edge.waypoints!.map((w, i) => (
                <circle
                    key={i}
                    cx={w.x}
                    cy={w.y}
                    r={5 / z}
                    fill={theme.background}
                    stroke={theme.accentStrong}
                    strokeWidth={2 / z}
                    style={{ cursor: 'move' }}
                    onMouseDown={(e) => events.onWaypointMouseDown(e, edge, i)}
                    onDoubleClick={(e) => events.onWaypointDoubleClick(e, edge, i)}
                />
            ))}
        </g>
    );
}

/** Every visible edge: anchors resolved, path type defaulted, component chosen. */
const EdgeRenderer = memo(function EdgeRenderer({
    edges, nodes, edgeTypes, defaultEdgeOptions, events, waypointsEditable,
}: EdgeRendererProps) {
    const { store } = useCanvasInternals();
    // Re-render when any node is (re-)measured.
    useSyncExternalStore(store.subscribe, store.version, store.version);
    const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

    return (
        <g className="kgraph-edges">
            {edges.map((edge) => {
                const source = byId.get(edge.source);
                const target = byId.get(edge.target);
                if (edge.hidden || !source || !target || source.hidden || target.hidden) return null;

                const ends = resolveEdgeEnds({
                    source: nodeBox(source, store.get(source.id)),
                    target: nodeBox(target, store.get(target.id)),
                    sourceHandle: edge.sourceHandle,
                    targetHandle: edge.targetHandle,
                    anchor: edge.anchor ?? defaultEdgeOptions?.anchor,
                    waypoints: edge.waypoints,
                });
                const type = edge.type ?? defaultEdgeOptions?.type ?? 'default';
                const Component = (has(edgeTypes, type) ? edgeTypes[type] : undefined) ?? (has(edgeTypes, 'default') ? edgeTypes.default : undefined) ?? DefaultEdge;

                return (
                    <g
                        key={edge.id}
                        className="kgraph-edge"
                        data-kgraph-edge={edge.id}
                        onClick={(e) => events.onClick(e, edge)}
                        onDoubleClick={(e) => events.onDoubleClick(e, edge, ends)}
                        onMouseEnter={(e) => events.onMouseEnter(e, edge)}
                        onMouseLeave={(e) => events.onMouseLeave(e, edge)}
                    >
                        <Component
                            id={edge.id}
                            source={edge.source}
                            target={edge.target}
                            {...ends}
                            selected={!!edge.selected}
                            path={edge.path ?? defaultEdgeOptions?.path ?? 'bezier'}
                            waypoints={edge.waypoints}
                            data={edge.data}
                            animated={edge.animated ?? defaultEdgeOptions?.animated}
                            style={edge.style}
                        />
                    </g>
                );
            })}
            {waypointsEditable && edges.map((edge) => edge.selected && !edge.hidden && edge.waypoints?.length
                ? <WaypointHandles key={`wp-${edge.id}`} edge={edge} events={events} />
                : null)}
        </g>
    );
});

export default EdgeRenderer;
