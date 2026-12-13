"use client";

import * as React from "react";
import {
  Search,
  Plus,
  KeyRound,
  Trash2,
  Edit,
  AlertTriangle,
  Calendar,
  UserPlus,
  Check,
  Receipt,
  ExternalLink,
  Eye,
  X,
  Clock,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { SAIHA_VENGS } from "@/lib/constants/veng";
import { INTERNET_PLANS } from "@/lib/constants/plans";
import { formatINR, formatDate, formatDateTime, daysUntilExpiry } from "@/lib/utils/format";
import {
  fetchCustomers,
  createCustomerRecord,
  updateCustomerRecord,
  deleteCustomerRecord,
  updateCustomerPassword,
  fetchBookings,
  updateBookingStatus,
  fetchPayments,
} from "@/lib/services/data-store";
import { verifySuperAdminPassword } from "@/lib/services/staff-auth";
import { BookingRequest, Customer, PaymentRecord } from "@/types";

export default function CustomersPage() {
  const [activeTab, setActiveTab] = React.useState<"customers" | "bookings">("customers");
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [bookings, setBookings] = React.useState<BookingRequest[]>([]);
  const [allPayments, setAllPayments] = React.useState<PaymentRecord[]>([]);

  // Filters state
  const [search, setSearch] = React.useState("");
  const [selectedVeng, setSelectedVeng] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");

  // Customer Date Expiry Filter
  const [expiryFilter, setExpiryFilter] = React.useState<"all" | "expiring_3d" | "expiring_month" | "expired">("all");

  // Bookings Date Filter
  const [bookingDatePreset, setBookingDatePreset] = React.useState<"all" | "today" | "this_month">("all");

  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [onboardingBookingId, setOnboardingBookingId] = React.useState<string | null>(null);

  const [deleteTargetCustomer, setDeleteTargetCustomer] = React.useState<Customer | null>(null);
  const [editTargetCustomer, setEditTargetCustomer] = React.useState<Customer | null>(null);
  const [passTargetCustomer, setPassTargetCustomer] = React.useState<Customer | null>(null);
  const [newCustomerPass, setNewCustomerPass] = React.useState("");
  const [passResetDone, setPassResetDone] = React.useState(false);

  // Receipts / Cloudinary History Modal
  const [receiptCustomer, setReceiptCustomer] = React.useState<Customer | null>(null);
  const [selectedPreviewImage, setSelectedPreviewImage] = React.useState<string | null>(null);

  const [adminPasswordInput, setAdminPasswordInput] = React.useState("");
  const [securityError, setSecurityError] = React.useState("");
  const [isBusy, setIsBusy] = React.useState(false);

  const [editName, setEditName] = React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editVeng, setEditVeng] = React.useState("");
  const [editAddress, setEditAddress] = React.useState("");
  const [editPlanId, setEditPlanId] = React.useState("");

  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [veng, setVeng] = React.useState<string>(SAIHA_VENGS[0]);
  const [address, setAddress] = React.useState("");
  const [planId, setPlanId] = React.useState(INTERNET_PLANS[1].id);
  const [initialPass, setInitialPass] = React.useState("password123");

  const loadData = React.useCallback(async () => {
    const [custList, bookList, payList] = await Promise.all([
      fetchCustomers(),
      fetchBookings(),
      fetchPayments(),
    ]);
    setCustomers(custList);
    setBookings(bookList);
    setAllPayments(payList);
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExecuteDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetCustomer || isBusy) return;
    setSecurityError("");
    setIsBusy(true);

    try {
      const isAuthorized = await verifySuperAdminPassword(adminPasswordInput);
      if (!isAuthorized) {
        setSecurityError("Super Admin password a dik lo! Delete theih a ni lo.");
        return;
      }
      const updated = await deleteCustomerRecord(deleteTargetCustomer.id);
      setCustomers(updated);
      setDeleteTargetCustomer(null);
      setAdminPasswordInput("");
    } finally {
      setIsBusy(false);
    }
  };

  const handleExecuteEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTargetCustomer || isBusy) return;
    setSecurityError("");
    setIsBusy(true);

    try {
      const isAuthorized = await verifySuperAdminPassword(adminPasswordInput);
      if (!isAuthorized) {
        setSecurityError("Super Admin password a dik lo! Save theih a ni lo.");
        return;
      }
      const updated = await updateCustomerRecord(editTargetCustomer.id, {
        name: editName,
        phone: editPhone,
        veng: editVeng,
        address_detail: editAddress,
        plan_id: editPlanId,
      });
      setCustomers(updated);
      setEditTargetCustomer(null);
      setAdminPasswordInput("");
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setIsBusy(true);
    try {
      await createCustomerRecord({
        name,
        phone,
        veng,
        address_detail: address,
        plan_id: planId,
        password: initialPass,
      });
      if (onboardingBookingId) {
        await updateBookingStatus(onboardingBookingId, "installed");
      }
      await loadData();
      setName("");
      setPhone("");
      setAddress("");
      setInitialPass("password123");
      setOnboardingBookingId(null);
      setIsAddModalOpen(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetCustomerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passTargetCustomer || !newCustomerPass.trim()) return;
    await updateCustomerPassword(passTargetCustomer.id, newCustomerPass.trim());
    setPassResetDone(true);
    setTimeout(() => {
      setPassResetDone(false);
      setNewCustomerPass("");
      setPassTargetCustomer(null);
    }, 1200);
  };

  const handleStartOnboard = (b: BookingRequest) => {
    setOnboardingBookingId(b.id);
    setName(b.name);
    setPhone(b.phone);
    setVeng(b.veng);
    setAddress(b.landmark || "");
    setPlanId(b.plan_id || INTERNET_PLANS[1].id);
    setInitialPass("password123");
    setIsAddModalOpen(true);
  };

  const handleBookingStatusChange = async (id: string, status: BookingRequest["status"]) => {
    const updated = await updateBookingStatus(id, status);
    setBookings(updated);
  };

  // Customers Filter Logic
  const filteredCustomers = customers.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch =
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(search) ||
      c.id.toLowerCase().includes(q) ||
      (c.address_detail || "").toLowerCase().includes(q);

    const matchVeng = selectedVeng === "all" || c.veng === selectedVeng;
    const matchStatus = statusFilter === "all" || c.status === statusFilter;

    // Expiry Date logic
    const daysLeft = daysUntilExpiry(c.expiry_date);
    const expDate = new Date(c.expiry_date);
    const now = new Date();

    let matchExpiry = true;
    if (expiryFilter === "expiring_3d") {
      matchExpiry = daysLeft >= 0 && daysLeft <= 3;
    } else if (expiryFilter === "expiring_month") {
      matchExpiry =
        expDate.getMonth() === now.getMonth() &&
        expDate.getFullYear() === now.getFullYear();
    } else if (expiryFilter === "expired") {
      matchExpiry = daysLeft < 0 || c.status === "expired";
    }

    return matchSearch && matchVeng && matchStatus && matchExpiry;
  });

  // Bookings Filter Logic
  const filteredBookings = bookings.filter((b) => {
    const q = search.toLowerCase();
    const matchSearch =
      b.name.toLowerCase().includes(q) ||
      b.phone.includes(search) ||
      b.id.toLowerCase().includes(q) ||
      (b.landmark || "").toLowerCase().includes(q) ||
      b.veng.toLowerCase().includes(q);

    const bDate = new Date(b.created_at);
    const now = new Date();
    let matchDate = true;

    if (bookingDatePreset === "today") {
      matchDate = bDate.toDateString() === now.toDateString();
    } else if (bookingDatePreset === "this_month") {
      matchDate =
        bDate.getMonth() === now.getMonth() &&
        bDate.getFullYear() === now.getFullYear();
    }

    return matchSearch && matchDate;
  });

  const newBookingsCount = bookings.filter((b) => b.status === "new_booking").length;

  const customerReceipts = receiptCustomer
    ? allPayments.filter((p) => p.customer_id === receiptCustomer.id && Boolean(p.screenshot_url))
    : [];

  const clearCustomerFilters = () => {
    setSearch("");
    setSelectedVeng("all");
    setStatusFilter("all");
    setExpiryFilter("all");
  };

  const hasActiveCustomerFilters = search || selectedVeng !== "all" || statusFilter !== "all" || expiryFilter !== "all";

  return (
    <DashboardShell requiredPermission="can_manage_customers">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
              Customers &amp; New Bookings
            </h1>
            <p className="text-sm text-gray-500">
              Manage Saiha subscribers, expiry date tracking, Cloudinary payment receipts, &amp; connection requests.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => {
                setOnboardingBookingId(null);
                setName("");
                setPhone("");
                setAddress("");
                setIsAddModalOpen(true);
              }}
              className="gap-2 shadow-sm bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Customer
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b border-gray-200 dark:border-zinc-800 pb-2">
          <button
            onClick={() => {
              setActiveTab("customers");
              setSearch("");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === "customers"
                ? "bg-blue-600 text-white"
                : "text-gray-500 hover:text-white hover:bg-zinc-900"
            }`}
          >
            Subscribers ({customers.length})
          </button>
          <button
            onClick={() => {
              setActiveTab("bookings");
              setSearch("");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "bookings"
                ? "bg-blue-600 text-white"
                : "text-gray-500 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" /> New Bookings ({bookings.length})
            {newBookingsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
                {newBookingsCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === "customers" ? (
          <>
            {/* SUBSCRIBERS SEARCH & EXPIRY DATE TOOLBAR */}
            <Card className="border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
                  <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search Name, ID, Phone, or Address..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    <select
                      value={selectedVeng}
                      onChange={(e) => setSelectedVeng(e.target.value)}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200"
                    >
                      <option value="all">All Vengs ({customers.length})</option>
                      {SAIHA_VENGS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200"
                    >
                      <option value="all">All Status</option>
                      <option value="active">Active</option>
                      <option value="expired">Expired</option>
                      <option value="suspended">Suspended</option>
                    </select>

                    {/* Expiry Date Quick Filters */}
                    <div className="inline-flex rounded-lg border border-gray-300 dark:border-zinc-700 p-0.5 bg-gray-50 dark:bg-zinc-900 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setExpiryFilter("all")}
                        className={`px-3 py-1.5 rounded-md transition ${expiryFilter === "all" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpiryFilter("expiring_3d")}
                        className={`px-3 py-1.5 rounded-md transition flex items-center gap-1 ${expiryFilter === "expiring_3d" ? "bg-amber-500 text-black shadow-sm" : "text-amber-500 hover:text-white"}`}
                        title="Lines expiring within 3 days"
                      >
                        <Clock className="h-3 w-3" /> &le; 3 Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpiryFilter("expiring_month")}
                        className={`px-3 py-1.5 rounded-md transition ${expiryFilter === "expiring_month" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                      >
                        This Month
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpiryFilter("expired")}
                        className={`px-3 py-1.5 rounded-md transition ${expiryFilter === "expired" ? "bg-red-600 text-white shadow-sm" : "text-red-500 hover:text-white"}`}
                      >
                        Expired
                      </button>
                    </div>

                    {hasActiveCustomerFilters && (
                      <button
                        type="button"
                        onClick={clearCustomerFilters}
                        className="p-2 text-xs text-gray-400 hover:text-red-400 flex items-center gap-1 rounded-lg border border-zinc-800"
                        title="Clear Filters"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 dark:bg-zinc-900/60 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-5 py-3.5">Customer &amp; ID</th>
                    <th className="px-5 py-3.5">Phone &amp; Location</th>
                    <th className="px-5 py-3.5">Plan &amp; Expiry</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
                  {filteredCustomers.map((item) => {
                    const daysLeft = daysUntilExpiry(item.expiry_date);
                    const isExp = daysLeft < 0;

                    return (
                      <tr key={item.id} className="hover:bg-gray-50/50 dark:hover:bg-zinc-900/40">
                        <td className="px-5 py-4">
                          <span className="font-mono text-xs font-bold text-blue-500 block">{item.id}</span>
                          <span className="font-semibold text-gray-900 dark:text-white">{item.name}</span>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-xs text-gray-800 dark:text-zinc-200 font-mono">{item.phone}</p>
                          <p className="text-xs text-gray-500">{item.veng}{item.address_detail ? ` - ${item.address_detail}` : ""}</p>
                        </td>
                        <td className="px-5 py-4">
                          <span className="font-bold text-gray-900 dark:text-white block">{formatINR(item.monthly_charge)}</span>
                          <span className="text-xs text-gray-400 uppercase">
                            {item.plan_id.replace("fnf-", "")} Mbps &bull;{" "}
                            <span className={isExp ? "text-red-400 font-semibold" : daysLeft <= 3 ? "text-amber-400 font-semibold" : "text-emerald-400"}>
                              {isExp ? "Expired" : `${daysLeft}d left`}
                            </span>{" "}
                            ({formatDate(item.expiry_date)})
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <Badge variant={item.status === "active" ? "success" : item.status === "expired" ? "danger" : "warning"}>
                            {item.status.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setReceiptCustomer(item)}
                              className="text-xs h-8 border-indigo-400 text-indigo-400 hover:bg-indigo-950/30 gap-1"
                              title="View Cloudinary Receipt History"
                            >
                              <Receipt className="h-3.5 w-3.5" /> Receipts
                            </Button>

                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setPassTargetCustomer(item);
                                setNewCustomerPass("");
                                setPassResetDone(false);
                              }}
                              className="text-xs h-8 border-amber-300 text-amber-500 hover:bg-amber-950/30"
                              title="Reset Customer Password"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditTargetCustomer(item);
                                setEditName(item.name);
                                setEditPhone(item.phone);
                                setEditVeng(item.veng);
                                setEditAddress(item.address_detail || "");
                                setEditPlanId(item.plan_id);
                                setAdminPasswordInput("");
                                setSecurityError("");
                              }}
                              className="text-xs h-8 border-blue-300 text-blue-500 hover:bg-blue-950/30"
                            >
                              <Edit className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setDeleteTargetCustomer(item);
                                setAdminPasswordInput("");
                                setSecurityError("");
                              }}
                              className="text-xs h-8 border-red-300 text-red-500 hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredCustomers.length === 0 && (
                <div className="text-center py-10 text-sm text-gray-500">
                  Customer hmuh a ni lo. Filter/Search check rawh.
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* BOOKINGS SEARCH & DATE TOOLBAR */}
            <Card className="border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
              <CardContent className="p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
                <div className="relative w-full md:w-80">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search Applicant, Phone, Veng..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="inline-flex rounded-lg border border-gray-300 dark:border-zinc-700 p-0.5 bg-gray-50 dark:bg-zinc-900 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setBookingDatePreset("all")}
                    className={`px-3 py-1.5 rounded-md transition ${bookingDatePreset === "all" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    All Bookings
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingDatePreset("today")}
                    className={`px-3 py-1.5 rounded-md transition ${bookingDatePreset === "today" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingDatePreset("this_month")}
                    className={`px-3 py-1.5 rounded-md transition ${bookingDatePreset === "this_month" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    This Month
                  </button>
                </div>
              </CardContent>
            </Card>

            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 dark:bg-zinc-900/60 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-5 py-3.5">Booking ID &amp; Date</th>
                    <th className="px-5 py-3.5">Applicant</th>
                    <th className="px-5 py-3.5">Locality &amp; Landmark</th>
                    <th className="px-5 py-3.5">Plan</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-gray-50/50 dark:hover:bg-zinc-900/40">
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs font-bold text-blue-500 block">{b.id}</span>
                        <span className="text-xs text-gray-400">{formatDate(b.created_at)}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-semibold text-gray-900 dark:text-white block">{b.name}</span>
                        <span className="font-mono text-xs text-gray-400">{b.phone}</span>
                      </td>
                      <td className="px-5 py-4 text-xs text-gray-300">
                        <span className="font-semibold block">{b.veng}</span>
                        <span className="text-gray-500">{b.landmark || "-"}</span>
                      </td>
                      <td className="px-5 py-4 text-xs font-bold uppercase text-emerald-400">
                        {b.plan_id}
                      </td>
                      <td className="px-5 py-4">
                        <select
                          value={b.status}
                          onChange={(e) => handleBookingStatusChange(b.id, e.target.value as BookingRequest["status"])}
                          className="px-2 py-1 text-xs rounded border border-zinc-700 bg-zinc-900 text-white"
                        >
                          <option value="new_booking">New Booking</option>
                          <option value="contacted">Contacted</option>
                          <option value="installed">Installed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="px-5 py-4 text-right">
                        {b.status !== "installed" ? (
                          <Button
                            size="sm"
                            onClick={() => handleStartOnboard(b)}
                            className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                          >
                            <UserPlus className="h-3.5 w-3.5" /> Onboard Customer
                          </Button>
                        ) : (
                          <Badge variant="success">Onboarded</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredBookings.length === 0 && (
                <div className="text-center py-10 text-sm text-gray-500">
                  Booking engmah hmuh a ni lo.
                </div>
              )}
            </div>
          </>
        )}

        {/* CLOUDINARY RECEIPT HISTORY GALLERY MODAL */}
        <Modal
          isOpen={!!receiptCustomer}
          onClose={() => setReceiptCustomer(null)}
          title={`Cloudinary Receipts History: ${receiptCustomer?.name} (${receiptCustomer?.id})`}
          className="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="p-3 bg-zinc-900/60 rounded-xl border border-zinc-800 text-xs flex items-center justify-between">
              <div>
                <span className="text-gray-400 block">Cloudinary Target Folder:</span>
                <span className="font-mono text-blue-400 font-bold">
                  fnf_saiha_payments/{receiptCustomer?.id}
                </span>
              </div>
              <Badge variant="info">90-Day Auto Retention</Badge>
            </div>

            {customerReceipts.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-zinc-800 text-center text-xs text-gray-500">
                He customer tan hian Cloudinary screenshot receipt thehluh a la awm lo.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                {customerReceipts.map((rc) => (
                  <div
                    key={rc.id}
                    className="p-2.5 rounded-xl border border-zinc-800 bg-zinc-900/80 space-y-2 flex flex-col justify-between"
                  >
                    <div
                      onClick={() => setSelectedPreviewImage(rc.screenshot_url || null)}
                      className="cursor-pointer group relative overflow-hidden rounded-lg bg-black border border-zinc-800 aspect-video flex items-center justify-center"
                    >
                      <img
                        src={rc.screenshot_url}
                        alt="Payment Receipt"
                        className="object-contain w-full h-full group-hover:scale-105 transition"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs gap-1 transition">
                        <Eye className="h-4 w-4" /> Tap to Zoom
                      </div>
                    </div>

                    <div className="text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-400">{formatINR(rc.amount)}</span>
                        <Badge variant={rc.status === "approved" ? "success" : rc.status === "pending" ? "warning" : "danger"}>
                          {rc.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="font-mono text-gray-400 truncate">UTR: {rc.transaction_ref || "-"}</p>
                      <p className="text-gray-500">{formatDateTime(rc.created_at)}</p>
                    </div>

                    <a
                      href={rc.screenshot_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-blue-400 hover:underline flex items-center gap-1 justify-end pt-1 border-t border-zinc-800"
                    >
                      Open Original CDN URL <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-zinc-800">
              <Button variant="outline" onClick={() => setReceiptCustomer(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>

        {/* FULLSCREEN PREVIEW MODAL */}
        <Modal
          isOpen={!!selectedPreviewImage}
          onClose={() => setSelectedPreviewImage(null)}
          title="Receipt Full Preview"
          className="max-w-3xl"
        >
          {selectedPreviewImage && (
            <div className="space-y-3">
              <div className="max-h-[70vh] overflow-auto flex items-center justify-center bg-black rounded-xl p-2 border border-zinc-800">
                <img
                  src={selectedPreviewImage}
                  alt="Full Receipt"
                  className="max-h-[65vh] w-auto object-contain"
                />
              </div>
              <div className="flex justify-between items-center pt-2">
                <a
                  href={selectedPreviewImage}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-blue-400 hover:underline flex items-center gap-1"
                >
                  Download / Open Full Screen <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Button size="sm" variant="outline" onClick={() => setSelectedPreviewImage(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* DELETE MODAL */}
        <Modal
          isOpen={!!deleteTargetCustomer}
          onClose={() => setDeleteTargetCustomer(null)}
          title="Security Confirmation: Delete Customer"
        >
          <form onSubmit={handleExecuteDelete} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800 text-xs text-red-300 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-red-400">
                <AlertTriangle className="h-4 w-4" /> Customer hi delete hlen i duh chiang maw?
              </p>
              <p>Customer: <strong>{deleteTargetCustomer?.name}</strong> ({deleteTargetCustomer?.id})</p>
              <p className="text-[11px] text-red-400">He thil ti tur hian Super Admin Password chhut luh kher a ngai a ni.</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                Enter Super Admin Password *
              </label>
              <input
                type="password"
                placeholder="Enter Super Admin password"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500"
                required
              />
            </div>

            {securityError && <p className="text-xs text-red-400 font-semibold">{securityError}</p>}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setDeleteTargetCustomer(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy} variant="primary" className="bg-red-600 hover:bg-red-700 text-white">
                {isBusy ? "Verifying..." : "Confirm & Delete"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* EDIT MODAL */}
        <Modal
          isOpen={!!editTargetCustomer}
          onClose={() => setEditTargetCustomer(null)}
          title={`Edit Customer: ${editTargetCustomer?.id}`}
        >
          <form onSubmit={handleExecuteEdit} className="space-y-3.5">
            <Input label="Customer Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            <Input label="Phone Number" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required />
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">Veng</label>
              <select
                value={editVeng}
                onChange={(e) => setEditVeng(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
              >
                {SAIHA_VENGS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <Input label="Address / Landmark" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">Broadband Plan</label>
              <select
                value={editPlanId}
                onChange={(e) => setEditPlanId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
              >
                {INTERNET_PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-gray-100 dark:border-zinc-800">
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                Super Admin Password (Authorization Required) *
              </label>
              <input
                type="password"
                placeholder="Enter Super Admin password"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            {securityError && <p className="text-xs text-red-400 font-semibold">{securityError}</p>}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setEditTargetCustomer(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy} variant="primary">
                {isBusy ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* PASSWORD RESET MODAL */}
        <Modal
          isOpen={!!passTargetCustomer}
          onClose={() => setPassTargetCustomer(null)}
          title={`Reset Password: ${passTargetCustomer?.name}`}
        >
          <form onSubmit={handleResetCustomerPassword} className="space-y-4">
            <Input
              label="New Customer Password"
              placeholder="e.g. customer2026"
              value={newCustomerPass}
              onChange={(e) => setNewCustomerPass(e.target.value)}
              minLength={4}
              required
            />
            {passResetDone && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <Check className="h-4 w-4" /> Customer password updated!
              </p>
            )}
            <div className="flex justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setPassTargetCustomer(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" className="bg-amber-600 hover:bg-amber-700">
                Update Password
              </Button>
            </div>
          </form>
        </Modal>

        {/* ADD CUSTOMER MODAL */}
        <Modal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          title={onboardingBookingId ? "Onboard Booking as Customer" : "Add New Customer"}
        >
          <form onSubmit={handleCreateCustomer} className="space-y-3.5">
            <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input label="Mobile Phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-zinc-400 mb-1.5">
                Saiha Veng
              </label>
              <select
                value={veng}
                onChange={(e) => setVeng(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm"
              >
                {SAIHA_VENGS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Address / Landmark"
              placeholder="e.g. Near Govt College Gate"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-zinc-400 mb-1.5">
                Broadband Plan
              </label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm"
              >
                {INTERNET_PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Portal Initial Password"
              value={initialPass}
              onChange={(e) => setInitialPass(e.target.value)}
              required
            />
            <div className="flex justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy} variant="primary">
                {isBusy ? "Saving..." : "Save Customer"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardShell>
  );
}