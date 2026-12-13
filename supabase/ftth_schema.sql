-- ============================================================================
-- FNF SAIHA INTERNET - FTTH / GIS OPTICAL NETWORK MAP SCHEMA (CLEAN RESET)
-- ============================================================================

DROP TABLE IF EXISTS public.ftth_cables;
DROP TABLE IF EXISTS public.ftth_nodes;

CREATE TABLE public.ftth_nodes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    node_type TEXT NOT NULL CHECK (node_type IN ('olt', 'jc', 'fat', 'fdb', 'onu')),
    veng TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    splitter_ratio TEXT DEFAULT 'None',
    total_ports INTEGER NOT NULL DEFAULT 8,
    used_ports INTEGER NOT NULL DEFAULT 0,
    optical_power_dbm DOUBLE PRECISION,
    status TEXT NOT NULL CHECK (status IN ('online', 'warning', 'los_cut', 'maintenance')) DEFAULT 'online',
    parent_node_id TEXT,
    customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.ftth_cables (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cable_type TEXT NOT NULL CHECK (cable_type IN ('backbone_24', 'backbone_12', 'distribution_6', 'drop_wire')),
    core_count INTEGER NOT NULL DEFAULT 12,
    from_node_id TEXT,
    to_node_id TEXT,
    path JSONB NOT NULL,
    length_meters DOUBLE PRECISION DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('active', 'cut', 'planned')) DEFAULT 'active',
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.ftth_nodes DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.ftth_cables DISABLE ROW LEVEL SECURITY;

INSERT INTO public.ftth_nodes (id, name, node_type, veng, lat, lng, splitter_ratio, total_ports, used_ports, optical_power_dbm, status, parent_node_id, customer_id, notes) VALUES
('OLT-01', 'Central NOC / Main OLT', 'olt', 'Bazar Veng', 22.4902, 92.9815, 'None', 16, 4, 4.5, 'online', NULL, NULL, 'Main 10G EPON/GPON OLT Server - Bazar Veng Hub'),
('JC-01', 'New Saiha Main JC-01', 'jc', 'New Saiha West', 22.4918, 92.9788, 'None', 24, 12, -12.4, 'online', 'OLT-01', NULL, '24-Core Pole Joint Closure near Bazar Complex'),
('FAT-01', 'College Veng FAT-01', 'fat', 'College Veng', 22.4872, 92.9835, '1:8', 8, 5, -18.5, 'online', 'OLT-01', NULL, '1:8 Splitter Box near Govt College Gate'),
('FAT-02', 'Meisatla FAT-01', 'fat', 'Meisatla', 22.4931, 92.9765, '1:16', 16, 9, -21.2, 'warning', 'JC-01', NULL, '1:16 Splitter Box near Presbyterian Church'),
('ONU-01', 'Lalmuanpuia ONU', 'onu', 'College Veng', 22.4865, 92.9844, 'None', 1, 1, -19.8, 'online', 'FAT-01', '003FNF001', 'Drop wire 120m from FAT-01')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ftth_cables (id, name, cable_type, core_count, from_node_id, to_node_id, path, length_meters, status, notes) VALUES
('CAB-01', 'Bazar NOC -> New Saiha Backbone', 'backbone_24', 24, 'OLT-01', 'JC-01', '[[22.4902, 92.9815], [22.4910, 92.9801], [22.4918, 92.9788]]'::jsonb, 330, 'active', '24-Core Main Aerial Backbone'),
('CAB-02', 'Bazar NOC -> College Veng Line', 'backbone_12', 12, 'OLT-01', 'FAT-01', '[[22.4902, 92.9815], [22.4888, 92.9824], [22.4872, 92.9835]]'::jsonb, 390, 'active', '12-Core Feeder Cable'),
('CAB-03', 'New Saiha JC -> Meisatla Line', 'distribution_6', 6, 'JC-01', 'FAT-02', '[[22.4918, 92.9788], [22.4925, 92.9776], [22.4931, 92.9765]]'::jsonb, 280, 'active', '6-Core Distribution Cable'),
('CAB-04', 'FAT-01 -> Lalmuanpuia Drop', 'drop_wire', 1, 'FAT-01', 'ONU-01', '[[22.4872, 92.9835], [22.4865, 92.9844]]'::jsonb, 120, 'active', 'Single Core FTTH Drop Wire')
ON CONFLICT (id) DO NOTHING;