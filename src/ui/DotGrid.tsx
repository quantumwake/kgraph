import React, { useId } from 'react';
import type { KGraphViewport } from '../types';
import { useKGraphTheme } from '../theme';

interface DotGridProps {
    viewport: KGraphViewport;
    gap?: number;
    size?: number;
    /** Overrides the theme's grid colour. */
    color?: string;
}

/** The dot-grid background; follows the viewport. */
const DotGrid: React.FC<DotGridProps> = ({ viewport, gap = 32, size = 1.5, color }) => {
    const theme = useKGraphTheme();
    // Unique per canvas: two canvases on a page must not share a pattern.
    const patternId = `kgraph-dots-${useId().replace(/:/g, '')}`;
    const scaledGap = gap * viewport.zoom;
    const scaledSize = size * viewport.zoom;

    return (
        <svg className="kgraph-background" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            <defs>
                <pattern
                    id={patternId}
                    x={viewport.x % scaledGap}
                    y={viewport.y % scaledGap}
                    width={scaledGap}
                    height={scaledGap}
                    patternUnits="userSpaceOnUse"
                >
                    <circle cx={scaledSize} cy={scaledSize} r={scaledSize} fill={color ?? theme.grid} />
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
    );
};

export default DotGrid;
