import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GraphView from "./GraphView";
import { loadGraph, makeBackup, makeId, saveGraph, starterEdges, starterNodes, validateBackup } from "./lib/storage";
import type { IdeaEdge, IdeaNode } from "./types";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

export default function App() {
  const initial = useMemo(() => loadGraph(), []);
  const [nodes, setNodes] = useState<IdeaNode[]>(initial.nodes);
  const [edges, setEdges] = useState<IdeaEdge[]>(initial.edges);
  const [selectedId, setSelectedId] = useState<string | null>(initial.nodes[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [ideaLabel, setIdeaLabel] = useState("");
  const [ideaDescription, setIdeaDescription] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [relationship, setRelationship] = useState("related to");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Keep local prototype data local. In shared mode, Supabase is the source of truth.
    if (!supabase) saveGraph(nodes, edges);
  }, [nodes, edges]);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    const loadSharedGraph = async () => {
      const [nodeResult, edgeResult] = await Promise.all([
        supabase.from("nodes").select("id,label,description,created_by,created_at,status").eq("status", "active").order("created_at", { ascending: true }).limit(1500),
        supabase.from("edges").select("id,source_id,target_id,relationship,created_by,created_at,status").eq("status", "active").order("created_at", { ascending: true }).limit(3000),
      ]);
      if (cancelled) return;
      if (nodeResult.error || edgeResult.error) {
        setError(nodeResult.error?.message ?? edgeResult.error?.message ?? "Could not load the shared graph.");
      } else {
        const loadedNodes = (nodeResult.data ?? []) as IdeaNode[];
        const validIds = new Set(loadedNodes.map((node) => node.id));
        setNodes(loadedNodes);
        setEdges(((edgeResult.data ?? []) as IdeaEdge[]).filter((edge) => validIds.has(edge.source_id) && validIds.has(edge.target_id)));
        setSelectedId((current) => current && validIds.has(current) ? current : loadedNodes[0]?.id ?? null);
      }
      setLoading(false);
    };
    void loadSharedGraph();
    const channel = supabase.channel("yakyai-global-graph")
      .on("postgres_changes", { event: "*", schema: "public", table: "nodes" }, () => { void loadSharedGraph(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "edges" }, () => { void loadSharedGraph(); })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setError("Live updates are unavailable. Refresh to load the latest graph.");
      });
    return () => { cancelled = true; void supabase.removeChannel(channel); };
  }, []);

  const selectedNode = nodes.find((node) => node.id === selectedId) ?? null;
  const visibleNodes = nodes.filter((node) => {
    const q = search.trim().toLowerCase();
    return !q || node.label.toLowerCase().includes(q) || node.description.toLowerCase().includes(q);
  });

  const relatedEdges = selectedNode
    ? edges.filter((edge) => edge.source_id === selectedNode.id || edge.target_id === selectedNode.id)
    : [];

  const handleSelect = useCallback((id: string) => setSelectedId(id), []);

  async function addIdea(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = ideaLabel.trim();
    if (!label) return;
    if (nodes.some((node) => node.label.trim().toLowerCase() === label.toLowerCase())) {
      setError("An idea with that name already exists. Search and connect to the existing idea.");
      return;
    }
    setError("");
    if (supabase) {
      const { data, error: insertError } = await supabase.from("nodes").insert({ label, description: ideaDescription.trim(), status: "active" }).select("id,label,description,created_by,created_at,status").single();
      if (insertError || !data) { setError(insertError?.message.includes("unique") ? "That idea already exists. Search for it instead." : insertError?.message ?? "Could not add the idea."); return; }
      const node = data as IdeaNode;
      setNodes((current) => current.some((item) => item.id === node.id) ? current : [...current, node]);
      setSelectedId(node.id); setSourceId(node.id);
      setNotice("Idea added to the shared global graph.");
    } else {
      const node: IdeaNode = { id: makeId("idea"), label, description: ideaDescription.trim(), created_by: null, created_at: new Date().toISOString(), status: "active" };
      setNodes((current) => [...current, node]); setSelectedId(node.id);
      setNotice("Idea added to this local graph. Connect Supabase to share it online.");
    }
    setIdeaLabel(""); setIdeaDescription("");
  }

  async function addConnection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sourceId || !targetId || sourceId === targetId) { setError("Choose two different ideas to connect."); return; }
    const relation = relationship.trim();
    if (!relation) { setError("Enter a relationship label."); return; }
    if (edges.some((edge) => edge.source_id === sourceId && edge.target_id === targetId && edge.relationship.toLowerCase() === relation.toLowerCase())) { setError("That exact connection already exists."); return; }
    setError("");
    if (supabase) {
      const { data, error: insertError } = await supabase.from("edges").insert({ source_id: sourceId, target_id: targetId, relationship: relation, status: "active" }).select("id,source_id,target_id,relationship,created_by,created_at,status").single();
      if (insertError || !data) { setError(insertError?.message.includes("unique") ? "That exact connection already exists." : insertError?.message ?? "Could not create the connection."); return; }
      const edge = data as IdeaEdge; setEdges((current) => current.some((item) => item.id === edge.id) ? current : [...current, edge]);
      setNotice("Connection added to the shared global graph.");
    } else {
      const edge: IdeaEdge = { id: makeId("edge"), source_id: sourceId, target_id: targetId, relationship: relation, created_by: null, created_at: new Date().toISOString(), status: "active" };
      setEdges((current) => [...current, edge]); setNotice("Connection added to this local graph.");
    }
    setSelectedId(sourceId); setRelationship("related to");
  }

  function exportGraph() {
    const blob = new Blob([JSON.stringify(makeBackup(nodes, edges), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `yakyai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Backup exported.");
  }

  async function importGraph(event: React.ChangeEvent<HTMLInputElement>) {
    if (supabase) { setError("Importing a backup into the shared graph is disabled to protect everyone's data. Use Export JSON for a copy."); event.target.value = ""; return; }
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateBackup(parsed)) throw new Error("This file is not a valid Yakyai backup.");
      const nodeIds = new Set(parsed.nodes.map((node) => node.id));
      if (parsed.edges.some((edge) => !nodeIds.has(edge.source_id) || !nodeIds.has(edge.target_id))) {
        throw new Error("Some connections refer to ideas that are missing from this backup.");
      }
      setNodes(parsed.nodes);
      setEdges(parsed.edges);
      setSelectedId(parsed.nodes[0]?.id ?? null);
      setNotice("Backup imported successfully.");
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not import this file.");
    } finally {
      event.target.value = "";
    }
  }

  function resetGraph() {
    if (supabase) { setError("Reset is disabled in shared mode so one visitor cannot erase the global graph."); return; }
    if (!window.confirm("Reset this browser's graph to the starter example? Your current local graph will be replaced. Export a backup first if you want to keep it.")) return;
    localStorage.removeItem("yakyai-local-graph-v1");
    setNodes(starterNodes);
    setEdges(starterEdges);
    setSelectedId(starterNodes[0]?.id ?? null);
    setNotice("Starter graph restored.");
    setError("");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Yakyai home">
          <span className="brand-mark"><i /><i /><i /><i /></span>
          <span>yakyai <em>หยากไย่</em></span>
        </a>
        <div className="topbar-right">
          <span className="local-pill"><span className="pulse" /> {isSupabaseConfigured ? "ONE SHARED GRAPH · LIVE" : "LOCAL MODE"}</span>
          <span className="no-account">{isSupabaseConfigured ? "Open collaboration · No sign-in" : "No account needed"}</span>
        </div>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">A shared web of ideas</p>
          <h1>One world.<br /><span>Infinite connections.</span></h1>
          <p className="hero-copy">A growing web of knowledge where any idea can connect to any other idea. Explore the links, then add your own.</p>
        </div>
        <div className="stats">
          <div><strong>{nodes.length}</strong><span>IDEAS</span></div>
          <div><strong>{edges.length}</strong><span>CONNECTIONS</span></div>
        </div>
      </section>

      <div className="local-notice">
        <strong>{isSupabaseConfigured ? "Shared global graph" : "Local prototype"}</strong>
        <span>{isSupabaseConfigured ? "Ideas and connections are stored online and shared with every visitor. Live updates require Realtime to be enabled in Supabase." : "Your changes are saved in this browser only. Add Supabase settings to enable one shared graph for everyone."}</span>
      </div>

      <section className="workspace">
        <aside className="panel left-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Explore</p><h2>All ideas</h2></div>
            <span className="count-chip">{visibleNodes.length}</span>
          </div>
          <label className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search ideas..." aria-label="Search ideas" /><kbd>/</kbd></label>
          <p className="list-caption">IDEAS IN THIS GRAPH</p>
          <div className="idea-list">
            {visibleNodes.map((node) => (
              <button key={node.id} className={`idea-row ${node.id === selectedId ? "selected" : ""}`} onClick={() => setSelectedId(node.id)}>
                <span className="idea-dot" />
                <span className="idea-row-text"><strong>{node.label}</strong><small>{node.description || "No description yet."}</small></span>
                <span className="row-arrow">↗</span>
              </button>
            ))}
            {visibleNodes.length === 0 && <p className="empty-note list-empty">No matching ideas. Try another search.</p>}
          </div>
          <div className="panel-foot"><span className="legend-dot" /> Select an idea to explore its links</div>
        </aside>

        <section className="panel graph-panel">
          <div className="graph-toolbar">
            <div><span className="toolbar-label">THE KNOWLEDGE WEB</span><span className="toolbar-sub">Select · drag · zoom · discover</span></div>
            <button className="subtle-button" onClick={() => { setSearch(""); setSelectedId(null); }}>Clear focus</button>
          </div>
          {nodes.length ? <GraphView nodes={nodes} edges={edges} selectedId={selectedId} search={search} onSelect={handleSelect} /> : <div className="graph-placeholder">No ideas yet. Add the first idea to begin.</div>}
          <div className="graph-footer"><span>● Ideas</span><span>— Connections</span><span>Scroll to zoom · Drag to move</span></div>
        </section>

        <aside className="right-panel">
          <section className="panel detail-panel">
            <p className="eyebrow">Selected idea</p>
            {selectedNode ? <>
              <div className="node-badge"><span className="idea-dot large" /> IDEA</div>
              <h2>{selectedNode.label}</h2>
              <p className="detail-description">{selectedNode.description || "This idea has no description yet."}</p>
              <div className="detail-meta"><span>ADDED</span><strong>{new Date(selectedNode.created_at).toLocaleDateString()}</strong></div>
              <div className="detail-meta"><span>CONNECTIONS</span><strong>{relatedEdges.length}</strong></div>
              <div className="related-list">
                {relatedEdges.map((edge) => {
                  const otherId = edge.source_id === selectedNode.id ? edge.target_id : edge.source_id;
                  const other = nodes.find((node) => node.id === otherId);
                  return other ? <button key={edge.id} className="related-row" onClick={() => setSelectedId(other.id)}><span>{other.label}</span><small>{edge.relationship} ↗</small></button> : null;
                })}
                {relatedEdges.length === 0 && <p className="empty-note">No connections yet. Link this idea to another one.</p>}
              </div>
            </> : <p className="empty-note">Select a node in the graph or an idea in the list to inspect it.</p>}
          </section>

          <section className="panel form-panel">
            <p className="eyebrow">Contribute</p><h2>Add an idea</h2>
            <p className="form-intro">Add a new point to the same web of ideas.</p>
            <form onSubmit={addIdea}>
              <label>Idea name<input maxLength={80} value={ideaLabel} onChange={(event) => setIdeaLabel(event.target.value)} placeholder="e.g. Quantum computing" required /></label>
              <label>Description <span className="optional">(optional)</span><textarea maxLength={800} rows={3} value={ideaDescription} onChange={(event) => setIdeaDescription(event.target.value)} placeholder="What does this idea mean?" /></label>
              <button className="primary-button" type="submit">＋ Add idea</button>
            </form>
          </section>

          <section className="panel form-panel">
            <p className="eyebrow">Connect</p><h2>Link two ideas</h2>
            <p className="form-intro">Explain how two existing ideas are related.</p>
            <form onSubmit={addConnection}>
              <label>From<select value={sourceId} onChange={(event) => setSourceId(event.target.value)} required><option value="">Choose an idea</option>{nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}</select></label>
              <label>Relationship<input maxLength={60} value={relationship} onChange={(event) => setRelationship(event.target.value)} placeholder="e.g. uses, influences, part of" required /></label>
              <label>To<select value={targetId} onChange={(event) => setTargetId(event.target.value)} required><option value="">Choose an idea</option>{nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}</select></label>
              <button className="secondary-button" type="submit" disabled={nodes.length < 2}>Connect ideas ↗</button>
            </form>
          </section>

          <section className="panel form-panel data-panel">
            <p className="eyebrow">Your data</p><h2>Backup & restore</h2>
            <p className="form-intro">Save a copy before changing computers or clearing browser data.</p>
            <div className="data-actions">
              <button className="secondary-button" type="button" onClick={exportGraph}>↓ Export JSON</button>
              <button className="subtle-button" type="button" onClick={() => importRef.current?.click()}>↑ Import backup</button>
              <input ref={importRef} className="file-input" type="file" accept="application/json,.json" onChange={importGraph} />
              <button className="reset-button" type="button" onClick={resetGraph}>Reset starter graph</button>
            </div>
          </section>
        </aside>
      </section>

      {(notice || error) && <div role={error ? "alert" : "status"} className={`toast ${error ? "error-toast" : "success-toast"}`}><span>{error || notice}</span><button onClick={() => { setError(""); setNotice(""); }}>×</button></div>}
      <footer className="footer"><span>YAKYAI / {isSupabaseConfigured ? "OPEN COLLABORATION MVP" : "LOCAL MVP"}</span><span>One shared graph · Many perspectives · Open-ended knowledge</span></footer>
    </main>
  );
}