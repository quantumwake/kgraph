import React, { memo, useCallback, useEffect, useRef } from 'react';
import type { HandlePosition, HandleType, KGraphNode, NodeComponentProps } from '../types';
import type { HandleGeometry } from '../geometry/node';
import { sideMidpoint } from '../geometry/node';
import { useCanvasInternals } from '../core/KGraphProvider';
import { useIsomorphicLayoutEffect, useLatest } from '../core/hooks';
import { useKGraphTheme } from '../theme';
import { NodeIdContext } from './NodeContext';
import { parentsFirst } from '../core/hierarchy';

/** Canvas callbacks for a node — stable for the canvas's lifetime. */
export interface NodeEvents {
    onMouseDown: (event: React.MouseEvent, node: KGraphNode) => void;
    onClick: (event: React.MouseEvent, node: KGraphNode) => void;
    onMouseEnter: (event: React.MouseEvent, node: KGraphNode) => void;
    onMouseLeave: (event: React.MouseEvent, node: KGraphNode) => void;
    onDimensions: (node: KGraphNode, width: number, height: number) => void;
    onFocus?: (node: KGraphNode) => void;
    onBlur?: (node: KGraphNode) => void;
}


export const DefaultNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const theme = useKGraphTheme();
    return (
        <div style={{
            padding: '10px 20px',
            border: `2px solid ${selected ? theme.accentStrong : theme.accent}`,
            borderRadius: 4,
            background: theme.nodeBackground,
            color: theme.nodeText,
            fontSize: 14,
            fontFamily: theme.fontFamily,
        }}>
            {data.label ?? 'Node'}
        </div>
    );
};

/** Size and handle centres of a rendered node, relative to it and zoom-free. */
function measure(el: HTMLElement): { width: number; height: number; handles: HandleGeometry[] } {
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const wr = el.getBoundingClientRect();
    // The rects are in screen space: the node's own scale is the zoom.
    const zoom = width > 0 && wr.width > 0 ? wr.width / width : 1;
    const handles: HandleGeometry[] = [];
    el.querySelectorAll<HTMLElement>('[data-handleid]').forEach((h) => {
        if (h.closest('.kgraph-node-wrapper') !== el) return;
        const id = h.dataset.handleid;
        const type = h.dataset.handletype as HandleType | undefined;
        const position = h.dataset.handleposition as HandlePosition | undefined;
        if (!id || !type || !position) return;
        const r = h.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) {
            // display:none — assume the side's midpoint.
            const p = sideMidpoint({ x: 0, y: 0, width, height }, position);
            handles.push({ id, type, position, x: p.x, y: p.y });
            return;
        }
        handles.push({
            id, type, position,
            x: (r.left + r.width / 2 - wr.left) / zoom,
            y: (r.top + r.height / 2 - wr.top) / zoom,
        });
    });
    return { width, height, handles };
}

interface NodeWrapperProps {
    node: KGraphNode;
    component: React.ComponentType<NodeComponentProps>;
    draggable: boolean;
    events: NodeEvents;
    /** Absent: no keyboard navigation (no role, not focusable). */
    tabIndex?: 0 | -1;
    /** The row's place in reading order (1-based). */
    rowIndex?: number;
    focused?: boolean;
    connectTarget?: 'valid' | 'invalid';
}

