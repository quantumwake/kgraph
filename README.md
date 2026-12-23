<div align="center">

<img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/logo.svg" width="88" alt="kgraph logo" />

# kgraph

**A zero-dependency graph canvas for React.** Node editors, pipelines, flowcharts and diagrams with a ReactFlow-style API. No Zustand, no d3, no CSS imports.

[![npm](https://img.shields.io/npm/v/@quantumwake/kgraph?style=flat&color=7c3aed)](https://www.npmjs.com/package/@quantumwake/kgraph)
[![downloads](https://img.shields.io/npm/dm/@quantumwake/kgraph?style=flat)](https://www.npmjs.com/package/@quantumwake/kgraph)
[![CI](https://github.com/quantumwake/kgraph/actions/workflows/ci.yml/badge.svg)](https://github.com/quantumwake/kgraph/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/quantumwake/kgraph/badges/coverage.json&style=flat)](https://github.com/quantumwake/kgraph/actions/workflows/ci.yml)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@quantumwake/kgraph?style=flat&label=min%2Bgzip)](https://bundlephobia.com/package/@quantumwake/kgraph)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat)](./package.json)
[![types](https://img.shields.io/badge/types-TypeScript-3178c6?style=flat&logo=typescript&logoColor=white)](./src/types.ts)
[![react](https://img.shields.io/badge/react-%E2%89%A518-61dafb?style=flat&logo=react&logoColor=white)](https://react.dev)
[![license](https://img.shields.io/npm/l/@quantumwake/kgraph?style=flat)](./LICENSE)
[![GitHub](https://img.shields.io/github/stars/quantumwake/kgraph?style=flat&logo=github&label=GitHub)](https://github.com/quantumwake/kgraph)

[**Live examples**](https://quantumwake.github.io/kgraph/) · [Quick start](#quick-start) · [API](#props) · [Examples](#examples) · [For AI agents](#for-ai-coding-agents) · [Changelog](./CHANGELOG.md)

<img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/screenshots/diagram-studio.png" alt="Diagram Studio: a Mermaid flowchart edited on the kgraph canvas, with the source updating beside it" width="100%" />

<sub>The <b>Diagram Studio</b> example: a Mermaid flowchart edited as a drawing, with the text kept in sync.</sub>

</div>

Edges attach to a fixed handle, the best-facing handle, or anywhere on a node's outline; they draw as curves, straight lines, or orthogonal steps, through as many pivots as you give them. A layered auto-layout, nested groups, animated re-layout and a built-in context menu come in the box.

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/screenshots/custom-nodes.png" alt="Custom node types with typed handles" /><br/><sub><b>Custom nodes</b>: your components, with handles where you put them</sub></td>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/screenshots/anchors-paths.png" alt="Anchors and paths demo" /><br/><sub><b>Anchors &amp; paths</b>: fixed, auto or floating ends; bezier, straight, step</sub></td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/screenshots/custom-edges.png" alt="Labelled, animated and dashed custom edges" /><br/><sub><b>Custom edges</b>: labelled, animated, styled</sub></td>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph/main/docs/screenshots/ext-terraform.png" alt="Terraform module graph rendered with kgraph-extended" /><br/><sub><b><a href="https://github.com/quantumwake/kgraph-extended">kgraph-extended</a></b>: Terraform module graphs, tracing, animation</sub></td>
</tr>
</table>

## Why KGraph?

| | ReactFlow | KGraph |
|---|---|---|
| Runtime deps | Zustand + d3-selection + d3-zoom + d3-drag | **None** |
| CSS import | Required | **Not needed** |
| Bundle size (min / gzip) | ~150KB+ | **~55KB / ~20KB** |
| Auto-layout | Via dagre / elk plugin | **Built in** (layered, nested, animated) |
| Mental model | Zustand store + d3 transforms | **React context + useState** |

## Install

```bash
npm install @quantumwake/kgraph
```

Requires React 18+. No CSS to import, no provider to add.

## Quick start

```tsx
import { useState } from 'react';
import { KGraphCanvas, applyNodeChanges, applyEdgeChanges } from '@quantumwake/kgraph';
import type { KGraphNode, KGraphEdge } from '@quantumwake/kgraph';

function MyGraph() {
  const [nodes, setNodes] = useState<KGraphNode[]>([
    { id: '1', type: 'default', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: '2', type: 'default', position: { x: 200, y: 120 }, data: { label: 'World' } },
  ]);
  const [edges, setEdges] = useState<KGraphEdge[]>([{ id: 'e1', source: '1', target: '2' }]);

  return (
    <div style={{ width: '100%', height: 600 }}>
      <KGraphCanvas
        nodes={nodes}
        edges={edges}
        onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
        onEdgesChange={(c) => setEdges((es) => applyEdgeChanges(c, es))}
        onConnect={(conn) => setEdges((es) => [...es, { id: `e-${Date.now()}`, ...conn }])}
        defaultEdgeOptions={{ anchor: 'floating' }}
        contextMenu
        fitView
      />
    </div>
  );
}
```

That gives you pan, zoom, drag (of the whole selection), snap-to-grid, selection, keyboard shortcuts, a minimap, directed arrows, a dot grid, editable edge pivots, and a right-click menu.

> Use the functional form `setNodes((ns) => applyNodeChanges(c, ns))`. Drags emit many changes per second; closing over `nodes` drops some of them.

## Features

- **Zero dependencies** — peer dep on React, nothing else
- **Three anchor modes** — fixed handles, best-facing handle (`auto`), or anywhere on the outline (`floating`)
- **Four path types** — `bezier`, `straight`, `step`, `smoothstep` — through optional waypoints
- **Editable pivots** — drag them, double-click an edge to add one, double-click a pivot to remove it
- **Auto-layout** — layered DAG layout (`organize()` / `layoutGraph`) that also routes long edges between nodes
- **Context menu** — built-in, themed, keyboard-navigable; extend or replace it per target
- **Mermaid flowcharts** — opt-in `@quantumwake/kgraph/mermaid`: edit a flowchart as text or on the canvas, each updating the other
- **ReactFlow-compatible API** — `applyNodeChanges`, `applyEdgeChanges`, `getBezierPath`, `getSmoothStepPath`, …
- **Custom nodes & edges**, **theming**, **minimap**, **dot grid**, **drag & drop**, **multi-select**, **snap-to-grid**
- **Nested nodes & animated layout** — `parentId` groups, pluggable `LayoutFunction`s, eased `organize({ animate })`
- **Undo & redo** — `useGraphHistory` / `createGraphHistory` record the change stream: a drag is one entry, a delete with its edges is one entry
- **Keyboard** — focusable nodes (one Tab stop, arrows in reading order), select with Enter / Space, move with Shift + arrows, connect with C, a live region that says what happens and why a connection is refused; axe-checked examples
- **Node palette** — `NodePalette` and a typed, checked drag payload (`NODE_DRAG_TYPE`, `useNodeDrop`); keyboard users add a node with Enter
- **Alethic nodes** — opt-in `@quantumwake/kgraph/ism`: editable cards for the Alethic v5 kinds and a lossless mapping to and from the engine API's graph
- **Fully typed** — TypeScript declarations for ESM and CJS

## Anchors: where edges attach

Every edge end has an **anchor mode**. Set it per edge, per end, or for the whole canvas:

```tsx
<KGraphCanvas defaultEdgeOptions={{ anchor: 'auto' }} … />          // every edge
{ id: 'e1', source: 'a', target: 'b', anchor: 'floating' }           // one edge
{ id: 'e2', source: 'a', target: 'b', anchor: { source: 'fixed', target: 'auto' }, sourceHandle: 'source-4' }
```

| Mode | Attaches to | Use when |
|---|---|---|
| `fixed` (default) | the handle named by `sourceHandle` / `targetHandle` | the handle carries meaning (an output port) |
| `auto` | the node's handle (of the right type) that best faces the other end | nodes have handles on several sides and you don't want to pick one |
| `floating` | the point on the node's outline on the line toward the other end — any side, any position | nodes without handles, or the cleanest possible look |

`auto` scores every handle by distance and how squarely it faces the other end. When both ends are `auto`, the pair is chosen together. With waypoints, each end aims at its nearest pivot. A node with no handles of the right type falls back to `floating`.

Drop a connection on a node's **body** (not just a handle) and it connects to that node's nearest target handle, or to none, which `auto` / `floating` resolve. Use `isValidConnection` to veto connections.

## Edge paths & waypoints

```tsx
{ id: 'e1', source: 'a', target: 'b', path: 'smoothstep' }
{ id: 'e2', source: 'a', target: 'c', path: 'straight', waypoints: [{ x: 300, y: 40 }, { x: 300, y: 220 }] }
```

| `path` | Without waypoints | With waypoints |
|---|---|---|
| `bezier` (default) | ReactFlow-identical curve | a smooth spline through every pivot |
| `straight` | one line | straight segments, sharp pivots |
| `step` | orthogonal, square corners | orthogonal legs through every pivot |
| `smoothstep` | orthogonal, rounded corners | rounded orthogonal legs through every pivot |

Waypoints are plain canvas coordinates on the edge, so they persist with your data. Interactively, with `onEdgesChange` wired:

- **select an edge** to show its pivots, then **drag** them
- **double-click an edge** to add a pivot where you clicked (inserted on the nearest leg)
- **double-click a pivot** to remove it
- **right-click an edge** (with `contextMenu`) to switch path type or anchor mode, add a pivot, or clear them

These arrive as `{ type: 'update', id, patch }` edge changes, which `applyEdgeChanges` merges. Turn editing off with `waypointsEditable={false}`.

## Auto-layout

```tsx
function Toolbar() {
  const { organize } = useKGraph();
  return <button onClick={() => organize({ direction: 'LR' })}>Organize</button>;
}
<KGraphCanvas …><Toolbar /></KGraphCanvas>
```

`organize()` runs a layered layout over the visible nodes, using their measured sizes. It emits the new positions through `onNodesChange`, replaces stale pivots through `onEdgesChange`, and frames the result. The layout:

- reverses cycles
- assigns longest-path layers
- reduces crossings with barycenter sweeps
- balances coordinates
- gives edges that span several layers **waypoints through the gaps**, so they route between nodes instead of through them

Options (also settable canvas-wide with `layoutOptions`): `direction` (`TB` · `LR` · `BT` · `RL`), `nodeGap`, `layerGap`, `componentGap`, `origin`, `iterations`, `routeEdges`, `fitView`.

The algorithm is also available as a pure function. It needs no canvas, so it runs on a server or in a worker:

```ts
import { layoutGraph } from '@quantumwake/kgraph';
const { positions, waypoints, width, height } = layoutGraph(
  nodes.map((n) => ({ id: n.id, width: 180, height: 60 })),
  edges,
  { direction: 'TB' },
);
```

Pair it with `defaultEdgeOptions={{ anchor: 'auto' }}` and edges pick the sides that face along the flow.

### Animated, nested and pluggable

```tsx
organize({ animate: true });                       // glide nodes, pivots and the viewport (400ms; or pass ms)
organize({ layout: myLayout, animate: 600 });      // any LayoutFunction(nodes, edges, options) → positions
moveNodes({ a: { x: 0, y: 0 } }, { duration: 300 }); // move nodes yourself, eased, through onNodesChange
fitView({ nodes: ['a'], duration: 500 });          // glide the viewport
```

- **Nested nodes.** Give a node a `parentId` and it is dragged with its parent, painted above it, and laid out inside it: `organize()` switches to `layoutCompound`. That lays out each parent's children as a block, sizes the parent to fit (a `dimensions` change, which node components receive as `width` / `height` props), and lifts edges so a link into a group pulls the whole group. Positions stay absolute. Members of a hidden (collapsed) group travel with it.
- **Pluggable layouts.** `layout` takes any `LayoutFunction`, and nested graphs still nest. [`@quantumwake/kgraph-extended`](https://github.com/quantumwake/kgraph-extended) ships force, radial, tree, circle, concentric and grid layouts.

## Context menu

```tsx
<KGraphCanvas contextMenu … />                     // built-in items

<KGraphCanvas
  contextMenu={(target, defaults) => {
    if (target.kind === 'pane') {
      return [{ label: 'Add node here', onSelect: () => addNode(target.position) }, { type: 'separator' }, ...defaults];
    }
    if (target.kind === 'node') return [{ label: 'Rename…', onSelect: () => rename(target.node) }, ...defaults];
    return defaults;                                // edges: path / anchors / pivots / delete
  }}
/>
```

The built-in items:

- **pane** — fit view, zoom, organize (top→bottom / left→right), select all
- **node** — focus, delete
- **edge** — path type, anchor mode, add pivot here, clear pivots, delete

Items are `{ label, onSelect, icon?, shortcut?, checked?, disabled?, danger? }`, `{ type: 'separator' }` or `{ type: 'label', label }`. Return `null` from the builder to leave a target to the browser.

Host handlers run first. `onNodeContextMenu` / `onEdgeContextMenu` / `onPaneContextMenu` fire on every right-click; call `event.preventDefault()` in one to show your own menu instead. The `ContextMenu` component is exported if you want the same look elsewhere.

## Mermaid flowcharts

The opt-in `@quantumwake/kgraph/mermaid` addon turns the canvas into a Mermaid flowchart editor. Type the source or edit the drawing; each updates the other.

```tsx
import { KGraphCanvas } from '@quantumwake/kgraph';
import { useMermaidDiagram } from '@quantumwake/kgraph/mermaid';

function Editor({ source }: { source: string }) {
  const diagram = useMermaidDiagram(source);
  return (
    <>
      <textarea value={diagram.text} onChange={(e) => diagram.setText(e.target.value)} />
      {diagram.error && <p>{diagram.error.message}</p>}   {/* "… (line 3, column 7)" */}
      <KGraphCanvas {...diagram.canvasProps} contextMenu fitView />
    </>
  );
}
```

**What it understands** — the whole flowchart grammar:

- `flowchart`/`graph`, with the directions `TB`, `TD`, `BT`, `LR` and `RL`
- every shape: `[ ]` `( )` `([ ])` `[[ ]]` `[( )]` `(( ))` `((( )))` `{ }` `{{ }}` `[/ /]` `[\ \]` `[/ \]` `[\ /]` `> ]`, and the v11 form `A@{ shape: … }`
- quoted and markdown labels, and `:::class`
- chains (`A --> B --> C`) and `&` groups
- solid, dotted, thick and invisible links, with arrow, circle or cross ends on either side, and extra length (`--->`)
- link labels in both forms: `-- text -->` and `-->|text|`
- edge ids (`e1@-->`) and `;` separators
- nested subgraphs with titles and their own `direction`

`classDef`, `class`, `style` and `:::name` are **rendered** (fill, stroke, colour, width and dash). Like `click`, `linkStyle`, `accTitle`/`accDescr`, comments, front-matter and `%%{init}%%`, they are also **kept verbatim**.

**How the round trip works:**

- **Text → canvas.** The source is re-parsed as you type. Nodes keep their positions by id, and new nodes are placed next to a neighbour. A parse error reports its line and column, and the diagram keeps its last good state.
- **Canvas → text.** Dragging, connecting, renaming (double-click a node), changing shapes and line styles, grouping and deleting all re-print the source in one canonical form. Statements the addon doesn't model survive; your own formatting and the position of comments do not.
- **Layout survives in the text.** Positions, edge path types, anchors and pivots are stored in a trailing `%% @kgraph {…}` comment. Mermaid ignores it, so the file stays valid Mermaid and reopens exactly as you left it.
- **Layout without the comment.** A plain `.mmd` file with no comment is laid out Mermaid-style: each subgraph becomes a block in its own direction, long links route through the gaps, and curves detour around nodes they would cross.

The pieces are exported on their own too. `parseFlowchart` / `tryParseFlowchart` and `serializeFlowchart` convert between text and the `FlowGraph` model. `MermaidNode`, `MermaidSubgraph` and `MermaidEdge` render it, and `nodeStyles`, `ensurePositions` and `subgraphFrames` are the helpers. Other diagram types (sequence, class, state) are not supported yet.

## Undo & redo

`useGraphHistory` holds the graph and records each change the canvas sends. One action is one entry:

- changes in the same task group (a node delete and the removal of its edges);
- a drag is one entry, from the first frame with `dragging: true` to the last with `dragging: false` (nodes, edge pivots, and animated `moveNodes` / `organize`);
- selection and measurement are applied but never recorded, and undo keeps the current selection and sizes.

```tsx
import { KGraphCanvas, useGraphHistory } from '@quantumwake/kgraph';

const h = useGraphHistory({ nodes: initialNodes, edges: initialEdges }, { limit: 100 });

<div onKeyDown={h.onKeyDown}>                {/* Mod+Z, Mod+Shift+Z, Mod+Y — only if you attach it */}
  <button disabled={!h.canUndo} onClick={h.undo}>Undo {h.nextUndo?.label ?? h.nextUndo?.kind}</button>
  <KGraphCanvas nodes={h.nodes} edges={h.edges} onNodesChange={h.onNodesChange} onEdgesChange={h.onEdgesChange}
    onConnect={(c) => h.onEdgesChange([{ type: 'add', item: { id: makeId(), ...c } }])} />
</div>
```

- `h.history.updateNodeData(id, patchOrFn, { label })` / `updateEdgeData` — a data edit as one entry.
- `h.history.batch(fn, label)` — everything `fn` changes as one entry.
- `h.history.setUnrecorded(fn)` — a change that is not the user's (a status from a server); it is not undone.
- `transientDataKeys: ['status']` — `data` keys that undo and redo never put back.
- `h.history.reset(nodes, edges)` — load another graph and forget the history.
- `h.history.endDrag()` — end a drag whose sender never sent `dragging: false` (the canvas always does, also when a move is stopped or the canvas unmounts). `canUndo` / `canRedo` are false while a drag is open.

The store is plain TypeScript (`createGraphHistory`, no React): a host can own it outside React and pass it to `useGraphHistory(store)`. Shortcuts are never global — `historyShortcut(event)` maps a key event to `'undo' | 'redo' | null`, and leaves text fields their own undo. Undo and redo return `false` when there is nothing to do or while a drag is in progress. An `add` whose id is already there, and changes to unknown ids, are ignored.

## Node palette

```tsx
import { KGraphCanvas, NodePalette, useNodeDrop } from '@quantumwake/kgraph';

const items = [
  { type: 'task', label: 'Transform', group: 'Steps', data: { category: 'transform' } },
  { type: 'task', label: 'Filter', group: 'Steps', data: { category: 'filter' }, disabled: true },
];
const drop = useNodeDrop({
  accept: (p) => p.type === 'task',
  onDropNode: (p, position) => addNode({ id: makeId(), type: p.type, position, data: { label: p.label, ...p.data } }),
});

<KGraphCanvas … onDrop={drop.onDrop} onDragOver={drop.onDragOver}>
  <NodePalette items={items} onActivate={(item) => addNodeAtCentre(item)} style={{ position: 'absolute', top: 10, left: 10 }} />
</KGraphCanvas>
```

- `NodePalette` is a vertical toolbar: one item in the tab order, arrow keys / Home / End move, Enter or Space calls `onActivate`. **Give `onActivate`**: it is the only way to add a node without a pointer drag, so without it a keyboard user cannot add one. A `disabled` item stays focusable and announced but neither drags nor activates. Colours come from the canvas theme, or its `theme` prop outside a canvas.
- The payload `NodeDragPayload { type, label?, data? }` travels as JSON under `NODE_DRAG_TYPE` (`application/kgraph-node`). `setNodeDrag` writes it; `readNodeDrag` reads it and refuses anything else: no payload, not JSON, the wrong shape, a `__proto__` / `constructor` / `prototype` key in `data`, a `type` that `Object.prototype` has (`toString`, `constructor`, …), longer than `NODE_DRAG_MAX_LENGTH`, or refused by your `accept`. Build your own palette on those two if you like.

## Alethic nodes (`@quantumwake/kgraph/ism`)

Editable cards for the Alethic v5 graph: a state and the six processor kinds (`llm`, `join`, `expression`, `wasm`, `file_source`, `table_sink`). Each card has the ports its kind allows (`in` left, `out` right; no input on a file source, no output on a table sink), the kind, the name, and a status dot with its word. Colours come from the canvas theme (`success` / `warning` are new optional tokens).

```tsx
import {
  AlethicNodeProvider, alethicNodeTypes, alethicPaletteItems, alethicToKGraph, kgraphToAlethic,
  checkAlethicConnection, describeAlethicConnection, connectionToAlethicEdge, createAlethicNode, renameAlethicNode, ALETHIC_TRANSIENT_DATA_KEYS,
} from '@quantumwake/kgraph/ism';

const start = alethicToKGraph(draft.graph, draft.layout);      // { nodes, edges, prompts }
const h = useGraphHistory(start, { transientDataKeys: ALETHIC_TRANSIENT_DATA_KEYS });

<AlethicNodeProvider value={{
  onRename: (id, name) => h.history.updateNodeData(id, () => renameAlethicNode(nodeOf(id), name).data, { label: 'rename' }),
  checkName: (id, name) => (nameTaken(id, name) ? 'Another state or processor has this name.' : null),
}}>
  <KGraphCanvas nodes={h.nodes} edges={h.edges} nodeTypes={alethicNodeTypes}
    onNodesChange={h.onNodesChange} onEdgesChange={h.onEdgesChange}
    isValidConnection={(c) => !checkAlethicConnection(c, h.nodes, h.edges)}
    connectionRefusalReason={(c) => describeAlethicConnection(c, h.nodes, h.edges)}
    onConnect={(c) => { const e = connectionToAlethicEdge(c, uuidv7(), h.nodes, h.edges); if (e) h.onEdgesChange([{ type: 'add', item: e }]); }} />
</AlethicNodeProvider>

const { graph, layout, problems } = kgraphToAlethic(h.nodes, h.edges, start.prompts);  // PUT …/graph and …/graph/layout
```

- **Mapping.** A state or processor is a node (`type` `'state'` / `'processor'`, the API object whole in `data.state` / `data.processor`); a route is an edge (`input`: state → processor, `output`: processor → state, the route in `data.route`); prompts pass through. `kgraphToAlethic(alethicToKGraph(g, l))` gives back the same graph, byte for byte, and the same positions. Nodes of other types are left out; an edge it cannot map, or a node whose `id` is not its API object's ID (`id_mismatch`), is listed in `problems`. A processor of a kind this version does not know is **not** left out: it and its routes pass through unchanged, and each is listed as `kind_unknown` for the host to show. It never throws. A route whose direction changed drops `start` / `condition` / `check` of the old direction.
- **Names.** Pencil button or double-click, Enter keeps, Escape drops, leaving the field keeps a valid name. `checkAlethicName` refuses what the API refuses (`field_missing`, `text_too_long`, `name_invalid`); `checkName` adds your own (uniqueness — `alethicNameKey` gives the engine's key for equal names: NFC, simple lower case per code point, without the characters that show nothing; "İstanbul" equals "istanbul"). After Enter or Escape the focus goes back to the pencil; after a blur it stays where the user put it. Without `onRename` the names are read only.
- **Connections.** `checkAlethicConnection` refuses, with the API's codes: `route_not_permitted` (state → state, processor → processor, into a file source, out of a table sink, to itself), `route_duplicate`, `join_inputs_too_many`, `graph_cycle`, `list_too_long` (5,000 routes), `node_unknown`, and `kind_unknown` (a new route to a processor of an unknown kind: its rules are not known here). `checkAlethicAdd` refuses a 1,001st state or processor, unknown kinds counted.
- **Status.** `data.status` (`idle`, `queued`, `running`, `succeeded`, `failed`, `stopped`, `disabled`, `invalid`) and `data.statusLabel`; a processor with `enabled: false` shows `disabled`. Set them with `setUnrecorded` so undo does not touch them.
- **Unknown kind.** A processor whose kind this version does not know (from a newer engine) gets a read-only card with its kind name and "Unknown kind", and both ports, so its routes still draw. `isUnknownAlethicKind(node)` tells such a node.
- **Keyboard connect.** Pass `connectionRefusalReason={(c) => describeAlethicConnection(c, h.nodes, h.edges)}` so a keyboard user hears why a route is refused; `alethicConnectionMessage(code)` gives the sentence for one code.
- **Palette.** `alethicPaletteItems()` gives the seven items for `NodePalette`; a drop's `payload.data.kind` goes to `createAlethicNode(kind, { id, name, position })`. IDs are the host's to make (UUID version 7).

## Custom nodes

```tsx
import { Handle } from '@quantumwake/kgraph';
import type { NodeComponentProps } from '@quantumwake/kgraph';

const MyNode = ({ data, selected }: NodeComponentProps) => (
  <div style={{ padding: 16, borderRadius: 8, border: `2px solid ${selected ? '#60a5fa' : '#333'}`, background: '#1a1a2e', color: '#fff' }}>
    <Handle id="target-1" type="target" position="top" />
    <h3>{data.title}</h3>
    <Handle id="source-4" type="source" position="bottom" />
  </div>
);

<KGraphCanvas nodeTypes={{ myNode: MyNode }} … />
```

The canvas measures where each handle actually sits, so you can move one with `style` (say, onto a header row) and edges follow. Handle ids are free-form. The legacy convention `*-1` top · `*-2` left · `*-3` right · `*-4` bottom only matters as a fallback before a handle is measured. With `auto` or `floating` anchors you don't need to give an edge handle ids at all.

`useNodeId()` gives a custom node its own id. `useKGraphTheme()` gives it the canvas theme.

## Custom edges

```tsx
import { getEdgePath } from '@quantumwake/kgraph';
import type { EdgeComponentProps } from '@quantumwake/kgraph';

const DashedEdge = (props: EdgeComponentProps) => {
  const [d, labelX, labelY] = getEdgePath(props);   // honours props.path and props.waypoints
  return (
    <g>
      <path d={d} fill="none" stroke="transparent" strokeWidth={20} />
      <path d={d} fill="none" stroke="#7c3aed" strokeWidth={2} strokeDasharray="8 4" markerEnd="url(#kgraph-arrow)" />
    </g>
  );
};

<KGraphCanvas edgeTypes={{ dashed: DashedEdge }} … />
```

Edge components receive resolved anchors (`sourceX/Y/Position`, `targetX/Y/Position`), so anchor modes work with every custom edge. `getEdgePath` picks the builder from `props.path`. The individual builders are exported too: `getBezierPath`, `getStraightPath`, `getStepPath`, `getSmoothStepPath`, `getPolylinePath`, `getSplinePath`. All return `[path, labelX, labelY, offsetX, offsetY]`. The canvas defines the arrow markers `#kgraph-arrow` and `#kgraph-arrow-selected`.

`LabeledEdge` is a ready-made, data-driven edge (colour, width, dash, label modes, dimming, routing around obstacles) — see its `LabeledEdgeData` type.

## Theming

```tsx
<KGraphCanvas theme={{ accent: '#22c55e', accentStrong: '#4ade80', background: '#0b0f0c' }} … />
```

A partial `KGraphTheme` is merged over `defaultTheme`. It covers the background, grid, accent (edges, handles, arrows, connection line), node defaults, menu and minimap surfaces, text and danger colours, and the font.

## Bands, groups, routing, persisted positions

- **`layoutBands({ bands, width, x, y })`** — a banded layout: items grouped by key, each group a labelled band stacked down one column; a `collapsed` band keeps only its header.
- **`CollapsibleGroupNode`** — the band as a node: header strip with a chevron (`data.onToggle`), label, count and subtitle; a frame when open, a chip when collapsed.
- **`usePersistedPositions(key, parentOf)`** — remembers where the viewer dragged nodes (localStorage per `key`); `apply(nodes)` merges the overrides onto your computed layout, `reset()` forgets them; children follow their parent's drag.
- **`routeEdge` / `LabeledEdge` with `route: 'auto'` and `obstacles`** — an edge that goes around nodes: a bezier when clear, else an orthogonal channel or a loop, rounded corners; dims with a hover-only label when nothing is clear. `nodeRects(nodes, skip)` builds the obstacle list.

## Hooks

### `useKGraph()`

Inside any child of `<KGraphCanvas>` (toolbars, custom nodes, custom edges):

```ts
const {
  fitView,                // (options?: { padding, nodes, maxZoom, duration }) => void
  zoomIn, zoomOut,        // () => void
  zoomTo,                 // (level) => void
  organize,               // (options?: OrganizeOptions) => void   (layout, animate, direction, …)
  moveNodes,              // (positions, { duration?, waypoints? }) => void
  getNodeRect,            // (id) => { x, y, width, height } | undefined   (measured)
  getViewport,            // () => { x, y, zoom }
  setViewport,            // (viewport | updater) => void
  screenToCanvasPosition, // (clientX, clientY) => { x, y }
  canvasToScreenPosition, // (x, y) => { x, y }
  getNodes, getEdges,
} = useKGraph();
```

### `useKGraphContext()`

The full context: everything above plus `viewport`, `containerRef`, `getHandlePosition`, `getAllHandles`, `nodes`, `edges`.

## Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `nodes` / `edges` | `KGraphNode[]` / `KGraphEdge[]` | required | The graph |
| `onNodesChange` / `onEdgesChange` | `(changes) => void` | — | Change callbacks (see below) |
| `onConnect` | `(connection) => void` | — | A connection was drawn |
| `isValidConnection` | `(connection) => boolean` | — | Veto a connection |
| `connectionRefusalReason` | `(connection) => string \| null` | — | Why `isValidConnection` refused, read out to a keyboard user |
| `onNodeClick` / `onEdgeClick` / `onPaneClick` | `(event, item?) => void` | — | Clicks (not fired after a drag) |
| `onNodeContextMenu` / `onEdgeContextMenu` / `onPaneContextMenu` | `(event, item?) => void` | — | Right-clicks; `preventDefault()` to own the menu |
| `onNodeMouseEnter` / `onNodeMouseLeave` / `onEdgeMouseEnter` / `onEdgeMouseLeave` | `(event, item) => void` | — | Hover, for focus and tooltips |
| `onDrop` / `onDragOver` | `(event, position?) => void` | — | External drag & drop, canvas coordinates |
| `nodeTypes` / `edgeTypes` | `Record<string, Component>` | `{}` | Custom components |
| `defaultEdgeOptions` | `{ type?, anchor?, path?, animated? }` | — | Defaults for edges that don't set them |
| `contextMenu` | `boolean \| (target, defaults) => items` | `false` | Built-in right-click menu |
| `layoutOptions` | `OrganizeOptions` | — | Defaults for `organize()` (incl. `layout`, `animate`) |
| `waypointsEditable` | `boolean` | `true` | Drag / add / remove pivots |
| `theme` | `Partial<KGraphTheme>` | `defaultTheme` | Colours and font |
| `snapToGrid` / `snapGrid` | `boolean` / `[number, number]` | `true` / `[16, 16]` | Snap drags and pivots |
| `panOnDrag` / `zoomOnScroll` | `boolean` | `true` | Viewport gestures |
| `nodesDraggable` / `nodesConnectable` / `elementsSelectable` | `boolean` | `true` | Interaction switches |
| `keyboardShortcuts` | `boolean` | `true` | ⌫/Delete, Mod+A, Escape |
| `keyboardNavigation` | `boolean` | `true` | Focusable nodes, keyboard select / move / connect (see [Keyboard](#keyboard)) |
| `ariaLabel` / `nodeLabel` | `string` / `(node) => string` | `'Graph'` / — | The graph's accessible name; a node's name in keyboard messages (else `node.ariaLabel`, `data.label`, its content) |
| `fitView` | `boolean \| FitViewOptions` | `false` | Frame the graph once its nodes are measured |
| `showMiniMap` / `showBackground` / `backgroundGap` | `boolean` / `boolean` / `number` | `true` / `true` / `32` | Overlays |
| `minZoom` / `maxZoom` | `number` | `0.1` / `4` | Zoom limits |

### Changes

```ts
type NodeChange =
  | { type: 'position'; id; position?; dragging }
  | { type: 'select'; id; selected }
  | { type: 'remove'; id }
  | { type: 'add'; item }
  | { type: 'dimensions'; id; dimensions: { width, height } };

type EdgeChange =
  | { type: 'select'; id; selected }
  | { type: 'remove'; id }
  | { type: 'add'; item }
  | { type: 'update'; id; patch: Partial<KGraphEdge>; dragging? };   // path, anchor, waypoints, …
```

`dragging` on an edge `update` is `true` for the frames of a pivot drag or an animated move and `false` on the last one, as on node `position` changes. A pivot drag ends with one more `update` (the same waypoints, `dragging: false`); a move that is stopped part way sends its closing changes at once.

Deleting a node also removes the edges attached to it.

### Mouse & keyboard

| Gesture | Does |
|---|---|
| Drag the pane | Pan |
| Wheel / pinch | Zoom about the cursor |
| Click a node / edge | Select it (Shift / ⌘ / Ctrl to toggle) |
| Drag a node | Move it, or the whole selection if it is selected |
| Drag from a source handle | Draw a connection; drop on a handle or a node |
| Double-click an edge / a pivot | Add / remove a pivot |
| ⌫ / Delete | Remove the selection (and dangling edges) |
| Mod+A · Escape | Select all · clear the selection |

Keys go to the canvas that was last clicked, so two canvases on one page don't interfere, and typing in a field inside a node is never intercepted.

### Keyboard

Everything the pointer does to nodes, the keyboard does too (WCAG 2.1.1). The nodes are rows of a `grid` (`aria-rowcount`), each with `aria-selected` and `aria-rowindex` in reading order. The canvas is **one Tab stop**: the last focused node (at first, the first node in reading order). Controls inside the nodes (buttons, fields, links) are out of the tab order until you go into their node.

| Key (on a focused node) | Does |
|---|---|
| Tab / Shift+Tab | Into the graph (to its tab stop) / out of it |
| → ↓ · ← ↑ | Next · previous node in reading order: top to bottom, then left to right (left to right, then top to bottom when `layoutOptions.direction` is `LR` / `RL`). No wrap |
| Home · End | First · last node |
| Space | Select the node (with Shift, ⌘ or Ctrl: toggle it in the selection) |
| Enter | Go into the node's controls; a node with no controls is selected, as with Space (Shift+Enter: toggle) |
| F2 | Go into the node's controls (or say that it has none) |
| Shift + arrow | Move the node by one `snapGrid` step, or the whole selection when the node is in it (children ride along), as a drag does: one `position` change per node with `dragging: false`, so one undo entry per press |
| C | Start a connection from the node (needs `onConnect`, `nodesConnectable` and an output, as for the pointer). On a non-Latin layout the key in the place of C |
| — then → ↓ ← ↑ Home End | Choose the target node; a refused target has a dashed red ring, an allowed one a dashed accent ring |
| — then O · Shift+O | Next · previous output of the source (the first at the start) |
| — then I · Shift+I | Next · previous input of the target (at first the one nearest the output) |
| — then Enter | Connect: `onConnect` gets `{ source, sourceHandle, target, targetHandle }`, as from a pointer |
| — then Escape | Stop connecting (leaving the canvas also stops it) |
| ⌫ / Delete, Mod+A, Escape | As above |

| Key (on a control inside a node) | Does |
|---|---|
| Tab / Shift+Tab | Through the node's controls, then on out of the canvas / back to the node |
| Escape | Back to the node (unless the control used the key itself, e.g. a field that cancels an edit, or an open menu) |
| Any other key | The control's: Enter presses a button, also while connecting |

- **Controls.** The canvas sets `tabindex="-1"` on the focusable elements of every node but the one you are in, and gives the old value back when you go in (it keeps it in `data-kgraph-tabindex`). This works for any node component, also for a control that appears later (a field that opens). A control that has `tabIndex={-1}` itself stays out. A click on a control goes into its node too.
- **Live region.** A polite `role="status"` says what happens: "Connecting from rows…", "Target step. Press Enter to connect.", "Target files. Cannot connect: …", "Connected rows to step.". With more than one output or input it names the handle, "output first output (1 of 2; O for the next)": its `label` (a new optional `Handle` prop, also its tooltip), else its id. A target that `isValidConnection` refuses is refused, with the reason from `connectionRefusalReason` (for Alethic graphs, `describeAlethicConnection`), else a general one. A target with no input is refused with that reason.
- **Focus.** The focus ring is drawn on the node's wrapper (not after a click). The focus never moves by itself when the graph changes, except when the focused node is removed: then it goes to the canvas, and the tab stop to the first node.
- `keyboardNavigation={false}` gives back the 0.6.0 DOM exactly (a test compares it): no roles, no outline styles, nodes and their controls as the components make them, the canvas in the tab order.

## Examples

**Try them in the browser: [quantumwake.github.io/kgraph](https://quantumwake.github.io/kgraph/)** (built from `examples/` on every push to `main`).

Or run them locally (a Vite app, 12 demos):

```bash
git clone https://github.com/quantumwake/kgraph.git && cd kgraph
npm install && npm run build
cd examples && npm install && npm run dev      # http://localhost:5173
```

| Example | What it shows | Source |
|---|---|---|
| **Diagram Studio** | A Mermaid flowchart editor: shape palette, two-way text sync, a live Mermaid preview, samples | [`examples/diagram`](./examples/diagram) |
| **Basic Graph** | Simplest usage — 3 nodes, 2 edges | [`BasicGraph.tsx`](./examples/BasicGraph.tsx) |
| **Custom Nodes** | Input / Processor / Output types with multiple handles | [`CustomNodes.tsx`](./examples/CustomNodes.tsx) |
| **Custom Edges** | Labeled, animated and success edges via `getEdgePath` | [`CustomEdges.tsx`](./examples/CustomEdges.tsx) |
| **Anchors & Paths** | fixed / auto / floating anchors, the four path types, editable pivots | [`AnchorsAndPaths.tsx`](./examples/AnchorsAndPaths.tsx) |
| **Auto Layout** | `organize()` in every direction on a messy DAG | [`AutoLayout.tsx`](./examples/AutoLayout.tsx) |
| **Drag & Drop** | Palette panel, drop to create nodes | [`DragAndDrop.tsx`](./examples/DragAndDrop.tsx) |
| **Viewport Controls** | Programmatic zoom / fit via `useKGraph()` | [`ViewportControls.tsx`](./examples/ViewportControls.tsx) |
| **Interactive Callbacks** | Live event log for every callback | [`InteractiveCallbacks.tsx`](./examples/InteractiveCallbacks.tsx) |
| **Canvas Options** | Runtime toggles for every canvas prop | [`CanvasOptions.tsx`](./examples/CanvasOptions.tsx) |
| **Large Graph** | 80 nodes for performance testing | [`LargeGraph.tsx`](./examples/LargeGraph.tsx) |
| **MiniMap & Background** | Category-coloured pipeline with the minimap | [`MiniMapOptions.tsx`](./examples/MiniMapOptions.tsx) |

See [EXAMPLES.md](./EXAMPLES.md) for details.

### Going further: kgraph-extended

[`@quantumwake/kgraph-extended`](https://github.com/quantumwake/kgraph-extended) builds on these hooks: Terraform and Graphviz DOT import, folding groups, hover tracing, animated edges (particles, dashes, comets), stage-by-stage playback, a live force simulation, and radial / tree / circle / concentric / grid / force layouts.

## For AI coding agents

Short, exact rules for generating kgraph code:

- **Import** everything from `@quantumwake/kgraph`; the Mermaid editor from `@quantumwake/kgraph/mermaid`; the Alethic studio nodes from `@quantumwake/kgraph/ism`. There is no CSS file and no provider to add — `<KGraphCanvas>` is self-contained.
- **Give the canvas a sized parent.** It fills its container; a parent with no height renders nothing visible (`<div style={{ height: 600 }}>`).
- **The graph is controlled.** You own `nodes` / `edges` state. Wire `onNodesChange` / `onEdgesChange` with the *functional* updater: `setNodes((ns) => applyNodeChanges(changes, ns))`. Without `onNodesChange`, nodes can't move.
- **Node shape:** `{ id, type, position: { x, y }, data, parentId?, hidden?, selected?, style? }`. `position` is absolute (also for children). An unknown `type` falls back to the default node, which shows `data.label`.
- **Edge shape:** `{ id, source, target, sourceHandle?, targetHandle?, type?, anchor?, path?, waypoints?, animated?, data?, style? }`. Labels are rendered by edge components from `data` (e.g. `LabeledEdge` reads `data.label`). Use `defaultEdgeOptions={{ anchor: 'floating' }}` when your nodes have no handles.
- **Custom nodes** are plain components receiving `NodeComponentProps` (`id`, `type`, `data`, `selected`, `width`, `height`); place `<Handle id type position />` inside. Register via `nodeTypes={{ myType: MyNode }}` — define the object outside render (or memoise it).
- **Imperative API** (`organize`, `fitView`, `moveNodes`, `setViewport`, …) comes from `useKGraph()`, which only works in components rendered **inside** `<KGraphCanvas>` (pass them as children).
- **Layout without a canvas:** `layoutGraph(nodes.map(n => ({ id, width, height })), edges, { direction })` is pure and returns `{ positions, waypoints, width, height }`.
- **Undo / redo:** use `useGraphHistory({ nodes, edges })` instead of your own `useState`, and pass its `nodes`, `edges`, `onNodesChange`, `onEdgesChange` to the canvas. Put `onKeyDown` on a wrapper element for the shortcuts.
- **Keyboard:** leave `keyboardNavigation` on. Give nodes a name (`data.label`, `node.ariaLabel` or `nodeLabel`) and, with `isValidConnection`, a `connectionRefusalReason`. Don't put `tabIndex` on node roots, and don't manage the tab order of controls inside nodes: the canvas does (F2 / Enter go in, Escape comes out). Name handles with `label` when a node has more than one input or output.
- **Palette drops:** `NodePalette` + `useNodeDrop({ onDropNode })` → `onDrop` / `onDragOver` on the canvas. Never `JSON.parse` the drop yourself; `readNodeDrag` checks it.
- **Types to reach for:** `KGraphNode`, `KGraphEdge`, `NodeChange`, `EdgeChange`, `NodeComponentProps`, `EdgeComponentProps`, `OrganizeOptions`, `LayoutFunction`, `KGraphTheme`, `GraphHistory`, `PaletteItem`, `NodeDragPayload`.
- The full public surface is [`src/index.ts`](./src/index.ts); every type is documented in [`src/types.ts`](./src/types.ts).

## Migrating from ReactFlow

- `<ReactFlow>` → `<KGraphCanvas>`; `<ReactFlowProvider>` → not needed
- `useReactFlow()` → `useKGraph()`
- `applyNodeChanges` / `applyEdgeChanges` / `getBezierPath` / `getSmoothStepPath` / `getStraightPath` → same names, same return shapes
- `Node<T>` → `KGraphNode`, `Edge<T>` → `KGraphEdge`
- ReactFlow's "floating edges" recipe → `anchor: 'floating'` (built in)
- Remove the ReactFlow CSS import — KGraph uses inline styles

See [COMPARISON.md](./COMPARISON.md) for a feature matrix, and [CHANGELOG.md](./CHANGELOG.md) when upgrading between versions.

## Contributing

```bash
git clone https://github.com/quantumwake/kgraph.git && cd kgraph
npm install
npm run check      # typecheck + lint + test + build
npm run coverage   # tests with a coverage summary
npm run dev        # rebuild on change
npm run test:watch
```

Source layout: `src/core` (canvas, provider, gestures), `src/nodes`, `src/edges`, `src/geometry` (anchors, paths, routing — pure), `src/layout` (layered, bands, persisted positions — pure), `src/ui` (menu, minimap, grid), `src/mermaid` (opt-in Mermaid addon), `src/ism` (opt-in studio renderers; `src/ism/alethic` the Alethic v5 nodes and mapping), `src/history` (undo / redo — the store is pure), `src/palette` (palette and drag payload). Tests live in `test/`; the DOM tests run in jsdom (`// @vitest-environment jsdom`).

## License

[MIT](./LICENSE)
