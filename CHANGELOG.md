# Changelog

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
