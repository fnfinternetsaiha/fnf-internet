export type UserRole = "super_admin" | "desk_manager" | "technician" | "accountant";

export interface StaffPermissions {
  can_manage_customers: boolean;
  can_approve_payments: boolean;
  can_track_complaints: boolean;
  can_view_finance: boolean;
  can_manage_recharge: boolean;
  can_manage_staff: boolean;
}

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: UserRole;
  permissions: StaffPermissions;
  is_active: boolean;
  assigned_veng?: string[];
  created_at: string;
}

export interface MonthlyRecord {
  month: string;
  status: "paid" | "due" | "upcoming";
  amount: number;
  paidDate?: string;
  txnId?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  veng: string;
  address_detail: string;
  plan_id: string;
  monthly_charge: number;
  onu_mac?: string;
  photo_url?: string;
  aadhar_url?: string;
  status: "active" | "suspended" | "expired";
  expiry_date: string;
  monthly_records?: MonthlyRecord[];
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  customer_id: string;
  customer_name?: string;
  amount: number;
  payment_method: "gpay" | "phonepe" | "paytm" | "cash" | "bank_transfer";
  screenshot_url?: string;
  transaction_ref?: string;
  status: "pending" | "approved" | "rejected";
  verified_by?: string;
  notes?: string;
  created_at: string;
}

export interface RechargeQueueItem {
  id: string;
  customer_id: string;
  customer_name?: string;
  veng?: string;
  payment_id?: string;
  plan_id: string;
  plan_name?: string;
  amount: number;
  status: "pending_recharge" | "recharged" | "failed";
  recharged_by?: string;
  recharged_at?: string;
  created_at: string;
}

export interface ComplaintTicket {
  id: string;
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  veng: string;
  issue_type: "los_red_light" | "fiber_cut" | "slow_speed" | "router_issue" | "other";
  description: string;
  status: "open" | "in_progress" | "resolved";
  assigned_to?: string;
  resolution_note?: string;
  created_at: string;
  resolved_at?: string;
}

export interface CashbookEntry {
  id: string;
  type: "income" | "expense";
  category: string;
  amount: number;
  description: string;
  reference_id?: string;
  created_by: string;
  created_at: string;
}

export interface BookingRequest {
  id: string;
  name: string;
  phone: string;
  veng: string;
  landmark: string;
  plan_id: string;
  status: "new_booking" | "contacted" | "installed" | "cancelled";
  notes?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string;
  user_name: string;
  action: string;
  details: string;
  created_at: string;
}

// ============================================================================
// FTTH / GIS OPTICAL NETWORK MAP TYPES
// ============================================================================

export type FtthNodeType = "olt" | "jc" | "fat" | "fdb" | "onu";
export type FtthNodeStatus = "online" | "warning" | "los_cut" | "maintenance";
export type FtthSplitterRatio = "None" | "1:2" | "1:4" | "1:8" | "1:16" | "1:32";
export type FtthCableType = "backbone_24" | "backbone_12" | "distribution_6" | "drop_wire";
export type FtthCableStatus = "active" | "cut" | "planned";

export interface FtthNode {
  id: string;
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
  notes?: string | null;
  created_at: string;
}

export interface FtthCable {
  id: string;
  name: string;
  cable_type: FtthCableType;
  core_count: number;
  from_node_id?: string | null;
  to_node_id?: string | null;
  path: [number, number][];
  length_meters: number;
  status: FtthCableStatus;
  notes?: string | null;
  created_at: string;
}