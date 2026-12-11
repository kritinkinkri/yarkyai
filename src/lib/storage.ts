import type { GraphBackup, IdeaEdge, IdeaNode } from "../types";

const STORAGE_KEY = "yakyai-local-graph-v1";

export const starterNodes: IdeaNode[] = [
  { id: "idea-knowledge", label: "Knowledge", description: "Information, understanding, and skills gained through learning or experience.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-science", label: "Science", description: "A systematic way to build and test explanations about the natural world.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-math", label: "Mathematics", description: "The study of patterns, quantities, structures, and logical relationships.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-computer", label: "Computer Science", description: "The study of computation, algorithms, and information systems.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-ai", label: "Artificial Intelligence", description: "Methods for building systems that perform tasks associated with intelligent behavior.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-language", label: "Language", description: "A structured system people use to communicate meaning.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-history", label: "History", description: "The study and interpretation of past events and societies.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" },
  { id: "idea-education", label: "Education", description: "The process of supporting learning and the development of understanding.", created_by: null, created_at: "2026-01-01T00:00:00.000Z", status: "active" }
];

export const starterEdges: IdeaEdge[] = [
  ["idea-knowledge", "idea-science", "includes"],
  ["idea-knowledge", "idea-math", "uses"],
  ["idea-knowledge", "idea-history", "includes"],
  ["idea-knowledge", "idea-education", "developed through"],
  ["idea-science", "idea-math", "uses"],
  ["idea-computer", "idea-math", "uses"],
  ["idea-computer", "idea-ai", "includes"],
  ["idea-language", "idea-computer", "connects with"],
  ["idea-language", "idea-history", "changes through"]
].map(([source_id, target_id, relationship], index) => ({
  id: `edge-${index + 1}`,
  source_id,
  target_id,
  relationship,
  created_by: null,
  created_at: "2026-01-01T00:00:00.000Z",
  status: "active" as const
}));

export function loadGraph(): { nodes: IdeaNode[]; edges: IdeaEdge[] } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { nodes: starterNodes, edges: starterEdges };
    const parsed = JSON.parse(raw) as { nodes?: IdeaNode[]; edges?: IdeaEdge[] };
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return { nodes: starterNodes, edges: starterEdges };
    }
    return { nodes: parsed.nodes, edges: parsed.edges };
  } catch {
    return { nodes: starterNodes, edges: starterEdges };
  }
}

export function saveGraph(nodes: IdeaNode[], edges: IdeaEdge[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ nodes, edges }));
}

export function makeBackup(nodes: IdeaNode[], edges: IdeaEdge[]): GraphBackup {
  return { version: 1, exported_at: new Date().toISOString(), nodes, edges };
}

export function validateBackup(value: unknown): value is GraphBackup {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<GraphBackup>;
  return data.version === 1 && Array.isArray(data.nodes) && Array.isArray(data.edges)
    && data.nodes.every((n) => n && typeof n.id === "string" && typeof n.label === "string")
    && data.edges.every((e) => e && typeof e.id === "string" && typeof e.source_id === "string" && typeof e.target_id === "string");
}

export function makeId(prefix: string) {
  return `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}