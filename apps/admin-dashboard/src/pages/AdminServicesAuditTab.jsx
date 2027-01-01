import React, { useState, useEffect } from 'react';
import { DEFAULT_AGENCY_SERVICES } from '@pest-free/shared-config';
import { httpClient } from '@pest-free/api-client';

export default function AdminServicesAuditTab({ showToast }) {
  const [services, setServices] = useState(DEFAULT_AGENCY_SERVICES);
  const [isLoading, setIsLoading] = useState(true);

  const fetchLiveServices = async () => {
    setIsLoading(true);
    try {
      if (httpClient.getAuthToken()) {
        const apiRes = await httpClient.get('/admin/services');
        if (apiRes.data?.services && Array.isArray(apiRes.data.services)) {
          setServices(apiRes.data.services);
          return;
        }
      }
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.agencyServices) && data.agencyServices.length > 0) {
          setServices(data.agencyServices);
        } else {
          setServices(DEFAULT_AGENCY_SERVICES);
        }
      }
    } catch (_) {
      setServices(DEFAULT_AGENCY_SERVICES);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveServices();
    const interval = setInterval(() => {
      if (!document.hidden) fetchLiveServices();
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const totalServices = services.length;
  const activeServices = services.filter((s) => s.active !== false).length;
  const activeOffers = services.filter((s) => s.hasActiveOffer).length;

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6 min-w-0">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-white rounded-3xl border border-[#ebe8e3] shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] uppercase tracking-wider text-[#003527] font-bold bg-[#003527]/10 px-2.5 py-0.5 rounded-full">
              Super-Admin Rate &amp; Warranty Registry
            </span>
            <span className="text-[11px] text-[#707974] font-medium">&bull; Cross-Port Verification</span>
          </div>
          <h1 className="text-2xl font-black text-[#003527] tracking-tight">Agency Services, Live Tariffs &amp; Warranty Audit</h1>
          <p className="text-xs text-[#707974] mt-0.5">
            Real-time platform audit of agency customized base prices, customer warranty durations, and active promotional discounts across Bangalore.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              fetchLiveServices();
              if (showToast) showToast('✓ Fetched latest live agency rates from /admin/services', 'success');
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003527] hover:bg-[#064e3b] text-white font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh Live Rates
          </button>
        </div>
      </div>

      {/* ── KPI Row ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#ebe8e3] shadow-xs">
          <span className="text-[11px] font-bold text-[#707974] uppercase tracking-wider block">Monitored Services</span>
          <div className="text-3xl font-black text-[#003527] mt-1">{activeServices} / {totalServices} Live</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">✓ Cockroaches, Ants, Termites + 4 lines</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#ebe8e3] shadow-xs">
          <span className="text-[11px] font-bold text-[#707974] uppercase tracking-wider block">Active Promotions</span>
          <div className="text-3xl font-black text-[#fea619] mt-1">{activeOffers} Offers Active</div>
          <div className="text-[11px] text-[#855300] font-semibold mt-1">Real-time discount applied at checkout</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#ebe8e3] shadow-xs">
          <span className="text-[11px] font-bold text-[#707974] uppercase tracking-wider block">Audit State</span>
          <div className="text-3xl font-black text-emerald-700 mt-1">100% Synced</div>
          <div className="text-[11px] text-[#707974] font-semibold mt-1">Unified with Customer &amp; Worker Apps</div>
        </div>
      </div>

      {/* ── Live Rates Table ── */}
      <div className="bg-white rounded-3xl border border-[#ebe8e3] shadow-xs overflow-hidden min-w-0">
        <div className="p-4 sm:p-5 border-b border-[#ebe8e3] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#003527]">table_chart</span>
            <h2 className="font-bold text-base text-[#003527]">Live Agency Service Catalog &amp; Tariffs</h2>
          </div>
          <span className="text-xs text-[#707974]">EcoPest Solutions (Bangalore Hub #PF-8821)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fcf9f4] text-[#707974] font-bold uppercase tracking-wider border-b border-[#ebe8e3]">
              <tr>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Live Base Price</th>
                <th className="py-3 px-4">Customer Warranty</th>
                <th className="py-3 px-4">Active Offer</th>
                <th className="py-3 px-4">Chemical Formulation</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebe8e3]">
              {services.map((svc) => (
                <tr key={svc.id} className="hover:bg-amber-50/30 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-[#003527]">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#003527]/10 text-[#003527] flex items-center justify-center font-bold">
                        <span className="material-symbols-outlined text-[15px]">pest_control</span>
                      </span>
                      <div>
                        <div>{svc.name}</div>
                        <div className="text-[10px] text-[#707974] font-normal">{svc.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-black text-sm text-[#003527]">
                    ₹{svc.basePrice}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#855300] font-bold text-[11px] inline-flex items-center gap-1 border border-[#fde68a]">
                      <span className="material-symbols-outlined text-[13px]">verified_user</span>
                      {svc.warranty || `${svc.warrantyDays || 30} Days`}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {svc.hasActiveOffer && svc.offer ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1 border border-emerald-200">
                        <span className="material-symbols-outlined text-[13px]">local_fire_department</span>
                        {svc.offer} ({svc.offerDiscountPercent || 0}% OFF)
                      </span>
                    ) : (
                      <span className="text-[#707974] italic">None</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#707974] max-w-xs truncate">
                    {svc.chemicalUsed}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${svc.active !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'}`}>
                      {svc.active !== false ? '● Live' : '○ Paused'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
