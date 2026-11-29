import React, { useMemo, useRef, useSyncExternalStore } from 'react';
import type { KGraphNode, KGraphViewport, MiniMapTheme, Rect } from '../types';
import { nodeBox } from '../geometry/node';
import { useCanvasInternals } from '../core/KGraphProvider';
import { useKGraphTheme } from '../theme';

interface MiniMapProps extends MiniMapTheme {
    nodes: KGraphNode[];
    viewport: KGraphViewport;
    onViewportChange: (viewport: KGraphViewport) => void;
    containerWidth: number;
    containerHeight: number;
    width?: number;
    height?: number;
}

/** Overview of the graph; click to centre the viewport there. */
const MiniMap: React.FC<MiniMapProps> = ({
    nodes, viewport, onViewportChange, containerWidth, containerHeight, width = 200, height = 150,
    backgroundColor, borderColor, maskColor, nodeColor,
}) => {
    const ref = useRef<SVGSVGElement>(null);
    const theme = useKGraphTheme();
    const { store } = useCanvasInternals();
    const version = useSyncExternalStore(store.subscribe, store.version, store.version);

    const rects = useMemo<Array<Rect & { node: KGraphNode }>>(
        () => nodes.filter((n) => !n.hidden).map((n) => ({ ...nodeBox(n, store.get(n.id)), node: n })),
        // `version`: re-read sizes when nodes are measured.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [nodes, store, version],
    );

    const bounds = useMemo(() => {
        if (rects.length === 0) return { x: 0, y: 0, width: 1000, height: 1000 };
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const r of rects) {
            minX = Math.min(minX, r.x);
            minY = Math.min(minY, r.y);
            maxX = Math.max(maxX, r.x + r.width);
            maxY = Math.max(maxY, r.y + r.height);
        }
        const padX = (maxX - minX) * 0.2;
        const padY = (maxY - minY) * 0.2;
        return { x: minX - padX, y: minY - padY, width: maxX - minX + 2 * padX, height: maxY - minY + 2 * padY };
    }, [rects]);

    const scale = Math.min(width / bounds.width, height / bounds.height);
    // Centre the graph in the map; `ox`/`oy` is where bounds.x/y lands.
    const ox = (width - bounds.width * scale) / 2;
    const oy = (height - bounds.height * scale) / 2;
    const view = {
        x: ox + (-viewport.x / viewport.zoom - bounds.x) * scale,
        y: oy + (-viewport.y / viewport.zoom - bounds.y) * scale,
        width: (containerWidth / viewport.zoom) * scale,
        height: (containerHeight / viewport.zoom) * scale,
    };

    const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const cx = (e.clientX - r.left - ox) / scale + bounds.x;
        const cy = (e.clientY - r.top - oy) / scale + bounds.y;
        onViewportChange({ x: containerWidth / 2 - cx * viewport.zoom, y: containerHeight / 2 - cy * viewport.zoom, zoom: viewport.zoom });
    };

    return (
        <div
            className="kgraph-minimap"
            style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 20, borderRadius: 2, overflow: 'hidden', border: `1px solid ${borderColor ?? theme.surfaceBorder}` }}
        >
            <svg ref={ref} width={width} height={height} style={{ backgroundColor: backgroundColor ?? theme.surface, display: 'block', cursor: 'pointer' }} onClick={onClick}>
                {rects.map((r) => (
                    <rect
                        key={r.node.id}
                        x={ox + (r.x - bounds.x) * scale}
                        y={oy + (r.y - bounds.y) * scale}
                        width={Math.max(r.width * scale, 4)}
                        height={Math.max(r.height * scale, 3)}
                        fill={typeof nodeColor === 'function' ? nodeColor(r.node) : nodeColor ?? theme.accentStrong}
                        rx={1}
                    />
                ))}
                {/* Everything outside the viewport, dimmed. */}
                <path
                    fillRule="evenodd"
                    fill={maskColor ?? theme.background}
                    fillOpacity={maskColor ? 1 : 0.85}
                    d={`M0,0 H${width} V${height} H0 Z M${view.x},${view.y} h${view.width} v${view.height} h${-view.width} Z`}
                />
                <rect {...view} fill="none" stroke={theme.accentStrong} strokeOpacity={0.6} strokeWidth={1.5} />
            </svg>
        </div>
    );
};

export default MiniMap;
