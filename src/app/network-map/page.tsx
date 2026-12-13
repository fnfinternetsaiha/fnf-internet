"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, Cable, Check, Crosshair, Edit3, Layers,
  MapPin, Move, Navigation, Plus, Radio, RotateCcw, Search, Trash2, Undo2, X,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { BaseLayerType, MapMode } from "@/components/ftth/ftth-map";
import { SAIHA_VENGS } from "@/lib/constants/veng";
import { fetchCustomers } from "@/lib/services/data-store";
import {
  CABLE_TYPE_CONFIG, NODE_TYPE_CONFIG, SIAHA_CENTER,
  calculatePathLengthMeters, createFtthCable, createFtthNode,
  deleteFtthCable, deleteFtthNode, evaluateOpticalPower,
  fetchFtthCables, fetchFtthNodes, updateFtthCable,
  updateFtthCableStatus, updateFtthNode,
  PRIMARY_SPLITTER_OPTIONS, SECONDARY_SPLITTER_OPTIONS,
  formatBoxSplitters, formatCascadedSplitter, getNodeUplinkChain,
  getSingleSplitterLossDb, getSplitterLossDb, getSplitterTotalPorts,
  parseBoxSplitters, parseCascadedSplitter, summarizeBoxPorts,
} from "@/lib/services/ftth-store";
import {
  Customer, FtthCable, FtthCableStatus, FtthCableType,
  FtthNode, FtthNodeStatus, FtthNodeType,
} from "@/types";

const FtthMap = dynamic(
  () => import("@/components/ftth/ftth-map").then((mod) => mod.FtthMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[560px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">
        Loading Siaha FTTH GIS Map...
      </div>
    ),
  }
);

// Cascaded splitters imported from ftth-store

