"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { FtthCable, FtthNode } from "@/types";
import {
  CABLE_TYPE_CONFIG,
  NODE_TYPE_CONFIG,
  SIAHA_CENTER,
  evaluateOpticalPower,
} from "@/lib/services/ftth-store";

export type MapMode = "view" | "add_node" | "draw_cable" | "move";
export type BaseLayerType = "street" | "satellite";

interface FtthMapProps {
  nodes: FtthNode[];
  cables: FtthCable[];
  mapMode: MapMode;
  baseLayer: BaseLayerType;
  draftPath: [number, number][];
  previewPoint?: [number, number] | null;
  selectedNodeId?: string | null;
  selectedCableId?: string | null;
  focusCoords?: [number, number] | null;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectNode?: (node: FtthNode) => void;
  onSelectCable?: (cable: FtthCable) => void;
  onMoveNode?: (nodeId: string, lat: number, lng: number) => void;
  onUpdateCablePath?: (cableId: string, newPath: [number, number][]) => void;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function FtthMap({
  nodes,
  cables,
  mapMode,
  baseLayer,
  draftPath,
  previewPoint,
  selectedNodeId,
  selectedCableId,
  focusCoords,
  onMapClick,
  onSelectNode,
  onSelectCable,
  onMoveNode,
  onUpdateCablePath,
}: FtthMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const cableLayerRef = useRef<L.LayerGroup | null>(null);
  const editCableLayerRef = useRef<L.LayerGroup | null>(null);
  const nodeLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const previewLayerRef = useRef<L.LayerGroup | null>(null);

  const mapModeRef = useRef<MapMode>(mapMode);
  const onMapClickRef = useRef(onMapClick);
  const onSelectNodeRef = useRef(onSelectNode);
  const onSelectCableRef = useRef(onSelectCable);
  const onMoveNodeRef = useRef(onMoveNode);
  const onUpdateCablePathRef = useRef(onUpdateCablePath);

  useEffect(() => {
    mapModeRef.current = mapMode;
    if (mapRef.current) mapRef.current.invalidateSize({ pan: false });
  }, [mapMode]);

  useEffect(() => { onMapClickRef.current = onMapClick; }, [onMapClick]);
  useEffect(() => { onSelectNodeRef.current = onSelectNode; }, [onSelectNode]);
  useEffect(() => { onSelectCableRef.current = onSelectCable; }, [onSelectCable]);
  useEffect(() => { onMoveNodeRef.current = onMoveNode; }, [onMoveNode]);
  useEffect(() => { onUpdateCablePathRef.current = onUpdateCablePath; }, [onUpdateCablePath]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { center: SIAHA_CENTER, zoom: 15, maxZoom: 21, zoomControl: true, renderer: L.canvas({ tolerance: 14 }) });
    tileGroupRef.current = L.layerGroup().addTo(map);
    cableLayerRef.current = L.layerGroup().addTo(map);
    editCableLayerRef.current = L.layerGroup().addTo(map);
    draftLayerRef.current = L.layerGroup().addTo(map);
    previewLayerRef.current = L.layerGroup().addTo(map);
    nodeLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if ((mapModeRef.current === "add_node" || mapModeRef.current === "draw_cable") && onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    const timer = setTimeout(() => map.invalidateSize({ pan: false }), 200);

    return () => {
      clearTimeout(timer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = tileGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (baseLayer === "satellite") {
      L.tileLayer("https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
        subdomains: ["0", "1", "2", "3"],
        attribution: "Map data &copy; Google",
        maxNativeZoom: 19,
        maxZoom: 21,
      }).addTo(group);
    } else {
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxNativeZoom: 19,
        maxZoom: 21,
      }).addTo(group);
    }
  }, [baseLayer]);

  useEffect(() => {
    if (mapRef.current && focusCoords) {
      mapRef.current.flyTo(focusCoords, 17, { duration: 0.6 });
    }
  }, [focusCoords]);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor =
      mapMode === "add_node" || mapMode === "draw_cable" ? "crosshair" : "grab";
  }, [mapMode]);
  useEffect(() => {
    const layer = cableLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const cable of cables) {
      if (!cable.path || cable.path.length < 2) continue;
      const cfg = CABLE_TYPE_CONFIG[cable.cable_type] || CABLE_TYPE_CONFIG.backbone_12;
      const isSelected = selectedCableId === cable.id;
      const isCut = cable.status === "cut";
      const isPlanned = cable.status === "planned";

      const polyline = L.polyline(cable.path as L.LatLngExpression[], {
        color: isCut ? "#f43f5e" : isSelected ? "#38bdf8" : cfg.color,
        weight: isSelected ? cfg.weight + 2 : isCut ? cfg.weight + 1 : cfg.weight,
        opacity: isPlanned ? 0.55 : 0.9,
        dashArray: isCut ? "8, 8" : isPlanned ? "4, 8" : cfg.dashArray,
      });

      const statusBadge =
        cable.status === "cut"
          ? `<span style="color:#fb7185;font-weight:700;">FIBER CUT</span>`
          : cable.status === "planned"
          ? `<span style="color:#fbbf24;font-weight:600;">PLANNED</span>`
          : `<span style="color:#34d399;font-weight:600;">ACTIVE</span>`;

      polyline.bindTooltip(
        `<div style="font-size:11px;"><strong>${escapeHtml(cable.id)}</strong> - ${escapeHtml(cable.name)}<br/>${escapeHtml(cfg.label)} (${cable.core_count}C) &bull; ${cable.length_meters}m${mapMode === "move" ? "<br/><span style='color:#fbbf24;'>Click to edit bends</span>" : ""}</div>`,
        { sticky: true }
      );

      if (mapMode !== "move") {
        polyline.bindPopup(
          `<div style="min-width:190px;font-size:12px;line-height:1.5;"><div style="font-weight:700;font-size:13px;">${escapeHtml(cable.name)}</div><div style="color:#94a3b8;font-size:11px;margin-bottom:6px;">${escapeHtml(cable.id)} &bull; ${escapeHtml(cfg.label)}</div><div>Cores: <strong>${cable.core_count} Core</strong></div><div>Length: <strong>${cable.length_meters} m</strong></div><div>Status: ${statusBadge}</div></div>`
        );
      }

      polyline.on("click", (e) => {
        if ((mapModeRef.current === "view" || mapModeRef.current === "move") && onSelectCableRef.current) {
          L.DomEvent.stopPropagation(e);
          onSelectCableRef.current(cable);
        }
      });

      polyline.addTo(layer);
    }
  }, [cables, selectedCableId, mapMode]);

  useEffect(() => {
    const layer = editCableLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (mapMode !== "move" || !selectedCableId) return;
    const cable = cables.find((c) => c.id === selectedCableId);
    if (!cable || !cable.path || cable.path.length < 2) return;

    cable.path.forEach(([lat, lng], idx) => {
      const vertexIcon = L.divIcon({
        className: "ftth-div-icon",
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:#38bdf8;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.8);cursor:move;"></div>`,
      });
      const vMarker = L.marker([lat, lng], { icon: vertexIcon, draggable: true });
      vMarker.bindTooltip(cable.path.length > 2 ? "Drag point • Right-click remove" : "Drag endpoint", { direction: "top" });
      vMarker.on("dragend", () => {
        const pos = vMarker.getLatLng();
        const nextPath: [number, number][] = cable.path.map((pt, i) =>
          i === idx ? [Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6))] : pt
        );
        onUpdateCablePathRef.current?.(cable.id, nextPath);
      });
      vMarker.on("contextmenu", (e) => {
        L.DomEvent.stopPropagation(e);
        if (cable.path.length > 2) {
          onUpdateCablePathRef.current?.(cable.id, cable.path.filter((_, i) => i !== idx));
        }
      });
      vMarker.addTo(layer);
    });

    for (let i = 0; i < cable.path.length - 1; i++) {
      const [lat1, lng1] = cable.path[i];
      const [lat2, lng2] = cable.path[i + 1];
      const midIcon = L.divIcon({
        className: "ftth-div-icon",
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:rgba(15,23,42,0.9);border:1.5px solid #fbbf24;color:#fbbf24;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;cursor:grab;">+</div>`,
      });
      const midMarker = L.marker([(lat1 + lat2) / 2, (lng1 + lng2) / 2], { icon: midIcon, draggable: true });
      midMarker.bindTooltip("Drag '+' to add bend", { direction: "top" });
      midMarker.on("dragend", () => {
        const pos = midMarker.getLatLng();
        const nextPath: [number, number][] = [
          ...cable.path.slice(0, i + 1),
          [Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6))],
          ...cable.path.slice(i + 1),
        ];
        onUpdateCablePathRef.current?.(cable.id, nextPath);
      });
      midMarker.addTo(layer);
    }
  }, [cables, selectedCableId, mapMode]);
  useEffect(() => {
    const layer = nodeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    const isMoveMode = mapMode === "move";

    for (const node of nodes) {
      if (!Number.isFinite(node.lat) || !Number.isFinite(node.lng)) continue;
      const cfg = NODE_TYPE_CONFIG[node.node_type] || NODE_TYPE_CONFIG.fat;
      const isSelected = selectedNodeId === node.id;
      const isLos = node.status === "los_cut";
      const isWarn = node.status === "warning" || node.status === "maintenance";
      const powerInfo = evaluateOpticalPower(node.optical_power_dbm, node.node_type);

      const borderColor = isMoveMode ? "#fbbf24" : isLos ? "#f43f5e" : isSelected ? "#ffffff" : isWarn ? "#fbbf24" : "#0f172a";
      const bgColor = isLos ? "#e11d48" : cfg.color;
      const size = node.node_type === "olt" ? 34 : node.node_type === "onu" ? 24 : 28;

      const icon = L.divIcon({
        className: "ftth-div-icon",
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: `<div class="${isLos ? "ftth-los-marker" : ""}" style="width:${size}px;height:${size}px;border-radius:${node.node_type === "jc" ? "6px" : "9999px"};background:${bgColor};border:${isSelected || isMoveMode ? "3px" : "2px"} solid ${borderColor};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:${node.node_type === "onu" ? "9px" : "10px"};box-shadow:0 3px 10px rgba(0,0,0,0.6);cursor:${isMoveMode ? "move" : "pointer"};">${escapeHtml(cfg.shortLabel)}</div>`,
      });

      const marker = L.marker([node.lat, node.lng], { icon, draggable: isMoveMode });
      const powerStr = node.optical_power_dbm !== null && node.optical_power_dbm !== undefined ? `${node.optical_power_dbm} dBm` : "N/A";

      marker.bindTooltip(
        `<div style="font-size:11px;"><strong>${escapeHtml(node.id)}</strong> (${escapeHtml(node.veng)})<br/>${escapeHtml(node.name)}<br/>${isMoveMode ? "<strong style='color:#fbbf24;'>Drag to Move</strong>" : `Power: <strong>${powerStr}</strong> &bull; Ports: ${node.used_ports}/${node.total_ports}`}</div>`,
        { direction: "top", offset: [0, -10] }
      );

      if (!isMoveMode) {
        marker.bindPopup(
          `<div style="min-width:210px;font-size:12px;line-height:1.5;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><strong style="font-size:13px;">${escapeHtml(node.name)}</strong><span style="background:${bgColor};color:#fff;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;">${escapeHtml(node.id)}</span></div><div style="color:#94a3b8;font-size:11px;margin-bottom:6px;">${escapeHtml(cfg.label)} &bull; ${escapeHtml(node.veng)}</div><div>Optical Power: <strong>${powerStr}</strong> (${escapeHtml(powerInfo.label)})</div><div>Splitter: <strong>${escapeHtml(node.splitter_ratio || "None")}</strong></div><div>Ports: <strong>${node.used_ports} / ${node.total_ports}</strong></div>${node.customer_id ? `<div>Customer: <strong style="color:#38bdf8;">${escapeHtml(node.customer_id)}</strong></div>` : ""}</div>`
        );
      }

      marker.on("dragend", () => {
        if (mapModeRef.current === "move" && onMoveNodeRef.current) {
          const pos = marker.getLatLng();
          onMoveNodeRef.current(node.id, Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
        }
      });

      marker.on("click", (e) => {
        if (mapModeRef.current === "draw_cable" && onMapClickRef.current) {
          L.DomEvent.stopPropagation(e);
          onMapClickRef.current(node.lat, node.lng);
          return;
        }
        if ((mapModeRef.current === "view" || mapModeRef.current === "move") && onSelectNodeRef.current) {
          onSelectNodeRef.current(node);
        }
      });

      marker.addTo(layer);
    }
  }, [nodes, selectedNodeId, mapMode]);

  useEffect(() => {
    const layer = draftLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (draftPath.length === 0) return;
    if (draftPath.length >= 2) {
      L.polyline(draftPath as L.LatLngExpression[], { color: "#38bdf8", weight: 4, dashArray: "6, 6", opacity: 0.95 }).addTo(layer);
    }
    draftPath.forEach(([lat, lng], idx) => {
      L.circleMarker([lat, lng], { radius: idx === 0 ? 6 : 5, color: "#ffffff", weight: 2, fillColor: "#38bdf8", fillOpacity: 1 }).addTo(layer);
    });
  }, [draftPath]);

  useEffect(() => {
    const layer = previewLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!previewPoint) return;
    L.circleMarker(previewPoint, { radius: 8, color: "#ffffff", weight: 3, fillColor: "#10b981", fillOpacity: 1 }).addTo(layer);
  }, [previewPoint]);

  return (
    <div
      ref={containerRef}
      className="ftth-map-root h-full w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
      style={{ minHeight: "520px" }}
    />
  );
}
