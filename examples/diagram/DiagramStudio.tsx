/**
 * Diagram Studio — a Mermaid flowchart editor: draw on the canvas or type
 * the source, and each updates the other. The preview tab renders the same
 * text with Mermaid itself.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { KGraphCanvas, useKGraph, useKGraphContext } from '@quantumwake/kgraph';
import type { ContextMenuBuilder, ContextMenuItem } from '@quantumwake/kgraph';
import {
    MERMAID_NODE, MERMAID_SUBGRAPH, useMermaidDiagram,
    type EdgeEnd, type FlowDirection, type LineStyle, type MermaidDiagram, type NodeShape,
} from '@quantumwake/kgraph/mermaid';
import { MermaidPreview } from './MermaidPreview';
import { SAMPLES } from './samples';

const C = {
    panel: '#111114', border: '#27272a', text: '#e4e4e7', muted: '#71717a', accent: '#a78bfa', danger: '#fb7185',
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
};

const SHAPES: Array<{ shape: NodeShape; name: string }> = [
    { shape: 'rect', name: 'Process' },
    { shape: 'round', name: 'Rounded' },
    { shape: 'stadium', name: 'Terminal' },
    { shape: 'rhombus', name: 'Decision' },
    { shape: 'circle', name: 'Circle' },
    { shape: 'cylinder', name: 'Database' },
    { shape: 'subroutine', name: 'Subroutine' },
    { shape: 'hexagon', name: 'Prepare' },
    { shape: 'parallelogram', name: 'Input / output' },
    { shape: 'trapezoid', name: 'Manual' },
    { shape: 'asymmetric', name: 'Flag' },
    { shape: 'doublecircle', name: 'Stop' },
];

const LINES: Array<[LineStyle, string]> = [['solid', 'Solid'], ['dotted', 'Dotted'], ['thick', 'Thick'], ['invisible', 'Invisible']];
const HEADS: Array<[EdgeEnd, string]> = [['arrow', 'Arrow'], ['none', 'No arrow'], ['circle', 'Circle'], ['cross', 'Cross']];
const DIRECTIONS: FlowDirection[] = ['TB', 'LR', 'BT', 'RL'];

/** A tiny outline of each shape for the palette. */
function ShapeIcon({ shape }: { shape: NodeShape }) {
    const s = { fill: 'none', stroke: C.accent, strokeWidth: 1.4 };
    const poly = (points: string) => <polygon points={points} {...s} />;
    const body = (() => {
        switch (shape) {
            case 'rect': return <rect x="2" y="3" width="24" height="14" rx="1" {...s} />;
            case 'round': return <rect x="2" y="3" width="24" height="14" rx="4" {...s} />;
            case 'stadium': return <rect x="2" y="3" width="24" height="14" rx="7" {...s} />;
            case 'subroutine': return <g {...s}><rect x="2" y="3" width="24" height="14" /><path d="M5,3 V17 M23,3 V17" /></g>;
            case 'rhombus': return poly('14,1 27,10 14,19 1,10');
            case 'circle': return <circle cx="14" cy="10" r="8" {...s} />;
            case 'doublecircle': return <g {...s}><circle cx="14" cy="10" r="8.5" /><circle cx="14" cy="10" r="5.5" /></g>;
            case 'cylinder': return <g {...s}><path d="M5,5 A9,2.5 0 0 1 23,5 V15 A9,2.5 0 0 1 5,15 Z" /><path d="M5,5 A9,2.5 0 0 0 23,5" /></g>;
            case 'hexagon': return poly('6,3 22,3 27,10 22,17 6,17 1,10');
            case 'parallelogram': return poly('6,3 27,3 22,17 1,17');
            case 'trapezoid': return poly('6,3 22,3 27,17 1,17');
            case 'asymmetric': return poly('2,3 26,3 26,17 2,17 7,10');
            default: return <rect x="2" y="3" width="24" height="14" {...s} />;
        }
    })();
    return <svg width="28" height="20" viewBox="0 0 28 20" style={{ flexShrink: 0 }}>{body}</svg>;
}

