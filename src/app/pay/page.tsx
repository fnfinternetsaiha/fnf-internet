"use client";

import * as React from "react";
import Link from "next/link";
import {
  Wifi,
  Lock,
  Phone,
  LogOut,
  Smartphone,
  AlertCircle,
  MapPin,
  Clock,
  Zap,
  Check,
  Headphones,
  Eye,
  EyeOff,
  Receipt,
  UploadCloud,
  KeyRound,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { formatINR, formatDate, daysUntilExpiry } from "@/lib/utils/format";
import { INTERNET_PLANS } from "@/lib/constants/plans";
import {
  loginCustomer,
  fetchCustomerById,
  fetchPayments,
  submitCustomerPayment,
  updateCustomerPassword,
} from "@/lib/services/data-store";
import { uploadCustomerReceipt } from "@/lib/services/cloudinary";
import { Customer, PaymentRecord } from "@/types";

const SESSION_KEY = "fnf_logged_in_customer_v6";

export default function CustomerBillingHub() {
  const [customer, setCustomer] = React.useState<Customer | null>(null);

  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPass, setShowPass] = React.useState(false);
  const [loginError, setLoginError] = React.useState("");
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);

  const [selectedPlanId, setSelectedPlanId] = React.useState("fnf-50");
  const [utrInput, setUtrInput] = React.useState("");
  const [screenshotUrl, setScreenshotUrl] = React.useState<string>("");
  const [isUploadingImage, setIsUploadingImage] = React.useState(false);
  const [submitError, setSubmitError] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submittedPayment, setSubmittedPayment] = React.useState<PaymentRecord | null>(null);

  const [showPassChange, setShowPassChange] = React.useState(false);
  const [newCustomerPass, setNewCustomerPass] = React.useState("");
  const [passChangedMsg, setPassChangedMsg] = React.useState("");

  React.useEffect(() => {
    const syncSession = async () => {
      if (typeof window === "undefined") return;
      const saved = localStorage.getItem(SESSION_KEY);
      if (!saved) return;
      try {
        const parsed = JSON.parse(saved) as Customer;
        const latest = (await fetchCustomerById(parsed.id)) || parsed;
        setCustomer(latest);
        setSelectedPlanId(latest.plan_id || "fnf-50");
        localStorage.setItem(SESSION_KEY, JSON.stringify(latest));

        const allPayments = await fetchPayments();
        const pending = allPayments.find(
          (p) => p.customer_id === latest.id && p.status === "pending"
        );
        if (pending) setSubmittedPayment(pending);
      } catch {
        localStorage.removeItem(SESSION_KEY);
      }
    };
    syncSession();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setIsLoggingIn(true);

    try {
      const res = await loginCustomer(phone, password);
      if (res.success && res.customer) {
        setCustomer(res.customer);
        setSelectedPlanId(res.customer.plan_id || "fnf-50");
        localStorage.setItem(SESSION_KEY, JSON.stringify(res.customer));

        const allPayments = await fetchPayments();
        const pending = allPayments.find(
          (p) => p.customer_id === res.customer!.id && p.status === "pending"
        );
        if (pending) setSubmittedPayment(pending);
      } else {
        setLoginError(res.error || "Mobile number emaw password a dik lo.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(SESSION_KEY);
    setCustomer(null);
    setSubmittedPayment(null);
    setUtrInput("");
    setScreenshotUrl("");
  };

  const selectedPlan = INTERNET_PLANS.find((p) => p.id === selectedPlanId) || INTERNET_PLANS[0];

  const handleOpenUpiApp = () => {
    if (!customer) return;
    const upiUri = `upi://pay?pa=fnfsaiha@okaxis&pn=FNF%20SAIHA%20INTERNET&am=${selectedPlan.price}&cu=INR&tn=Recharge%20${customer.id}`;
    window.location.href = upiUri;
  };

  const handleScreenshotPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !customer) return;
    setSubmitError("");
    setIsUploadingImage(true);
    try {
      // Compresses client-side and uploads to fnf_saiha_payments/{customer.id} with 90d retention tag
      const uploadedCdnUrl = await uploadCustomerReceipt(file, customer.id);
      setScreenshotUrl(uploadedCdnUrl);
    } catch {
      setSubmitError("Cloudinary-ah screenshot upload a hlawhchham. Cloudinary preset 'fnf_uploads' kha Unsigned a nih leh nih loh check rawh.");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || isSubmitting) return;
    setSubmitError("");

    const cleanUtr = utrInput.trim();
    if (cleanUtr.length < 6) {
      setSubmitError("Khawngaihin UPI / Bank UTR Reference dik tak (minimum 6 characters) chhu lut rawh.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payment = await submitCustomerPayment(
        customer,
        selectedPlan.id,
        selectedPlan.price,
        cleanUtr,
        screenshotUrl || undefined
      );
      setSubmittedPayment(payment);
      setUtrInput("");
      setScreenshotUrl("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCustomerPassChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || newCustomerPass.trim().length < 4) return;
    await updateCustomerPassword(customer.id, newCustomerPass.trim());
    setNewCustomerPass("");
    setPassChangedMsg("Password thlak fel a ni e!");
    setTimeout(() => {
      setPassChangedMsg("");
      setShowPassChange(false);
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-blue-600 selection:text-white antialiased">
      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md sticky top-0 z-30 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-black text-base sm:text-lg tracking-tight text-white flex items-center gap-2">
                FNF SAIHA <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30">Self-Care Hub</span>
              </h1>
            </div>
          </Link>
        </div>

        <div>
          {customer && (
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-lg bg-red-950/60 border border-red-800/80 text-red-300 hover:bg-red-900/40 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto p-4 sm:py-8 space-y-6">
        {!customer ? (
          <div className="bg-slate-900/90 border border-slate-800/90 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur space-y-6">
            <div className="text-center space-y-2">
              <div className="h-14 w-14 rounded-2xl bg-blue-600/10 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto mb-2">
                <Lock className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-black text-white">Sign In to Your Account</h2>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Customer login with registered 10-digit mobile number.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                  Registered Mobile Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                  <input
                    
                    type="tel" placeholder="Enter 10-digit registered mobile number" maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                  Customer Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                  <input
                    type={showPass ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-10 py-3 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3.5 top-3.5 text-slate-500 hover:text-slate-300 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/80 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold text-sm text-white transition shadow-lg shadow-blue-600/30 cursor-pointer disabled:opacity-60"
              >
                {isLoggingIn ? "Signing In..." : "Sign In to Self-Care Hub"}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-800/80 text-center">
              <p className="text-xs text-slate-400 flex items-center justify-center gap-1.5">
                <Headphones className="h-3.5 w-3.5 text-blue-400" />
                Password theihnghilh chuan Saiha NOC (9862001122) be rawh le.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-slate-900 via-slate-900/90 to-blue-950/40 border border-slate-800/90 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      {customer.id}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      {customer.status === "active" ? "Optical Fiber Online" : "Subscription Expired"}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-white">{customer.name}</h2>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" /> {customer.veng}, Saiha &bull; {customer.phone}
                  </p>
                </div>

                <div className="bg-slate-950/60 border border-slate-800/90 rounded-2xl p-3 sm:text-right min-w-[140px]">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                    Validity Status
                  </span>
                  <span className={`text-xl font-black ${daysUntilExpiry(customer.expiry_date) <= 3 ? "text-amber-400" : "text-white"}`}>
                    {daysUntilExpiry(customer.expiry_date) > 0 ? `${daysUntilExpiry(customer.expiry_date)} Days Left` : "Plan Expired"}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    Exp: {formatDate(customer.expiry_date)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowPassChange(!showPassChange)}
                  className="text-xs text-slate-400 hover:text-blue-400 flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Change My Password
                </button>
              </div>

              {showPassChange && (
                <form onSubmit={handleCustomerPassChange} className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="password"
                    placeholder="New password (min 4 chars)"
                    value={newCustomerPass}
                    onChange={(e) => setNewCustomerPass(e.target.value)}
                    minLength={4}
                    required
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Save Password
                  </button>
                </form>
              )}
              {passChangedMsg && (
                <p className="text-xs text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {passChangedMsg}
                </p>
              )}
            </div>

            {submittedPayment && submittedPayment.status === "pending" && (
              <div className="bg-amber-950/40 border border-amber-800/80 rounded-3xl p-5 shadow-xl space-y-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center font-bold">
                    <Clock className="h-5 w-5 animate-spin" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">
                      Status: Under Verification by Admin
                    </span>
                    <h4 className="text-base font-bold text-white">Payment Thehluh a ni e! (Pending Approval)</h4>
                  </div>
                </div>
                <div className="p-3 bg-slate-950/80 rounded-xl border border-amber-900/50 text-xs text-slate-300 space-y-1">
                  <p><strong>UTR Ref:</strong> <span className="font-mono text-amber-400">{submittedPayment.transaction_ref}</span> &bull; <strong>Amount:</strong> {formatINR(submittedPayment.amount)}</p>
                  {submittedPayment.screenshot_url && (
                    <p className="text-[11px] text-blue-400 truncate">
                      <strong>Cloudinary CDN:</strong> {submittedPayment.screenshot_url}
                    </p>
                  )}
                  <p className="text-slate-400">Desk Manager-in Bank account a check hnuah validity hi a extend nghal ang.</p>
                </div>
              </div>
            )}

            <div className="bg-slate-900/90 border border-slate-800/90 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-400" />
                  Step 1: Select Plan &amp; Pay via UPI
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  UPI ID: <span className="font-mono text-blue-400 font-bold">fnfsaiha@okaxis</span>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {INTERNET_PLANS.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  const isCurrent = customer.plan_id === plan.id;

                  return (
                    <div
                      key={plan.id}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`cursor-pointer rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                        isSelected
                          ? "bg-blue-600/10 border-blue-500 ring-1 ring-blue-500"
                          : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-base">{plan.speed_mbps} Mbps</span>
                            {isCurrent && (
                              <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded font-semibold">
                                Current
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-400 block mt-0.5">{plan.name}</span>
                        </div>
                        <div className={`h-5 w-5 rounded-full border flex items-center justify-center ${
                          isSelected ? "border-blue-500 bg-blue-500 text-white" : "border-slate-700"
                        }`}>
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between pt-3 border-t border-slate-800/60">
                        <span className="text-2xl font-black text-emerald-400">{formatINR(plan.price)}</span>
                        <span className="text-xs text-slate-400">30 Days</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleOpenUpiApp}
                className="w-full py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 font-bold text-sm text-white flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Smartphone className="h-4 w-4 text-blue-400" />
                Open Google Pay / UPI App ({formatINR(selectedPlan.price)})
              </button>

              <form onSubmit={handleSubmitProof} className="pt-4 border-t border-slate-800 space-y-3.5">
                <h4 className="text-sm font-bold text-white">
                  Step 2: Enter UPI Ref / UTR Number &amp; Screenshot
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    12-Digit UPI Transaction / UTR Number *
                  </label>
                  <input
                    
                    placeholder="e.g. 634819204512"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Payment Receipt Screenshot (Saved to Cloudinary Folder: {customer.id})
                  </label>
                  <label className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/70 hover:border-blue-500 text-xs text-slate-400 cursor-pointer transition">
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingImage}
                      onChange={handleScreenshotPick}
                      className="hidden"
                    />
                    {isUploadingImage ? (
                      <>
                        <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                        <span>Compressing &amp; uploading to Cloudinary ({customer.id})...</span>
                      </>
                    ) : screenshotUrl ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Compressed &amp; uploaded to Cloudinary!</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-4 w-4 text-blue-400" />
                        <span>Tap to upload receipt (Auto-compressed to ~150KB)</span>
                      </>
                    )}
                  </label>
                </div>

                {screenshotUrl && (
                  <div className="p-2 rounded-xl border border-zinc-800 bg-black max-w-xs mx-auto">
                    <img
                      src={screenshotUrl}
                      alt="Uploaded Screenshot"
                      className="max-h-48 w-full object-contain rounded-lg"
                    />
                  </div>
                )}

                {submitError && (
                  <p className="text-xs text-red-400">{submitError}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || isUploadingImage}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 font-bold text-sm text-white shadow-xl shadow-blue-600/30 transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? "Submitting to NOC..." : `Submit Payment Proof (${formatINR(selectedPlan.price)})`}
                </button>
              </form>
            </div>

            <div className="bg-slate-900/90 border border-slate-800/90 rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="h-4 w-4 text-blue-400" />
                2026 Monthly Billing Statement (Jan - Dec)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {customer.monthly_records?.map((r) => (
                  <div
                    key={r.month}
                    className={`p-2.5 rounded-xl border text-center ${
                      r.status === "paid"
                        ? "bg-emerald-950/20 border-emerald-800/40 text-emerald-300"
                        : r.status === "due"
                        ? "bg-red-950/20 border-red-800/40 text-red-300"
                        : "bg-slate-950 border-slate-800 text-slate-500"
                    }`}
                  >
                    <span className="font-bold text-xs block text-white">{r.month} 2026</span>
                    <span className="text-[10px] uppercase font-bold">
                      {r.status === "paid" ? "Paid" : r.status === "due" ? "Due" : "Upcoming"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        FNF Saiha Optical Fiber Broadband &bull; Saiha, Mizoram
      </footer>
    </div>
  );
}