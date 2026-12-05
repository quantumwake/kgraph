import { useMemo } from 'react';
import { useKGraphContext } from './KGraphProvider';

/**
 * Viewport and graph controls for anything rendered inside a `KGraphCanvas`
 * (toolbars, custom nodes, custom edges). Drop-in for ReactFlow's useReactFlow().
 */
export function useKGraph() {
    const ctx = useKGraphContext();
    const { viewport, nodes, edges } = ctx;
    return useMemo(() => ({
        screenToCanvasPosition: ctx.screenToCanvasPosition,
        canvasToScreenPosition: ctx.canvasToScreenPosition,
        fitView: ctx.fitView,
        zoomIn: ctx.zoomIn,
        zoomOut: ctx.zoomOut,
        zoomTo: ctx.zoomTo,
        organize: ctx.organize,
        moveNodes: ctx.moveNodes,
        getNodeRect: ctx.getNodeRect,
        getViewport: () => viewport,
        setViewport: ctx.setViewport,
        getNodes: () => nodes,
        getEdges: () => edges,
    }), [ctx, viewport, nodes, edges]);
}

export default useKGraph;
