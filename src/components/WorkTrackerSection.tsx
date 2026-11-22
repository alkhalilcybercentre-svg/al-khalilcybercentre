import React, { useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertCircle,
  Package,
  User,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  MessageCircle,
  Phone,
  FileText,
  Wallet,
  PauseCircle
} from 'lucide-react';
import { WorkJob, JobStatus, PaymentStatus, SiteInfo } from '../types';
import { trackWorkJob } from '../lib/api';

interface WorkTrackerSectionProps {
  siteInfo: SiteInfo;
}

const parseCurrencyFallback = (val?: string | number): number => {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^\d.]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
};

export const WorkTrackerSection: React.FC<WorkTrackerSectionProps> = ({ siteInfo }) => {
  const [tokenInput, setTokenInput] = useState('');
  const [mobileInput, setMobileInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackedJob, setTrackedJob] = useState<WorkJob | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = tokenInput.trim().toUpperCase();
    const cleanMobile = mobileInput.replace(/\D/g, '').slice(-10);

    if (!code) {
      setError('कृपया अपना Tracking Token ID दर्ज करें (जैसे: AK-59124)');
      return;
    }
    if (cleanMobile.length < 10) {
      setError('कृपया अपना 10 अंकों का रजिस्टर्ड मोबाइल नंबर दर्ज करें।');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await trackWorkJob(code, cleanMobile);
      setTrackedJob(data);
    } catch (err: any) {
      setError(
        err.message ||
          'Token ID या मोबाइल नंबर मेल नहीं खाया। कृपया सही जानकारी जांचें।'
      );
      setTrackedJob(null);
    } finally {
      setLoading(false);
    }
  };

  const getStatusStyle = (status: JobStatus) => {
    switch (status) {
      case 'Received':
        return {
          bg: 'bg-blue-100 text-blue-800 border-blue-300',
          dot: 'bg-blue-600',
          labelHi: 'प्राप्त हुआ'
        };
      case 'Processing':
        return {
          bg: 'bg-amber-100 text-amber-800 border-amber-300',
          dot: 'bg-amber-600',
          labelHi: 'प्रोसेसिंग में'
        };
      case 'Pending':
        return {
          bg: 'bg-purple-100 text-purple-800 border-purple-300',
          dot: 'bg-purple-600',
          labelHi: 'लंबित'
        };
      case 'Ready':
        return {
          bg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          dot: 'bg-emerald-600',
          labelHi: 'तैयार है'
        };
      case 'Completed':
        return {
          bg: 'bg-slate-100 text-slate-800 border-slate-300',
          dot: 'bg-slate-700',
          labelHi: 'पूरा हुआ'
        };
      case 'On Hold':
        return {
          bg: 'bg-rose-100 text-rose-800 border-rose-300',
          dot: 'bg-rose-600',
          labelHi: 'रोका गया (On Hold)'
        };
      default:
        return {
          bg: 'bg-slate-100 text-slate-800 border-slate-300',
          dot: 'bg-slate-600',
          labelHi: status
        };
    }
  };

  const getPaymentStatusBadge = (pStatus?: string, pendingAmt = 0) => {
    const resolved = pStatus || (pendingAmt <= 0 ? 'Paid' : '50% Advance Pending');
    switch (resolved) {
      case 'Paid':
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70';
      case '50% Advance Pending':
        return 'bg-orange-950/80 text-orange-300 border-orange-700/70';
      case 'Half Advance Pending':
        return 'bg-amber-950/80 text-amber-300 border-amber-700/70';
      case 'Payment Due - On Hold':
        return 'bg-rose-950/80 text-rose-300 border-rose-700/70';
      case 'Unpaid':
        return 'bg-orange-950/80 text-orange-300 border-orange-700/70';
      default:
        return 'bg-slate-900 text-slate-300 border-slate-700';
    }
  };

  const steps: { key: JobStatus; label: string; labelHi: string }[] = [
    { key: 'Received', label: 'Received', labelHi: 'प्राप्त हुआ' },
    { key: 'Processing', label: 'Processing', labelHi: 'प्रोसेसिंग' },
    { key: 'Ready', label: 'Ready', labelHi: 'तैयार है' },
    { key: 'Completed', label: 'Completed', labelHi: 'पूरा हुआ' }
  ];

  const getStepIndex = (status: JobStatus) => {
    if (status === 'Received') return 0;
    if (status === 'Processing' || status === 'Pending' || status === 'On Hold') return 1;
    if (status === 'Ready') return 2;
    if (status === 'Completed') return 3;
    return 0;
  };

  const totalAmount = trackedJob
    ? trackedJob.totalAmount ?? parseCurrencyFallback(trackedJob.priceTotal)
    : 0;
  const paidAmount = trackedJob
    ? trackedJob.paidAmount ?? parseCurrencyFallback(trackedJob.amountPaid)
    : 0;
  const pendingAmount = trackedJob
    ? trackedJob.pendingAmount ?? Math.max(0, totalAmount - paidAmount)
    : 0;
  const requiredAdvance50 = totalAmount > 0 ? Math.ceil(totalAmount * 0.5) : 0;
  const advanceShortfall50 = Math.max(0, requiredAdvance50 - paidAmount);
  const is50AdvancePending =
    totalAmount > 0 &&
    (paidAmount < requiredAdvance50 || trackedJob?.paymentStatus === '50% Advance Pending');

  const docsTotal = trackedJob?.docsTotal ?? 0;
  const docsReceived = trackedJob?.docsReceived ?? 0;
  const docsPercent =
    docsTotal > 0 ? Math.min(100, Math.round((docsReceived / docsTotal) * 100)) : 0;

  const isOnHold =
    trackedJob?.status === 'On Hold' ||
    trackedJob?.paymentStatus === 'Payment Due - On Hold';

  const holdReasonText =
    trackedJob?.onHoldReason?.trim() ||
    (pendingAmount > 0
      ? `बकाया ₹${pendingAmount.toLocaleString('en-IN')} पेमेंट पेंडिंग होने के कारण आपका काम रोका (On Hold) गया है।`
      : trackedJob?.docsPendingNote
        ? `बाकी दस्तावेज़ (${trackedJob.docsPendingNote}) जमा न होने के कारण काम रुका हुआ है।`
        : 'दस्तावेज़ या पेमेंट वेरिफिकेशन के कारण काम अस्थायी रूप से रोका गया है। कृपया सेंटर पर संपर्क करें।');

  const whatsappClean = siteInfo.whatsapp.replace(/\D/g, '');
  const whatsappMessage = trackedJob
    ? `नमस्ते AL KHALIL CYBER CENTRE, मुझे अपने Token *${trackedJob.trackingCode}* (${trackedJob.serviceName}) - ग्राहक: ${trackedJob.customerName} के बारे में जानकारी चाहिए।`
    : 'नमस्ते AL KHALIL CYBER CENTRE, मुझे अपने काम के स्टेटस के बारे में जानकारी चाहिए।';

  return (
    <section
      id="track"
      className="py-16 sm:py-20 bg-slate-950 text-white scroll-mt-20 relative overflow-hidden border-b border-slate-800 print:hidden"
    >
      {/* Background Decorative Glow */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Title */}
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[10px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            <Package className="w-3.5 h-3.5 text-indigo-400" />
            <span>REAL-TIME WORK STATUS</span>
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tighter uppercase text-white">
            Track Your Work Online
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm font-medium leading-relaxed">
            अपने काम की लाइव स्थिति देखने के लिए रसीद या WhatsApp पर मिला <strong className="text-slate-200">Token ID</strong> और <strong className="text-slate-200">रजिस्टर्ड मोबाइल नंबर</strong> दर्ज करें।
          </p>
        </div>

        {/* Tracking Input Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-md max-w-3xl mx-auto">
          <form onSubmit={handleTrack} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Token ID Input (Keep "AK-" in placeholder for auto-focus helper) */}
              <div className="relative sm:col-span-5">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="Enter Token ID (e.g., AK-59124)"
                  aria-label="Tracking Token ID"
                  className="w-full pl-10 pr-3 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-mono text-sm font-bold tracking-wider placeholder:text-slate-500 placeholder:font-sans placeholder:font-normal focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all uppercase"
                />
              </div>

              {/* Registered Mobile Number Input */}
              <div className="relative sm:col-span-4">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  value={mobileInput}
                  onChange={(e) => {
                    setMobileInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Registered Mobile No."
                  aria-label="Registered Mobile Number"
                  className="w-full pl-10 pr-3 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-mono text-sm font-bold tracking-wider placeholder:text-slate-500 placeholder:font-sans placeholder:font-normal focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50 border border-indigo-400/30"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <span>Track Status</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {/* Privacy Hint */}
            <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                आपकी सुरक्षा के लिए केवल सही <strong className="text-slate-300">Token ID + रजिस्टर्ड मोबाइल नंबर</strong> मैच होने पर ही स्टेटस दिखाया जाता है।
              </span>
            </div>
          </form>

          {/* Error Banner */}
          {error && (
            <div className="mt-6 p-4 rounded-2xl bg-rose-950/60 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold leading-relaxed">{error}</p>
                <p className="text-rose-300/80 mt-1">
                  मदद के लिए कॉल या WhatsApp करें: <strong>{siteInfo.phone}</strong>
                </p>
              </div>
            </div>
          )}

          {/* Tracked Job Results Box */}
          {trackedJob && (
            <div className="mt-8 pt-8 border-t border-slate-800 space-y-6 animate-in fade-in duration-300">
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-black text-indigo-300 bg-indigo-950/80 px-2.5 py-0.5 rounded border border-indigo-800">
                      {trackedJob.trackingCode}
                    </span>
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                      Registered: {new Date(trackedJob.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white mt-1.5">
                    {trackedJob.serviceName}
                  </h3>
                  <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-1">
                    <User className="w-3.5 h-3.5 text-indigo-400" />
                    <span>
                      Customer: <strong className="text-white font-bold">{trackedJob.customerName}</strong>
                    </span>
                  </p>
                </div>

                <div className="sm:text-right shrink-0">
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border ${
                      getStatusStyle(trackedJob.status).bg
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        trackedJob.status === 'On Hold' ? 'animate-pulse' : 'animate-ping'
                      } ${getStatusStyle(trackedJob.status).dot}`}
                    />
                    <span>
                      {trackedJob.status} • {getStatusStyle(trackedJob.status).labelHi}
                    </span>
                  </div>
                  {trackedJob.estimatedDelivery && (
                    <p className="text-xs text-slate-400 mt-1.5 font-bold">
                      Est. Delivery: <strong className="text-slate-200">{trackedJob.estimatedDelivery}</strong>
                    </p>
                  )}
                </div>
              </div>

              {/* On Hold Warning Banner */}
              {isOnHold && (
                <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-700/80 text-rose-100 flex items-start gap-3">
                  <PauseCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-black uppercase tracking-wider text-rose-300">
                      काम रोका गया है (Work On Hold — कारण देखें)
                    </p>
                    <p className="text-xs sm:text-sm text-rose-100 font-medium leading-relaxed">
                      {holdReasonText}
                    </p>
                  </div>
                </div>
              )}

              {/* Step-by-Step Progress Bar: Received -> Processing -> Ready -> Completed */}
              <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-400">
                  <span>Work Progress Steps</span>
                  {trackedJob.status === 'On Hold' && (
                    <span className="text-rose-400">Paused at Processing (On Hold)</span>
                  )}
                </div>

                <div className="relative pt-1">
                  {/* Connecting Track Line */}
                  <div className="hidden sm:block absolute top-5 left-[12.5%] right-[12.5%] h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        trackedJob.status === 'On Hold' ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{
                        width: `${(getStepIndex(trackedJob.status) / (steps.length - 1)) * 100}%`
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center relative z-10">
                    {steps.map((st, i) => {
                      const currentIdx = getStepIndex(trackedJob.status);
                      const isHoldStep = trackedJob.status === 'On Hold' && i === currentIdx;
                      const isDone = i < currentIdx || (trackedJob.status === 'Completed' && i === 3);
                      const isCurrent = i === currentIdx && trackedJob.status !== 'Completed';

                      return (
                        <div key={st.key} className="flex flex-col items-center gap-1.5">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all border-2 ${
                              isHoldStep
                                ? 'bg-rose-600 text-white border-rose-400 ring-4 ring-rose-500/30'
                                : isCurrent
                                  ? 'bg-indigo-600 text-white border-indigo-400 ring-4 ring-indigo-500/30'
                                  : isDone
                                    ? 'bg-emerald-600 text-white border-emerald-400'
                                    : 'bg-slate-900 text-slate-500 border-slate-700'
                            }`}
                          >
                            {isHoldStep ? (
                              <PauseCircle className="w-4 h-4" />
                            ) : isDone || (isCurrent && st.key === 'Completed') ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              i + 1
                            )}
                          </div>
                          <span
                            className={`font-black uppercase tracking-wider text-[10px] sm:text-[11px] ${
                              isHoldStep
                                ? 'text-rose-400'
                                : isCurrent
                                  ? 'text-indigo-300'
                                  : isDone
                                    ? 'text-emerald-300'
                                    : 'text-slate-500'
                            }`}
                          >
                            {st.label}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium hidden sm:block">
                            {st.labelHi}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Documents Progress & Payment Summary Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Documents Progress Card */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-indigo-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      <span>Documents Progress (दस्तावेज़)</span>
                    </span>
                    {docsTotal > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-lg bg-indigo-950/80 text-indigo-300 border border-indigo-800 font-mono font-black text-xs">
                        {docsReceived} / {docsTotal}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-bold">Updated by Desk</span>
                    )}
                  </div>

                  {docsTotal > 0 && (
                    <div className="space-y-1.5">
                      <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            docsReceived >= docsTotal ? 'bg-emerald-500' : 'bg-indigo-500'
                          }`}
                          style={{ width: `${docsPercent}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 font-medium">
                        कुल <strong className="text-white">{docsTotal}</strong> में से{' '}
                        <strong className="text-emerald-400">{docsReceived}</strong> दस्तावेज़ प्राप्त हो चुके हैं।
                      </p>
                    </div>
                  )}

                  {trackedJob.docsPendingNote ? (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs">
                      <span className="block font-black text-[10px] uppercase tracking-wider text-amber-400 mb-0.5">
                        बाकी दस्तावेज़ (Pending Documents):
                      </span>
                      <span className="font-medium leading-relaxed">{trackedJob.docsPendingNote}</span>
                    </div>
                  ) : docsTotal > 0 && docsReceived >= docsTotal ? (
                    <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>सभी आवश्यक दस्तावेज़ सेंटर पर प्राप्त हो चुके हैं।</span>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      दस्तावेज़ संबंधी कोई पेंडिंग नोट दर्ज नहीं है।
                    </p>
                  )}
                </div>

                {/* Payment Summary Card */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Wallet className="w-4 h-4" />
                      <span>Payment Summary (पेमेंट विवरण)</span>
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border font-bold text-[10px] uppercase tracking-wider ${getPaymentStatusBadge(
                        trackedJob.paymentStatus,
                        pendingAmount
                      )}`}
                    >
                      {trackedJob.paymentStatus || (pendingAmount <= 0 ? 'Paid' : 'Pending')}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Total (कुल)</span>
                      <span className="text-sm font-black text-white font-mono">
                        ₹{totalAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-emerald-400 font-bold uppercase">Paid (जमा)</span>
                      <span className="text-sm font-black text-emerald-400 font-mono">
                        ₹{paidAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-amber-400 font-bold uppercase">Due (बकाया)</span>
                      <span
                        className={`text-sm font-black font-mono ${
                          pendingAmount > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        ₹{pendingAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {totalAmount > 0 && (
                    <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-bold">न्यूनतम 50% एडवांस नियम:</span>
                      <span className="font-mono font-black text-indigo-300">
                        ₹{requiredAdvance50.toLocaleString('en-IN')} (50%)
                      </span>
                    </div>
                  )}

                  {is50AdvancePending ? (
                    <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/70 text-amber-200 text-xs space-y-1">
                      <p className="font-black text-amber-300 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>50% एडवांस पेमेंट नियम (Advance Payment Required)</span>
                      </p>
                      <p className="leading-relaxed">
                        सेंटर के नियम के अनुसार काम आगे बढ़ाने के लिए कम से कम{' '}
                        <strong className="text-white">₹{requiredAdvance50.toLocaleString('en-IN')} (50%)</strong> जमा करना ज़रूरी है।
                        {advanceShortfall50 > 0 ? (
                          <>
                            {' '}अभी <strong className="text-rose-300">₹{advanceShortfall50.toLocaleString('en-IN')}</strong> एडवांस बाकी है (कुल बकाया:{' '}
                            <strong className="text-amber-300">₹{pendingAmount.toLocaleString('en-IN')}</strong>)।
                          </>
                        ) : (
                          <>
                            {' '}कुल बकाया राशि: <strong className="text-amber-300">₹{pendingAmount.toLocaleString('en-IN')}</strong>।
                          </>
                        )}
                      </p>
                    </div>
                  ) : pendingAmount > 0 ? (
                    <p className="text-[11px] text-amber-200/90 font-medium leading-relaxed">
                      ✓ 50% एडवांस जमा है। शेष <strong className="text-amber-300">₹{pendingAmount.toLocaleString('en-IN')}</strong> राशि काम पूरा होने पर या दस्तावेज़ लेते समय जमा करें।
                    </p>
                  ) : (
                    <p className="text-[11px] text-emerald-300/90 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>आपका पूरा पेमेंट जमा हो चुका है।</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Simple Hindi Status Remark */}
              <div className="p-5 rounded-2xl bg-indigo-950/30 border border-indigo-800/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-indigo-300 uppercase tracking-widest text-[10px]">
                    सरल हिंदी अपडेट (Operator Status Remark)
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Updated:{' '}
                    {new Date(trackedJob.updatedAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
                <p className="text-sm sm:text-base text-white font-bold leading-relaxed">
                  {trackedJob.statusNotes || 'आपके दस्तावेज़ प्राप्त हो गए हैं और कार्य प्रगति पर है।'}
                </p>
              </div>

              {/* Optional Fee Breakdown if configured */}
              {trackedJob.chargeBreakdown && trackedJob.chargeBreakdown.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-400 font-bold text-[11px]">
                    <span className="uppercase tracking-wider text-slate-400 font-black">
                      Transparent Fee Breakdown
                    </span>
                    <span className="text-emerald-400 text-[10px] bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                      Govt + Centre Charges
                    </span>
                  </div>
                  <div className="space-y-1.5 divide-y divide-slate-900">
                    {trackedJob.chargeBreakdown.map((item, idx) => {
                      const g = Number(item.govtFee) || 0;
                      const c = Number(item.centreCharge) || 0;
                      return (
                        <div
                          key={idx}
                          className="pt-1.5 flex flex-wrap items-center justify-between text-[11px] text-slate-300 gap-1"
                        >
                          <span className="font-medium text-white">{item.name}</span>
                          <span className="font-mono text-slate-400">
                            Govt: <span className="text-blue-300">₹{g}</span> • Centre:{' '}
                            <span className="text-indigo-300">₹{c}</span> • Total:{' '}
                            <strong className="text-emerald-400">₹{g + c}</strong>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom CTA: WhatsApp par Center se Sampark Karein */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-slate-400 font-medium">
                  कोई सवाल है या बाकी दस्तावेज़ भेजने हैं? सीधे WhatsApp पर संपर्क करें।
                </p>
                <a
                  href={`https://wa.me/91${whatsappClean}?text=${encodeURIComponent(whatsappMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm tracking-wide shadow-lg shadow-emerald-600/25 transition-all border border-emerald-400/30"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp par Center se Sampark Karein</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
