import type { FlowGraph } from './model';

/**
 * styles — what `classDef`, `class`, `style` and `:::name` say about a
 * node's look. The statements stay verbatim in `extras`; this only reads
 * them so the canvas can paint what Mermaid would.
 */
export interface NodeStyle {
    fill?: string;
    stroke?: string;
    color?: string;
    strokeWidth?: number;
    strokeDasharray?: string;
}

function readProps(css: string): NodeStyle {
    const out: NodeStyle = {};
    for (const part of css.split(',')) {
        const [k, ...v] = part.split(':');
        const value = v.join(':').trim().replace(/;$/, '');
        if (!value) continue;
        switch (k.trim()) {
            case 'fill': out.fill = value; break;
            case 'stroke': out.stroke = value; break;
            case 'color': out.color = value; break;
            case 'stroke-width': out.strokeWidth = parseFloat(value); break;
            case 'stroke-dasharray': out.strokeDasharray = value; break;
        }
    }
    return out;
}

/** The effective style of every node that has one. */
export function nodeStyles(g: FlowGraph): Record<string, NodeStyle> {
    const classes = new Map<string, NodeStyle>();
    const assigned = new Map<string, string[]>();
    const direct = new Map<string, NodeStyle>();

    for (const line of g.extras) {
        let m: RegExpMatchArray | null;
        if ((m = line.match(/^classDef\s+([\w,-]+)\s+(.+)$/))) {
            for (const name of m[1].split(',')) classes.set(name, { ...classes.get(name), ...readProps(m[2]) });
        } else if ((m = line.match(/^class\s+([\w,\s-]+?)\s+([\w-]+)\s*;?$/))) {
            for (const id of m[1].split(',').map((s) => s.trim())) assigned.set(id, [...(assigned.get(id) ?? []), m[2]]);
        } else if ((m = line.match(/^style\s+([\w-]+)\s+(.+)$/))) {
            direct.set(m[1], { ...direct.get(m[1]), ...readProps(m[2]) });
        }
    }

    const out: Record<string, NodeStyle> = {};
    const base = classes.get('default');
    for (const n of g.nodes) {
        const names = [...(n.classes ?? []), ...(assigned.get(n.id) ?? [])];
        const style = Object.assign({}, base, ...names.map((c) => classes.get(c)), direct.get(n.id));
        if (Object.keys(style).length) out[n.id] = style;
    }
    for (const s of g.subgraphs) {
        const style = Object.assign({}, ...(assigned.get(s.id) ?? []).map((c) => classes.get(c)), direct.get(s.id));
        if (Object.keys(style).length) out[s.id] = style;
    }
    return out;
}
