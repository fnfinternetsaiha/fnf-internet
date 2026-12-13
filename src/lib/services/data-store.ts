import {
  BookingRequest,
  CashbookEntry,
  ComplaintTicket,
  Customer,
  MonthlyRecord,
  PaymentRecord,
  RechargeQueueItem,
} from "@/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { INTERNET_PLANS } from "@/lib/constants/plans";
import { generateCustomerId, generatePrefixedId, generateTicketId } from "@/lib/utils/id-generator";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function buildDefaultMonthlyRecords(price: number, paidUpToIndex: number): MonthlyRecord[] {
  return MONTHS.map((m, idx) => ({
    month: m,
    status: idx <= paidUpToIndex ? "paid" : idx === paidUpToIndex + 1 ? "due" : "upcoming",
    amount: price,
    paidDate: idx <= paidUpToIndex ? `15 ${m} 2026` : undefined,
  }));
}

const DEFAULT_CUSTOMERS: Customer[] = [
  {
    id: "003FNF001",
    name: "Lalmuanpuia",
    phone: "9862551234",
    veng: "College Veng",
    address_detail: "Near Govt College Gate",
    plan_id: "fnf-50",
    monthly_charge: 699,
    status: "active",
    expiry_date: "2026-12-30",
    created_at: "2024-01-10T00:00:00.000Z",
    monthly_records: buildDefaultMonthlyRecords(699, 10),
  },
  {
    id: "003FNF002",
    name: "K. Beiratha",
    phone: "9436159870",
    veng: "New Saiha West",
    address_detail: "Opp. Bazar Complex",
    plan_id: "fnf-100",
    monthly_charge: 999,
    status: "active",
    expiry_date: "2026-12-20",
    created_at: "2024-01-15T00:00:00.000Z",
    monthly_records: buildDefaultMonthlyRecords(999, 9),
  },
  {
    id: "003FNF003",
    name: "C. Zakhei",
    phone: "8974523101",
    veng: "Meisatla",
    address_detail: "Near Presbyterian Church",
    plan_id: "fnf-30",
    monthly_charge: 499,
    status: "expired",
    expiry_date: "2026-11-18",
    created_at: "2024-02-01T00:00:00.000Z",
    monthly_records: buildDefaultMonthlyRecords(499, 8),
  },
];

const DEFAULT_PAYMENTS: PaymentRecord[] = [
  {
    id: "PAY-1001",
    customer_id: "003FNF001",
    customer_name: "Lalmuanpuia",
    amount: 699,
    payment_method: "gpay",
    transaction_ref: "634819204512",
    status: "pending",
    notes: "GPay Submission for 50 Mbps Renewal",
    created_at: new Date().toISOString(),
  },
];

