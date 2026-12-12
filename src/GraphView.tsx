import { useEffect, useRef } from "react";
import Graph from "graphology";
import Sigma from "sigma";
import type { IdeaEdge, IdeaNode } from "./types";

interface Props {
  nodes: IdeaNode[];
  edges: IdeaEdge[];
  selectedId: string | null;
  search: string;
  onSelect: (id: string) => void;
}

export default function GraphView({ nodes, edges, selectedId, search, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, { x: number; y: number }>());

  useEffect(() => {
    if (!containerRef.current) return;

    const graph = new Graph();
    const count = Math.max(nodes.length, 1);
    nodes.forEach((node, index) => {
      const angle = (2 * Math.PI * index) / count;
      const radius = 1 + (index % 3) * 0.12;
      const position = positions.current.get(node.id) ?? { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      positions.current.set(node.id, position);
      graph.addNode(node.id, {
        label: node.label,
        x: position.x,
        y: position.y,
        size: node.id === selectedId ? 11 : 7,
        color: node.id === selectedId ? "#f5bd67" : "#70dfce",
      });
    });

    edges.forEach((edge) => {
      if (graph.hasNode(edge.source_id) && graph.hasNode(edge.target_id) && !graph.hasEdge(edge.id)) {
        graph.addEdgeWithKey(edge.id, edge.source_id, edge.target_id, {
          label: edge.relationship,
          size: 1.5,
          color: "#465673",
        });
      }
    });

    const query = search.trim().toLowerCase();
    const renderer = new Sigma(graph, containerRef.current, {
      renderLabels: true,
      labelColor: { color: "#e9eefb" },
      defaultNodeColor: "#70dfce",
      defaultEdgeColor: "#465673",
      labelFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      labelSize: 12,
      labelRenderedSizeThreshold: 5,
      nodeReducer: (node, attributes) => {
        const label = String(attributes.label ?? "").toLowerCase();
        const matches = !query || label.includes(query);
        const isSelected = node === selectedId;
        return {
          ...attributes,
          color: isSelected ? "#f5bd67" : matches ? "#70dfce" : "#34415a",
          size: isSelected ? 11 : matches ? 7 : 4,
          zIndex: isSelected ? 2 : 1,
        };
      },
      edgeReducer: (edge, attributes) => {
        const [source, target] = graph.extremities(edge);
        const sourceLabel = String(graph.getNodeAttribute(source, "label") ?? "").toLowerCase();
        const targetLabel = String(graph.getNodeAttribute(target, "label") ?? "").toLowerCase();
        return {
          ...attributes,
          color: query && !sourceLabel.includes(query) && !targetLabel.includes(query) ? "#202b40" : "#465673",
          hidden: Boolean(query) && !sourceLabel.includes(query) && !targetLabel.includes(query),
        };
      },
    });

    let draggedNode: string | null = null;
    renderer.on("downNode", ({ node, preventSigmaDefault }) => {
      draggedNode = node;
      preventSigmaDefault();
    });
    const mouseCaptor = renderer.getMouseCaptor();
    mouseCaptor.on("mousemovebody", (event) => {
      if (!draggedNode) return;
      event.preventSigmaDefault();
      const position = renderer.viewportToGraph(event);
      positions.current.set(draggedNode, position);
      graph.setNodeAttribute(draggedNode, "x", position.x);
      graph.setNodeAttribute(draggedNode, "y", position.y);
    });
    mouseCaptor.on("mouseup", () => { draggedNode = null; });
    renderer.on("upStage", () => { draggedNode = null; });
    renderer.on("clickNode", ({ node }) => onSelect(node));
    return () => renderer.kill();
  }, [nodes, edges, selectedId, search, onSelect]);

  return <div className="graph-canvas" ref={containerRef} aria-label="Interactive graph of connected ideas" />;
}
