# Changelog

## 0.7.0

The parts the Alethic studio needs to edit a graph. All are additions; nothing that 0.6.0 exports changes.

### Added

- **Undo and redo** — `createGraphHistory` (a store with no React) and `useGraphHistory` (the hook for a canvas).
  - One user action is one entry: changes in the same task (a node delete and its edges), a whole drag, an animated `moveNodes` / `organize`.
  - Selection and size are applied but not recorded; undo keeps the current ones.
  - `updateNodeData` / `updateEdgeData`, `batch(fn, label)`, `setUnrecorded`, `reset`, `limit`, `transientDataKeys`; `peekUndo` / `peekRedo` for menu labels.
  - `isDragging()`; `endDrag()` ends a drag whose sender never sent `dragging: false`. `canUndo` / `canRedo` are false during a drag.
  - `historyShortcut` and the hook's `onKeyDown`: Mod+Z, Mod+Shift+Z, Mod+Y. Nothing listens until the host attaches it; text fields keep their own undo.
- **Node palette** — `NodePalette` (a keyboard toolbar: arrows, Home, End, Enter, Space; disabled items; a keyboard user adds a node only if the host gives `onActivate`), `NODE_DRAG_TYPE`, `NodeDragPayload`, `setNodeDrag`, `hasNodeDrag`, `readNodeDrag` (refuses a missing, malformed, over-long or unaccepted payload, a prototype key in `data`, and a `type` that `Object.prototype` has) and `useNodeDrop` for the canvas's `onDrop` / `onDragOver`.
- **Alethic nodes** in `@quantumwake/kgraph/ism` — `AlethicNode` / `alethicNodeTypes` for a state and the six v5 processor kinds: ports by kind, the kind, the name with rename (`AlethicNodeProvider`), and a status dot with its word.
  - `alethicToKGraph` / `kgraphToAlethic`: a lossless mapping to and from the engine API's `Graph` and `Layout`. It never throws: a node whose `id` is not its API object's ID is a problem `id_mismatch`; a route whose direction changed loses the old direction's fields.
  - `alethicNameKey` makes the engine's key for equal names (NFC, simple lower case per code point, NFC, without Cf, variation selectors and default ignorables).
  - `checkAlethicConnection`, `connectionToAlethicEdge`, `checkAlethicAdd`, `checkAlethicName`, `alethicNameKey`, `createAlethicNode`, `renameAlethicNode`, `alethicPaletteItems`, `ALETHIC_KINDS`, `ALETHIC_LIMITS`.
- **Keyboard use of the graph** (WCAG 2.1.1), on by default, off with `keyboardNavigation={false}`.
  - The nodes are focusable rows of a `grid` with `aria-selected` and `aria-rowindex` in reading order, one Tab stop (roving tabindex), and a visible focus ring.
  - The controls inside nodes are out of the tab order (`tabindex="-1"`, the old value kept in `data-kgraph-tabindex`) except in the node you are in. F2 or Enter goes into the node's controls, Escape comes back.
  - Keys on a focused node: arrows (reading order) and Home / End move the focus; Space selects (Shift, ⌘, Ctrl toggle), Enter too on a node with no controls; Shift + arrow moves the node, or the selection it is in, one `snapGrid` step (one undo entry per press); C (or the key in its place on a non-Latin layout) starts a connection from a node with an output, arrows choose the target, O / I choose the output and input, Enter calls `onConnect` with the pointer's payload, Escape stops. While connecting, keys on a control inside a node are the control's.
  - A polite live region says the mode, the target, the handles and why a target is refused (`connectionRefusalReason`, a new prop). `Handle` has an optional `label`, its tooltip and its name in these messages.
  - The focus moves by itself only when the focused node is removed: then to the canvas.
  - New props `ariaLabel` and `nodeLabel`; new optional `KGraphNode.ariaLabel`.
  - In `@quantumwake/kgraph/ism`: `describeAlethicConnection` and `alethicConnectionMessage` give the sentence for a refused route.
- `kgraphToAlethic` passes a processor of a kind it does not know through unchanged, with its routes, and lists it as a problem `kind_unknown` (before, it and its routes were lost). `checkAlethicConnection` refuses a new route to one with `kind_unknown`; `checkAlethicAdd` counts them. `isUnknownAlethicKind` tells such a node.
- `AlethicNode` draws a read-only card for a processor kind it does not know: its kind name and "Unknown kind".
- `KGraphTheme` has two optional tokens, `success` and `warning`.
- An `EdgeChange` `update` can carry `dragging`. A pivot drag and an animated move send `dragging: true` on their frames and `false` on the last.

