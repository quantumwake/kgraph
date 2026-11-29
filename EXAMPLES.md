# Examples

12 interactive demos covering every major feature. Each one is a standalone React component you can copy into your own project.

## Running Locally

```bash
npm run build        # the examples use the local build (file:..)
cd examples
npm install
npm run dev
```

Open [localhost:5173](http://localhost:5173). A sidebar lets you switch between all 12 examples. Every example includes:

- The built-in context menu (`contextMenu={(target, defaults) => …}`), extended per example: add a node at the cursor on the pane; rename / duplicate on nodes; path type, anchors and pivots on edges
- Connection drawing between source and target handles (or onto a node body)
- Directed arrow markers on all edges
- Functional state updates: `onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}`

---

## Diagram Studio ✦

**Files:** [`diagram/DiagramStudio.tsx`](./examples/diagram/DiagramStudio.tsx), [`samples.ts`](./examples/diagram/samples.ts), [`MermaidPreview.tsx`](./examples/diagram/MermaidPreview.tsx)

A Mermaid flowchart editor built on `@quantumwake/kgraph/mermaid`:

- **Draw:** drag shapes from the palette (or click one). Drag from a shape's edge to connect, and double-click a shape or subgraph title to rename it.
- **Right-click** to change a shape, a line style or an arrowhead, add a link label, or group the selected shapes into a subgraph.
- **Type:** the Mermaid source on the right updates the diagram as you type, with parse errors shown by line and column. Any edit on the canvas re-prints the source.
- **Check:** the preview tab renders the same text with Mermaid itself.
- **Toolbar:** direction (TB / LR / BT / RL) and auto-layout. You can also load a sample, copy the source, or download it as `.mmd`.

**Concepts:** `useMermaidDiagram`, `canvasProps`, `addNode` / `updateNode` / `updateEdge` / `groupNodes` / `relayout`, the `%% @kgraph` layout comment, `contextMenu` builders

---

## 1. Basic Graph

**File:** [`BasicGraph.tsx`](./examples/BasicGraph.tsx)

The simplest possible KGraph setup — 3 nodes in a vertical chain with 2 edges. Good starting point for understanding the core API.

**Concepts:** `KGraphCanvas`, `applyNodeChanges`, `applyEdgeChanges`, `onConnect`, `fitView`

---

## 2. Custom Nodes

**File:** [`CustomNodes.tsx`](./examples/CustomNodes.tsx)

Three distinct node types — Input (green), Processor (blue), Output (orange) — each with different handle configurations and data-driven content.

**Concepts:** `NodeComponentProps`, `Handle` placement, handle ID convention (`*-1` top, `*-2` left, `*-3` right, `*-4` bottom — only a fallback before handles are measured), `nodeTypes` registry, multi-handle connections, colored handles via `style` prop

---

## 3. Custom Edges

**File:** [`CustomEdges.tsx`](./examples/CustomEdges.tsx)

Three custom edge styles: labeled (HTML overlay via `EdgeLabel`), animated (SVG `<animate>` dash), and success (solid green). Each draws with `getEdgePath(props)`, so it honours the edge's `path` type (one edge is `smoothstep`) and waypoints.

**Concepts:** `EdgeComponentProps`, `getEdgePath()`, `EdgeLabel` with zoom-invariant sizing, `useKGraph()` inside edge components, `edgeTypes` registry, `markerEnd` for arrows

---

## 4. Anchors & Paths

**File:** [`AnchorsAndPaths.tsx`](./examples/AnchorsAndPaths.tsx)

Rectangular nodes with 8 handles and round nodes with none. A toolbar switches `defaultEdgeOptions.anchor` (fixed / auto / floating) and `defaultEdgeOptions.path` (bezier / straight / step / smoothstep). One edge carries its own `anchor: 'floating'`, `path: 'straight'` and two `waypoints`; another is pinned to fixed handles. Select an edge to drag its pivots, double-click an edge to add one, double-click a pivot to remove it, right-click an edge to change its own path and anchors.

**Concepts:** `AnchorMode`, `EdgePathType`, `defaultEdgeOptions`, `waypoints`, `EdgeChange` `update`, built-in edge menu

---

## 5. Auto Layout

**File:** [`AutoLayout.tsx`](./examples/AutoLayout.tsx)

A scattered 14-node DAG with long-span edges and a cycle. Toolbar buttons call `useKGraph().organize({ direction })` for top→bottom, left→right, bottom→top and right→left; long edges get waypoints through the layer gaps. Edges use `anchor: 'auto'` so they attach along the flow.

**Concepts:** `organize()`, `layoutOptions`, `LayoutDirection`, `defaultEdgeOptions={{ anchor: 'auto' }}`

---

## 6. Drag & Drop

**File:** [`DragAndDrop.tsx`](./examples/DragAndDrop.tsx)

A floating palette panel with four node types. Drag items onto the canvas to create nodes at the drop position. Starts with an empty canvas.

**Concepts:** `onDrop` handler with canvas-space coordinates, HTML5 `dataTransfer`, dynamic node creation, `<NodePalette>` as child overlay

---

## 7. Viewport Controls

**File:** [`ViewportControls.tsx`](./examples/ViewportControls.tsx)

A toolbar for programmatic viewport manipulation — zoom in/out, fit view, reset to 100%, and read current viewport state.

**Concepts:** `useKGraph()` hook (`zoomIn`, `zoomOut`, `zoomTo`, `fitView`, `getViewport`), toolbar as `<KGraphCanvas>` child

---

## 8. Interactive Callbacks

**File:** [`InteractiveCallbacks.tsx`](./examples/InteractiveCallbacks.tsx)

Real-time event log panel showing every interaction callback as it fires. Color-coded nodes with a right-side handle.

**Concepts:** `onNodeClick`, `onEdgeClick`, `onPaneClick`, `onConnect`, data-driven node colors

---

## 9. Canvas Options

**File:** [`CanvasOptions.tsx`](./examples/CanvasOptions.tsx)

A checkbox panel to toggle every canvas configuration prop at runtime. Great for understanding what each option does.

**Concepts:** `snapToGrid`, `showMiniMap`, `showBackground`, `panOnDrag`, `zoomOnScroll`, `nodesDraggable`, `nodesConnectable`, `elementsSelectable`, prop spreading (`{...options}`)

---

## 10. Large Graph

**File:** [`LargeGraph.tsx`](./examples/LargeGraph.tsx)

Procedurally generated 10x8 grid (80 nodes, 100+ edges) for performance testing. Compact node rendering with a live node/edge counter.

**Concepts:** Large datasets, `fitView` on dense graphs, `snapToGrid={false}`, minimap for navigation

---

## 11. MiniMap & Background

**File:** [`MiniMapOptions.tsx`](./examples/MiniMapOptions.tsx)

A data pipeline with sources, transforms, and sinks — each category colored differently. Demonstrates the minimap and background together.

**Concepts:** `showMiniMap`, `showBackground`, `backgroundGap`, category-based node styling, fan-in/fan-out topology

---

## Using Examples in Your Own Project

Each example file is self-contained. To use one:

1. Install the package: `npm install @quantumwake/kgraph`
2. Copy the `.tsx` file into your project (and `src/NodePalette.tsx` / `src/menu.ts` if it uses them)
3. Import and render:

```tsx
import BasicGraph from './BasicGraph';

export default function App() {
  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <BasicGraph />
    </div>
  );
}
```

The canvas fills its parent container — make sure the parent has a defined height.
