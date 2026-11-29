import { getEdgePath } from '../index';
import type { EdgeComponentProps } from '../types';

/**
 * CleanEdge — read-only edge for the dark studio: a dashed path (the edge's
 * path type, through its waypoints) that reads on a dark canvas, with an
 * arrowhead; brighter when selected.
 */
export function CleanEdge(props: EdgeComponentProps) {
    const { id, selected } = props;
    const [d] = getEdgePath(props);
    const stroke = selected ? '#c4b5fd' : '#7c8499'; // violet-300 / slate
    const marker = `kgraph-ism-arrow-${id}`;
    return (
        <g>
            <defs>
                <marker id={marker} markerWidth="10" markerHeight="10" refX="7" refY="3" orient="auto" markerUnits="strokeWidth">
                    <path d="M0,0 L6,3 L0,6 Z" fill={stroke} />
                </marker>
            </defs>
            <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
            <path d={d} fill="none" stroke={stroke} strokeWidth={selected ? 2 : 1.5} strokeDasharray="6 3" markerEnd={`url(#${marker})`} />
        </g>
    );
}