const DEFAULT_QUEUE: RechargeQueueItem[] = [
  {
    id: "RQ-301",
    customer_id: "003FNF002",
    customer_name: "K. Beiratha",
    veng: "New Saiha West",
    plan_id: "fnf-100",
    plan_name: "100 Mbps (FNF Turbo 100M)",
    amount: 999,
    status: "pending_recharge",
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
];

const DEFAULT_TICKETS: ComplaintTicket[] = [
  {
    id: "FNF-TICK-1021",
    customer_id: "003FNF001",
    customer_name: "Lalmuanpuia",
    customer_phone: "9862551234",
    veng: "College Veng",
    issue_type: "los_red_light",
    description: "ONU red light blinking since 8:00 AM after heavy rain",
    status: "in_progress",
    assigned_to: "Field Technician",
    created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
];

const DEFAULT_CASHBOOK: CashbookEntry[] = [
  {
    id: "CB-001",
    type: "income",
    category: "Subscription",
    amount: 699,
    description: "Broadband recharge: Lalmuanpuia (College Veng)",
    created_by: "Desk Manager",
    created_at: new Date().toISOString(),
  },
  {
    id: "CB-002",
    type: "expense",
    category: "Fiber Maintenance",
    amount: 1500,
    description: "Fiber splicing joints & patch cord purchase (Bazar Veng)",
    created_by: "Super Admin",
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
];

const KEYS = {
  customers: "fnf_saiha_customers_v6",
  customerCreds: "fnf_saiha_customer_creds_v6",
  payments: "fnf_saiha_payments_v6",
  queue: "fnf_saiha_queue_v6",
  tickets: "fnf_saiha_tickets_v6",
  cashbook: "fnf_saiha_cashbook_v6",
  bookings: "fnf_saiha_bookings_v6",
};

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const raw = localStorage.getItem(key);
  if (!raw) {
    localStorage.setItem(key, JSON.stringify(fallback));
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

export async function fetchCustomers(): Promise<Customer[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      const normalized = (data as Customer[]).map((c) => ({
        ...c,
        monthly_records:
          c.monthly_records && c.monthly_records.length > 0
            ? c.monthly_records
            : buildDefaultMonthlyRecords(Number(c.monthly_charge), new Date().getMonth() - 1),
      }));
      writeLocal(KEYS.customers, normalized);
      return normalized;
    }
  }
  return readLocal<Customer[]>(KEYS.customers, DEFAULT_CUSTOMERS);
}

export async function fetchCustomerById(id: string): Promise<Customer | null> {
  const list = await fetchCustomers();
  return list.find((c) => c.id === id) || null;
}

export async function createCustomerRecord(input: {
  name: string;
  phone: string;
  veng: string;
  address_detail: string;
  plan_id: string;
  password?: string;
}): Promise<Customer> {
  const existing = await fetchCustomers();
  const plan = INTERNET_PLANS.find((p) => p.id === input.plan_id) || INTERNET_PLANS[0];
  const newId = generateCustomerId(existing.map((c) => c.id));
  const exp = new Date();
  exp.setDate(exp.getDate() + plan.validity_days);

  const curMonth = new Date().getMonth();
  const records: MonthlyRecord[] = MONTHS.map((m, idx) => ({
    month: m,
    status: idx === curMonth ? "paid" : "upcoming",
    amount: plan.price,
    paidDate:
      idx === curMonth
        ? new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
        : undefined,
  }));

  const newCustomer: Customer = {
    id: newId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    veng: input.veng,
    address_detail: input.address_detail.trim(),
    plan_id: plan.id,
    monthly_charge: plan.price,
    status: "active",
    expiry_date: exp.toISOString().split("T")[0],
    monthly_records: records,
    created_at: new Date().toISOString(),
  };

  const pass = (input.password || "password123").trim();
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("customers").insert(newCustomer);
    await supabase.rpc("fnf_set_customer_password", {
      p_customer_id: newId,
      p_new_password: pass,
    });
  }

  writeLocal(KEYS.customers, [newCustomer, ...existing]);
  const creds = readLocal<Record<string, string>>(KEYS.customerCreds, {});
  creds[newId] = pass;
  writeLocal(KEYS.customerCreds, creds);

  return newCustomer;
}

export async function updateCustomerRecord(
  id: string,
  updates: { name: string; phone: string; veng: string; address_detail: string; plan_id: string }
): Promise<Customer[]> {
  const list = await fetchCustomers();
  const plan = INTERNET_PLANS.find((p) => p.id === updates.plan_id) || INTERNET_PLANS[0];

  const updated = list.map((c) =>
    c.id === id
      ? {
          ...c,
          name: updates.name.trim(),
          phone: updates.phone.trim(),
          veng: updates.veng,
          address_detail: updates.address_detail.trim(),
          plan_id: plan.id,
          monthly_charge: plan.price,
        }
      : c
  );

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("customers")
      .update({
        name: updates.name.trim(),
        phone: updates.phone.trim(),
        veng: updates.veng,
        address_detail: updates.address_detail.trim(),
        plan_id: plan.id,
        monthly_charge: plan.price,
      })
      .eq("id", id);
  }

  writeLocal(KEYS.customers, updated);
  return updated;
}

export async function deleteCustomerRecord(id: string): Promise<Customer[]> {
  const list = await fetchCustomers();
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("customers").delete().eq("id", id);
  }
  const filtered = list.filter((c) => c.id !== id);
  writeLocal(KEYS.customers, filtered);
  return filtered;
}