export default function NetworkMapPage() {
  const [nodes, setNodes] = useState<FtthNode[]>([]);
  const [cables, setCables] = useState<FtthCable[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [mapMode, setMapMode] = useState<MapMode>("view");
  const [baseLayer, setBaseLayer] = useState<BaseLayerType>("satellite");
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [vengFilter, setVengFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState<FtthNodeType | "ALL">("ALL");

  const [selectedNode, setSelectedNode] = useState<FtthNode | null>(null);
  const [selectedCable, setSelectedCable] = useState<FtthCable | null>(null);
  const [sideTab, setSideTab] = useState<"inspector" | "nodes" | "cables">("inspector");
  const [draftPath, setDraftPath] = useState<[number, number][]>([]);

  const [newInsideSplitRatio, setNewInsideSplitRatio] = useState("1:8");
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [nodeForm, setNodeForm] = useState({
    name: "", node_type: "fat" as FtthNodeType, veng: SAIHA_VENGS[0] as string,
    lat: SIAHA_CENTER[0], lng: SIAHA_CENTER[1], splitter_ratio: "1:8", secondary_splitter: "None",
    total_ports: 8, used_ports: 0, optical_power_dbm: "-18.5",
    status: "online" as FtthNodeStatus, parent_node_id: "", customer_id: "", notes: "",
  });

  const [cableModalOpen, setCableModalOpen] = useState(false);
  const [editingCableId, setEditingCableId] = useState<string | null>(null);
  const [cableForm, setCableForm] = useState({
    name: "", cable_type: "backbone_12" as FtthCableType, core_count: 12,
    from_node_id: "", to_node_id: "", status: "active" as FtthCableStatus, notes: "",
  });

  useEffect(() => {
    let mounted = true;
    async function load() {
      const [nodesRes, cablesRes, custRes] = await Promise.allSettled([
        fetchFtthNodes(), fetchFtthCables(), fetchCustomers(),
      ]);
      if (!mounted) return;
      const loadedNodes = nodesRes.status === "fulfilled" ? nodesRes.value : [];
      const loadedCables = cablesRes.status === "fulfilled" ? cablesRes.value : [];
      const loadedCustomers = custRes.status === "fulfilled" ? custRes.value : [];
      setNodes(loadedNodes);
      setCables(loadedCables);
      setCustomers(loadedCustomers);
      if (loadedNodes.length > 0) setSelectedNode(loadedNodes[0]);
      setLoading(false);
    }
    load();
    return () => { mounted = false; };
  }, []);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (vengFilter !== "ALL" && n.veng !== vengFilter) return false;
      if (typeFilter !== "ALL" && n.node_type !== typeFilter) return false;
      if (!q) return true;
      return (
        n.id.toLowerCase().includes(q) || n.name.toLowerCase().includes(q) ||
        n.veng.toLowerCase().includes(q) || (n.customer_id || "").toLowerCase().includes(q)
      );
    });
  }, [nodes, searchQuery, vengFilter, typeFilter]);

  const stats = useMemo(() => {
    const totalLengthM = cables.reduce((acc, c) => acc + (c.length_meters || 0), 0);
    const totalPorts = nodes.reduce((acc, n) => acc + (n.total_ports || 0), 0);
    const usedPorts = nodes.reduce((acc, n) => acc + (n.used_ports || 0), 0);
    const losCount = nodes.filter((n) => n.status === "los_cut").length + cables.filter((c) => c.status === "cut").length;
    const splitterCount = nodes.filter((n) => n.node_type === "fat" || n.node_type === "fdb").length;
    return { totalNodes: nodes.length, splitterCount, totalLengthKm: (totalLengthM / 1000).toFixed(2), totalLengthM, totalPorts, usedPorts, losCount };
  }, [nodes, cables]);
  function openNewNodeModal(lat: number, lng: number) {
    setEditingNodeId(null);
    const parentId = nodes.find((n) => n.node_type === "olt")?.id || "";
    const parentObj = nodes.find((n) => n.id === parentId);
    const estPower = parentObj?.optical_power_dbm !== null && parentObj?.optical_power_dbm !== undefined ? String(Number((parentObj.optical_power_dbm - getSplitterLossDb("1:8", "None")).toFixed(1))) : "-18.5";
    setNodeForm({
      name: "", node_type: "fat", veng: parentObj?.veng || (vengFilter !== "ALL" ? vengFilter : SAIHA_VENGS[0]),
      lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), splitter_ratio: "1:8", secondary_splitter: "None",
      total_ports: 8, used_ports: 0, optical_power_dbm: estPower, status: "online",
      parent_node_id: parentId, customer_id: "", notes: "",
    });
    setNodeModalOpen(true);
    setMapMode("view");
  }

  function openEditNodeModal(node: FtthNode) {
    setEditingNodeId(node.id);
    const parsed = parseCascadedSplitter(node.splitter_ratio);
    setNodeForm({
      name: node.name, node_type: node.node_type, veng: node.veng, lat: node.lat, lng: node.lng,
      splitter_ratio: parsed.primary, secondary_splitter: parsed.secondary, total_ports: node.total_ports, used_ports: node.used_ports,
      optical_power_dbm: node.optical_power_dbm !== null && node.optical_power_dbm !== undefined ? String(node.optical_power_dbm) : "",
      status: node.status, parent_node_id: node.parent_node_id || "", customer_id: node.customer_id || "", notes: node.notes || "",
    });
    setNodeModalOpen(true);
  }

  function openEditCableModal(cable: FtthCable) {
    setEditingCableId(cable.id);
    setCableForm({
      name: cable.name, cable_type: cable.cable_type, core_count: cable.core_count,
      from_node_id: cable.from_node_id || "", to_node_id: cable.to_node_id || "",
      status: cable.status, notes: cable.notes || "",
    });
    setCableModalOpen(true);
  }

  function handleMapClick(lat: number, lng: number) {
    if (mapMode === "add_node") openNewNodeModal(lat, lng);
    else if (mapMode === "draw_cable") setDraftPath((prev) => [...prev, [Number(lat.toFixed(6)), Number(lng.toFixed(6))]]);
  }

  async function handleMoveNode(nodeId: string, lat: number, lng: number) {
    const updatedNodes = await updateFtthNode(nodeId, { lat, lng });
    setNodes(updatedNodes);
    if (selectedNode?.id === nodeId) setSelectedNode(updatedNodes.find((n) => n.id === nodeId) || null);

    const connected = cables.filter((c) => (c.from_node_id === nodeId || c.to_node_id === nodeId) && c.path.length >= 2);
    let latestCables = cables;
    for (const c of connected) {
      const nextPath: [number, number][] = c.path.map((pt, idx) => {
        if (idx === 0 && c.from_node_id === nodeId) return [lat, lng];
        if (idx === c.path.length - 1 && c.to_node_id === nodeId) return [lat, lng];
        return pt;
      });
      latestCables = await updateFtthCable(c.id, { path: nextPath });
    }
    if (connected.length > 0) {
      setCables(latestCables);
      if (selectedCable) setSelectedCable(latestCables.find((c) => c.id === selectedCable.id) || null);
    }
  }

  async function handleUpdateCablePath(cableId: string, newPath: [number, number][]) {
    const updated = await updateFtthCable(cableId, { path: newPath });
    setCables(updated);
    if (selectedCable?.id === cableId) setSelectedCable(updated.find((c) => c.id === cableId) || null);
  }

  async function handleSaveNode(e: React.FormEvent) {
    e.preventDefault();
    if (!nodeForm.name.trim()) return;
    const parsedDbm = nodeForm.optical_power_dbm.trim() === "" ? null : Number(nodeForm.optical_power_dbm);

    if (editingNodeId) {
      const updated = await updateFtthNode(editingNodeId, {
        name: nodeForm.name.trim(), node_type: nodeForm.node_type, veng: nodeForm.veng,
        lat: Number(nodeForm.lat), lng: Number(nodeForm.lng), splitter_ratio: formatCascadedSplitter(nodeForm.splitter_ratio, nodeForm.secondary_splitter),
        total_ports: Number(nodeForm.total_ports), used_ports: Number(nodeForm.used_ports),
        optical_power_dbm: parsedDbm, status: nodeForm.status,
        parent_node_id: nodeForm.parent_node_id || null, customer_id: nodeForm.customer_id || null, notes: nodeForm.notes.trim() || null,
      });
      setNodes(updated);
      setSelectedNode(updated.find((n) => n.id === editingNodeId) || null);
    } else {
      const res = await createFtthNode({
        name: nodeForm.name, node_type: nodeForm.node_type, veng: nodeForm.veng,
        lat: Number(nodeForm.lat), lng: Number(nodeForm.lng), splitter_ratio: formatCascadedSplitter(nodeForm.splitter_ratio, nodeForm.secondary_splitter),
        total_ports: Number(nodeForm.total_ports), used_ports: Number(nodeForm.used_ports),
        optical_power_dbm: parsedDbm, status: nodeForm.status,
        parent_node_id: nodeForm.parent_node_id || null, customer_id: nodeForm.customer_id || null, notes: nodeForm.notes,
      });
      setNodes(res.nodes);
      setSelectedNode(res.created);
      setSelectedCable(null);
      setSideTab("inspector");
      setFocusCoords([res.created.lat, res.created.lng]);
      setSyncNotice(res.supabaseError ? `Saved locally (${res.created.id}). Supabase: ${res.supabaseError}` : null);
    }
    setNodeModalOpen(false);
  }

  async function handleQuickToggleNodeStatus(node: FtthNode, nextStatus: FtthNodeStatus) {
    const updated = await updateFtthNode(node.id, { status: nextStatus });
    setNodes(updated);
    setSelectedNode(updated.find((n) => n.id === node.id) || null);
  }

  async function handleDeleteNode(id: string) {
    const updated = await deleteFtthNode(id);
    setNodes(updated);
    if (selectedNode?.id === id) setSelectedNode(null);
  }

  async function handleAddInsideSplitter(node: FtthNode, ratio: string) {
    if (!ratio || ratio === "None") return;
    const list = parseBoxSplitters(node.splitter_ratio, node.used_ports, node.total_ports);
    const total = getSplitterTotalPorts(ratio, "None", 8);
    const next = [...list, { ratio, used: 0, total, stage: list.length + 1 }];
    const summary = summarizeBoxPorts(next);
    const updated = await updateFtthNode(node.id, {
      splitter_ratio: formatBoxSplitters(next),
      total_ports: summary.totalPorts,
      used_ports: summary.usedPorts,
    });
    setNodes(updated);
    setSelectedNode(updated.find((n) => n.id === node.id) || null);
  }

  async function handleUpdateInsideSplitterUsed(node: FtthNode, idx: number, delta: number) {
    const list = parseBoxSplitters(node.splitter_ratio, node.used_ports, node.total_ports);
    const next = list.map((it, i) =>
      i === idx ? { ...it, used: Math.max(0, Math.min(it.total, it.used + delta)) } : it
    );
    const summary = summarizeBoxPorts(next);
    const updated = await updateFtthNode(node.id, {
      splitter_ratio: formatBoxSplitters(next),
      total_ports: summary.totalPorts,
      used_ports: summary.usedPorts,
    });
    setNodes(updated);
    setSelectedNode(updated.find((n) => n.id === node.id) || null);
  }

  async function handleRemoveInsideSplitter(node: FtthNode, idx: number) {
    const list = parseBoxSplitters(node.splitter_ratio, node.used_ports, node.total_ports);
    const next = list.filter((_, i) => i !== idx);
    const summary = summarizeBoxPorts(next);
    const updated = await updateFtthNode(node.id, {
      splitter_ratio: formatBoxSplitters(next),
      total_ports: next.length > 0 ? summary.totalPorts : node.total_ports,
      used_ports: next.length > 0 ? summary.usedPorts : 0,
    });
    setNodes(updated);
    setSelectedNode(updated.find((n) => n.id === node.id) || null);
  }

  async function handleSaveCable(e: React.FormEvent) {
    e.preventDefault();
    if (!cableForm.name.trim()) return;
    if (editingCableId) {
      const updated = await updateFtthCable(editingCableId, {
        name: cableForm.name.trim(), cable_type: cableForm.cable_type, core_count: Number(cableForm.core_count),
        from_node_id: cableForm.from_node_id || null, to_node_id: cableForm.to_node_id || null,
        status: cableForm.status, notes: cableForm.notes.trim() || null,
      });
      setCables(updated);
      setSelectedCable(updated.find((c) => c.id === editingCableId) || null);
      setCableModalOpen(false);
      setEditingCableId(null);
      return;
    }
    if (draftPath.length < 2) return;
    const res = await createFtthCable({
      name: cableForm.name, cable_type: cableForm.cable_type, core_count: Number(cableForm.core_count),
      from_node_id: cableForm.from_node_id || null, to_node_id: cableForm.to_node_id || null,
      path: draftPath, status: cableForm.status, notes: cableForm.notes,
    });
    setCables(res.cables);
    setDraftPath([]);
    setMapMode("view");
    setCableModalOpen(false);
    setSelectedCable(res.created);
    setSelectedNode(null);
    setSideTab("inspector");
    setSyncNotice(res.supabaseError ? `Saved locally (${res.created.id}). Supabase: ${res.supabaseError}` : null);
  }

  async function handleToggleCableStatus(cable: FtthCable, nextStatus: FtthCableStatus) {
    const updated = await updateFtthCableStatus(cable.id, nextStatus);
    setCables(updated);
    setSelectedCable(updated.find((c) => c.id === cable.id) || null);
  }

  async function handleDeleteCable(id: string) {
    const updated = await deleteFtthCable(id);
    setCables(updated);
    if (selectedCable?.id === id) setSelectedCable(null);
  }

  const draftLengthMeters = useMemo(() => calculatePathLengthMeters(draftPath), [draftPath]);
  const linkedCustomer = useMemo(() => {
    if (!selectedNode?.customer_id) return null;
    return customers.find((c) => c.id === selectedNode.customer_id) || null;
  }, [selectedNode, customers]);
  return (
    <DashboardShell>
      <div className="space-y-5 p-4 md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
              <Radio className="h-6 w-6 text-sky-400" />
              Siaha FTTH Optical Network Map (GIS)
            </h1>
            <p className="text-sm text-slate-400">OLT, Joint Closure (JC), FAT Splitter, FDB &amp; Optical Fiber Backbone Topology</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setBaseLayer(baseLayer === "satellite" ? "street" : "satellite")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">
              <Layers className="h-4 w-4 text-sky-400" />
              {baseLayer === "satellite" ? "Satellite Hybrid" : "Street Map"}
            </button>
            <button type="button" onClick={() => setFocusCoords([...SIAHA_CENTER])} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">
              <Navigation className="h-4 w-4 text-emerald-400" />
              Center Siaha
            </button>
            <button type="button" onClick={() => { setDraftPath([]); setMapMode(mapMode === "move" ? "view" : "move"); }} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${mapMode === "move" ? "bg-amber-500 text-slate-950" : "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"}`}>
              <Move className="h-4 w-4" />
              {mapMode === "move" ? "Moving Mode ON" : "Move / Drag"}
            </button>
            <button type="button" onClick={() => { setDraftPath([]); setMapMode(mapMode === "add_node" ? "view" : "add_node"); }} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${mapMode === "add_node" ? "bg-emerald-500 text-slate-950" : "bg-sky-600 text-white hover:bg-sky-500"}`}>
              <Plus className="h-4 w-4" />
              {mapMode === "add_node" ? "Click Map to Place..." : "Add Node"}
            </button>
            <button type="button" onClick={() => { if (mapMode === "draw_cable") { setMapMode("view"); setDraftPath([]); } else { setEditingCableId(null); setMapMode("draw_cable"); setDraftPath([]); } }} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${mapMode === "draw_cable" ? "bg-amber-500 text-slate-950" : "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"}`}>
              <Cable className="h-4 w-4" />
              {mapMode === "draw_cable" ? "Drawing Cable..." : "Draw Fiber Route"}
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
            <span>{syncNotice}</span>
            <button type="button" onClick={() => setSyncNotice(null)} className="text-amber-300 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Network Nodes</span><MapPin className="h-4 w-4 text-sky-400" /></div>
            <div className="mt-1 text-2xl font-bold text-white">{stats.totalNodes}</div>
            <div className="mt-0.5 text-xs text-slate-400">{stats.splitterCount} FAT / FDB Boxes</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Total Fiber Laid</span><Cable className="h-4 w-4 text-emerald-400" /></div>
            <div className="mt-1 text-2xl font-bold text-white">{stats.totalLengthKm} km</div>
            <div className="mt-0.5 text-xs text-slate-400">{cables.length} Routes ({stats.totalLengthM} m)</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Splitter Port Usage</span><Activity className="h-4 w-4 text-purple-400" /></div>
            <div className="mt-1 text-2xl font-bold text-white">{stats.usedPorts} / {stats.totalPorts}</div>
            <div className="mt-0.5 text-xs text-slate-400">{stats.totalPorts > 0 ? Math.round((stats.usedPorts / stats.totalPorts) * 100) : 0}% capacity utilized</div>
          </div>
          <div className={`rounded-xl border p-4 ${stats.losCount > 0 ? "border-rose-500/40 bg-rose-950/30" : "border-slate-800 bg-slate-900/70"}`}>
            <div className="flex items-center justify-between text-xs text-slate-400"><span>LOS / Fiber Cuts</span><AlertTriangle className={`h-4 w-4 ${stats.losCount > 0 ? "text-rose-400" : "text-slate-500"}`} /></div>
            <div className={`mt-1 text-2xl font-bold ${stats.losCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>{stats.losCount}</div>
            <div className="mt-0.5 text-xs text-slate-400">{stats.losCount > 0 ? "Action required in field" : "All optical links healthy"}</div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search node ID, name, veng, or customer ID..." className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none" />
          </div>
          <select value={vengFilter} onChange={(e) => setVengFilter(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="ALL">All Siaha Vengs</option>
            {SAIHA_VENGS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as FtthNodeType | "ALL")} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="ALL">All Hardware Types</option>
            <option value="olt">Central OLT / NOC</option>
            <option value="jc">Joint Closure (JC)</option>
            <option value="fat">Splitter / FAT Box</option>
            <option value="fdb">Coupler / FDB</option>
            <option value="onu">Customer ONU</option>
          </select>
          {(searchQuery || vengFilter !== "ALL" || typeFilter !== "ALL") && (
            <button type="button" onClick={() => { setSearchQuery(""); setVengFilter("ALL"); setTypeFilter("ALL"); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="relative h-[560px] w-full">
              {mapMode === "move" && (
                <div className="absolute left-12 right-3 top-3 z-[1200] flex items-center justify-between gap-2 rounded-xl border border-amber-500/60 bg-slate-950/90 px-3.5 py-2 text-xs text-amber-200 shadow-lg backdrop-blur">
                  <div className="flex items-center gap-2"><Move className="h-4 w-4 shrink-0 text-amber-400" /><span><strong>Move / Drag Mode:</strong> Drag any Node, or click a Cable to drag vertices / <strong>+</strong> bends.</span></div>
                  <button type="button" onClick={() => setMapMode("view")} className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"><Check className="h-3.5 w-3.5" /> Done</button>
                </div>
              )}
              {mapMode === "add_node" && (
                <div className="absolute left-12 right-3 top-3 z-[1200] flex items-center justify-between gap-2 rounded-xl border border-emerald-500/50 bg-slate-950/90 px-3.5 py-2 text-xs text-emerald-200 shadow-lg backdrop-blur">
                  <div className="flex items-center gap-2"><Crosshair className="h-4 w-4 shrink-0 text-emerald-400" /><span><strong>Place Node:</strong> Click directly on the house, pole, or junction on the map.</span></div>
                  <button type="button" onClick={() => setMapMode("view")} className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200">Cancel</button>
                </div>
              )}
              {mapMode === "draw_cable" && (
                <div className="absolute left-12 right-3 top-3 z-[1200] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/50 bg-slate-950/90 px-3.5 py-2 text-xs text-sky-100 shadow-lg backdrop-blur">
                  <div className="flex items-center gap-2"><Cable className="h-4 w-4 shrink-0 text-sky-400" /><span><strong>Draw Cable:</strong> Points: <strong>{draftPath.length}</strong> &bull; <strong>{draftLengthMeters} m</strong></span></div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" disabled={draftPath.length === 0} onClick={() => setDraftPath((prev) => prev.slice(0, -1))} className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-200 disabled:opacity-40"><Undo2 className="h-3.5 w-3.5" /> Undo</button>
                    <button type="button" disabled={draftPath.length < 2} onClick={() => { setEditingCableId(null); setCableForm({ name: "", cable_type: "backbone_12", core_count: 12, from_node_id: "", to_node_id: "", status: "active", notes: "" }); setCableModalOpen(true); }} className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-bold text-slate-950 disabled:opacity-40"><Check className="h-3.5 w-3.5" /> Save Cable</button>
                    <button type="button" onClick={() => { setDraftPath([]); setMapMode("view"); }} className="rounded-md bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-300">Cancel</button>
                  </div>
                </div>
              )}
              {loading ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">Loading FTTH Topology...</div>
              ) : (
                <FtthMap
                  nodes={filteredNodes} cables={cables} mapMode={mapMode} baseLayer={baseLayer}
                  draftPath={draftPath} previewPoint={nodeModalOpen ? [nodeForm.lat, nodeForm.lng] : null}
                  selectedNodeId={selectedNode?.id} selectedCableId={selectedCable?.id} focusCoords={focusCoords}
                  onMapClick={handleMapClick} onMoveNode={handleMoveNode} onUpdateCablePath={handleUpdateCablePath}
                  onSelectNode={(node) => { setSelectedNode(node); setSelectedCable(null); setSideTab("inspector"); }}
                  onSelectCable={(cable) => { setSelectedCable(cable); setSelectedNode(null); setSideTab("inspector"); }}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-300">
              <span className="font-semibold text-slate-400">Legend:</span>
              {(Object.keys(NODE_TYPE_CONFIG) as FtthNodeType[]).map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: NODE_TYPE_CONFIG[t].color }} />{NODE_TYPE_CONFIG[t].shortLabel}</span>
              ))}
              <span className="text-slate-600">|</span>
              {(Object.keys(CABLE_TYPE_CONFIG) as FtthCableType[]).map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5"><span className="inline-block h-1 w-4 rounded" style={{ backgroundColor: CABLE_TYPE_CONFIG[c].color }} />{CABLE_TYPE_CONFIG[c].defaultCores}C</span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-rose-400"><span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-500" />LOS / Fiber Cut</span>
            </div>
          </div>
          <div className="flex h-[615px] flex-col rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-4">
            <div className="grid grid-cols-3 border-b border-slate-800 text-xs font-semibold">
              <button type="button" onClick={() => setSideTab("inspector")} className={`py-3 text-center transition ${sideTab === "inspector" ? "border-b-2 border-sky-400 text-sky-400" : "text-slate-400 hover:text-white"}`}>Inspector</button>
              <button type="button" onClick={() => setSideTab("nodes")} className={`py-3 text-center transition ${sideTab === "nodes" ? "border-b-2 border-sky-400 text-sky-400" : "text-slate-400 hover:text-white"}`}>Nodes ({filteredNodes.length})</button>
              <button type="button" onClick={() => setSideTab("cables")} className={`py-3 text-center transition ${sideTab === "cables" ? "border-b-2 border-sky-400 text-sky-400" : "text-slate-400 hover:text-white"}`}>Cables ({cables.length})</button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {sideTab === "inspector" && (
                <>
                  {selectedNode ? (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block rounded px-2 py-0.5 text-[11px] font-bold text-white" style={{ backgroundColor: (NODE_TYPE_CONFIG[selectedNode.node_type] || NODE_TYPE_CONFIG.fat).color }}>
                            {selectedNode.id} &bull; {(NODE_TYPE_CONFIG[selectedNode.node_type] || NODE_TYPE_CONFIG.fat).shortLabel}
                          </span>
                          <h3 className="mt-1.5 text-lg font-bold text-white">{selectedNode.name}</h3>
                          <p className="text-xs text-slate-400">{(NODE_TYPE_CONFIG[selectedNode.node_type] || NODE_TYPE_CONFIG.fat).label} &bull; {selectedNode.veng}</p>
                        </div>
                        <button type="button" onClick={() => setFocusCoords([selectedNode.lat, selectedNode.lng])} className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-sky-400 hover:bg-slate-800" title="Zoom to Node"><Crosshair className="h-4 w-4" /></button>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                        <div className="text-xs text-slate-400">Optical Power Level</div>
                        <div className="mt-1 flex items-baseline justify-between">
                          <span className="text-xl font-bold text-white">{selectedNode.optical_power_dbm !== null && selectedNode.optical_power_dbm !== undefined ? `${selectedNode.optical_power_dbm} dBm` : "N/A"}</span>
                          <span className={`text-xs font-semibold ${evaluateOpticalPower(selectedNode.optical_power_dbm, selectedNode.node_type).colorClass}`}>{evaluateOpticalPower(selectedNode.optical_power_dbm, selectedNode.node_type).label}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Splitter Ratio</div><div className="mt-0.5 font-semibold text-white">{selectedNode.splitter_ratio || "None"}</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Ports Used</div><div className="mt-0.5 font-semibold text-white">{selectedNode.used_ports} / {selectedNode.total_ports}</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Status</div><div className="mt-0.5 font-semibold uppercase text-white">{selectedNode.status.replace("_", " ")}</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Uplink / Parent</div><div className="mt-0.5 font-semibold text-white">{selectedNode.parent_node_id || "Root OLT"}</div></div>
                      </div>

                      {linkedCustomer && (
                        <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 p-3 text-xs">
                          <div className="font-semibold text-sky-400">Linked Subscriber</div>
                          <div className="mt-1 font-bold text-white">{linkedCustomer.name} ({linkedCustomer.id})</div>
                          <div className="text-slate-300">{linkedCustomer.phone} &bull; {linkedCustomer.veng}</div>
                        </div>
                      )}

                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-300">Splitters Inside This Box</span>
                          <span className="text-[11px] text-slate-400">{parseBoxSplitters(selectedNode.splitter_ratio, selectedNode.used_ports, selectedNode.total_ports).length} installed</span>
                        </div>
                        <div className="space-y-1.5">
                          {parseBoxSplitters(selectedNode.splitter_ratio, selectedNode.used_ports, selectedNode.total_ports).length === 0 ? (
                            <div className="text-[11px] text-slate-500">No splitters inside yet. Add below (e.g. 1:2, 1:4, 1:8).</div>
                          ) : (
                            parseBoxSplitters(selectedNode.splitter_ratio, selectedNode.used_ports, selectedNode.total_ports).map((sp, idx) => (
                              <div key={`${sp.ratio}-${idx}`} className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
                                <div>
                                  <span className="font-bold text-emerald-400">#{idx + 1} {sp.ratio}</span>
                                  <span className="ml-1.5 text-[10px] text-slate-400">(-{getSingleSplitterLossDb(sp.ratio)} dB)</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button type="button" onClick={() => handleUpdateInsideSplitterUsed(selectedNode, idx, -1)} className="h-5 w-5 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800">-</button>
                                  <span className="min-w-[34px] text-center font-semibold text-white">{sp.used}/{sp.total}</span>
                                  <button type="button" onClick={() => handleUpdateInsideSplitterUsed(selectedNode, idx, 1)} className="h-5 w-5 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800">+</button>
                                  <button type="button" onClick={() => handleRemoveInsideSplitter(selectedNode, idx)} className="ml-1 text-rose-400 hover:text-rose-300" title="Remove Splitter">&times;</button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 pt-1">
                          <select value={newInsideSplitRatio} onChange={(e) => setNewInsideSplitRatio(e.target.value)} className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white">
                            {PRIMARY_SPLITTER_OPTIONS.filter((o) => o !== "None").map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                          <button type="button" onClick={() => handleAddInsideSplitter(selectedNode, newInsideSplitRatio)} className="rounded bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">+ Add Inside Box</button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                          <span>Uplink:</span>
                          {getNodeUplinkChain(selectedNode.id, nodes).map((step, i) => (
                            <span key={step.id} className="inline-flex items-center gap-1">
                              {i > 0 && <span>&rarr;</span>}
                              <button type="button" onClick={() => { setSelectedNode(step); setFocusCoords([step.lat, step.lng]); }} className={`rounded px-1.5 py-0.5 font-semibold ${step.id === selectedNode.id ? "bg-sky-600 text-white" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{step.id}</button>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="text-xs text-slate-400">GPS: <span className="text-slate-200">{selectedNode.lat}, {selectedNode.lng}</span></div>
                      {selectedNode.notes && <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">{selectedNode.notes}</div>}

                      <div className="flex flex-wrap gap-2 pt-2">
                        <button type="button" onClick={() => openEditNodeModal(selectedNode)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"><Edit3 className="h-3.5 w-3.5" /> Edit</button>
                        <button type="button" onClick={() => { setMapMode(mapMode === "move" ? "view" : "move"); setFocusCoords([selectedNode.lat, selectedNode.lng]); }} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${mapMode === "move" ? "bg-amber-500 text-slate-950" : "border border-amber-500/40 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40"}`}><Move className="h-3.5 w-3.5" /> {mapMode === "move" ? "Dragging" : "Move"}</button>
                        {selectedNode.status !== "los_cut" ? (
                          <button type="button" onClick={() => handleQuickToggleNodeStatus(selectedNode, "los_cut")} className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/40">Mark LOS</button>
                        ) : (
                          <button type="button" onClick={() => handleQuickToggleNodeStatus(selectedNode, "online")} className="inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40">Restore</button>
                        )}
                        <button type="button" onClick={() => handleDeleteNode(selectedNode.id)} className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-950 p-2 text-rose-400 hover:bg-rose-950/40" title="Delete Node"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                  ) : selectedCable ? (
                    <div className="space-y-4">
                      <div>
                        <span className="inline-block rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-sky-400">{selectedCable.id}</span>
                        <h3 className="mt-1.5 text-lg font-bold text-white">{selectedCable.name}</h3>
                        <p className="text-xs text-slate-400">{(CABLE_TYPE_CONFIG[selectedCable.cable_type] || CABLE_TYPE_CONFIG.backbone_12).label}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Core Count</div><div className="mt-0.5 font-semibold text-white">{selectedCable.core_count} Core</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">Route Length</div><div className="mt-0.5 font-semibold text-white">{selectedCable.length_meters} m</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">From Node</div><div className="mt-0.5 font-semibold text-white">{selectedCable.from_node_id || "-"}</div></div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5"><div className="text-slate-400">To Node</div><div className="mt-0.5 font-semibold text-white">{selectedCable.to_node_id || "-"}</div></div>
                      </div>
                      {selectedCable.notes && <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">{selectedCable.notes}</div>}
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button type="button" onClick={() => openEditCableModal(selectedCable)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"><Edit3 className="h-3.5 w-3.5" /> Edit</button>
                        <button type="button" onClick={() => setMapMode(mapMode === "move" ? "view" : "move")} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${mapMode === "move" ? "bg-amber-500 text-slate-950" : "border border-amber-500/40 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40"}`}><Move className="h-3.5 w-3.5" /> {mapMode === "move" ? "Editing Route" : "Move / Bend"}</button>
                        {selectedCable.status !== "cut" ? (
                          <button type="button" onClick={() => handleToggleCableStatus(selectedCable, "cut")} className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/40">Mark Cut</button>
                        ) : (
                          <button type="button" onClick={() => handleToggleCableStatus(selectedCable, "active")} className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40">Restore</button>
                        )}
                        <button type="button" onClick={() => handleDeleteCable(selectedCable.id)} className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-rose-400 hover:bg-rose-950/40" title="Delete Cable"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
                      <MapPin className="mb-2 h-8 w-8 text-slate-600" />
                      Click any Node or Fiber Cable on the map to inspect.
                    </div>
                  )}
                </>
              )}

              {sideTab === "nodes" && (
                <div className="space-y-2">
                  {filteredNodes.map((node) => (
                    <button key={node.id} type="button" onClick={() => { setSelectedNode(node); setSelectedCable(null); setFocusCoords([node.lat, node.lng]); setSideTab("inspector"); }} className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-left transition hover:border-sky-500/50">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (NODE_TYPE_CONFIG[node.node_type] || NODE_TYPE_CONFIG.fat).color }} />
                          {node.id} &bull; {node.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{node.veng} &bull; Ports: {node.used_ports}/{node.total_ports}</div>
                      </div>
                      <div className={`text-right text-[11px] font-semibold ${node.status === "los_cut" ? "text-rose-400" : node.status === "warning" ? "text-amber-400" : "text-emerald-400"}`}>
                        {node.optical_power_dbm !== null && node.optical_power_dbm !== undefined ? `${node.optical_power_dbm} dBm` : node.status}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {sideTab === "cables" && (
                <div className="space-y-2">
                  {cables.map((cable) => (
                    <button key={cable.id} type="button" onClick={() => { setSelectedCable(cable); setSelectedNode(null); if (cable.path.length > 0) setFocusCoords(cable.path[0]); setSideTab("inspector"); }} className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-left transition hover:border-sky-500/50">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <span className="inline-block h-2 w-3 rounded" style={{ backgroundColor: (CABLE_TYPE_CONFIG[cable.cable_type] || CABLE_TYPE_CONFIG.backbone_12).color }} />
                          {cable.id} &bull; {cable.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{cable.core_count} Core &bull; {cable.length_meters} m</div>
                      </div>
                      <span className={`text-[11px] font-semibold uppercase ${cable.status === "cut" ? "text-rose-400" : cable.status === "planned" ? "text-amber-400" : "text-emerald-400"}`}>{cable.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {nodeModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveNode} className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 className="text-base font-bold text-white">{editingNodeId ? `Edit Node (${editingNodeId})` : "Add FTTH Optical Node"}</h2>
              <button type="button" onClick={() => setNodeModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Node Type</label>
                  <select value={nodeForm.node_type} onChange={(e) => { const t = e.target.value as FtthNodeType; setNodeForm({ ...nodeForm, node_type: t, total_ports: NODE_TYPE_CONFIG[t].defaultPorts }); }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                    <option value="olt">Central OLT / NOC</option><option value="jc">Joint Closure (JC)</option><option value="fat">Splitter / FAT Box</option><option value="fdb">Coupler / FDB</option><option value="onu">Customer ONU</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Veng / Locality</label>
                  <select value={nodeForm.veng} onChange={(e) => setNodeForm({ ...nodeForm, veng: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                    {SAIHA_VENGS.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Node / Box Name *</label>
                <input type="text" required autoFocus value={nodeForm.name} onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })} placeholder="e.g. College Veng FAT-02" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">Latitude</label><input type="number" step="0.000001" required value={nodeForm.lat} onChange={(e) => setNodeForm({ ...nodeForm, lat: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
                <div><label className="mb-1 block text-xs text-slate-400">Longitude</label><input type="number" step="0.000001" required value={nodeForm.lng} onChange={(e) => setNodeForm({ ...nodeForm, lng: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">Stage 1 Split (Primary)</label><select value={nodeForm.splitter_ratio} onChange={(e) => { const p = e.target.value; const sec = p === "None" ? "None" : nodeForm.secondary_splitter; setNodeForm({ ...nodeForm, splitter_ratio: p, secondary_splitter: sec, total_ports: getSplitterTotalPorts(p, sec, nodeForm.total_ports) }); }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">{PRIMARY_SPLITTER_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
                <div><label className="mb-1 block text-xs text-slate-400">Stage 2 Split (Sub-Split)</label><select disabled={nodeForm.splitter_ratio === "None"} value={nodeForm.secondary_splitter} onChange={(e) => { const s = e.target.value; setNodeForm({ ...nodeForm, secondary_splitter: s, total_ports: getSplitterTotalPorts(nodeForm.splitter_ratio, s, nodeForm.total_ports) }); }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-40">{SECONDARY_SPLITTER_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300">
                <span>Loss: <strong className="text-amber-300">-{getSplitterLossDb(nodeForm.splitter_ratio, nodeForm.secondary_splitter)} dB</strong>{(() => { const pn = nodes.find((n) => n.id === nodeForm.parent_node_id); if (pn?.optical_power_dbm === null || pn?.optical_power_dbm === undefined) return null; const est = Number((pn.optical_power_dbm - getSplitterLossDb(nodeForm.splitter_ratio, nodeForm.secondary_splitter)).toFixed(1)); return <> &bull; Est: <strong className="text-emerald-400">{est} dBm</strong></>; })()}</span>
                {(() => { const pn = nodes.find((n) => n.id === nodeForm.parent_node_id); if (pn?.optical_power_dbm === null || pn?.optical_power_dbm === undefined) return null; const est = String(Number((pn.optical_power_dbm - getSplitterLossDb(nodeForm.splitter_ratio, nodeForm.secondary_splitter)).toFixed(1))); return <button type="button" onClick={() => setNodeForm({ ...nodeForm, optical_power_dbm: est })} className="rounded bg-sky-600/30 px-2 py-0.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-600/50">Use Est. dBm</button>; })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">Total Ports</label><input type="number" min={1} value={nodeForm.total_ports} onChange={(e) => setNodeForm({ ...nodeForm, total_ports: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
                <div><label className="mb-1 block text-xs text-slate-400">Used Ports</label><input type="number" min={0} value={nodeForm.used_ports} onChange={(e) => setNodeForm({ ...nodeForm, used_ports: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">Optical Power (dBm)</label><input type="number" step="0.1" value={nodeForm.optical_power_dbm} onChange={(e) => setNodeForm({ ...nodeForm, optical_power_dbm: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
                <div><label className="mb-1 block text-xs text-slate-400">Status</label><select value={nodeForm.status} onChange={(e) => setNodeForm({ ...nodeForm, status: e.target.value as FtthNodeStatus })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="online">Online / Healthy</option><option value="warning">Warning / High Loss</option><option value="los_cut">LOS / Red Light</option><option value="maintenance">Maintenance</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">Parent Node</label><select value={nodeForm.parent_node_id} onChange={(e) => setNodeForm({ ...nodeForm, parent_node_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="">None (Root)</option>{nodes.filter((n) => n.id !== editingNodeId).map((n) => <option key={n.id} value={n.id}>{n.id} - {n.name}</option>)}</select></div>
                <div><label className="mb-1 block text-xs text-slate-400">Link Customer</label><select value={nodeForm.customer_id} onChange={(e) => setNodeForm({ ...nodeForm, customer_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="">None</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.id} - {c.name}</option>)}</select></div>
              </div>
              <div><label className="mb-1 block text-xs text-slate-400">Notes</label><textarea rows={2} value={nodeForm.notes} onChange={(e) => setNodeForm({ ...nodeForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-800 bg-slate-900 px-5 py-3">
              <button type="button" onClick={() => setNodeModalOpen(false)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button>
              <button type="submit" className="rounded-lg bg-sky-600 px-5 py-2 text-xs font-bold text-white hover:bg-sky-500">{editingNodeId ? "Save Changes" : "Create Node"}</button>
            </div>
          </form>
        </div>
      )}

      {cableModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveCable} className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 className="text-base font-bold text-white">{editingCableId ? `Edit Cable (${editingCableId})` : "Save Fiber Cable Route"}</h2>
              <button type="button" onClick={() => { setCableModalOpen(false); setEditingCableId(null); }} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
              {!editingCableId && <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 px-3 py-2 text-xs text-sky-200">Measured Path: <strong>{draftPath.length} points</strong> &bull; <strong>{draftLengthMeters} meters</strong></div>}
              <div><label className="mb-1 block text-xs text-slate-400">Cable Route Name *</label><input type="text" required autoFocus value={cableForm.name} onChange={(e) => setCableForm({ ...cableForm, name: e.target.value })} placeholder="e.g. JC-01 -> Siahatla Main Feeder" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Cable Type</label>
                  <select value={cableForm.cable_type} onChange={(e) => { const t = e.target.value as FtthCableType; setCableForm({ ...cableForm, cable_type: t, core_count: CABLE_TYPE_CONFIG[t].defaultCores }); }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                    <option value="backbone_24">24-Core Backbone</option><option value="backbone_12">12-Core Feeder</option><option value="distribution_6">6-Core Distribution</option><option value="drop_wire">Drop Wire (1-Core)</option>
                  </select>
                </div>
                <div><label className="mb-1 block text-xs text-slate-400">Core Count</label><input type="number" min={1} value={cableForm.core_count} onChange={(e) => setCableForm({ ...cableForm, core_count: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="mb-1 block text-xs text-slate-400">From Node</label><select value={cableForm.from_node_id} onChange={(e) => setCableForm({ ...cableForm, from_node_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="">Optional</option>{nodes.map((n) => <option key={n.id} value={n.id}>{n.id} - {n.name}</option>)}</select></div>
                <div><label className="mb-1 block text-xs text-slate-400">To Node</label><select value={cableForm.to_node_id} onChange={(e) => setCableForm({ ...cableForm, to_node_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="">Optional</option>{nodes.map((n) => <option key={n.id} value={n.id}>{n.id} - {n.name}</option>)}</select></div>
              </div>
              <div><label className="mb-1 block text-xs text-slate-400">Status</label><select value={cableForm.status} onChange={(e) => setCableForm({ ...cableForm, status: e.target.value as FtthCableStatus })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"><option value="active">Active</option><option value="planned">Planned</option><option value="cut">Fiber Cut</option></select></div>
              <div><label className="mb-1 block text-xs text-slate-400">Notes</label><input type="text" value={cableForm.notes} onChange={(e) => setCableForm({ ...cableForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" /></div>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-800 bg-slate-900 px-5 py-3">
              <button type="button" onClick={() => { setCableModalOpen(false); setEditingCableId(null); }} className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button>
              <button type="submit" className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400">{editingCableId ? "Save Changes" : "Save Cable Route"}</button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
