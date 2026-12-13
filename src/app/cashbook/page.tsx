"use client";

import * as React from "react";
import {
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Plus,
  CloudUpload,
  CheckCircle2,
  Search,
  Calendar,
  X,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { formatINR, formatDateTime } from "@/lib/utils/format";
import { CashbookEntry } from "@/types";
import { fetchCashbook, addCashbookEntry } from "@/lib/services/data-store";
import { getLoggedInStaff } from "@/lib/services/staff-auth";

export default function CashbookPage() {
  const [entries, setEntries] = React.useState<CashbookEntry[]>([]);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [backupNotice, setBackupNotice] = React.useState<string | null>(null);

  // Filters state
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "income" | "expense">("all");
  const [dateRangePreset, setDateRangePreset] = React.useState<"all" | "today" | "this_month" | "custom">("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  // Form State
  const [type, setType] = React.useState<"income" | "expense">("expense");
  const [category, setCategory] = React.useState("Fiber Maintenance");
  const [amount, setAmount] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  const loadData = React.useCallback(async () => {
    const list = await fetchCashbook();
    setEntries(list);
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter Logic by Search & Date
  const filteredEntries = React.useMemo(() => {
    return entries.filter((e) => {
      const q = search.toLowerCase();
      const matchSearch =
        (e.description || "").toLowerCase().includes(q) ||
        (e.category || "").toLowerCase().includes(q) ||
        (e.id || "").toLowerCase().includes(q) ||
        (e.created_by || "").toLowerCase().includes(q);

      const matchType = typeFilter === "all" || e.type === typeFilter;

      // Date check
      const entryDate = new Date(e.created_at);
      const now = new Date();
      let matchDate = true;

      if (dateRangePreset === "today") {
        matchDate = entryDate.toDateString() === now.toDateString();
      } else if (dateRangePreset === "this_month") {
        matchDate =
          entryDate.getMonth() === now.getMonth() &&
          entryDate.getFullYear() === now.getFullYear();
      } else if (dateRangePreset === "custom") {
        if (startDate) {
          const s = new Date(startDate);
          s.setHours(0, 0, 0, 0);
          if (entryDate < s) matchDate = false;
        }
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          if (entryDate > end) matchDate = false;
        }
      }

      return matchSearch && matchType && matchDate;
    });
  }, [entries, search, typeFilter, dateRangePreset, startDate, endDate]);

  // Totals update dynamically according to active filters!
  const totalIncome = filteredEntries
    .filter((e) => e.type === "income")
    .reduce((s, e) => s + Number(e.amount), 0);
  const totalExpense = filteredEntries
    .filter((e) => e.type === "expense")
    .reduce((s, e) => s + Number(e.amount), 0);
  const netBalance = totalIncome - totalExpense;

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !description.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const staffName = getLoggedInStaff()?.name || "Desk Manager";
      const updated = await addCashbookEntry({
        type,
        category,
        amount: parseFloat(amount),
        description,
        created_by: staffName,
      });
      setEntries(updated);
      setAmount("");
      setDescription("");
      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportDriveBackup = () => {
    const month = new Date().toLocaleString("default", { month: "long" });
    const year = new Date().getFullYear();

    let csvContent = `FNF SAIHA INTERNET - FINANCIAL STATEMENT\n`;
    csvContent += `Generated: ${new Date().toLocaleDateString()}\n`;
    csvContent += `Filtered Income: ${totalIncome}\nFiltered Expenses: ${totalExpense}\nFiltered Net Balance: ${netBalance}\n\n`;
    csvContent += `Date,ID,Type,Category,Amount,Description,Staff\n`;

    filteredEntries.forEach((e) => {
      const sanitizedDesc = (e.description || "").replace(/"/g, '""');
      csvContent += `"${e.created_at.split("T")[0]}","${e.id}","${e.type.toUpperCase()}","${e.category}","${e.amount}","${sanitizedDesc}","${e.created_by}"\n`;
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `FNF_SAIHA_Accounting_Backup_${month}_${year}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setBackupNotice(
      `Accounting Statement (${filteredEntries.length} entries) download a ni e! Google Drive-ah i upload nghal thei e.`
    );
    setTimeout(() => setBackupNotice(null), 6000);
  };

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setDateRangePreset("all");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters = search || typeFilter !== "all" || dateRangePreset !== "all" || startDate || endDate;

  return (
    <DashboardShell requiredPermission="can_view_finance">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
              Cashbook &amp; Financial Accounting
            </h1>
            <p className="text-sm text-gray-500">
              Track ISP cash inflow, operational expenses, date filtering, and Google Drive backups.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={handleExportDriveBackup}
              variant="outline"
              className="gap-1.5 shadow-sm border-blue-500/50 text-blue-600 dark:text-blue-400 hover:bg-blue-950/30"
            >
              <CloudUpload className="h-4 w-4" /> Download Statement CSV
            </Button>
            <Button onClick={() => setIsModalOpen(true)} className="gap-2 shadow-sm bg-blue-600 hover:bg-blue-700">
              <Plus className="h-4 w-4" /> Record Entry
            </Button>
          </div>
        </div>

        {backupNotice && (
          <div className="p-3.5 rounded-xl bg-blue-100 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            <span>{backupNotice}</span>
          </div>
        )}

        {/* Dynamic Financial Stat Cards (Recalculates based on date/search) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase text-gray-500 block">
                  {dateRangePreset === "today" ? "Today's Income" : dateRangePreset === "this_month" ? "This Month's Income" : "Total Filtered Income"}
                </span>
                <span className="text-2xl font-black text-emerald-600 mt-1 block">{formatINR(totalIncome)}</span>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <TrendingUp className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase text-gray-500 block">
                  {dateRangePreset === "today" ? "Today's Expense" : dateRangePreset === "this_month" ? "This Month's Expense" : "Total Filtered Expense"}
                </span>
                <span className="text-2xl font-black text-red-500 mt-1 block">{formatINR(totalExpense)}</span>
              </div>
              <div className="h-10 w-10 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
                <TrendingDown className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase text-gray-500 block">Net Profit / Balance</span>
                <span className={`text-2xl font-black mt-1 block ${netBalance >= 0 ? "text-blue-600 dark:text-blue-400" : "text-red-500"}`}>
                  {formatINR(netBalance)}
                </span>
              </div>
              <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <IndianRupee className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* SEARCH & DATE FILTER TOOLBAR */}
        <Card className="border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
              {/* Search Bar */}
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search description, category, staff, ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Type & Date Presets */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "all" | "income" | "expense")}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200"
                >
                  <option value="all">All Types (Income &amp; Expense)</option>
                  <option value="income">+ Income Only</option>
                  <option value="expense">- Expense Only</option>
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

            {/* Custom Date Inputs (when Custom is selected) */}
            {dateRangePreset === "custom" && (
              <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center gap-3 text-xs">
                <span className="text-gray-400 font-semibold">Filter Date Range:</span>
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

        {/* Ledger Table */}
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-zinc-900 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3.5">Date &amp; ID</th>
                <th className="px-5 py-3.5">Type &amp; Category</th>
                <th className="px-5 py-3.5">Description</th>
                <th className="px-5 py-3.5">Staff</th>
                <th className="px-5 py-3.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
              {filteredEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-gray-50/50 dark:hover:bg-zinc-900/50">
                  <td className="px-5 py-4">
                    <span className="font-mono text-xs font-bold text-gray-400 block">{entry.id}</span>
                    <span className="text-xs text-gray-600 dark:text-zinc-400">{formatDateTime(entry.created_at)}</span>
                  </td>
                  <td className="px-5 py-4">
                    <Badge variant={entry.type === "income" ? "success" : "danger"}>
                      {entry.type.toUpperCase()}
                    </Badge>
                    <span className="text-xs text-gray-500 block mt-1">{entry.category}</span>
                  </td>
                  <td className="px-5 py-4 text-xs font-medium text-gray-900 dark:text-white max-w-xs">
                    {entry.description}
                  </td>
                  <td className="px-5 py-4 text-xs text-gray-500">
                    {entry.created_by}
                  </td>
                  <td className={`px-5 py-4 text-right font-bold text-sm ${entry.type === "income" ? "text-emerald-600" : "text-red-500"}`}>
                    {entry.type === "income" ? "+" : "-"}{formatINR(entry.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredEntries.length === 0 && (
            <div className="text-center py-10 text-sm text-gray-500">
              Entry engmah hmuh a ni lo. Filter/Search check rawh.
            </div>
          )}
        </div>

        {/* Modal */}
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title="Record Income or Expense Entry"
        >
          <form onSubmit={handleAddEntry} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setType("income")}
                className={`py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                  type === "income"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-gray-100 dark:bg-zinc-800 text-gray-500"
                }`}
              >
                + Income (Pawisa Lut)
              </button>
              <button
                type="button"
                onClick={() => setType("expense")}
                className={`py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                  type === "expense"
                    ? "bg-red-600 text-white border-red-600"
                    : "bg-gray-100 dark:bg-zinc-800 text-gray-500"
                }`}
              >
                - Expense (Hmanral)
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm"
              >
                {type === "income" ? (
                  <>
                    <option value="Subscription">Monthly Subscription</option>
                    <option value="New Installation">New Fiber Installation Fee</option>
                    <option value="Router Sale">ONU / Router Sale</option>
                    <option value="Other Income">Other Income</option>
                  </>
                ) : (
                  <>
                    <option value="Fiber Maintenance">Fiber Line Repair &amp; Maintenance</option>
                    <option value="Power/Electricity">Electricity &amp; Generator Fuel</option>
                    <option value="Bandwidth Upstream">Upstream ISP Bandwidth Bill</option>
                    <option value="Staff Salary">Staff Allowance / Salary</option>
                    <option value="Office Expense">Office Tea &amp; Supplies</option>
                  </>
                )}
              </select>
            </div>

            <Input
              label="Amount (₹)"
              type="number"
              placeholder="e.g. 1500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            <Input
              label="Description / Purpose"
              placeholder="e.g. Purchased 2 rolls drop cable for Siahatla"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} variant="primary">
                {isSaving ? "Saving..." : "Save Cashbook Entry"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardShell>
  );
}