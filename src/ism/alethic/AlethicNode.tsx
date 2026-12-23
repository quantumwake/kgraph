import { createContext, useContext, useId, useRef, useState } from 'react';
import { Database, Sparkles, GitMerge, Braces, Cpu, FileInput, Sheet, Pencil, type LucideIcon } from 'lucide-react';
import { Handle, useKGraphTheme, defaultTheme } from '../../index';
import type { KGraphTheme, NodeComponentProps } from '../../types';
import type { PaletteItem } from '../../index';
import {
    ALETHIC_KINDS, ALETHIC_PORT_IN, ALETHIC_PORT_OUT, ALETHIC_PROCESSOR_KINDS, ALETHIC_PROCESSOR_TYPE, ALETHIC_STATE_TYPE,
    alethicNodeKind, checkAlethicName,
    type AlethicNameProblem, type AlethicNodeKind, type AlethicNodeStatus, type AlethicProcessor, type AlethicState,
} from './model';

/** The fixed width of a card, so a saved layout lines up the same everywhere. */
export const ALETHIC_NODE_WIDTH = 220;

export const ALETHIC_KIND_ICONS: Readonly<Record<AlethicNodeKind, LucideIcon>> = {
    state: Database,
    llm: Sparkles,
    join: GitMerge,
    expression: Braces,
    wasm: Cpu,
    file_source: FileInput,
    table_sink: Sheet,
};

/** The words of each status: shown beside the dot, so the colour is never the only sign. */
export const ALETHIC_STATUS_WORDS: Readonly<Record<AlethicNodeStatus, string>> = {
    idle: 'idle',
    queued: 'queued',
    running: 'running',
    succeeded: 'succeeded',
    failed: 'failed',
    stopped: 'stopped',
    disabled: 'disabled',
    invalid: 'invalid',
};

function statusColour(status: AlethicNodeStatus, theme: KGraphTheme): string {
    switch (status) {
        case 'queued': return theme.accentMuted;
        case 'running': return theme.accent;
        case 'succeeded': return theme.success ?? defaultTheme.success!;
        case 'failed': return theme.danger;
        case 'stopped':
        case 'invalid': return theme.warning ?? defaultTheme.warning!;
        default: return theme.textMuted;
    }
}

const NAME_MESSAGES: Record<AlethicNameProblem, string> = {
    field_missing: 'A name is required.',
    text_too_long: 'A name has at most 200 characters.',
    name_invalid: 'A name has no control characters and at least one visible character.',
};

export interface AlethicNodeContextValue {
    /** A name was changed and checked; store it (e.g. `history.updateNodeData`). Without it, names are read only. */
    onRename?: (nodeId: string, name: string) => void;
    /** A further check of a new name, e.g. that no other node has it. Return a message to refuse it. */
    checkName?: (nodeId: string, name: string) => string | null | undefined;
    /** No editing at all (a read-only version). */
    readOnly?: boolean;
}

export const AlethicNodeContext = createContext<AlethicNodeContextValue>({});

/** Put it around the canvas to make the node names editable. */
export const AlethicNodeProvider = AlethicNodeContext.Provider;

/** The status a node shows: its runtime status, else "disabled" for a disabled processor, else "idle". */
export function alethicNodeStatus(data: Record<string, any>): AlethicNodeStatus {
    if (typeof data.status === 'string' && Object.prototype.hasOwnProperty.call(ALETHIC_STATUS_WORDS, data.status)) return data.status as AlethicNodeStatus;
    if (data.processor && (data.processor as AlethicProcessor).enabled === false) return 'disabled';
    return 'idle';
}