### Changed

- A pivot drag now ends with one more `update`: the same waypoints as the last frame, with `dragging: false`.
- A `moveNodes` (or animated `organize`) that a new move stops, or that is stopped by the canvas unmounting, now sends its closing changes synchronously at that moment: every node and pivot it had sent with `dragging: true` gets one more change with `dragging: false` where it was. This also applies when it is stopped before its first frame (pivots that jump are sent before it).
- With `keyboardNavigation` on (the default), the canvas is out of the tab order when it has nodes (Tab goes to a node; the canvas still takes focus on a click), node wrappers have `role="row"`, `tabindex` and an inner `role="gridcell"`, and the canvas has `role="group"` and a hidden live region. Arrow keys on a focused node move the focus; before, they did nothing. Controls inside nodes leave the tab order (see above). `keyboardNavigation={false}` gives the 0.6.0 DOM exactly.
- A node or edge `type` is looked up in `nodeTypes` / `edgeTypes` only as an own key, so a type such as `constructor` or `toString` falls back to the default component.

## 0.6.0

Hooks for bigger graphs. These are what [`@quantumwake/kgraph-extended`](https://github.com/quantumwake/kgraph-extended) builds on: Terraform and DOT import, collapsible groups, more layouts, and animation.

### Added

- **Nested nodes** — `node.parentId`. A child is dragged with its parent and painted above it. `organize()` lays it out inside the parent via the new `layoutCompound`, which arranges children block by block, sizes the parents and lifts edges to the right level. Positions stay absolute.
- **Pluggable layouts** — `organize({ layout })` takes any `LayoutFunction`, and nested graphs still nest. The layout types (`LayoutNode`, `LayoutEdge`, `GraphLayout`, `LayoutFunction`) are exported from the root.
- **Animation**
  - `organize({ animate: true | ms })` glides nodes, their pivots and the viewport into place.
  - `moveNodes(positions, { duration })` on `useKGraph()` moves nodes with easing.
  - `fitView({ duration })` glides the viewport.
  - `tween()` and `easeInOutCubic()` are exported.
- **Hover events** — `onNodeMouseEnter` / `onNodeMouseLeave` / `onEdgeMouseEnter` / `onEdgeMouseLeave`.
- Node components receive the node's `width` / `height` as props, so a layout-sized parent can draw its frame.


## 0.5.0

### Added

- **`@quantumwake/kgraph/mermaid`** — Mermaid flowcharts on the canvas, editable as text or visually, each view updating the other (`useMermaidDiagram`).
  - A hand-written parser and serializer for the full flowchart grammar: every shape plus `@{ shape }`, all link kinds, ends and lengths, both label forms, chains, `&`, edge ids, nested and directed subgraphs.
  - Unmodelled statements are kept verbatim. `classDef` / `class` / `style` are rendered.
  - Errors carry their line and column.
  - Layout (positions, edge paths, anchors, pivots) round-trips in a `%% @kgraph` comment.
  - Subgraph-aware block layout, and curves that route around the nodes they would cross.
- **Diagram Studio** example: shape palette, two-way sync, Mermaid preview, samples, `.mmd` export.
- `node.style` (merged into the node wrapper); `organize({ ignore })`; the `fitView` prop accepts `FitViewOptions`.

### Fixed

- A node placed beyond the visible width wrapped its content to its narrowest possible width; the wrapper is now sized to its content.
- Pressing inside a text field within a node no longer starts a node drag.

## 0.4.0

Dynamic anchors, edge paths with pivots, auto-layout and context menus. The source was reorganised, the toolchain modernised, and a test suite added.

### Added

- **Anchor modes** — `edge.anchor` / `defaultEdgeOptions.anchor`: `'fixed'` (the default, unchanged behaviour), `'auto'` (the best-facing handle, chosen per pair) and `'floating'` (anywhere on the node's outline; works on nodes without handles). Can be set per end: `{ source, target }`.
- **Path types** — `edge.path` / `defaultEdgeOptions.path`: `'bezier'` (default), `'straight'`, `'step'`, `'smoothstep'`.
- **Waypoints** — `edge.waypoints: XY[]`; every path type goes through them (a spline for `bezier`). When `onEdgesChange` is wired, they are editable: drag the pivots of a selected edge, double-click an edge to add one, double-click a pivot to remove it (`waypointsEditable`).
- **Auto-layout** — `organize(options)` on `useKGraph()`, and the pure `layoutGraph(nodes, edges, options)`: a layered DAG layout (cycles, crossing reduction, balanced placement, components side by side) that also routes long edges through the layer gaps as waypoints. `layoutOptions` sets canvas defaults.
- **Context menu** — `contextMenu={true | (target, defaults) => items}` with built-in pane / node / edge items (fit, zoom, organize, select all; focus, delete; path type, anchors, pivots, delete). `onNodeContextMenu` / `onEdgeContextMenu` / `onPaneContextMenu`. The `ContextMenu` component is exported.
- **Theming** — `theme: Partial<KGraphTheme>`, `defaultTheme`, `useKGraphTheme()`; handles, edges, arrows, grid, minimap, menu and the default node all use it.
- `EdgeChange` `{ type: 'update', id, patch }`, applied by `applyEdgeChanges`.
- `getEdgePath`, `getStraightPath`, `getStepPath`, `getSmoothStepPath`, `getPolylinePath`, `getSplinePath`; `resolveEdgeEnds`, `floatingAnchor`; `insertWaypoint` / `moveWaypoint` / `removeWaypoint`.
- `isValidConnection`; dropping a connection on a node body connects to its nearest target handle.
- `defaultEdgeOptions` (`type`, `anchor`, `path`, `animated`); `KGraphEdge.hidden` and `.style`; the default edge honours `animated`.
- `keyboardShortcuts`: Mod+A selects all, Escape clears.
- `useNodeId()`, `getNodeRect()`, `canvasToScreenPosition` on `useKGraph()`.
- `EdgeComponentProps` gains `source`, `target`, `path`, `waypoints`.
- `StudioGraph` (ism) takes `defaultEdgeOptions`; `CleanEdge` honours path types and waypoints.
- Carried over from #1: `miniMap` (`MiniMapTheme`: background / border / mask / node colours, node colour may be a function) and `dotColor` override the theme for the minimap and the grid; `MiniMapTheme` is now exported.

### Changed

- **Handles are measured relative to their node.** A drag no longer re-measures anything, so edges stay in lock-step with the dragged node instead of a frame behind. Pan and zoom no longer re-render nodes or edges.
- Dragging a selected node moves the **whole selection**.
- `onNodeClick` fires on click, not on mousedown, and not after a drag. A plain click inside a multi-selection narrows it to that node.
- Deleting a node also removes the edges attached to it.
- Keyboard shortcuts are scoped to the focused canvas (the last one clicked) instead of `window`, so two canvases on a page no longer both react.
- A pane click is only the canvas's own background: clicking a toolbar rendered as `children` no longer clears the selection.
- Edges whose source or target node is `hidden` are not drawn.
- `fitView` (prop and function) uses measured node sizes; the prop waits for measurement instead of a 100 ms timer.
- The minimap uses measured sizes and the theme.
- `StudioNode` (ism) is now inline-styled; it no longer depends on the host's Tailwind.
- Peer dependency: React **18+** (was 17+).

### Removed

- Internal components no longer exported: `NodeRenderer`, `EdgeRenderer`, `ConnectionLine`, `DotGrid`, `MiniMap` (use the canvas props).
- `registerHandle` / `unregisterHandle` on the context (measurement is internal; `getHandlePosition` and `getAllHandles` remain).
- `Handle`'s `nodeId` / `onConnectionStart` props (it reads them from context).
- The local `release` / `version:*` scripts — publishing is done by the GitHub workflow (see RELEASING.md).

### Fixed

- The built-in default node was redefined on every render, remounting every default-typed node each time.
- `nodes.find` per edge per render (now a map).

### Tooling

- tsup → **tsdown** (with publint); TypeScript **6.0**; ESLint 10 flat config with `typescript-eslint` and `eslint-plugin-react-hooks` 7 (React Compiler rules); **Vitest** suite for anchors, paths, layout, changes and waypoints; examples on Vite 8.
- CI on Node 24 runs typecheck, lint, test, build and the examples.
- TypeScript 7 is not used yet: `typescript-eslint` supports TypeScript `< 6.1`.

## 0.3.1

- Edges redraw when a handle moves; handles are measured where they sit (group headers); `routeEdge` lane offsets fan parallel edges out.

## 0.3.0

- `layoutBands`, `CollapsibleGroupNode`, `usePersistedPositions`, `routeEdge` + `LabeledEdge` `route: 'auto'`.

## 0.2.x

- `LabeledEdge`; `fitView({ nodes, maxZoom })`.
