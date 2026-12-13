"use client";

import * as React from "react";
import {
  CheckCircle2,
  Eye,
  Search,
  Check,
  X,
  Smartphone,
  Clock,
  FileCheck2,
  UploadCloud,
  Calendar,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { formatINR, formatDateTime } from "@/lib/utils/format";
import { PaymentRecord } from "@/types";
import {
  fetchPayments,
  approvePaymentByAdmin,
  rejectPaymentByAdmin,
} from "@/lib/services/data-store";
import { getLoggedInStaff } from "@/lib/services/staff-auth";

interface BankTxn {
  date: string;
  desc: string;
  utr: string;
  amount: number;
  matchedPayment?: PaymentRecord;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export default function PaymentsPage() {
  const [payments, setPayments] = React.useState<PaymentRecord[]>([]);
  const [search, setSearch] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState("all");

  // Date filters
  const [dateRangePreset, setDateRangePreset] = React.useState<"all" | "today" | "this_month" | "custom">("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [selectedProof, setSelectedProof] = React.useState<PaymentRecord | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<PaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = React.useState("Bank-ah pawisa a lut lo");
  const [actionNotice, setActionNotice] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [isReconcileModalOpen, setIsReconcileModalOpen] = React.useState(false);
  const [bankTxns, setBankTxns] = React.useState<BankTxn[]>([]);
  const [reconcileReport, setReconcileReport] = React.useState<{
    matched: number;
    pending: number;
    unmatchedBank: number;
  } | null>(null);

  const loadData = React.useCallback(async () => {
    const data = await fetchPayments();
    setPayments(data);
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (paymentId: string, customerName: string) => {
    setBusyId(paymentId);
    const staffName = getLoggedInStaff()?.name || "Desk Manager";
    const success = await approvePaymentByAdmin(paymentId, staffName);
    if (success) {
      await loadData();
      setActionNotice(
        `Approved! ${customerName} validity extended 30 days, added to Recharge Queue & Cashbook.`
      );
      setTimeout(() => setActionNotice(null), 5000);
    }
    setBusyId(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    await rejectPaymentByAdmin(rejectTarget.id, rejectReason.trim() || "Bank-ah a lut lo");
    setRejectTarget(null);
    await loadData();
  };

  const handleBankFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) return;

    const parsed: BankTxn[] = lines.slice(1).map((line) => {
      const parts = parseCsvLine(line);
      const desc = parts[1] || "UPI CREDIT";
      const utrMatch = desc.match(/(?:UTR|UPI|REF|NO)?[\s:/-]*([A-Za-z0-9]{8,22})/i);
      const utr = utrMatch ? utrMatch[1] : desc;
      const amt = parseFloat((parts[2] || "0").replace(/[^0-9.]/g, "")) || 0;
      return {
        date: parts[0] || new Date().toISOString().split("T")[0],
        desc,
        utr,
        amount: amt,
      };
    });

    const allPayments = await fetchPayments();
    const usedIds = new Set<string>();
    let matchedCount = 0;

    const matchedList: BankTxn[] = parsed.map((bank) => {
      const found = allPayments.find((p) => {
        if (usedIds.has(p.id) || !p.transaction_ref) return false;
        const ref = p.transaction_ref.trim().toUpperCase();
        if (ref.length < 6) return false;
        const utrMatch =
          bank.utr.toUpperCase() === ref || bank.desc.toUpperCase().includes(ref);
        const amountMatch = Math.abs(Number(p.amount) - bank.amount) < 0.01;
        return utrMatch && (bank.amount === 0 || amountMatch);
      });

      if (found) {
        usedIds.add(found.id);
        matchedCount++;
        return { ...bank, matchedPayment: found };
      }
      return bank;
    });

    setBankTxns(matchedList);
    setReconcileReport({
      matched: matchedCount,
      pending: allPayments.filter((p) => p.status === "pending").length,
      unmatchedBank: parsed.length - matchedCount,
    });
  };

  const handleApproveAllMatched = async () => {
    let count = 0;
    const staffName = getLoggedInStaff()?.name || "Auto Bank Reconcile";
    for (const txn of bankTxns) {
      if (txn.matchedPayment && txn.matchedPayment.status === "pending") {
        await approvePaymentByAdmin(txn.matchedPayment.id, staffName);
        count++;
      }
    }

    await loadData();
    setIsReconcileModalOpen(false);
    setActionNotice(
      `Hlawhtling takin Bank Statement atangin payments ${count} auto-verify leh approve a ni e!`
    );
    setTimeout(() => setActionNotice(null), 5000);
  };

  const filtered = payments.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      (p.customer_name || "").toLowerCase().includes(q) ||
      p.customer_id.toLowerCase().includes(q) ||
      (p.transaction_ref || "").toLowerCase().includes(q);

    const matchesStatus = filterStatus === "all" || p.status === filterStatus;

    // Date matching
    const payDate = new Date(p.created_at);
    const now = new Date();
    let matchesDate = true;

    if (dateRangePreset === "today") {
      matchesDate = payDate.toDateString() === now.toDateString();
    } else if (dateRangePreset === "this_month") {
      matchesDate =
        payDate.getMonth() === now.getMonth() &&
        payDate.getFullYear() === now.getFullYear();
    } else if (dateRangePreset === "custom") {
      if (startDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        if (payDate < s) matchesDate = false;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        if (payDate > end) matchesDate = false;
      }
    }

    return matchesSearch && matchesStatus && matchesDate;
  });

  const pendingCount = payments.filter((p) => p.status === "pending").length;

  const clearFilters = () => {
    setSearch("");
    setFilterStatus("all");
    setDateRangePreset("all");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters = search || filterStatus !== "all" || dateRangePreset !== "all" || startDate || endDate;

  return (
    <DashboardShell requiredPermission="can_approve_payments">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
              Payments &amp; Portal Submissions
            </h1>
            <p className="text-sm text-gray-500">
              Verify customer UPI submissions, filter by date, and reconcile strictly by UTR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => setIsReconcileModalOpen(true)}
              variant="outline"
              className="gap-1.5 shadow-sm border-blue-500/50 text-blue-600 dark:text-blue-400 hover:bg-blue-950/30"
            >
              <FileCheck2 className="h-4 w-4" /> Bank Statement En-milhna (Reconcile)
            </Button>
            {pendingCount > 0 && (
              <div className="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
                <Clock className="h-4 w-4 animate-spin" /> {pendingCount} Pending Approval
              </div>
            )}
          </div>
        </div>

        {actionNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* SEARCH & DATE FILTERS TOOLBAR */}
        <Card className="border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search Customer ID, Name, or UTR..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200"
                >
                  <option value="all">All Status ({payments.length})</option>
                  <option value="pending">Pending Approval ({pendingCount})</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>

                <div className="inline-flex rounded-lg border border-gray-300 dark:border-zinc-700 p-0.5 bg-gray-50 dark:bg-zinc-900 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDateRangePreset("all")}
                    className={`px-3 py-1.5 rounded-md transition ${dateRangePreset === "all" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    All Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateRangePreset("today")}
                    className={`px-3 py-1.5 rounded-md transition ${dateRangePreset === "today" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateRangePreset("this_month")}
                    className={`px-3 py-1.5 rounded-md transition ${dateRangePreset === "this_month" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateRangePreset("custom")}
                    className={`px-3 py-1.5 rounded-md transition flex items-center gap-1 ${dateRangePreset === "custom" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-white"}`}
                  >
                    <Calendar className="h-3 w-3" /> Custom
                  </button>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="p-2 text-xs text-gray-400 hover:text-red-400 flex items-center gap-1 rounded-lg border border-zinc-800"
                    title="Clear Filters"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {dateRangePreset === "custom" && (
              <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center gap-3 text-xs">
                <span className="text-gray-400 font-semibold">Filter Payment Date:</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">From:</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">To:</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payments Table */}
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-zinc-900 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3.5">Customer &amp; ID</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Method &amp; UTR</th>
                <th className="px-5 py-3.5">Time Submitted</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Admin Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50/50 dark:hover:bg-zinc-900/50">
                  <td className="px-5 py-4">
                    <span className="font-mono text-xs font-bold text-blue-500 block">{item.customer_id}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{item.customer_name}</span>
                  </td>
                  <td className="px-5 py-4 font-bold text-emerald-500">
                    {formatINR(item.amount)}
                  </td>
                  <td className="px-5 py-4">
                    <span className="flex items-center gap-1 text-xs uppercase font-semibold text-gray-800 dark:text-zinc-200">
                      <Smartphone className="h-3 w-3 text-blue-500" /> {item.payment_method}
                    </span>
                    <span className="font-mono text-xs text-gray-400 block">{item.transaction_ref}</span>
                  </td>
                  <td className="px-5 py-4 text-xs text-gray-500">
                    {formatDateTime(item.created_at)}
                  </td>
                  <td className="px-5 py-4">
                    {item.status === "pending" ? (
                      <Badge variant="warning">Pending Approval</Badge>
                    ) : item.status === "approved" ? (
                      <Badge variant="success">Approved</Badge>
                    ) : (
                      <Badge variant="danger">Rejected</Badge>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedProof(item)}
                        className="text-xs h-8"
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" /> Proof
                      </Button>

                      {item.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={busyId === item.id}
                            onClick={() => handleApprove(item.id, item.customer_name || "")}
                            className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {busyId === item.id ? "..." : "Approve & Recharge"}
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectTarget(item);
                              setRejectReason("Bank-ah pawisa a lut lo");
                            }}
                            className="text-xs h-8 text-red-500 border-red-300 hover:bg-red-950/30"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="text-center py-10 text-sm text-gray-500">
              Filter mil zawn chhuah payment a awm lo.
            </div>
          )}
        </div>

        {/* RECONCILE MODAL */}
        <Modal
          isOpen={isReconcileModalOpen}
          onClose={() => setIsReconcileModalOpen(false)}
          title="Bank Statement & Payment UTR En-milhna (Reconciliation)"
          className="max-w-3xl"
        >
          <div className="space-y-4">
            <p className="text-xs text-gray-500">
              Upload bank statement CSV. Auto-match matches strictly by UTR/Reference + Amount to prevent wrong customer approval.
            </p>

            <label className="border-2 border-dashed border-slate-300 dark:border-zinc-700 hover:border-blue-500 rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer bg-slate-50 dark:bg-zinc-900/50 transition">
              <input type="file" accept=".csv,.txt" onChange={handleBankFileUpload} className="hidden" />
              <UploadCloud className="h-8 w-8 text-blue-500 mb-2" />
              <span className="text-xs font-semibold text-gray-800 dark:text-zinc-200">
                Upload Bank Statement (CSV / Text)
              </span>
              <span className="text-[11px] text-gray-400 mt-0.5">Columns: Date, Narration/UTR, Credit Amount</span>
            </label>

            {reconcileReport && (
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center">
                  <span className="text-xs text-emerald-600 font-semibold block">UTR Matched</span>
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{reconcileReport.matched} Matched</span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-center">
                  <span className="text-xs text-amber-600 font-semibold block">System Pending</span>
                  <span className="text-xl font-bold text-amber-700 dark:text-amber-400">{reconcileReport.pending} Pending</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-center">
                  <span className="text-xs text-slate-500 font-semibold block">Unmatched Bank Rows</span>
                  <span className="text-xl font-bold text-slate-700 dark:text-slate-300">{reconcileReport.unmatchedBank}</span>
                </div>
              </div>
            )}

            {bankTxns.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-200 dark:border-zinc-800 text-xs">
                <table className="w-full text-left">
                  <thead className="bg-gray-100 dark:bg-zinc-800 text-[11px] uppercase">
                    <tr>
                      <th className="p-2">Bank Date &amp; UTR</th>
                      <th className="p-2">Bank Credit</th>
                      <th className="p-2">Matched Customer</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
                    {bankTxns.map((t, idx) => (
                      <tr key={idx} className={t.matchedPayment ? "bg-emerald-50/30 dark:bg-emerald-950/20" : ""}>
                        <td className="p-2">
                          <span className="font-mono text-gray-500 block text-[10px]">{t.date}</span>
                          <span className="font-mono font-semibold text-blue-500">{t.utr}</span>
                        </td>
                        <td className="p-2 font-bold text-emerald-500">{formatINR(t.amount)}</td>
                        <td className="p-2">
                          {t.matchedPayment ? (
                            <div>
                              <span className="font-bold text-gray-900 dark:text-white block">{t.matchedPayment.customer_name}</span>
                              <span className="font-mono text-[10px] text-gray-400">({t.matchedPayment.customer_id})</span>
                            </div>
                          ) : (
                            <span className="text-gray-400 text-[11px]">No UTR match</span>
                          )}
                        </td>
                        <td className="p-2">
                          {t.matchedPayment ? (
                            <Badge variant={t.matchedPayment.status === "approved" ? "success" : "warning"}>
                              {t.matchedPayment.status === "approved" ? "Already Approved" : "Ready to Approve"}
                            </Badge>
                          ) : (
                            <Badge variant="default">Bank Credit Only</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
              <Button variant="outline" onClick={() => setIsReconcileModalOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={handleApproveAllMatched}
                disabled={!bankTxns.some((t) => t.matchedPayment?.status === "pending")}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Approve Matched Pending
              </Button>
            </div>
          </div>
        </Modal>

        {/* PROOF MODAL */}
        <Modal
          isOpen={!!selectedProof}
          onClose={() => setSelectedProof(null)}
          title={`Payment Proof: ${selectedProof?.customer_name}`}
        >
          {selectedProof && (
            <div className="space-y-4">
              {selectedProof.screenshot_url ? (
                <img
                  src={selectedProof.screenshot_url}
                  alt="Receipt Proof"
                  className="max-h-72 w-full object-contain rounded-xl border border-gray-200 dark:border-zinc-800 bg-black"
                />
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-zinc-700 text-center text-xs text-gray-400">
                  Screenshot thlalak upload tel loh (UTR Reference chiah thehluh a ni).
                </div>
              )}
              <div className="p-3 bg-gray-50 dark:bg-zinc-900 rounded-xl text-xs space-y-1">
                <p><strong>Customer:</strong> {selectedProof.customer_name} ({selectedProof.customer_id})</p>
                <p><strong>UTR Ref:</strong> <span className="font-mono text-blue-500 font-bold">{selectedProof.transaction_ref}</span></p>
                <p><strong>Amount:</strong> <span className="font-bold text-emerald-500">{formatINR(selectedProof.amount)}</span></p>
                <p><strong>Notes:</strong> {selectedProof.notes}</p>
                <p><strong>Status:</strong> <span className="uppercase font-bold">{selectedProof.status}</span></p>
              </div>

              {selectedProof.status === "pending" && (
                <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-zinc-800">
                  <Button
                    variant="primary"
                    onClick={async () => {
                      await handleApprove(selectedProof.id, selectedProof.customer_name || "");
                      setSelectedProof(null);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                  >
                    <Check className="h-4 w-4" /> Approve &amp; Extend Validity
                  </Button>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* REJECT MODAL */}
        <Modal
          isOpen={!!rejectTarget}
          onClose={() => setRejectTarget(null)}
          title={`Reject Payment: ${rejectTarget?.customer_name}`}
        >
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <Input
              label="Rejection Reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              required
            />
            <div className="flex justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger">
                Confirm Reject
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardShell>
  );
}