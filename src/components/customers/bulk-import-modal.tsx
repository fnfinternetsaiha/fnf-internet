"use client";

import * as React from "react";
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SAIHA_VENGS } from "@/lib/constants/veng";
import { INTERNET_PLANS, InternetPlan } from "@/lib/constants/plans";
import { createCustomerRecord } from "@/lib/services/data-store";
import { formatINR } from "@/lib/utils/format";
import { Customer } from "@/types";

export interface ParsedImportRow {
  rowNum: number;
  selected: boolean;
  name: string;
  phone: string;
  veng: string;
  address_detail: string;
  plan: InternetPlan;
  password: string;
  error?: string;
}

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCustomers: Customer[];
  onImported: () => Promise<void>;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  if (delimiter === "\t") return line.split("\t").map((c) => c.trim());
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function matchPlan(raw: string): InternetPlan {
  const q = raw.trim().toLowerCase();
  if (!q) return INTERNET_PLANS[1];
  const byId = INTERNET_PLANS.find((p) => p.id.toLowerCase() === q);
  if (byId) return byId;
  const num = parseInt(q.replace(/\D/g, ""), 10);
  if (num) {
    const bySpeedOrPrice = INTERNET_PLANS.find((p) => p.speed_mbps === num || p.price === num);
    if (bySpeedOrPrice) return bySpeedOrPrice;
  }
  const byName = INTERNET_PLANS.find((p) => p.name.toLowerCase().includes(q));
  return byName || INTERNET_PLANS[1];
}

function matchVeng(raw: string): string {
  const q = raw.trim().toLowerCase();
  if (!q) return SAIHA_VENGS[0];
  const exact = SAIHA_VENGS.find((v) => v.toLowerCase() === q);
  if (exact) return exact;
  const partial = SAIHA_VENGS.find((v) => v.toLowerCase().includes(q) || q.includes(v.toLowerCase()));
  return partial || SAIHA_VENGS[0];
}

function cleanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