// ============================================================================
// Canvas overlays (inside KGraphCanvas, so they can use useKGraph)
// ============================================================================

function Palette({ diagram }: { diagram: MermaidDiagram }) {
    const { screenToCanvasPosition, containerRef } = useKGraphContext();
    const addAtCentre = (shape: NodeShape, name: string) => {
        const r = containerRef.current?.getBoundingClientRect();
        const at = r ? screenToCanvasPosition(r.left + r.width / 2, r.top + r.height / 2) : { x: 0, y: 0 };
        diagram.addNode(shape, { x: at.x - 50, y: at.y - 20 }, name);
    };
    return (
        <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 10, width: 156, padding: 6, background: C.panel + 'ee', border: `1px solid ${C.border}`, borderRadius: 8, backdropFilter: 'blur(6px)' }}>
            <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', color: C.muted, padding: '2px 6px 6px' }}>SHAPES — DRAG OR CLICK</div>
            {SHAPES.map(({ shape, name }) => (
                <div
                    key={shape}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/kgraph-shape', JSON.stringify({ shape, name }))}
                    onClick={() => addAtCentre(shape, name)}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', borderRadius: 5, cursor: 'grab', fontSize: 12, color: C.text }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#1f1f24')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                    <ShapeIcon shape={shape} />
                    {name}
                </div>
            ))}
        </div>
    );
}

/** Fit once the next layout has rendered (the fitView of a later render sees the new positions). */
function useFitAfterLayout(diagram: MermaidDiagram) {
    const { fitView } = useKGraph();
    const [pending, setPending] = useState(false);
    useEffect(() => {
        if (!pending) return;
        const t = requestAnimationFrame(() => {
            fitView({ padding: 0.12 });
            setPending(false);
        });
        return () => cancelAnimationFrame(t);
    }, [pending, diagram.graph, fitView]);
    return () => setPending(true);
}

function Toolbar({ diagram }: { diagram: MermaidDiagram }) {
    const { fitView } = useKGraph();
    const fitSoon = useFitAfterLayout(diagram);
    const button = (active = false): React.CSSProperties => ({
        padding: '4px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer', border: `1px solid ${active ? C.accent : C.border}`,
        background: active ? '#2e1065' : 'transparent', color: active ? '#ddd6fe' : C.text,
    });
    const layout = (d?: FlowDirection) => {
        diagram.relayout(d);
        fitSoon();
    };
    const current = diagram.graph.direction === 'TD' ? 'TB' : diagram.graph.direction;
    return (
        <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 10, display: 'flex', gap: 6, padding: 6, background: C.panel + 'ee', border: `1px solid ${C.border}`, borderRadius: 8 }}>
            {DIRECTIONS.map((d) => <button key={d} title={`Lay out ${d}`} style={button(current === d)} onClick={() => layout(d)}>{d}</button>)}
            <span style={{ width: 1, background: C.border, margin: '0 2px' }} />
            <button style={button()} onClick={() => layout()}>Auto-layout</button>
            <button style={button()} onClick={() => fitView({ padding: 0.12 })}>Fit</button>
        </div>
    );
}

// ============================================================================
// Context menu
// ============================================================================

/** Defaults minus one labelled section (its label, items and the separator before it). */
function withoutSection(items: ContextMenuItem[], label: string): ContextMenuItem[] {
    const start = items.findIndex((i) => i.type === 'label' && i.label === label);
    if (start < 0) return items;
    let end = start + 1;
    while (end < items.length && items[end].type !== 'separator' && items[end].type !== 'label') end++;
    const from = start > 0 && items[start - 1].type === 'separator' ? start - 1 : start;
    return [...items.slice(0, from), ...items.slice(end)];
}

