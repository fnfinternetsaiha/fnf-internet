import { StaffPermissions, StaffUser, UserRole } from "@/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { generateStaffId } from "@/lib/utils/id-generator";

export type { StaffPermissions };
export type StaffAccount = StaffUser;

interface LocalStaffCredential {
  id: string;
  password: string;
}

interface StaffSession {
  user: StaffUser;
  lastActive: number;
}

export const ALL_PERMISSIONS: StaffPermissions = {
  can_manage_customers: true,
  can_approve_payments: true,
  can_track_complaints: true,
  can_view_finance: true,
  can_manage_recharge: true,
  can_manage_staff: true,
};

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, StaffPermissions> = {
  super_admin: ALL_PERMISSIONS,
  desk_manager: {
    can_manage_customers: true,
    can_approve_payments: true,
    can_track_complaints: true,
    can_view_finance: false,
    can_manage_recharge: true,
    can_manage_staff: false,
  },
  technician: {
    can_manage_customers: true,
    can_approve_payments: false,
    can_track_complaints: true,
    can_view_finance: false,
    can_manage_recharge: false,
    can_manage_staff: false,
  },
  accountant: {
    can_manage_customers: false,
    can_approve_payments: true,
    can_track_complaints: false,
    can_view_finance: true,
    can_manage_recharge: false,
    can_manage_staff: false,
  },
};

const DEFAULT_STAFF: StaffUser[] = [
  {
    id: "STF-001",
    name: "Super Administrator",
    username: "admin",
    phone: "9862001122",
    role: "super_admin",
    is_active: true,
    permissions: ALL_PERMISSIONS,
    created_at: new Date().toISOString(),
  },
  {
    id: "STF-002",
    name: "Desk Manager",
    username: "manager",
    phone: "9862001123",
    role: "desk_manager",
    is_active: true,
    permissions: DEFAULT_ROLE_PERMISSIONS.desk_manager,
    created_at: new Date().toISOString(),
  },
  {
    id: "STF-003",
    name: "Field Technician",
    username: "tech",
    phone: "9862001124",
    role: "technician",
    is_active: true,
    permissions: DEFAULT_ROLE_PERMISSIONS.technician,
    created_at: new Date().toISOString(),
  },
];

const DEFAULT_LOCAL_CREDS: LocalStaffCredential[] = [
  { id: "STF-001", password: "admin123" },
  { id: "STF-002", password: "manager123" },
  { id: "STF-003", password: "tech123" },
];

const STAFF_KEY = "fnf_saiha_staff_v6";
const STAFF_CREDS_KEY = "fnf_saiha_staff_creds_v6";
const SESSION_KEY = "fnf_saiha_session_tab_v6";

function getLocalStaff(): StaffUser[] {
  if (typeof window === "undefined") return DEFAULT_STAFF;
  const raw = localStorage.getItem(STAFF_KEY);
  if (!raw) {
    localStorage.setItem(STAFF_KEY, JSON.stringify(DEFAULT_STAFF));
    return DEFAULT_STAFF;
  }
  try {
    const parsed: StaffUser[] = JSON.parse(raw);
    return parsed.map((s) => ({
      ...s,
      permissions: s.permissions || DEFAULT_ROLE_PERMISSIONS[s.role] || ALL_PERMISSIONS,
    }));
  } catch {
    return DEFAULT_STAFF;
  }
}

function saveLocalStaff(list: StaffUser[]): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(STAFF_KEY, JSON.stringify(list));
  }
}

function getLocalCreds(): LocalStaffCredential[] {
  if (typeof window === "undefined") return DEFAULT_LOCAL_CREDS;
  const raw = localStorage.getItem(STAFF_CREDS_KEY);
  if (!raw) {
    localStorage.setItem(STAFF_CREDS_KEY, JSON.stringify(DEFAULT_LOCAL_CREDS));
    return DEFAULT_LOCAL_CREDS;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return DEFAULT_LOCAL_CREDS;
  }
}

function saveLocalCreds(creds: LocalStaffCredential[]): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(STAFF_CREDS_KEY, JSON.stringify(creds));
  }
}

export function getLoggedInStaff(): StaffUser | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const session: StaffSession = JSON.parse(raw);
    return session.user || null;
  } catch {
    logoutStaff();
    return null;
  }
}

export function setLoggedInStaff(user: StaffUser | null): void {
  if (typeof window === "undefined") return;
  if (user) {
    const session: StaffSession = { user, lastActive: Date.now() };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    logoutStaff();
  }
}

export function logoutStaff(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
}

