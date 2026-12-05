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
  | { type: 'update'; id; patch: Partial<KGraphEdge> };   // path, anchor, waypoints, …
```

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

- **Import** everything from `@quantumwake/kgraph`; the Mermaid editor from `@quantumwake/kgraph/mermaid`. There is no CSS file and no provider to add — `<KGraphCanvas>` is self-contained.
- **Give the canvas a sized parent.** It fills its container; a parent with no height renders nothing visible (`<div style={{ height: 600 }}>`).
- **The graph is controlled.** You own `nodes` / `edges` state. Wire `onNodesChange` / `onEdgesChange` with the *functional* updater: `setNodes((ns) => applyNodeChanges(changes, ns))`. Without `onNodesChange`, nodes can't move.
- **Node shape:** `{ id, type, position: { x, y }, data, parentId?, hidden?, selected?, style? }`. `position` is absolute (also for children). An unknown `type` falls back to the default node, which shows `data.label`.
- **Edge shape:** `{ id, source, target, sourceHandle?, targetHandle?, type?, anchor?, path?, waypoints?, animated?, data?, style? }`. Labels are rendered by edge components from `data` (e.g. `LabeledEdge` reads `data.label`). Use `defaultEdgeOptions={{ anchor: 'floating' }}` when your nodes have no handles.
- **Custom nodes** are plain components receiving `NodeComponentProps` (`id`, `type`, `data`, `selected`, `width`, `height`); place `<Handle id type position />` inside. Register via `nodeTypes={{ myType: MyNode }}` — define the object outside render (or memoise it).
- **Imperative API** (`organize`, `fitView`, `moveNodes`, `setViewport`, …) comes from `useKGraph()`, which only works in components rendered **inside** `<KGraphCanvas>` (pass them as children).
- **Layout without a canvas:** `layoutGraph(nodes.map(n => ({ id, width, height })), edges, { direction })` is pure and returns `{ positions, waypoints, width, height }`.
- **Types to reach for:** `KGraphNode`, `KGraphEdge`, `NodeChange`, `EdgeChange`, `NodeComponentProps`, `EdgeComponentProps`, `OrganizeOptions`, `LayoutFunction`, `KGraphTheme`.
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

Source layout: `src/core` (canvas, provider, gestures), `src/nodes`, `src/edges`, `src/geometry` (anchors, paths, routing — pure), `src/layout` (layered, bands, persisted positions — pure), `src/ui` (menu, minimap, grid), `src/mermaid` (opt-in Mermaid addon), `src/ism` (opt-in read-only studio renderers). Tests live in `test/`.

## License

[MIT](./LICENSE)
