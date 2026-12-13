import {
  FtthCable,
  FtthCableStatus,
  FtthCableType,
  FtthNode,
  FtthNodeStatus,
  FtthNodeType,
} from "@/types";
import { getSupabaseClient } from "@/lib/supabase/client";

export const SIAHA_CENTER: [number, number] = [22.4899, 92.9812];

const KEYS = {
  nodes: "fnf_saiha_ftth_nodes_v4",
  cables: "fnf_saiha_ftth_cables_v4",
};

const DEFAULT_NODES: FtthNode[] = [
  {
    id: "OLT-01",
    name: "Central NOC / Main OLT",
    node_type: "olt",
    veng: "Bazar Veng",
    lat: 22.4902,
    lng: 92.9815,
    splitter_ratio: "None",
    total_ports: 16,
    used_ports: 4,
    optical_power_dbm: 4.5,
    status: "online",
    parent_node_id: null,
    customer_id: null,
    notes: "Main 10G EPON/GPON OLT Server - Bazar Veng Hub",
    created_at: new Date().toISOString(),
  },
  {
    id: "JC-01",
    name: "New Saiha Main JC-01",
    node_type: "jc",
    veng: "New Saiha West",
    lat: 22.4918,
    lng: 92.9788,
    splitter_ratio: "None",
    total_ports: 24,
    used_ports: 12,
    optical_power_dbm: -12.4,
    status: "online",
    parent_node_id: "OLT-01",
    customer_id: null,
    notes: "24-Core Pole Joint Closure near Bazar Complex",
    created_at: new Date().toISOString(),
  },
  {
    id: "FAT-01",
    name: "College Veng FAT-01",
    node_type: "fat",
    veng: "College Veng",
    lat: 22.4872,
    lng: 92.9835,
    splitter_ratio: "1:8",
    total_ports: 8,
    used_ports: 5,
    optical_power_dbm: -18.5,
    status: "online",
    parent_node_id: "OLT-01",
    customer_id: null,
    notes: "1:8 Splitter Box near Govt College Gate",
    created_at: new Date().toISOString(),
  },
  {
    id: "FAT-02",
    name: "Meisatla FAT-01",
    node_type: "fat",
    veng: "Meisatla",
    lat: 22.4931,
    lng: 92.9765,
    splitter_ratio: "1:16",
    total_ports: 16,
    used_ports: 9,
    optical_power_dbm: -21.2,
    status: "warning",
    parent_node_id: "JC-01",
    customer_id: null,
    notes: "1:16 Splitter Box near Presbyterian Church",
    created_at: new Date().toISOString(),
  },
  {
    id: "ONU-01",
    name: "Lalmuanpuia ONU",
    node_type: "onu",
    veng: "College Veng",
    lat: 22.4865,
    lng: 92.9844,
    splitter_ratio: "None",
    total_ports: 1,
    used_ports: 1,
    optical_power_dbm: -19.8,
    status: "online",
    parent_node_id: "FAT-01",
    customer_id: "003FNF001",
    notes: "Drop wire 120m from FAT-01",
    created_at: new Date().toISOString(),
  },
];

const DEFAULT_CABLES: FtthCable[] = [
  {
    id: "CAB-01",
    name: "Bazar NOC -> New Saiha Backbone",
    cable_type: "backbone_24",
    core_count: 24,
    from_node_id: "OLT-01",
    to_node_id: "JC-01",
    path: [
      [22.4902, 92.9815],
      [22.491, 92.9801],
      [22.4918, 92.9788],
    ],
    length_meters: 330,
    status: "active",
    notes: "24-Core Main Aerial Backbone",
    created_at: new Date().toISOString(),
  },
  {
    id: "CAB-02",
    name: "Bazar NOC -> College Veng Line",
    cable_type: "backbone_12",
    core_count: 12,
    from_node_id: "OLT-01",
    to_node_id: "FAT-01",
    path: [
      [22.4902, 92.9815],
      [22.4888, 92.9824],
      [22.4872, 92.9835],
    ],
    length_meters: 390,
    status: "active",
    notes: "12-Core Feeder Cable",
    created_at: new Date().toISOString(),
  },
  {
    id: "CAB-03",
    name: "New Saiha JC -> Meisatla Line",
    cable_type: "distribution_6",
    core_count: 6,
    from_node_id: "JC-01",
    to_node_id: "FAT-02",
    path: [
      [22.4918, 92.9788],
      [22.4925, 92.9776],
      [22.4931, 92.9765],
    ],
    length_meters: 280,
    status: "active",
    notes: "6-Core Distribution Cable",
    created_at: new Date().toISOString(),
  },
  {
    id: "CAB-04",
    name: "FAT-01 -> Lalmuanpuia Drop",
    cable_type: "drop_wire",
    core_count: 1,
    from_node_id: "FAT-01",
    to_node_id: "ONU-01",
    path: [
      [22.4872, 92.9835],
      [22.4865, 92.9844],
    ],
    length_meters: 120,
    status: "active",
    notes: "Single Core FTTH Drop Wire",
    created_at: new Date().toISOString(),
  },
];

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const raw = localStorage.getItem(key);
  if (!raw || raw === "[]") {
    localStorage.setItem(key, JSON.stringify(fallback));
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw) as T;
    if (Array.isArray(parsed) && parsed.length === 0) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