function parseSpreadsheetText(rawText: string, existingCustomers: Customer[]): ParsedImportRow[] {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const firstCols = splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) => ["name", "customer", "phone", "mobile", "veng", "plan"].some((k) => c.includes(k)));

  let idxName = 0, idxPhone = 1, idxVeng = 2, idxAddr = 3, idxPlan = 4, idxPass = 5;
  if (hasHeader) {
    const findIdx = (keys: string[], fallback: number) => {
      const i = firstCols.findIndex((c) => keys.some((k) => c.includes(k)));
      return i >= 0 ? i : fallback;
    };
    idxName = findIdx(["name", "customer"], 0);
    idxPhone = findIdx(["phone", "mobile", "contact"], 1);
    idxVeng = findIdx(["veng", "locality", "area"], 2);
    idxAddr = findIdx(["address", "landmark", "detail"], 3);
    idxPlan = findIdx(["plan", "speed", "mbps", "price", "charge"], 4);
    idxPass = findIdx(["pass"], 5);
  }

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const existingPhones = new Set(existingCustomers.map((c) => cleanPhone(c.phone)));
  const seenBatchPhones = new Set<string>();

  return dataLines.map((line, i) => {
    const cols = splitCsvLine(line, delimiter);
    const name = (cols[idxName] || "").trim();
    const phone = cleanPhone(cols[idxPhone] || "");
    const veng = matchVeng(cols[idxVeng] || "");
    const address_detail = (cols[idxAddr] || "").trim();
    const plan = matchPlan(cols[idxPlan] || "");
    const password = (cols[idxPass] || "").trim() || "password123";

    let error: string | undefined;
    if (name.length < 2) error = "Name missing";
    else if (phone.length !== 10) error = "Invalid 10-digit phone";
    else if (existingPhones.has(phone)) error = "Already exists";
    else if (seenBatchPhones.has(phone)) error = "Duplicate in file";

    if (phone.length === 10) seenBatchPhones.add(phone);

    return { rowNum: i + 1, selected: !error, name, phone, veng, address_detail, plan, password, error };
  });
}
export function BulkImportModal({ isOpen, onClose, existingCustomers, onImported }: BulkImportModalProps) {
  const [rawText, setRawText] = React.useState("");
  const [rows, setRows] = React.useState<ParsedImportRow[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [progress, setProgress] = React.useState({ done: 0, total: 0 });
  const [resultMsg, setResultMsg] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!rawText.trim()) {
      setRows([]);
      return;
    }
    setRows(parseSpreadsheetText(rawText, existingCustomers));
  }, [rawText, existingCustomers]);

  function handleDownloadTemplate() {
    const sample = [
      "Name,Phone,Veng,Address,Plan,Password",
      "Vanlalruata,9862112233,College Veng,Near College Gate,50,password123",
      "B. Lalhmingliana,9436223344,New Saiha East,Opp. Vety Office,100,password123",
      "K. Zodinpuii,8974334455,Meisatla,Near Church Road,30,password123",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fnf_saiha_customers_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setResultMsg(null);
    e.target.value = "";
  }

  function toggleRow(idx: number) {
    setRows((prev) => prev.map((r, i) => (i === idx && !r.error ? { ...r, selected: !r.selected } : r)));
  }

  const selectedValidRows = rows.filter((r) => r.selected && !r.error);

  async function handleImport() {
    if (selectedValidRows.length === 0) return;
    setImporting(true);
    setProgress({ done: 0, total: selectedValidRows.length });
    setResultMsg(null);
    let successCount = 0;

    for (let i = 0; i < selectedValidRows.length; i++) {
      const r = selectedValidRows[i];
      try {
        await createCustomerRecord({
          name: r.name,
          phone: r.phone,
          veng: r.veng,
          address_detail: r.address_detail,
          plan_id: r.plan.id,
          password: r.password,
        });
        successCount++;
      } catch (err) {
        console.error("Failed importing row:", r.name, err);
      }
      setProgress({ done: i + 1, total: selectedValidRows.length });
    }

    await onImported();
    setImporting(false);
    setResultMsg(`${successCount} customers imported successfully!`);
    setRawText("");
    setRows([]);
  }

  function handleClose() {
    if (importing) return;
    setResultMsg(null);
    onClose();
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Bulk Add Customers (Excel / CSV)" className="max-w-3xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900/60 p-3">
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-zinc-300">
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
            <span>Upload a <strong>.csv</strong> file or copy-paste rows directly from <strong>Excel</strong>.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
              <Download className="h-3.5 w-3.5 mr-1.5" /> Sample CSV
            </Button>
            <input ref={fileInputRef} type="file" accept=".csv,.tsv,.txt" onChange={handleFileChange} className="hidden" />
            <Button type="button" variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5 mr-1.5" /> Upload CSV
            </Button>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold uppercase text-gray-400 block mb-1.5">
            Paste Excel / CSV Data (Columns: Name, Phone, Veng, Address, Plan, Password)
          </label>
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => { setRawText(e.target.value); setResultMsg(null); }}
            placeholder={"Lalruata\t9862112233\tCollege Veng\tNear Gate\t50\nBeiratha\t9436223344\tNew Saiha East\tBazar Road\t100"}
            className="w-full rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {resultMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> {resultMsg}
          </div>
        )}

        {rows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-gray-500 dark:text-zinc-400">
                Preview: {selectedValidRows.length} valid / {rows.length} total rows
              </span>
              {rows.some((r) => r.error) && (
                <span className="flex items-center gap-1 text-rose-500">
                  <AlertCircle className="h-3.5 w-3.5" /> {rows.filter((r) => r.error).length} rows skipped (invalid/duplicate)
                </span>
              )}
            </div>

            <div className="max-h-60 overflow-auto rounded-xl border border-gray-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-gray-100 dark:bg-zinc-900 text-[10px] font-bold uppercase text-gray-500">
                  <tr>
                    <th className="p-2.5 w-8">Use</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Phone</th>
                    <th className="p-2.5">Veng</th>
                    <th className="p-2.5">Plan</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
                  {rows.map((r, idx) => (
                    <tr key={r.rowNum} className={r.error ? "bg-rose-500/5" : ""}>
                      <td className="p-2.5">
                        <input type="checkbox" checked={r.selected} disabled={Boolean(r.error)} onChange={() => toggleRow(idx)} />
                      </td>
                      <td className="p-2.5 font-semibold text-gray-900 dark:text-white">{r.name || "-"}</td>
                      <td className="p-2.5 font-mono text-gray-600 dark:text-zinc-300">{r.phone || "-"}</td>
                      <td className="p-2.5 text-gray-600 dark:text-zinc-300">{r.veng}</td>
                      <td className="p-2.5 text-gray-700 dark:text-zinc-200">{r.plan.speed_mbps}M ({formatINR(r.plan.price)})</td>
                      <td className="p-2.5">
                        {r.error ? <Badge variant="danger">{r.error}</Badge> : <Badge variant="success">Ready</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs font-semibold text-blue-500">
            {importing ? `Importing ${progress.done} / ${progress.total} customers...` : ""}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleClose} disabled={importing}>Close</Button>
            <Button type="button" variant="primary" disabled={importing || selectedValidRows.length === 0} onClick={handleImport}>
              {importing ? "Importing..." : `Import ${selectedValidRows.length} Customers`}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