function NameEditor({ initial, label, onDone, check }: {
    initial: string;
    label: string;
    /** `byKey`: Enter or Escape ended it (focus goes back); otherwise the field lost focus. */
    onDone: (name: string | null, byKey: boolean) => void;
    check: (name: string) => string | null;
}) {
    const [value, setValue] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    const errorId = useId();
    const done = useRef(false);

    const finish = (commit: boolean, byKey: boolean) => {
        if (done.current) return;
        if (!commit) {
            done.current = true;
            onDone(null, byKey);
            return;
        }
        const name = value.trim();
        if (name === initial) {
            done.current = true;
            onDone(null, byKey);
            return;
        }
        const problem = check(name);
        if (problem) {
            setError(problem);
            return;
        }
        done.current = true;
        onDone(name, byKey);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <input
                // The user asked to edit: focus goes to the field.
                autoFocus
                aria-label={label}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={value}
                maxLength={400}
                onChange={(e) => {
                    setValue(e.target.value);
                    setError(null);
                }}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        finish(true, true);
                    } else if (e.key === 'Escape') {
                        e.preventDefault();
                        finish(false, true);
                    }
                }}
                // Leaving the field keeps a good name and drops a bad one.
                onBlur={() => {
                    const name = value.trim();
                    finish(name !== initial && !check(name), false);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                style={{
                    font: 'inherit', fontSize: 13, width: '100%', boxSizing: 'border-box', padding: '2px 4px',
                    borderRadius: 4, border: '1px solid currentColor', background: 'transparent', color: 'inherit',
                }}
            />
            {error && (
                <span id={errorId} role="alert" style={{ fontSize: 11, whiteSpace: 'normal' }}>{error}</span>
            )}
        </div>
    );
}

/**
 * The card of a node whose kind this library does not know (a newer engine,
 * or broken data): its kind name and "Unknown kind", with both ports so its
 * routes still draw. It is read only.
 */