function useMenu(diagram: MermaidDiagram): ContextMenuBuilder {
    return useCallback((target, defaults) => {
        const pick = <T,>(options: Array<[T, string]>, current: T, apply: (v: T) => void): ContextMenuItem[] =>
            options.map(([value, label]) => ({ label, checked: value === current, onSelect: () => apply(value) }));

        if (target.kind === 'pane') {
            return [
                { type: 'label', label: 'Add shape' },
                ...SHAPES.slice(0, 6).map(({ shape, name }): ContextMenuItem => ({
                    label: name, icon: <ShapeIcon shape={shape} />, onSelect: () => diagram.addNode(shape, target.position, name),
                })),
                { type: 'separator' },
                { label: 'Auto-layout', icon: '⇶', onSelect: () => diagram.relayout() },
                // The canvas's generic organize can't see links to subgraphs; the toolbar and item above can.
                ...withoutSection(defaults, 'Organize'),
            ];
        }

        if (target.kind === 'node') {
            const { node } = target;
            const selected = diagram.canvasProps.nodes!.filter((n) => n.selected && n.type === MERMAID_NODE).map((n) => n.id);
            const rename: ContextMenuItem = {
                label: 'Rename…', icon: '✎', onSelect: () => {
                    const label = prompt('Label', node.data.label);
                    if (label === null) return;
                    if (node.type === MERMAID_SUBGRAPH) diagram.updateSubgraph(node.id, { label });
                    else diagram.updateNode(node.id, { label });
                },
            };
            if (node.type === MERMAID_SUBGRAPH) {
                return [
                    rename,
                    { type: 'separator' },
                    { label: 'Ungroup', onSelect: () => diagram.ungroup(node.id) },
                ];
            }
            return [
                rename,
                ...(selected.length > 1 ? [{ label: `Group ${selected.length} into a subgraph`, icon: '⬚', onSelect: () => diagram.groupNodes(selected, 'Group') }] : []),
                { type: 'label', label: 'Shape' },
                ...pick(SHAPES.map(({ shape, name }) => [shape, name] as [NodeShape, string]), node.data.shape as NodeShape, (shape) => diagram.updateNode(node.id, { shape })),
                { type: 'separator' },
                ...defaults,
            ];
        }

        const { edge } = target;
        const d = edge.data as { label?: string; line: LineStyle; head: EdgeEnd; tail: EdgeEnd };
        return [
            {
                label: d.label ? 'Edit label…' : 'Add label…', icon: '✎', onSelect: () => {
                    const label = prompt('Label', d.label ?? '');
                    if (label !== null) diagram.updateEdge(edge.id, { label: label || undefined });
                },
            },
            { type: 'label', label: 'Line' },
            ...pick(LINES, d.line, (line) => diagram.updateEdge(edge.id, { line })),
            { type: 'label', label: 'Arrowhead' },
            ...pick(HEADS, d.head, (head) => diagram.updateEdge(edge.id, { head })),
            { label: 'Both ends', checked: d.tail !== 'none', onSelect: () => diagram.updateEdge(edge.id, { tail: d.tail === 'none' ? d.head : 'none' }) },
            { type: 'separator' },
            ...defaults,
        ];
    }, [diagram]);
}

// ============================================================================
// Source panel
// ============================================================================