export async function loginStaff(
  usernameOrPhone: string,
  password: string
): Promise<{ success: boolean; user?: StaffUser; error?: string }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("fnf_staff_login", {
      p_identifier: usernameOrPhone.trim(),
      p_password: password.trim(),
    });
    if (!error && data) {
      if (data.success && data.user) {
        const user = data.user as StaffUser;
        setLoggedInStaff(user);
        return { success: true, user };
      }
      return { success: false, error: data.error || "Username emaw password a dik lo." };
    }
  }

  const list = getLocalStaff();
  const creds = getLocalCreds();
  const clean = usernameOrPhone.trim().toLowerCase();
  const cleanPass = password.trim();

  const user = list.find(
    (s) =>
      (s.username.toLowerCase() === clean || s.phone === clean) &&
      s.is_active
  );
  if (!user) return { success: false, error: "Username emaw password a dik lo." };

  const cred = creds.find((c) => c.id === user.id);
  if (!cred || cred.password !== cleanPass) {
    return { success: false, error: "Username emaw password a dik lo." };
  }

  setLoggedInStaff(user);
  return { success: true, user };
}

export async function loginAdmin(
  usernameOrPhone: string,
  password: string
): Promise<{ success: boolean; user?: StaffUser; error?: string }> {
  const res = await loginStaff(usernameOrPhone, password);
  if (!res.success || !res.user) return res;
  if (res.user.role !== "super_admin") {
    logoutStaff();
    return {
      success: false,
      error: "Access Denied: Super Admin account chauh luh theihna a ni.",
    };
  }
  return res;
}

export async function verifySuperAdminPassword(password: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("fnf_verify_admin_password", {
      p_password: password.trim(),
    });
    if (!error) return Boolean(data);
  }

  const list = getLocalStaff();
  const creds = getLocalCreds();
  const admins = list.filter((s) => s.role === "super_admin" && s.is_active);
  return admins.some((a) => creds.find((c) => c.id === a.id)?.password === password.trim());
}

export async function fetchStaffList(): Promise<StaffUser[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("staff_users")
      .select("*")
      .order("id", { ascending: true });
    if (!error && data) {
      const normalized = (data as StaffUser[]).map((s) => ({
        ...s,
        username: s.username || s.id.toLowerCase(),
        permissions: s.permissions || DEFAULT_ROLE_PERMISSIONS[s.role] || ALL_PERMISSIONS,
      }));
      saveLocalStaff(normalized);
      return normalized;
    }
  }
  return getLocalStaff();
}

export async function createStaffAccount(input: {
  name: string;
  username: string;
  phone: string;
  password: string;
  role: UserRole;
  permissions: StaffPermissions;
}): Promise<{ success: boolean; user?: StaffUser; error?: string }> {
  const existing = await fetchStaffList();
  const cleanUser = input.username.trim().toLowerCase();
  if (existing.some((s) => s.username.toLowerCase() === cleanUser)) {
    return { success: false, error: "Username hi a awm tawh." };
  }

  const id = generateStaffId(existing.map((s) => s.id));
  const account: StaffUser = {
    id,
    name: input.name.trim(),
    username: cleanUser,
    phone: input.phone.trim() || `N/A-${id}`,
    role: input.role,
    permissions: input.permissions,
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error: insertErr } = await supabase.from("staff_users").insert(account);
    if (insertErr) {
      return { success: false, error: insertErr.message };
    }
    await supabase.rpc("fnf_set_staff_password", {
      p_staff_id: id,
      p_new_password: input.password.trim(),
    });
  }

  saveLocalStaff([account, ...existing]);
  const creds = getLocalCreds();
  saveLocalCreds([...creds, { id, password: input.password.trim() }]);

  return { success: true, user: account };
}

export async function updateStaffPassword(staffId: string, newPass: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.rpc("fnf_set_staff_password", {
      p_staff_id: staffId,
      p_new_password: newPass.trim(),
    });
  }

  const creds = getLocalCreds();
  const exists = creds.some((c) => c.id === staffId);
  const updated = exists
    ? creds.map((c) => (c.id === staffId ? { ...c, password: newPass.trim() } : c))
    : [...creds, { id: staffId, password: newPass.trim() }];
  saveLocalCreds(updated);
  return true;
}

export async function updateStaffPermissions(
  staffId: string,
  perms: StaffPermissions
): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("staff_users").update({ permissions: perms }).eq("id", staffId);
  }

  const list = getLocalStaff();
  const updated = list.map((s) => (s.id === staffId ? { ...s, permissions: perms } : s));
  saveLocalStaff(updated);

  const current = getLoggedInStaff();
  if (current && current.id === staffId) {
    setLoggedInStaff({ ...current, permissions: perms });
  }
  return true;
}

export async function deleteStaffAccount(staffId: string): Promise<{ success: boolean; error?: string }> {
  const list = await fetchStaffList();
  const target = list.find((s) => s.id === staffId);
  const superAdmins = list.filter((s) => s.role === "super_admin");
  if (target?.role === "super_admin" && superAdmins.length <= 1) {
    return { success: false, error: "Super Admin hnuhnung ber hi a delete theih loh!" };
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from("staff_users").delete().eq("id", staffId);
    if (error) return { success: false, error: error.message };
  }

  saveLocalStaff(list.filter((s) => s.id !== staffId));
  saveLocalCreds(getLocalCreds().filter((c) => c.id !== staffId));
  return { success: true };
}