export async function loginCustomer(
  phone: string,
  password: string
): Promise<{ success: boolean; customer?: Customer; error?: string }> {
  const cleanPhone = phone.trim().replace(/\D/g, "");
  if (cleanPhone.length < 10) {
    return { success: false, error: "Mobile number dik tak (10-digit) chhu lut rawh." };
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("fnf_customer_login", {
      p_identifier: cleanPhone,
      p_password: password.trim(),
    });
    if (!error && data) {
      if (data.success && data.customer) {
        const cust = data.customer as Customer;
        if (!cust.monthly_records || cust.monthly_records.length === 0) {
          cust.monthly_records = buildDefaultMonthlyRecords(
            Number(cust.monthly_charge),
            new Date().getMonth() - 1
          );
        }
        return { success: true, customer: cust };
      }
      return { success: false, error: data.error || "Mobile number emaw password a dik lo." };
    }
  }

  const list = await fetchCustomers();
  const cust = list.find((c) => c.phone.trim().replace(/\D/g, "") === cleanPhone);
  if (!cust) {
    return { success: false, error: "Mobile number emaw password a dik lo." };
  }

  const creds = readLocal<Record<string, string>>(KEYS.customerCreds, {});
  const savedPass = creds[cust.id] || "password123";
  if (savedPass !== password.trim()) {
    return { success: false, error: "Mobile number emaw password a dik lo." };
  }
  return { success: true, customer: cust };
}

export async function updateCustomerPassword(customerId: string, newPass: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.rpc("fnf_set_customer_password", {
      p_customer_id: customerId,
      p_new_password: newPass.trim(),
    });
  }
  const creds = readLocal<Record<string, string>>(KEYS.customerCreds, {});
  creds[customerId] = newPass.trim();
  writeLocal(KEYS.customerCreds, creds);
  return true;
}

export async function fetchPayments(): Promise<PaymentRecord[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      writeLocal(KEYS.payments, data as PaymentRecord[]);
      return data as PaymentRecord[];
    }
  }
  return readLocal<PaymentRecord[]>(KEYS.payments, DEFAULT_PAYMENTS);
}

export async function submitCustomerPayment(
  customer: Customer,
  planId: string,
  amount: number,
  transactionRef: string,
  screenshotUrl?: string
): Promise<PaymentRecord> {
  const existing = await fetchPayments();
  const newPayment: PaymentRecord = {
    id: generatePrefixedId("PAY-", existing.map((p) => p.id), 4),
    customer_id: customer.id,
    customer_name: customer.name,
    amount,
    payment_method: "gpay",
    transaction_ref: transactionRef.trim().toUpperCase(),
    screenshot_url: screenshotUrl || undefined,
    status: "pending",
    notes: `Customer Portal Submission (${planId.toUpperCase()})`,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("payments").insert(newPayment);
  }
  writeLocal(KEYS.payments, [newPayment, ...existing]);
  return newPayment;
}