export function generateFtthId(prefix: string, existingIds: string[]): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`, "i");
  for (const id of existingIds) {
    const match = id.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(2, "0")}`;
}

export function calculatePathLengthMeters(path: [number, number][]): number {
  if (path.length < 2) return 0;
  const R = 6371000;
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [lat1, lon1] = path[i];
    const [lat2, lon2] = path[i + 1];
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    total += R * c;
  }
  return Math.round(total);
}

export function evaluateOpticalPower(
  dbm: number | null | undefined,
  nodeType: FtthNodeType
): { label: string; colorClass: string } {
  if (dbm === null || dbm === undefined || Number.isNaN(dbm)) {
    return { label: "No Reading", colorClass: "text-slate-400" };
  }
  if (nodeType === "olt") {
    return dbm >= 0
      ? { label: "TX Strong", colorClass: "text-emerald-400" }
      : { label: "TX Low", colorClass: "text-amber-400" };
  }
  if (dbm >= -23) {
    return { label: "Optimal Signal", colorClass: "text-emerald-400" };
  }
  if (dbm >= -26.5) {
    return { label: "High Loss / Check", colorClass: "text-amber-400" };
  }
  return { label: "Critical / LOS", colorClass: "text-rose-400" };
}

export const NODE_TYPE_CONFIG: Record<
  FtthNodeType,
  { label: string; shortLabel: string; color: string; prefix: string; defaultPorts: number }
> = {
  olt: { label: "Central OLT / NOC Hub", shortLabel: "OLT", color: "#3b82f6", prefix: "OLT-", defaultPorts: 16 },
  jc: { label: "Joint Closure (JC)", shortLabel: "JC", color: "#a855f7", prefix: "JC-", defaultPorts: 24 },
  fat: { label: "Optical Splitter / FAT", shortLabel: "FAT", color: "#10b981", prefix: "FAT-", defaultPorts: 8 },
  fdb: { label: "Coupler / FDB Box", shortLabel: "FDB", color: "#06b6d4", prefix: "FDB-", defaultPorts: 8 },
  onu: { label: "Customer ONU", shortLabel: "ONU", color: "#f59e0b", prefix: "ONU-", defaultPorts: 1 },
};

export const CABLE_TYPE_CONFIG: Record<
  FtthCableType,
  { label: string; color: string; weight: number; defaultCores: number; dashArray?: string }
> = {
  backbone_24: { label: "24-Core Main Backbone", color: "#ef4444", weight: 5, defaultCores: 24 },
  backbone_12: { label: "12-Core Feeder Backbone", color: "#3b82f6", weight: 4, defaultCores: 12 },
  distribution_6: { label: "6-Core Distribution", color: "#10b981", weight: 3, defaultCores: 6 },
  drop_wire: { label: "Customer Drop Wire", color: "#f59e0b", weight: 2, defaultCores: 1, dashArray: "6, 6" },
};

function isValidNode(item: unknown): item is FtthNode {
  if (!item || typeof item !== "object") return false;
  const n = item as Partial<FtthNode>;
  return (
    typeof n.id === "string" &&
    typeof n.name === "string" &&
    typeof n.node_type === "string" &&
    n.node_type in NODE_TYPE_CONFIG &&
    typeof n.lat === "number" &&
    typeof n.lng === "number" &&
    typeof n.veng === "string"
  );
}

function isValidCable(item: unknown): item is FtthCable {
  if (!item || typeof item !== "object") return false;
  const c = item as Partial<FtthCable>;
  return (
    typeof c.id === "string" &&
    typeof c.name === "string" &&
    typeof c.cable_type === "string" &&
    c.cable_type in CABLE_TYPE_CONFIG &&
    Array.isArray(c.path)
  );
}

export async function fetchFtthNodes(): Promise<FtthNode[]> {
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("ftth_nodes")
        .select("*")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        const valid = data.filter(isValidNode);
        if (valid.length > 0) {
          writeLocal(KEYS.nodes, valid);
          return valid;
        }
      }
    }
  } catch (err) {
    console.warn("Supabase ftth_nodes fallback to local:", err);
  }
  return readLocal<FtthNode[]>(KEYS.nodes, DEFAULT_NODES);
}