const NodeWrapper = memo(function NodeWrapper({ node, component: Component, draggable, events, tabIndex, rowIndex, focused, connectTarget }: NodeWrapperProps) {
    const theme = useKGraphTheme();
    const nav = tabIndex !== undefined;
    const ring = connectTarget === 'invalid' ? theme.danger : theme.accentStrong;
    const ref = useRef<HTMLDivElement>(null);
    const { store } = useCanvasInternals();
    const latestRef = useLatest({ node, events });

    const remeasure = useCallback(() => {
        if (ref.current) store.set(latestRef.current.node.id, measure(ref.current));
    }, [store, latestRef]);

    // Every render of this (memoised) wrapper: the node's props changed, so
    // its content — and its handles — may have moved.
    useIsomorphicLayoutEffect(remeasure);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const ro = new ResizeObserver(() => {
            remeasure();
            const { node: n, events: ev } = latestRef.current;
            const width = el.offsetWidth;
            const height = el.offsetHeight;
            if (width > 0 && height > 0 && (width !== n.width || height !== n.height)) ev.onDimensions(n, width, height);
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [remeasure, latestRef]);

    useEffect(() => () => store.delete(node.id), [store, node.id]);

    return (
        <div
            ref={ref}
            className="kgraph-node-wrapper"
            data-kgraph-node={node.id}
            style={{
                position: 'absolute',
                left: node.position.x,
                top: node.position.y,
                // Size to the content, never to the space left in the layer:
                // a node far to the right must not wrap to its min-content.
                width: 'max-content',
                cursor: draggable ? 'grab' : 'default',
                userSelect: 'none',
                // A visible focus ring (and the mark of a keyboard-connect target), outside the node.
                ...(nav ? { outline: focused || connectTarget ? `2px ${connectTarget ? 'dashed' : 'solid'} ${ring}` : 'none', outlineOffset: 3 } : null),
                ...node.style,
            }}
            role={nav ? 'row' : undefined}
            aria-selected={nav ? !!node.selected : undefined}
            aria-rowindex={nav ? rowIndex : undefined}
            aria-label={nav ? node.ariaLabel : undefined}
            tabIndex={tabIndex}
            onMouseDown={(e) => events.onMouseDown(e, node)}
            onClick={(e) => events.onClick(e, node)}
            onMouseEnter={(e) => events.onMouseEnter(e, node)}
            onMouseLeave={(e) => events.onMouseLeave(e, node)}
            onFocus={nav ? (e) => {
                if (e.target === e.currentTarget) events.onFocus?.(node);
            } : undefined}
            onBlur={nav ? (e) => {
                if (e.target === e.currentTarget) events.onBlur?.(node);
            } : undefined}
        >
            <NodeIdContext.Provider value={node.id}>
                {nav ? (
                    <div role="gridcell">
                        <Component id={node.id} data={node.data} selected={!!node.selected} type={node.type} width={node.width} height={node.height} />
                    </div>
                ) : (
                    <Component id={node.id} data={node.data} selected={!!node.selected} type={node.type} width={node.width} height={node.height} />
                )}
            </NodeIdContext.Provider>
        </div>
    );
});

interface NodeRendererProps {
    nodes: KGraphNode[];
    nodeTypes: Record<string, React.ComponentType<NodeComponentProps>>;
    draggable: boolean;
    events: NodeEvents;
    /** Keyboard navigation: the node in the tab order, the focused one, a connect target. Absent: off. */
    nav?: { tabStop: string | null; rowIndex: Map<string, number>; focused: string | null; target: string | null; targetValid: boolean };
}

/** `map[key]` only when the map has it itself — a type named "constructor" or "toString" is not a component. */
function own<T>(map: Record<string, T>, key: string): T | undefined {
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

/** Every visible node, wrapped, measured and wired to the canvas — parents painted under their children. */
const NodeRenderer: React.FC<NodeRendererProps> = ({ nodes, nodeTypes, draggable, events, nav }) => (
    <>
        {parentsFirst(nodes).map((node) => node.hidden ? null : (
            <NodeWrapper
                key={node.id}
                node={node}
                component={own(nodeTypes, node.type) ?? own(nodeTypes, 'default') ?? DefaultNode}
                draggable={draggable}
                events={events}
                tabIndex={nav ? (nav.tabStop === node.id ? 0 : -1) : undefined}
                rowIndex={nav?.rowIndex.get(node.id)}
                focused={nav ? nav.focused === node.id : undefined}
                connectTarget={nav && nav.target === node.id ? (nav.targetValid ? 'valid' : 'invalid') : undefined}
            />
        ))}
    </>
);

export default NodeRenderer;