export async function approvePaymentByAdmin(
  paymentId: string,
  approvedBy = "Admin NOC"
): Promise<boolean> {
  const payments = await fetchPayments();
  const payment = payments.find((p) => p.id === paymentId);
  if (!payment || payment.status === "approved") return false;

  const updatedPayments = payments.map((p) =>
    p.id === paymentId ? { ...p, status: "approved" as const, verified_by: approvedBy } : p
  );

  const customers = await fetchCustomers();
  const customer = customers.find((c) => c.id === payment.customer_id);
  const supabase = getSupabaseClient();

  if (supabase) {
    await supabase
      .from("payments")
      .update({ status: "approved", verified_by: approvedBy })
      .eq("id", paymentId);
  }
  writeLocal(KEYS.payments, updatedPayments);

  if (customer) {
    const currentExpiry = new Date(customer.expiry_date);
    const now = new Date();
    const baseDate = currentExpiry > now ? currentExpiry : now;
    baseDate.setDate(baseDate.getDate() + 30);
    const newExpiry = baseDate.toISOString().split("T")[0];

    const monthIdx = now.getMonth();
    const currentRecords =
      customer.monthly_records && customer.monthly_records.length > 0
        ? customer.monthly_records
        : buildDefaultMonthlyRecords(Number(customer.monthly_charge), monthIdx - 1);

    const updatedRecords: MonthlyRecord[] = currentRecords.map((r, idx) =>
      idx === monthIdx || (r.status === "due" && idx <= monthIdx)
        ? {
            ...r,
            status: "paid",
            paidDate: now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
            txnId: payment.transaction_ref,
          }
        : r
    );

    const updatedCustomers = customers.map((c) =>
      c.id === customer.id
        ? { ...c, expiry_date: newExpiry, status: "active" as const, monthly_records: updatedRecords }
        : c
    );

    if (supabase) {
      await supabase
        .from("customers")
        .update({
          expiry_date: newExpiry,
          status: "active",
          monthly_records: updatedRecords,
        })
        .eq("id", customer.id);
    }
    writeLocal(KEYS.customers, updatedCustomers);

    const queue = await fetchRechargeQueue();
    const plan = INTERNET_PLANS.find((pl) => pl.id === customer.plan_id) || INTERNET_PLANS[0];
    const rqItem: RechargeQueueItem = {
      id: generatePrefixedId("RQ-", queue.map((q) => q.id), 3),
      customer_id: customer.id,
      customer_name: customer.name,
      veng: customer.veng,
      payment_id: payment.id,
      plan_id: plan.id,
      plan_name: `${plan.speed_mbps} Mbps (${plan.name})`,
      amount: Number(payment.amount),
      status: "pending_recharge",
      created_at: new Date().toISOString(),
    };
    if (supabase) {
      await supabase.from("recharge_queue").insert(rqItem);
    }
    writeLocal(KEYS.queue, [rqItem, ...queue]);

    await addCashbookEntry({
      type: "income",
      category: "Subscription",
      amount: Number(payment.amount),
      description: `Approved payment (${payment.transaction_ref || payment.id}) - ${customer.name} (${customer.veng})`,
      reference_id: payment.id,
      created_by: approvedBy,
    });
  }

  return true;
}

export async function rejectPaymentByAdmin(
  paymentId: string,
  reason = "Payment not credited to bank"
): Promise<boolean> {
  const payments = await fetchPayments();
  const payment = payments.find((p) => p.id === paymentId);
  if (!payment) return false;

  const notes = `Rejected: ${reason}`;
  const updated = payments.map((p) =>
    p.id === paymentId ? { ...p, status: "rejected" as const, notes } : p
  );

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("payments").update({ status: "rejected", notes }).eq("id", paymentId);
  }
  writeLocal(KEYS.payments, updated);
  return true;
}

export async function fetchRechargeQueue(): Promise<RechargeQueueItem[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("recharge_queue")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      writeLocal(KEYS.queue, data as RechargeQueueItem[]);
      return data as RechargeQueueItem[];
    }
  }
  return readLocal<RechargeQueueItem[]>(KEYS.queue, DEFAULT_QUEUE);
}

export async function markQueueItemRecharged(
  id: string,
  rechargedBy = "NOC Operator"
): Promise<RechargeQueueItem[]> {
  const list = await fetchRechargeQueue();
  const now = new Date().toISOString();
  const updated = list.map((i) =>
    i.id === id ? { ...i, status: "recharged" as const, recharged_by: rechargedBy, recharged_at: now } : i
  );
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("recharge_queue")
      .update({ status: "recharged", recharged_by: rechargedBy, recharged_at: now })
      .eq("id", id);
  }
  writeLocal(KEYS.queue, updated);
  return updated;
}

export async function bulkMarkQueueRecharged(rechargedBy = "NOC Batch"): Promise<RechargeQueueItem[]> {
  const list = await fetchRechargeQueue();
  const now = new Date().toISOString();
  const updated = list.map((i) =>
    i.status === "pending_recharge"
      ? { ...i, status: "recharged" as const, recharged_by: rechargedBy, recharged_at: now }
      : i
  );
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("recharge_queue")
      .update({ status: "recharged", recharged_by: rechargedBy, recharged_at: now })
      .eq("status", "pending_recharge");
  }
  writeLocal(KEYS.queue, updated);
  return updated;
}

export async function fetchComplaints(): Promise<ComplaintTicket[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("complaint_tickets")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      writeLocal(KEYS.tickets, data as ComplaintTicket[]);
      return data as ComplaintTicket[];
    }
  }
  return readLocal<ComplaintTicket[]>(KEYS.tickets, DEFAULT_TICKETS);
}

