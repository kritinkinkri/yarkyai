export type NodeStatus = "active" | "pending" | "disputed" | "archived";

export interface IdeaNode {
  id: string;
  label: string;
  description: string;
  created_by: string | null;
  created_at: string;
  status: NodeStatus;
}

export interface IdeaEdge {
  id: string;
  source_id: string;
  target_id: string;
  relationship: string;
  created_by: string | null;
  created_at: string;
  status: NodeStatus;
}

export interface GraphBackup {
  version: 1;
  exported_at: string;
  nodes: IdeaNode[];
  edges: IdeaEdge[];
}