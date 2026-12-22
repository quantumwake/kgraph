import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Handle } from '../index';
import type { NodeComponentProps, HandleType, HandlePosition } from '../types';
import { Database, Cpu, Shuffle, FunctionSquare, Plug, Minus, Plus, type LucideIcon } from 'lucide-react';

// Fixed card footprint, so published/exported layouts line up with the editor.
export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 120;
export const NODE_COLLAPSED = 44;

export type StudioNodeKind = 'state' | 'processor' | 'transform' | 'function' | 'connector';

// Display fields precomputed by the host and placed on node.data.
export interface StudioNodeData {
    kind?: StudioNodeKind;
    typeLabel?: string;
    title?: string;
    subtitle?: string;
    // Injected by StudioGraph for collapse support.
    collapsed?: boolean;
    onToggleCollapse?: () => void;
    [key: string]: unknown;
}

// Dark studio palette (self-contained — no consumer Tailwind tokens needed).
const KIND: Record<StudioNodeKind, { accent: string; glow: string; icon: LucideIcon }> = {
    state: { accent: '#34d399', glow: 'rgba(16,185,129,0.18)', icon: Database }, // emerald
    processor: { accent: '#fbbf24', glow: 'rgba(245,158,11,0.18)', icon: Cpu }, // amber
    transform: { accent: '#a78bfa', glow: 'rgba(139,92,246,0.18)', icon: Shuffle }, // violet
    function: { accent: '#38bdf8', glow: 'rgba(14,165,233,0.18)', icon: FunctionSquare }, // sky
    connector: { accent: '#94a3b8', glow: 'rgba(100,116,139,0.18)', icon: Plug }, // slate
};

export function kindForNodeType(nodeType: string): StudioNodeKind {
    if (nodeType === 'state') return 'state';
    if (nodeType.includes('coalescer') || nodeType.includes('composite')) return 'transform';
    if (nodeType.startsWith('function')) return 'function';
    if (nodeType.startsWith('connector')) return 'connector';
    return 'processor';
}

const PROCESSOR_LABELS: Record<string, string> = {
    processor_openai: 'OpenAI',
    processor_visual_openai: 'Vision',
    processor_anthropic: 'Anthropic',
    processor_google_ai: 'Google AI',
    processor_llama: 'Llama',
    processor_mistral: 'Mistral',
    processor_python: 'Python',
    processor_provider: 'Provider',
    processor_state_coalescer: 'Coalescer',
    processor_state_composite: 'Composite',
    function_datasource_sql: 'SQL Source',
    connector_source: 'Source',
    connector_sink: 'Sink',
    trainer: 'Trainer',
    processor: 'Processor',
};

