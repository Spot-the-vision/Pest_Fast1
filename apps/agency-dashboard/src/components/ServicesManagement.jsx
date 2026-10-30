import React, { useState } from 'react';

const SERVICE_ICONS = {
  cockroaches: 'bug_report',
  ants: 'pest_control',
  termites: 'shield_with_house',
  bedbugs: 'bed',
  rodents: 'pest_control_rodent',
  mosquitoes: 'air',
  sanitization: 'sanitizer',
};

export default function ServicesManagement({
  services,
  onUpdateService,
  onResetDefaults,
  showToast,
}) {
  const [editingService, setEditingService] = useState(null);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'offers' | 'active'

  const activeCount = services.filter((s) => s.active !== false).length;
  const offersCount = services.filter((s) => s.hasActiveOffer).length;
  const avgWarranty = Math.round(
    services.reduce((acc, s) => acc + (Number(s.warrantyDays) || 30), 0) / (services.length || 1)
  );

  const displayedServices = services.filter((s) => {
    if (filterType === 'offers') return s.hasActiveOffer;
    if (filterType === 'active') return s.active !== false;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* ── Section Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-white rounded-3xl border border-[#ebe8e3] shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] uppercase tracking-wider text-[#003527] font-bold bg-[#003527]/10 px-2.5 py-0.5 rounded-full">
              Live Tariff &amp; Warranty Registry
            </span>
            <span className="text-[11px] text-[#707974] font-medium">&bull; Instant Cross-Portal Sync</span>
          </div>
          <h2 className="text-xl font-black text-[#003527] tracking-tight">Services, Dynamic Pricing &amp; Warranty Engine</h2>
          <p className="text-xs text-[#707974] mt-0.5">
            Configure baseline prices, warranty terms, and active discount promotions for Cockroaches, Ants, Termites, and all treatment lines.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResetDefaults}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fbf7ee] border border-[#ebe8e3] hover:bg-[#f0ede9] text-[#003527] font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-[0.98]"
            title="Reset to factory baseline tariffs"
          >
            <span className="material-symbols-outlined text-[16px]">restart_alt</span>
            Reset Defaults
          </button>
        </div>
      </div>

      {/* ── Key Metrics ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-[#ebe8e3] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-[#707974] uppercase tracking-wider">Live Services</div>
            <div className="text-2xl font-black text-[#003527] mt-0.5">{activeCount} / {services.length}</div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">✓ Ready in Customer App</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#003527]/10 text-[#003527] flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[20px]">pest_control</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#ebe8e3] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-[#707974] uppercase tracking-wider">Avg Warranty</div>
            <div className="text-2xl font-black text-[#003527] mt-0.5">{avgWarranty} Days</div>
            <div className="text-[11px] text-[#fea619] font-semibold mt-0.5">Up to 365 Days (Termites)</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#fea619]/20 text-[#855300] flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[20px]">verified_user</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#ebe8e3] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-[#707974] uppercase tracking-wider">Active Offers</div>
            <div className="text-2xl font-black text-[#003527] mt-0.5">{offersCount} Promos</div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">Discounts Applied at Checkout</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[20px]">local_offer</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#ebe8e3] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-[#707974] uppercase tracking-wider">Lowest Base Price</div>
            <div className="text-2xl font-black text-[#003527] mt-0.5">₹499</div>
            <div className="text-[11px] text-[#707974] font-semibold mt-0.5">Ants Targeted Baiting</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#003527]/10 text-[#003527] flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[20px]">currency_rupee</span>
          </div>
        </div>
      </div>

      {/* ── Filter Tabs ── */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterType('all')}
          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
            filterType === 'all'
              ? 'bg-[#003527] text-white shadow-xs'
              : 'bg-white text-[#707974] border border-[#ebe8e3] hover:text-[#003527]'
          }`}
        >
          All Separated Services ({services.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterType('offers')}
          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
            filterType === 'offers'
              ? 'bg-[#003527] text-white shadow-xs'
              : 'bg-white text-[#707974] border border-[#ebe8e3] hover:text-[#003527]'
          }`}
        >
          🔥 Active Offers ({offersCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterType('active')}
          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
            filterType === 'active'
              ? 'bg-[#003527] text-white shadow-xs'
              : 'bg-white text-[#707974] border border-[#ebe8e3] hover:text-[#003527]'
          }`}
        >
          ✓ Live in Customer App ({activeCount})
        </button>
      </div>

      {/* ── Services Cards Grid ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {displayedServices.map((svc) => {
          const icon = SERVICE_ICONS[svc.id] || 'pest_control';
          const discountAmt = svc.hasActiveOffer && svc.offerDiscountPercent > 0
            ? Math.round(svc.basePrice * (svc.offerDiscountPercent / 100))
            : 0;

          return (
            <div
              key={svc.id}
              className={`bg-white rounded-3xl p-5 border transition-all flex flex-col justify-between shadow-xs hover:shadow-md ${
                svc.active === false
                  ? 'border-gray-200 opacity-60'
                  : 'border-[#ebe8e3] hover:border-[#003527]/40'
              }`}
            >
              <div>
                {/* Top Badge & Status */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#003527]/10 text-[#003527] flex items-center justify-center font-bold">
                      <span className="material-symbols-outlined text-[20px]">{icon}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#707974] tracking-wider block">
                        SERVICE ID: {svc.id.toUpperCase()}
                      </span>
                      <h3 className="text-base font-black text-[#003527] leading-tight">{svc.name}</h3>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      svc.active !== false
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {svc.active !== false ? '● Live' : '○ Paused'}
                  </span>
                </div>

                {/* Tagline */}
                <p className="text-xs text-[#707974] mb-4 line-clamp-2">{svc.tagline}</p>

                {/* Price Display */}
                <div className="bg-[#FFF4C2]/60 p-3 rounded-2xl border border-[#EFE3A6] mb-3">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-[#855300] uppercase tracking-wider block">Base Price</span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-black text-[#003527]">₹{svc.basePrice}</span>
                        {discountAmt > 0 && (
                          <span className="text-xs text-[#707974] line-through font-medium">₹{svc.basePrice + discountAmt}</span>
                        )}
                      </div>
                    </div>
                    {discountAmt > 0 && (
                      <span className="px-2 py-1 rounded-lg bg-[#fea619] text-[#1c1c19] text-[10px] font-black uppercase tracking-wider">
                        Save ₹{discountAmt} ({svc.offerDiscountPercent}%)
                      </span>
                    )}
                  </div>
                </div>

                {/* Warranty Badge */}
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#ebe8e3] mb-3">
                  <span className="material-symbols-outlined text-[18px] text-[#fea619] shrink-0">verified_user</span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-[#707974] block">Warranty Guarantee</span>
                    <span className="text-xs font-bold text-[#003527] truncate block">{svc.warranty || `${svc.warrantyDays}-Day Warranty`}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#003527]/10 text-[#003527] text-[10px] font-bold shrink-0">
                    {svc.warrantyDays}D
                  </span>
                </div>

                {/* Promotional Offer */}
                {svc.hasActiveOffer && svc.offer ? (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 mb-3 text-xs font-semibold">
                    <span className="material-symbols-outlined text-[16px] text-amber-600 shrink-0">local_fire_department</span>
                    <span className="truncate">{svc.offer}</span>
                  </div>
                ) : (
                  <div className="p-2 rounded-xl bg-gray-50 border border-gray-100 text-gray-400 mb-3 text-[11px] italic text-center">
                    No active promotional offer
                  </div>
                )}

                {/* Chemical formulation badge */}
                <div className="text-[11px] text-[#707974] truncate flex items-center gap-1.5 mb-2">
                  <span className="material-symbols-outlined text-[14px] text-[#003527]">science</span>
                  <span className="truncate">{svc.chemicalUsed}</span>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-4 pt-3 border-t border-[#ebe8e3] flex items-center justify-between">
                <span className="text-[10px] text-[#707974]">Applies across all 4 portals</span>
                <button
                  type="button"
                  onClick={() => setEditingService({ ...svc })}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#003527] hover:bg-[#064e3b] text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-[0.98]"
                >
                  <span className="material-symbols-outlined text-[14px]">edit</span>
                  Edit Rates &amp; Offers
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Edit Modal ── */}
      {editingService && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl border border-[#ebe8e3] shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#ebe8e3] flex items-center justify-between bg-[#FFF4C2]/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#003527] text-[#fea619] flex items-center justify-center font-bold shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">
                    {SERVICE_ICONS[editingService.id] || 'pest_control'}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-black text-[#003527]">Edit Service: {editingService.name}</h3>
                  <p className="text-[11px] text-[#707974]">Custom tariff, customer warranty, and promotional discounts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center text-gray-500 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Service Name */}
              <div>
                <label className="text-xs font-bold text-[#003527] block mb-1">Service Display Name</label>
                <input
                  type="text"
                  value={editingService.name}
                  onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none focus:ring-2 focus:ring-[#003527]/20"
                />
              </div>

              {/* Base Price & Quick adjustments */}
              <div className="bg-[#fcf9f4] p-4 rounded-2xl border border-[#ebe8e3]">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-[#003527]">Base Price (₹ INR)</label>
                  <span className="text-[11px] text-[#707974]">Shown in booking selector</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-[#003527] pl-1">₹</span>
                  <input
                    type="number"
                    min="100"
                    step="50"
                    value={editingService.basePrice}
                    onChange={(e) => setEditingService({ ...editingService, basePrice: Number(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2 text-sm font-black rounded-xl border border-[#ebe8e3] bg-white text-[#003527] focus:outline-none focus:ring-2 focus:ring-[#003527]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingService((s) => ({ ...s, basePrice: Math.max(100, s.basePrice - 100) }))}
                    className="px-3 py-2 bg-white border border-[#ebe8e3] rounded-xl text-xs font-bold text-[#707974] hover:bg-gray-100 cursor-pointer shrink-0"
                  >
                    -₹100
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingService((s) => ({ ...s, basePrice: s.basePrice + 100 }))}
                    className="px-3 py-2 bg-white border border-[#ebe8e3] rounded-xl text-xs font-bold text-[#003527] hover:bg-emerald-50 cursor-pointer shrink-0"
                  >
                    +₹100
                  </button>
                </div>
              </div>

              {/* Warranty Duration & Presets */}
              <div className="bg-[#fcf9f4] p-4 rounded-2xl border border-[#ebe8e3]">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-[#003527]">Warranty Duration &amp; Policy</label>
                  <span className="text-[11px] text-[#fea619] font-bold">Guaranteed Re-service</span>
                </div>

                {/* Preset Chips */}
                <div className="flex flex-wrap gap-2 mb-3">
                  {[
                    { days: 30, label: '30 Days (1M)' },
                    { days: 60, label: '60 Days (2M)' },
                    { days: 90, label: '90 Days (Quarterly)' },
                    { days: 180, label: '180 Days (Half Year)' },
                    { days: 365, label: '365 Days (1 Year Annual)' },
                  ].map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() =>
                        setEditingService({
                          ...editingService,
                          warrantyDays: preset.days,
                          warranty: `${preset.days}-Day Full Protection Warranty`,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                        editingService.warrantyDays === preset.days
                          ? 'bg-[#003527] text-white shadow-xs'
                          : 'bg-white border border-[#ebe8e3] text-[#707974] hover:text-[#003527]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-1">
                    <label className="text-[10px] font-bold text-[#707974] block mb-1">Days</label>
                    <input
                      type="number"
                      min="7"
                      max="730"
                      value={editingService.warrantyDays}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          warrantyDays: Number(e.target.value) || 30,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] font-bold text-[#707974] block mb-1">Warranty Certificate Label</label>
                    <input
                      type="text"
                      value={editingService.warranty || ''}
                      onChange={(e) => setEditingService({ ...editingService, warranty: e.target.value })}
                      placeholder="e.g. 90-Day Kitchen Warranty"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Promotional Offer Configuration */}
              <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-amber-600">local_fire_department</span>
                    <label className="text-xs font-bold text-amber-950">Promotional Offer / Discount</label>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingService.hasActiveOffer}
                      onChange={(e) => setEditingService({ ...editingService, hasActiveOffer: e.target.checked })}
                      className="rounded accent-[#003527] w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-[#003527]">Active Offer</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="text-[10px] font-bold text-[#707974] block mb-1">Offer Tag / Banner</label>
                    <input
                      type="text"
                      value={editingService.offer || ''}
                      onChange={(e) => setEditingService({ ...editingService, offer: e.target.value })}
                      placeholder="e.g. Free Herbal Gel Boost / Flat ₹150 OFF"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-amber-200 bg-white text-[#1c1c19] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="text-[10px] font-bold text-[#707974] block mb-1">Discount (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={editingService.offerDiscountPercent || 0}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          offerDiscountPercent: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-amber-200 bg-white text-[#1c1c19] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Formulation & Active Toggle */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#003527] block mb-1">CIB&amp;RC Formulation &amp; Chemical</label>
                  <input
                    type="text"
                    value={editingService.chemicalUsed || ''}
                    onChange={(e) => setEditingService({ ...editingService, chemicalUsed: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#003527] block mb-1">Service Description / Tagline</label>
                  <textarea
                    rows={2}
                    value={editingService.tagline || ''}
                    onChange={(e) => setEditingService({ ...editingService, tagline: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <div>
                    <span className="text-xs font-bold text-[#003527] block">Service Active Status</span>
                    <span className="text-[11px] text-[#707974]">Available for customer bookings across Bangalore</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={editingService.active !== false}
                    onChange={(e) => setEditingService({ ...editingService, active: e.target.checked })}
                    className="w-5 h-5 accent-[#003527] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#ebe8e3] bg-gray-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="px-4 py-2 rounded-xl border border-[#ebe8e3] bg-white text-[#707974] hover:text-[#003527] font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateService(editingService);
                  setEditingService(null);
                  if (showToast) {
                    showToast(
                      `✓ Updated ${editingService.name}: Base ₹${editingService.basePrice} & ${editingService.warrantyDays}D warranty synced!`,
                      'success'
                    );
                  }
                }}
                className="px-5 py-2 rounded-xl bg-[#003527] hover:bg-[#064e3b] text-white font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-[0.98] flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[15px]">sync</span>
                Save &amp; Broadcast Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
