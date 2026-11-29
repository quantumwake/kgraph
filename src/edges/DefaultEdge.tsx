import React from 'react';
import type { EdgeComponentProps } from '../types';
import { getEdgePath } from '../geometry/paths';
import { useKGraphTheme } from '../theme';

/**
 * The built-in edge: the edge's path type through its waypoints, with an
 * arrow, a wide invisible hit area, and a marching dash when `animated`.
 */
const DefaultEdge: React.FC<EdgeComponentProps> = (props) => {
    const { selected, animated, style } = props;
    const theme = useKGraphTheme();
    const [d] = getEdgePath(props);

    return (
        <g>
            <path d={d} fill="none" stroke="transparent" strokeWidth={20} style={{ cursor: 'pointer' }} />
            <path
                d={d}
                fill="none"
                stroke={selected ? theme.accentStrong : theme.accent}
                strokeWidth={selected ? 2.5 : 1.5}
                strokeDasharray={animated ? '6 4' : undefined}
                markerEnd={selected ? 'url(#kgraph-arrow-selected)' : 'url(#kgraph-arrow)'}
                style={{ cursor: 'pointer', ...style }}
            >
                {animated && <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.8s" repeatCount="indefinite" />}
            </path>
        </g>
    );
};

export default DefaultEdge;