export async function createComplaintTicket(input: {
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  veng: string;
  issue_type: ComplaintTicket["issue_type"];
  description: string;
}): Promise<ComplaintTicket[]> {
  const list = await fetchComplaints();
  const customers = await fetchCustomers();
  const cleanId = input.customer_id?.trim() || "";
  const validCustomerId = customers.some((c) => c.id === cleanId) ? cleanId : undefined;

  const ticket: ComplaintTicket = {
    id: generateTicketId(list.map((t) => t.id)),
    customer_id: validCustomerId,
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    veng: input.veng,
    issue_type: input.issue_type,
    description: input.description.trim(),
    status: "open",
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("complaint_tickets").insert(ticket);
  }
  const updated = [ticket, ...list];
  writeLocal(KEYS.tickets, updated);
  return updated;
}

export async function assignComplaintTechnician(
  ticketId: string,
  techName: string
): Promise<ComplaintTicket[]> {
  const list = await fetchComplaints();
  const nextStatus = techName ? ("in_progress" as const) : ("open" as const);
  const updated = list.map((t) =>
    t.id === ticketId ? { ...t, assigned_to: techName || undefined, status: nextStatus } : t
  );
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("complaint_tickets")
      .update({ assigned_to: techName || null, status: nextStatus })
      .eq("id", ticketId);
  }
  writeLocal(KEYS.tickets, updated);
  return updated;
}

export async function resolveComplaintTicket(
  ticketId: string,
  resolutionNote: string
): Promise<ComplaintTicket[]> {
  const list = await fetchComplaints();
  const now = new Date().toISOString();
  const updated = list.map((t) =>
    t.id === ticketId
      ? { ...t, status: "resolved" as const, resolution_note: resolutionNote.trim(), resolved_at: now }
      : t
  );
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("complaint_tickets")
      .update({ status: "resolved", resolution_note: resolutionNote.trim(), resolved_at: now })
      .eq("id", ticketId);
  }
  writeLocal(KEYS.tickets, updated);
  return updated;
}

export async function fetchCashbook(): Promise<CashbookEntry[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("cashbook_entries")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      writeLocal(KEYS.cashbook, data as CashbookEntry[]);
      return data as CashbookEntry[];
    }
  }
  return readLocal<CashbookEntry[]>(KEYS.cashbook, DEFAULT_CASHBOOK);
}

export async function addCashbookEntry(input: {
  type: "income" | "expense";
  category: string;
  amount: number;
  description: string;
  reference_id?: string;
  created_by: string;
}): Promise<CashbookEntry[]> {
  const list = await fetchCashbook();
  const entry: CashbookEntry = {
    id: generatePrefixedId("CB-", list.map((e) => e.id), 3),
    type: input.type,
    category: input.category,
    amount: input.amount,
    description: input.description.trim(),
    reference_id: input.reference_id,
    created_by: input.created_by,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("cashbook_entries").insert(entry);
  }
  const updated = [entry, ...list];
  writeLocal(KEYS.cashbook, updated);
  return updated;
}

export async function fetchBookings(): Promise<BookingRequest[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("bookings")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      writeLocal(KEYS.bookings, data as BookingRequest[]);
      return data as BookingRequest[];
    }
  }
  return readLocal<BookingRequest[]>(KEYS.bookings, []);
}

export async function createBooking(input: {
  name: string;
  phone: string;
  veng: string;
  landmark: string;
  plan_id: string;
}): Promise<BookingRequest> {
  const list = await fetchBookings();
  const booking: BookingRequest = {
    id: generatePrefixedId("BOOK-", list.map((b) => b.id), 4),
    name: input.name.trim(),
    phone: input.phone.trim(),
    veng: input.veng,
    landmark: input.landmark.trim(),
    plan_id: input.plan_id,
    status: "new_booking",
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("bookings").insert(booking);
  }
  writeLocal(KEYS.bookings, [booking, ...list]);
  return booking;
}

export async function updateBookingStatus(
  id: string,
  status: BookingRequest["status"]
): Promise<BookingRequest[]> {
  const list = await fetchBookings();
  const updated = list.map((b) => (b.id === id ? { ...b, status } : b));
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("bookings").update({ status }).eq("id", id);
  }
  writeLocal(KEYS.bookings, updated);
  return updated;
}