export async function createFtthNode(input: {
  name: string;
  node_type: FtthNodeType;
  veng: string;
  lat: number;
  lng: number;
  splitter_ratio?: string;
  total_ports: number;
  used_ports: number;
  optical_power_dbm?: number | null;
  status: FtthNodeStatus;
  parent_node_id?: string | null;
  customer_id?: string | null;
  notes?: string;
}): Promise<{ nodes: FtthNode[]; created: FtthNode; supabaseError?: string }> {
  const existing = await fetchFtthNodes();
  const prefix = NODE_TYPE_CONFIG[input.node_type].prefix;
  const newNode: FtthNode = {
    id: generateFtthId(prefix, existing.map((n) => n.id)),
    name: input.name.trim(),
    node_type: input.node_type,
    veng: input.veng,
    lat: Number(input.lat.toFixed(6)),
    lng: Number(input.lng.toFixed(6)),
    splitter_ratio: input.splitter_ratio || "None",
    total_ports: input.total_ports,
    used_ports: input.used_ports,
    optical_power_dbm:
      input.optical_power_dbm === undefined || input.optical_power_dbm === null
        ? null
        : Number(input.optical_power_dbm),
    status: input.status,
    parent_node_id: input.parent_node_id || null,
    customer_id: input.customer_id || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  let supabaseError: string | undefined;
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("ftth_nodes").insert(newNode);
      if (error) supabaseError = error.message;
    }
  } catch (err) {
    supabaseError = String(err);
  }

  const updated = [...existing, newNode];
  writeLocal(KEYS.nodes, updated);
  return { nodes: updated, created: newNode, supabaseError };
}

export async function updateFtthNode(
  id: string,
  updates: Partial<Omit<FtthNode, "id" | "created_at">>
): Promise<FtthNode[]> {
  const existing = await fetchFtthNodes();
  const updated = existing.map((n) => (n.id === id ? { ...n, ...updates } : n));
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("ftth_nodes").update(updates).eq("id", id);
    }
  } catch (err) {
    console.warn("Supabase update ftth_nodes failed, saved locally:", err);
  }
  writeLocal(KEYS.nodes, updated);
  return updated;
}

export async function deleteFtthNode(id: string): Promise<FtthNode[]> {
  const existing = await fetchFtthNodes();
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("ftth_nodes").delete().eq("id", id);
    }
  } catch (err) {
    console.warn("Supabase delete ftth_nodes failed, deleted locally:", err);
  }
  const filtered = existing.filter((n) => n.id !== id);
  writeLocal(KEYS.nodes, filtered);
  return filtered;
}

export async function fetchFtthCables(): Promise<FtthCable[]> {
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("ftth_cables")
        .select("*")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        const valid = data.filter(isValidCable);
        if (valid.length > 0) {
          writeLocal(KEYS.cables, valid);
          return valid;
        }
      }
    }
  } catch (err) {
    console.warn("Supabase ftth_cables fallback to local:", err);
  }
  return readLocal<FtthCable[]>(KEYS.cables, DEFAULT_CABLES);
}

export async function createFtthCable(input: {
  name: string;
  cable_type: FtthCableType;
  core_count: number;
  from_node_id?: string | null;
  to_node_id?: string | null;
  path: [number, number][];
  status: FtthCableStatus;
  notes?: string;
}): Promise<{ cables: FtthCable[]; created: FtthCable; supabaseError?: string }> {
  const existing = await fetchFtthCables();
  const length_meters = calculatePathLengthMeters(input.path);
  const newCable: FtthCable = {
    id: generateFtthId("CAB-", existing.map((c) => c.id)),
    name: input.name.trim(),
    cable_type: input.cable_type,
    core_count: input.core_count,
    from_node_id: input.from_node_id || null,
    to_node_id: input.to_node_id || null,
    path: input.path,
    length_meters,
    status: input.status,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  let supabaseError: string | undefined;
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("ftth_cables").insert(newCable);
      if (error) supabaseError = error.message;
    }
  } catch (err) {
    supabaseError = String(err);
  }

  const updated = [...existing, newCable];
  writeLocal(KEYS.cables, updated);
  return { cables: updated, created: newCable, supabaseError };
}

export async function updateFtthCable(
  id: string,
  updates: Partial<Omit<FtthCable, "id" | "created_at">>
): Promise<FtthCable[]> {
  const existing = await fetchFtthCables();
  const computedUpdates = {
    ...updates,
    ...(updates.path ? { length_meters: calculatePathLengthMeters(updates.path) } : {}),
  };
  const updated = existing.map((c) => (c.id === id ? { ...c, ...computedUpdates } : c));
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("ftth_cables").update(computedUpdates).eq("id", id);
    }
  } catch (err) {
    console.warn("Supabase update ftth_cables failed, saved locally:", err);
  }
  writeLocal(KEYS.cables, updated);
  return updated;
}