export function displayType(nodeType: string): string {
    if (PROCESSOR_LABELS[nodeType]) return PROCESSOR_LABELS[nodeType];
    const cleaned = nodeType.replace(/^processor_/, '').replace(/_/g, ' ');
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const HANDLES: { id: string; type: HandleType; position: HandlePosition }[] = [
    { id: 'target-1', type: 'target', position: 'top' },
    { id: 'target-2', type: 'target', position: 'left' },
    { id: 'target-3', type: 'target', position: 'right' },
    { id: 'target-4', type: 'target', position: 'bottom' },
    { id: 'source-1', type: 'source', position: 'top' },
    { id: 'source-2', type: 'source', position: 'left' },
    { id: 'source-3', type: 'source', position: 'right' },
    { id: 'source-4', type: 'source', position: 'bottom' },
];
const hiddenHandle = { opacity: 0, width: 8, height: 8, pointerEvents: 'none' as const };

const truncate: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

function Handles() {
    return (
        <>
            {HANDLES.map((h) => (
                <Handle key={`${h.type}-${h.position}`} id={h.id} type={h.type} position={h.position} style={hiddenHandle} />
            ))}
        </>
    );
}

/** A small icon button that lights up on hover. */
function IconButton({ title, onClick, style, children }: { title: string; onClick: (e: MouseEvent) => void; style?: CSSProperties; children: ReactNode }) {
    const [hover, setHover] = useState(false);
    return (
        <button
            type="button"
            title={title}
            onClick={onClick}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            style={{
                display: 'flex', padding: 2, border: 'none', borderRadius: 4, cursor: 'pointer',
                background: hover ? 'rgba(255,255,255,0.1)' : 'transparent',
                color: hover ? '#e2e8f0' : '#64748b',
                ...style,
            }}
        >
            {children}
        </button>
    );
}

/**
 * StudioNode — read-only kgraph node card in the studio aesthetic
 * (gradient tinted by type, neon accent header, glowing border when selected).
 * Display fields come from node.data (StudioNodeData). Inline styles only.
 */
export function StudioNode({ data, selected }: NodeComponentProps) {
    const [hover, setHover] = useState(false);
    const d = data as StudioNodeData;
    const kind: StudioNodeKind = d.kind && Object.prototype.hasOwnProperty.call(KIND, d.kind) ? d.kind : 'processor';
    const cfg = KIND[kind];
    const Icon = cfg.icon;
    const title = d.title || d.typeLabel || kind;
    const tooltip = `${d.typeLabel ?? ''} · ${title}`;

    const shell: CSSProperties = {
        position: 'relative',
        borderRadius: 8,
        boxSizing: 'border-box',
        backgroundImage: `linear-gradient(135deg, ${cfg.glow} 0%, #1e1e22 55%, #161618 100%)`,
        border: `1.5px solid ${selected ? cfg.accent : '#33333a'}`,
        boxShadow: selected ? `0 0 0 1px ${cfg.accent}, 0 0 18px ${cfg.glow}` : '0 1px 3px rgba(0,0,0,0.4)',
    };

    const toggle = (e: MouseEvent) => {
        e.stopPropagation();
        d.onToggleCollapse?.();
    };

    if (d.collapsed) {
        return (
            <div
                style={{ position: 'relative', width: NODE_COLLAPSED, height: NODE_COLLAPSED }}
                onMouseEnter={() => setHover(true)}
                onMouseLeave={() => setHover(false)}
            >
                <div style={{ ...shell, display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }} title={tooltip}>
                    <Handles />
                    <Icon size={20} color={cfg.accent} />
                    {d.onToggleCollapse && hover && (
                        <IconButton title="Expand" onClick={toggle} style={{ position: 'absolute', right: 2, top: 2 }}>
                            <Plus size={12} />
                        </IconButton>
                    )}
                </div>
                <div
                    title={tooltip}
                    style={{
                        pointerEvents: 'none', position: 'absolute', left: '50%', top: '100%', marginTop: 4, width: 176,
                        transform: 'translateX(-50%)', textAlign: 'center', lineHeight: 1.25,
                        opacity: hover ? 1 : 0.5, transition: 'opacity 200ms',
                    }}
                >
                    <div style={{ overflowWrap: 'break-word', fontSize: 10, fontWeight: 500, color: '#e2e8f0' }}>{title}</div>
                    {d.typeLabel ? (
                        <div style={{ overflowWrap: 'break-word', fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.025em', color: cfg.accent }}>
                            {d.typeLabel}
                        </div>
                    ) : null}
                </div>
            </div>
        );
    }

    return (
        <div style={{ ...shell, overflow: 'hidden', width: NODE_WIDTH, height: NODE_HEIGHT }}>
            <Handles />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <Icon size={16} color={cfg.accent} style={{ flexShrink: 0 }} />
                <span style={{ ...truncate, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.025em', color: cfg.accent }}>
                    {d.typeLabel}
                </span>
                {d.onToggleCollapse ? (
                    <IconButton title="Collapse" onClick={toggle} style={{ marginLeft: 'auto' }}>
                        <Minus size={14} />
                    </IconButton>
                ) : null}
            </div>
            <div style={{ padding: '8px 12px' }}>
                <div style={{ ...truncate, fontSize: 14, lineHeight: '20px', fontWeight: 500, color: '#f1f5f9' }} title={title}>
                    {title}
                </div>
                {d.subtitle ? (
                    <div style={{ ...truncate, marginTop: 2, fontSize: 12, lineHeight: '16px', color: '#94a3b8' }}>{d.subtitle}</div>
                ) : null}
            </div>
        </div>
    );
}
