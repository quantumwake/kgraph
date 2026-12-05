# @quantumwake/kgraph

A lightweight, zero-dependency React graph canvas. Build node-based editors, pipelines, and diagrams with a familiar ReactFlow-style API — no Zustand, no d3, no CSS imports.

Edges attach to a fixed handle, the best-facing handle, or anywhere on a node's outline; they draw as curves, straight lines, or orthogonal steps, through as many pivots as you give them. A layered auto-layout and a built-in context menu come in the box.

![kgraph example](example1.png)

## Why KGraph?

| | ReactFlow | KGraph |
|---|---|---|
| Runtime deps | Zustand + d3-selection + d3-zoom + d3-drag | **None** |
| CSS import | Required | **Not needed** |
| Bundle size (min / gzip) | ~150KB+ | **~50KB / ~17KB** |
| Auto-layout | Via dagre / elk plugin | **Built in** |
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

12 runnable demos in a Vite app:

```bash
npm run build && cd examples && npm install && npm run dev
```

| Example | What it shows |
|---|---|
| **Basic Graph** | Simplest usage — 3 nodes, 2 edges |
| **Custom Nodes** | Input / Processor / Output types with multiple handles |
| **Custom Edges** | Labeled, animated and success edges via `getEdgePath` |
| **Diagram Studio** | A Mermaid flowchart editor: shape palette, two-way text sync, a live Mermaid preview, samples |
| **Anchors & Paths** | fixed / auto / floating anchors, the four path types, editable pivots |
| **Auto Layout** | `organize()` in every direction on a messy DAG |
| **Drag & Drop** | Palette panel, drop to create nodes |
| **Viewport Controls** | Programmatic zoom / fit via `useKGraph()` |
| **Interactive Callbacks** | Live event log for every callback |
| **Canvas Options** | Runtime toggles for every canvas prop |
| **Large Graph** | 80 nodes for performance testing |
| **MiniMap & Background** | Category-coloured pipeline with the minimap |

See [EXAMPLES.md](./EXAMPLES.md) for details.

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
npm run dev        # rebuild on change
npm run test:watch
```

Source layout: `src/core` (canvas, provider, gestures), `src/nodes`, `src/edges`, `src/geometry` (anchors, paths, routing — pure), `src/layout` (layered, bands, persisted positions — pure), `src/ui` (menu, minimap, grid), `src/mermaid` (opt-in Mermaid addon), `src/ism` (opt-in studio addon). Tests live in `test/`.

## License

[MIT](./LICENSE)