export async function updateFtthCableStatus(
  id: string,
  status: FtthCableStatus
): Promise<FtthCable[]> {
  return updateFtthCable(id, { status });
}

export async function deleteFtthCable(id: string): Promise<FtthCable[]> {
  const existing = await fetchFtthCables();
  try {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("ftth_cables").delete().eq("id", id);
    }
  } catch (err) {
    console.warn("Supabase delete ftth_cables failed, deleted locally:", err);
  }
  const filtered = existing.filter((c) => c.id !== id);
  writeLocal(KEYS.cables, filtered);
  return filtered;
}
export const PRIMARY_SPLITTER_OPTIONS = [
  "None", "1:2", "1:4", "1:8", "1:16", "1:32",
  "Coupler 50/50", "Coupler 30/70", "Coupler 20/80", "Coupler 10/90",
];

export const SECONDARY_SPLITTER_OPTIONS = ["None", "1:2", "1:4", "1:8", "1:16", "1:32"];

const SPLITTER_LOSS_DB: Record<string, number> = {
  None: 0, "1:2": 3.5, "1:4": 7.2, "1:8": 10.5, "1:16": 14.0, "1:32": 17.5,
  "Coupler 50/50": 3.5, "Coupler 30/70": 5.5, "Coupler 20/80": 7.2, "Coupler 10/90": 10.5,
};

function parseSingleSplitCount(opt: string): number {
  if (opt.startsWith("1:")) {
    const n = parseInt(opt.slice(2), 10);
    return Number.isFinite(n) ? n : 1;
  }
  if (opt.startsWith("Coupler")) return 2;
  return 0;
}

export function parseCascadedSplitter(ratio?: string | null): { primary: string; secondary: string } {
  if (!ratio || ratio === "None") return { primary: "None", secondary: "None" };
  const parts = ratio.split(/\s*(?:\+|→|->)\s*/);
  return { primary: parts[0] || "None", secondary: parts[1] || "None" };
}

export function formatCascadedSplitter(primary: string, secondary: string): string {
  if (!primary || primary === "None") return "None";
  if (!secondary || secondary === "None") return primary;
  return `${primary} + ${secondary}`;
}

export function getSplitterLossDb(primary: string, secondary: string): number {
  const l1 = SPLITTER_LOSS_DB[primary] || 0;
  const l2 = primary !== "None" ? (SPLITTER_LOSS_DB[secondary] || 0) : 0;
  return Number((l1 + l2).toFixed(1));
}

export function getSplitterTotalPorts(primary: string, secondary: string, fallback: number): number {
  const c1 = parseSingleSplitCount(primary);
  if (c1 <= 0) return fallback;
  const c2 = parseSingleSplitCount(secondary);
  return c2 > 0 ? c1 * c2 : c1;
}

export function getNodeUplinkChain(nodeId: string, allNodes: FtthNode[]): FtthNode[] {
  const chain: FtthNode[] = [];
  const visited = new Set<string>();
  let curr = allNodes.find((n) => n.id === nodeId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parent_node_id ? allNodes.find((n) => n.id === curr!.parent_node_id) : undefined;
  }
  return chain;
}

export interface BoxSplitterItem {
  ratio: string;
  used: number;
  total: number;
  stage: number;
}

export function getSingleSplitterLossDb(ratio: string): number {
  return SPLITTER_LOSS_DB[ratio] || 0;
}

export function parseBoxSplitters(
  ratioStr?: string | null,
  fallbackUsed = 0,
  fallbackTotal = 8
): BoxSplitterItem[] {
  if (!ratioStr || ratioStr === "None") return [];
  const parts = ratioStr.split(/\s*(?:,|\+|→|->)\s*/).filter(Boolean);
  return parts.map((raw, idx) => {
    const m = raw.trim().match(/^(.+?)\((\d+)\/(\d+)\)$/);
    if (m) {
      return {
        ratio: m[1].trim(),
        used: parseInt(m[2], 10),
        total: parseInt(m[3], 10),
        stage: idx + 1,
      };
    }
    const ratio = raw.trim();
    const total = parseSingleSplitCount(ratio) || fallbackTotal || 8;
    const used = idx === 0 ? Math.min(fallbackUsed, total) : 0;
    return { ratio, used, total, stage: idx + 1 };
  });
}

export function formatBoxSplitters(items: BoxSplitterItem[]): string {
  if (items.length === 0) return "None";
  return items.map((it) => `${it.ratio}(${it.used}/${it.total})`).join(", ");
}

export function summarizeBoxPorts(items: BoxSplitterItem[]): { totalPorts: number; usedPorts: number } {
  return items.reduce(
    (acc, it) => ({ totalPorts: acc.totalPorts + it.total, usedPorts: acc.usedPorts + it.used }),
    { totalPorts: 0, usedPorts: 0 }
  );
}