function UnknownKindNode({ id, data, type, selected }: NodeComponentProps) {
    const theme = useKGraphTheme();
    const object = (data?.processor ?? data?.state ?? {}) as { name?: unknown; kind?: unknown };
    const kindName = typeof object.kind === 'string' && object.kind ? object.kind : type;
    const name = typeof object.name === 'string' && object.name ? object.name : id;
    const warning = theme.warning ?? defaultTheme.warning!;
    return (
        <div
            role="group"
            aria-label={`${kindName} ${name}, unknown kind`}
            className="kgraph-alethic-node"
            data-kind="unknown"
            style={{
                position: 'relative', boxSizing: 'border-box', width: ALETHIC_NODE_WIDTH, borderRadius: 8, padding: '8px 12px',
                background: theme.nodeBackground, color: theme.nodeText, fontFamily: theme.fontFamily,
                border: `1.5px dashed ${selected ? theme.accentStrong : warning}`,
            }}
        >
            <Handle id={ALETHIC_PORT_IN} type="target" position="left" />
            <Handle id={ALETHIC_PORT_OUT} type="source" position="right" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                <span style={{ fontWeight: 600, letterSpacing: '0.03em', color: theme.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{kindName}</span>
                <span className="kgraph-alethic-status" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, color: theme.textMuted }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: warning, flexShrink: 0 }} />
                    <span>Unknown kind</span>
                </span>
            </div>
            <div title={name} style={{ marginTop: 4, fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
        </div>
    );
}

/**
 * AlethicNode — an editable card for a state or a processor of the Alethic
 * v5 graph (`node.data.state` / `node.data.processor`, see `alethicToKGraph`).
 * Colours come from the canvas theme. It has the ports its kind allows (`in`
 * on the left, `out` on the right), the kind, the name, and a status dot with
 * its word. With `AlethicNodeProvider` `onRename`, the name is editable: the
 * pencil button, a double-click on the name, then Enter to keep, Escape to drop.
 */
export function AlethicNode({ id, data, selected, type }: NodeComponentProps) {
    const theme = useKGraphTheme();
    const ctx = useContext(AlethicNodeContext);
    const [editing, setEditing] = useState(false);
    const editButton = useRef<HTMLButtonElement>(null);
    const kind = alethicNodeKind({ type, data });
    if (!kind) return <UnknownKindNode id={id} data={data} type={type} selected={selected} />;

    const info = ALETHIC_KINDS[kind];
    const Icon = ALETHIC_KIND_ICONS[kind];
    const object = (kind === 'state' ? data.state : data.processor) as AlethicState | AlethicProcessor;
    const name = object.name;
    const status = alethicNodeStatus(data);
    const word = typeof data.statusLabel === 'string' && data.statusLabel ? data.statusLabel : ALETHIC_STATUS_WORDS[status];
    const colour = statusColour(status, theme);
    const editable = !!ctx.onRename && !ctx.readOnly;

    const check = (next: string): string | null => {
        const problem = checkAlethicName(next);
        if (problem) return NAME_MESSAGES[problem];
        return ctx.checkName?.(id, next) ?? null;
    };

    const done = (next: string | null, byKey: boolean) => {
        setEditing(false);
        if (next !== null) ctx.onRename?.(id, next);
        // After Enter or Escape, back to the button the edit came from. After a
        // blur the user has put the focus somewhere else: leave it there.
        if (byKey) queueMicrotask(() => editButton.current?.focus());
    };

    return (
        <div
            role="group"
            aria-label={`${info.label} ${name}, ${word}`}
            className="kgraph-alethic-node"
            data-kind={kind}
            data-status={status}
            style={{
                position: 'relative', boxSizing: 'border-box', width: ALETHIC_NODE_WIDTH,
                borderRadius: 8, padding: '8px 12px',
                background: theme.nodeBackground, color: theme.nodeText, fontFamily: theme.fontFamily,
                border: `1.5px solid ${selected ? theme.accentStrong : theme.surfaceBorder}`,
                boxShadow: selected ? `0 0 0 1px ${theme.accentStrong}` : 'none',
                opacity: status === 'disabled' ? 0.7 : 1,
            }}
        >
            {info.input && <Handle id={ALETHIC_PORT_IN} type="target" position="left" />}
            {info.output && <Handle id={ALETHIC_PORT_OUT} type="source" position="right" />}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                <Icon size={14} color={theme.accent} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em', color: theme.textMuted }}>{info.label}</span>
                <span className="kgraph-alethic-status" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, color: theme.textMuted }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: colour, flexShrink: 0 }} />
                    <span>{word}</span>
                </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, minHeight: 22 }}>
                {editing ? (
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <NameEditor initial={name} label={`Name of ${info.label.toLowerCase()} ${name}`} onDone={done} check={check} />
                    </div>
                ) : (
                    <>
                        <span
                            className="kgraph-alethic-name"
                            title={name}
                            onDoubleClick={editable ? (e) => {
                                e.stopPropagation();
                                setEditing(true);
                            } : undefined}
                            style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                            {name}
                        </span>
                        {editable && (
                            <button
                                ref={editButton}
                                type="button"
                                aria-label={`Rename ${name}`}
                                title="Rename"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setEditing(true);
                                }}
                                style={{
                                    display: 'flex', padding: 2, border: 'none', borderRadius: 4, cursor: 'pointer',
                                    background: 'transparent', color: theme.textMuted, outlineColor: theme.accentStrong,
                                }}
                            >
                                <Pencil size={12} aria-hidden="true" />
                            </button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

/** `nodeTypes` for `KGraphCanvas`: both Alethic node types drawn by `AlethicNode`. */
export const alethicNodeTypes = { [ALETHIC_STATE_TYPE]: AlethicNode, [ALETHIC_PROCESSOR_TYPE]: AlethicNode } as const;

/** The `data` of a palette item for an Alethic kind. */
export interface AlethicPaletteData extends Record<string, unknown> {
    kind: AlethicNodeKind;
}

/**
 * Palette items for a state and the six processor kinds. The drag payload's
 * `type` is the node type and `data.kind` the kind — make the node with
 * `createAlethicNode(payload.data.kind, …)`.
 */
export function alethicPaletteItems(options: { iconSize?: number } = {}): PaletteItem<AlethicPaletteData>[] {
    const size = options.iconSize ?? 14;
    const item = (kind: AlethicNodeKind, group: string): PaletteItem<AlethicPaletteData> => {
        const Icon = ALETHIC_KIND_ICONS[kind];
        return {
            id: `alethic-${kind}`,
            type: kind === 'state' ? ALETHIC_STATE_TYPE : ALETHIC_PROCESSOR_TYPE,
            label: ALETHIC_KINDS[kind].label,
            description: ALETHIC_KINDS[kind].description,
            icon: <Icon size={size} />,
            group,
            data: { kind },
        };
    };
    return [item('state', 'Data'), ...ALETHIC_PROCESSOR_KINDS.map((k) => item(k, 'Processors'))];
}