function SourcePanel({ diagram, onSample }: { diagram: MermaidDiagram; onSample: (text: string) => void }) {
    const [tab, setTab] = useState<'source' | 'preview'>('source');
    const [copied, setCopied] = useState(false);
    const tabStyle = (on: boolean): React.CSSProperties => ({
        padding: '8px 12px', fontSize: 12, cursor: 'pointer', background: 'none', border: 'none',
        color: on ? C.text : C.muted, borderBottom: `2px solid ${on ? C.accent : 'transparent'}`,
    });
    const small: React.CSSProperties = { padding: '3px 8px', fontSize: 11, borderRadius: 4, border: `1px solid ${C.border}`, background: 'transparent', color: C.text, cursor: 'pointer' };

    const download = () => {
        const url = URL.createObjectURL(new Blob([diagram.text], { type: 'text/plain' }));
        Object.assign(document.createElement('a'), { href: url, download: 'diagram.mmd' }).click();
        URL.revokeObjectURL(url);
    };

    return (
        <aside style={{ width: 420, minWidth: 320, display: 'flex', flexDirection: 'column', borderLeft: `1px solid ${C.border}`, background: C.panel }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', borderBottom: `1px solid ${C.border}` }}>
                <button style={tabStyle(tab === 'source')} onClick={() => setTab('source')}>Mermaid source</button>
                <button style={tabStyle(tab === 'preview')} onClick={() => setTab('preview')}>Mermaid preview</button>
                <span style={{ flex: 1 }} />
                <select
                    aria-label="Load a sample"
                    defaultValue=""
                    onChange={(e) => { if (e.target.value) onSample(SAMPLES[e.target.value]); e.target.value = ''; }}
                    style={{ ...small, background: '#18181b' }}
                >
                    <option value="" disabled>Samples…</option>
                    {Object.keys(SAMPLES).map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
                <button style={small} onClick={() => { void navigator.clipboard.writeText(diagram.text); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
                    {copied ? 'Copied' : 'Copy'}
                </button>
                <button style={small} onClick={download}>.mmd</button>
            </div>

            {tab === 'source' ? (
                <textarea
                    aria-label="Mermaid source"
                    value={diagram.text}
                    onChange={(e) => diagram.setText(e.target.value)}
                    spellCheck={false}
                    style={{
                        flex: 1, resize: 'none', padding: 14, border: 'none', outline: 'none', background: '#0b0b0d', color: '#d4d4d8',
                        fontFamily: C.mono, fontSize: 12.5, lineHeight: 1.6, tabSize: 4, whiteSpace: 'pre', overflow: 'auto',
                    }}
                />
            ) : (
                <div style={{ flex: 1, minHeight: 0 }}><MermaidPreview text={diagram.text} /></div>
            )}

            <div style={{ padding: '8px 12px', fontSize: 11.5, fontFamily: C.mono, borderTop: `1px solid ${C.border}`, color: diagram.error ? C.danger : C.muted }}>
                {diagram.error
                    ? diagram.error.message
                    : `✓ ${diagram.graph.nodes.length} nodes · ${diagram.graph.edges.length} links · ${diagram.graph.subgraphs.length} subgraphs`}
            </div>
        </aside>
    );
}

// ============================================================================
// Studio
// ============================================================================

export default function DiagramStudio() {
    const diagram = useMermaidDiagram(SAMPLES['Release pipeline']);
    const menu = useMenu(diagram);
    // A new sample remounts the canvas, which frames it once measured.
    const [generation, setGeneration] = useState(0);
    const loadSample = (text: string) => {
        diagram.setText(text);
        setGeneration((n) => n + 1);
    };

    const onDrop = useCallback((e: React.DragEvent, position: { x: number; y: number }) => {
        const raw = e.dataTransfer.getData('application/kgraph-shape');
        if (!raw) return;
        const { shape, name } = JSON.parse(raw) as { shape: NodeShape; name: string };
        diagram.addNode(shape, { x: position.x - 50, y: position.y - 20 }, name);
    }, [diagram]);

    return (
        <div style={{ display: 'flex', width: '100%', height: '100%' }}>
            <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
                <KGraphCanvas key={generation} {...diagram.canvasProps} contextMenu={menu} onDrop={onDrop} fitView={{ padding: 0.06, maxZoom: 1.4 }} showMiniMap={false} backgroundGap={24}>
                    <Palette diagram={diagram} />
                    <Toolbar diagram={diagram} />
                    <div style={{ position: 'absolute', bottom: 10, left: 12, zIndex: 10, fontSize: 11, color: C.muted, pointerEvents: 'none' }}>
                        double-click a shape to rename · drag from a shape's edge to connect · right-click for shapes, lines and arrows · select several and right-click to group
                    </div>
                </KGraphCanvas>
            </div>
            <SourcePanel diagram={diagram} onSample={loadSample} />
        </div>
    );
}
