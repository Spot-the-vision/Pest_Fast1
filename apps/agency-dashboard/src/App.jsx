const easyHiCareLogo = '/easyhicare-logo.png';
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import AgencyDashboard from './pages/Dashboard';
import WorkerFleet from './pages/WorkerFleet';
import { auth, httpClient } from '@pest-free/api-client';

const isDemo = Boolean(import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true');

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(isDemo);
  const [agencyProfile, setAgencyProfile] = useState(null);

  const handleAuthSuccess = (user) => {
    setAgencyProfile(user?.agency || null);
    setIsAuthenticated(true);
  };

  if (!isAuthenticated) {
    return <Login onLogin={handleAuthSuccess} />;
  }

  return (
    <Router>
      <div className="bg-[#fcf9f4] text-[#1c1c19] min-h-screen">
        <Routes>
          <Route path="/" element={<AgencyDashboard agencyUser={agencyProfile} onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency" element={<AgencyDashboard agencyUser={agencyProfile} onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency/*" element={<AgencyDashboard agencyUser={agencyProfile} onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
          <Route path="/worker-fleet" element={<WorkerFleet onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency/worker-fleet" element={<WorkerFleet onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
          <Route path="*" element={<AgencyDashboard agencyUser={agencyProfile} onLogout={() => { httpClient.setAuthToken(null); setAgencyProfile(null); setIsAuthenticated(false); }} />} />
        </Routes>
      </div>
    </Router>
  );
}

function normalizeAgencyPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  return String(raw || '').trim();
}

function Login({ onLogin }) {
  const [authTab, setAuthTab] = useState('otp'); // 'otp' | 'register' | 'pending' | 'email'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Join Platform / Registration Form
  const [regForm, setRegForm] = useState({
    agencyName: '',
    ownerName: '',
    gstNumber: '',
    registrationId: '',
    city: 'Bangalore',
    phone: '',
    email: '',
  });
  const [pendingApp, setPendingApp] = useState(null);

  // Poll Admin approval status while waiting
  useEffect(() => {
    if (authTab !== 'pending' || !pendingApp?.phone) return undefined;
    const checkStatus = async () => {
      try {
        const res = await auth.getAgencyApplicationStatus({ phone: pendingApp.phone });
        if (res.data?.application) {
          setPendingApp(res.data.application);
        }
      } catch (_) {}
    };
    const id = setInterval(checkStatus, 4000);
    return () => clearInterval(id);
  }, [authTab, pendingApp?.phone]);

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setError('Please enter agency email and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await httpClient.post('/auth/agency/login', { email: cleanEmail, password: cleanPassword });
      if (res && res.data && (res.data.token || res.data.accessToken)) {
        httpClient.setAuthToken(res.data.token || res.data.accessToken);
        onLogin(res.data.user);
        return;
      }
    } catch (apiErr) {
      if (isDemo && apiErr.code === 'NETWORK_ERROR') {
        onLogin();
        return;
      }
      setError(apiErr.message || 'Authentication failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpFlow = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const normalized = normalizeAgencyPhone(phone);
    if (!/^\+91[6-9]\d{9}$/.test(normalized)) {
      setError('Enter a valid 10-digit Indian mobile number (+91XXXXXXXXXX).');
      return;
    }

    if (!otpSent) {
      setLoading(true);
      try {
        const res = await auth.requestAgencyOtp(normalized);
        setPhone(normalized);
        setOtpSent(true);
        setDemoOtpHint(res.data?.demoOtp || '');
        setInfoMsg(`OTP sent to approved agency mobile ${normalized}.`);
      } catch (apiErr) {
        if (apiErr.code === 'AGENCY_PENDING_APPROVAL') {
          try {
            const statusRes = await auth.getAgencyApplicationStatus({ phone: normalized });
            if (statusRes.data?.application) {
              setPendingApp(statusRes.data.application);
              setAuthTab('pending');
              return;
            }
          } catch (_) {}
        }
        setError(apiErr.message || 'Agency mobile OTP login unavailable.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await auth.verifyAgencyOtp(normalized, otp.trim());
      const token = res.data?.token || res.data?.accessToken;
      if (token) {
        httpClient.setAuthToken(token);
        onLogin(res.data.user);
      }
    } catch (apiErr) {
      setError(apiErr.message || 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const normalizedPhone = normalizeAgencyPhone(regForm.phone);
    if (!/^\+91[6-9]\d{9}$/.test(normalizedPhone)) {
      setError('Enter a valid 10-digit mobile number (+91XXXXXXXXXX) to receive SMS approval & OTP.');
      return;
    }
    setLoading(true);
    try {
      const res = await auth.registerAgency({ ...regForm, phone: normalizedPhone });
      if (res.data?.application) {
        setPendingApp(res.data.application);
        setPhone(normalizedPhone);
        setAuthTab('pending');
        setInfoMsg(res.data.message);
      }
    } catch (err) {
      setError(err.message || 'Failed to submit agency registration.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoCredentials = () => {
    setAuthTab('email');
    setEmail('agency@ecopest.com');
    setPassword('password123');
    setError('');
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#fcf9f4] p-4">
      <div className="bg-white border border-[#ebe8e3] p-7 rounded-3xl shadow-xl w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-3 mb-1">
          <img
            src={easyHiCareLogo}
            alt="Easy HiCare Logo"
            className="h-12 w-auto max-w-[105px] rounded-xl bg-white p-1.5 object-contain border border-[#ebe8e3] shadow-xs"
          />
          <div>
            <h2 className="font-black text-lg text-[#003527]">Easy HiCare Agency</h2>
            <p className="text-[11px] text-[#707974]">Operations, Partner Onboarding &amp; OTP Portal</p>
          </div>
        </div>

        {/* Navigation Pills */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#fcf9f4] p-1 rounded-xl border border-[#ebe8e3]">
          <button
            type="button"
            onClick={() => { setAuthTab('otp'); setError(''); }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${authTab === 'otp' ? 'bg-[#003527] text-white shadow-2xs' : 'text-[#5A6B56] hover:text-[#003527]'}`}
          >
            Mobile OTP
          </button>
          <button
            type="button"
            onClick={() => { setAuthTab('register'); setError(''); }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${authTab === 'register' || authTab === 'pending' ? 'bg-[#003527] text-white shadow-2xs' : 'text-[#5A6B56] hover:text-[#003527]'}`}
          >
            Join Platform
          </button>
          <button
            type="button"
            onClick={() => { setAuthTab('email'); setError(''); }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${authTab === 'email' ? 'bg-[#003527] text-white shadow-2xs' : 'text-[#5A6B56] hover:text-[#003527]'}`}
          >
            Email Login
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
            {error}
          </div>
        )}
        {infoMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium">
            {infoMsg}
          </div>
        )}

        {/* TAB 1: MOBILE + OTP LOGIN */}
        {authTab === 'otp' && (
          <form onSubmit={handleOtpFlow} className="space-y-3.5">
            <div className="bg-[#fcf9f4] border border-[#ebe8e3] p-2.5 rounded-xl text-[11px] text-[#707974] text-center font-medium">
              Approved Partner Agencies sign in via Mobile Number + OTP
            </div>
            <div>
              <label className="text-xs font-bold text-[#707974] block mb-1">Registered Agency Mobile Number *</label>
              <input
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setOtpSent(false); }}
                type="tel"
                placeholder="+91 98451 10404"
                required
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19]"
              />
            </div>

            {otpSent && (
              <div className="p-3 rounded-xl bg-[#FFF8D6] border border-[#DEC978] space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-[#003527]">4-Digit Login OTP *</label>
                  {demoOtpHint && <span className="text-[11px] font-black text-[#855300]">Dev OTP: {demoOtpHint}</span>}
                </div>
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  type="text"
                  maxLength={4}
                  placeholder="••••"
                  required
                  className="w-full px-3 py-2 text-sm text-center font-black tracking-widest rounded-xl border border-[#DEC978] bg-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#003527] text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-[#064e3b] transition-all cursor-pointer"
            >
              {loading ? 'Processing...' : otpSent ? 'Verify OTP & Sign In' : 'Send Mobile OTP'}
            </button>

            <button
              type="button"
              onClick={async () => {
                setError('');
                const normalized = normalizeAgencyPhone(phone);
                if (!/^\+91[6-9]\d{9}$/.test(normalized)) {
                  setError('Enter your registered mobile number to check approval status.');
                  return;
                }
                try {
                  const res = await auth.getAgencyApplicationStatus({ phone: normalized });
                  if (res.data?.application) {
                    setPendingApp(res.data.application);
                    setAuthTab('pending');
                  }
                } catch (err) {
                  setError(err.message || 'Application not found.');
                }
              }}
              className="w-full py-2 bg-[#fbf7ee] border border-[#ebe8e3] text-[#003527] rounded-xl text-xs font-bold cursor-pointer"
            >
              Check Admin Approval Status / Notifications
            </button>
          </form>
        )}

        {/* TAB 2: JOIN PLATFORM (GST, Agency Name, Reg ID -> Admin Approval) */}
        {authTab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div className="bg-[#FFF8D6] border border-[#DEC978] p-2.5 rounded-xl text-[11px] text-[#003527] font-semibold">
              Submit GST Number, Agency Name &amp; Registration ID for Super-Admin approval. Once approved, receive SMS + Email alerts and your Unique Technician Code.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">Agency Name *</label>
                <input
                  value={regForm.agencyName}
                  onChange={(e) => setRegForm((f) => ({ ...f, agencyName: e.target.value }))}
                  placeholder="GreenShield Pest Care"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">Owner / Director *</label>
                <input
                  value={regForm.ownerName}
                  onChange={(e) => setRegForm((f) => ({ ...f, ownerName: e.target.value }))}
                  placeholder="Ramesh Naidu"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">GST Number (GSTIN) *</label>
                <input
                  value={regForm.gstNumber}
                  onChange={(e) => setRegForm((f) => ({ ...f, gstNumber: e.target.value.toUpperCase() }))}
                  placeholder="29AABCU9603R1ZM"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">Registration / CIB ID *</label>
                <input
                  value={regForm.registrationId}
                  onChange={(e) => setRegForm((f) => ({ ...f, registrationId: e.target.value }))}
                  placeholder="CIB-KA-2025-901"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">Mobile Number *</label>
                <input
                  value={regForm.phone}
                  onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                  type="tel"
                  placeholder="+91 98451 12345"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#707974] block mb-1">Email Address *</label>
                <input
                  value={regForm.email}
                  onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                  type="email"
                  placeholder="ops@greenshield.in"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3]"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#707974] block mb-1">Operating City / Hub *</label>
              <input
                value={regForm.city}
                onChange={(e) => setRegForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="Bangalore (East & Whitefield)"
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#003527] text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-[#064e3b] transition-all cursor-pointer"
            >
              {loading ? 'Submitting Application...' : 'Send Approval Request to Admin'}
            </button>
          </form>
        )}

        {/* TAB 3: PENDING ADMIN APPROVAL / SMS & EMAIL NOTIFICATION VIEW */}
        {authTab === 'pending' && pendingApp && (
          <div className="space-y-3">
            <div className={`p-3.5 rounded-2xl border ${pendingApp.status === 'APPROVED' ? 'bg-emerald-50 border-emerald-200' : 'bg-[#FFF8D6] border-[#DEC978]'}`}>
              <div className="font-black text-sm text-[#003527]">
                {pendingApp.status === 'APPROVED' ? '✅ Agency Approved by Admin!' : '⏳ Waiting for Super-Admin Approval'}
              </div>
              <div className="text-xs text-[#5A6B56] mt-1">
                <strong>{pendingApp.name}</strong> · GSTIN: <code className="font-mono">{pendingApp.gstin}</code> · Reg: <code className="font-mono">{pendingApp.license}</code>
              </div>
              {pendingApp.uniqueRegistrationCode && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-white border border-emerald-200">
                  <div className="text-[10px] uppercase font-bold text-[#5A6B56]">Unique Agency Registration Code (For Technicians)</div>
                  <div className="text-base font-black font-mono text-[#003527] mt-0.5">{pendingApp.uniqueRegistrationCode}</div>
                </div>
              )}
            </div>

            {Array.isArray(pendingApp.notifications) && pendingApp.notifications.length > 0 && (
              <div className="space-y-2">
                {pendingApp.notifications.map((n, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-[#fcf9f4] border border-[#ebe8e3] text-[11px] space-y-1">
                    <div className="flex justify-between font-bold text-[#003527]">
                      <span>{n.channel === 'SMS' ? '📱 Mobile SMS Message' : '✉️ Email Notification'}</span>
                      <span className="font-mono text-[#5A6B56]">{n.to}</span>
                    </div>
                    {n.subject && <div className="font-bold text-[#1c1c19]">{n.subject}</div>}
                    <div className="text-[#404944] whitespace-pre-line">{n.message}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await auth.getAgencyApplicationStatus({ phone: pendingApp.phone });
                    if (res.data?.application) setPendingApp(res.data.application);
                  } catch (_) {}
                }}
                className="flex-1 py-2 rounded-xl border border-[#ebe8e3] bg-white text-[#003527] text-xs font-bold cursor-pointer"
              >
                Refresh Status
              </button>
              {pendingApp.status === 'APPROVED' && (
                <button
                  type="button"
                  onClick={() => {
                    setPhone(pendingApp.phone || phone);
                    setAuthTab('otp');
                    setOtpSent(false);
                  }}
                  className="flex-1 py-2 rounded-xl bg-[#003527] text-white text-xs font-bold cursor-pointer"
                >
                  Login with Mobile OTP →
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: EMAIL & PASSWORD LOGIN (Legacy / Demo) */}
        {authTab === 'email' && (
          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div className="bg-[#fcf9f4] border border-[#ebe8e3] p-2.5 rounded-xl text-xs text-[#707974] text-center font-medium">
              EcoPest Solutions (Bangalore Hub #PF-8821)
            </div>
            <div>
              <label className="text-xs font-bold text-[#707974] block mb-1">Agency Email</label>
              <input
                value={email}
                onChange={e => setEmail(e.target.value)}
                type="email"
                placeholder="agency@ecopest.com"
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19]"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#707974] block mb-1">Password</label>
              <input
                value={password}
                onChange={e => setPassword(e.target.value)}
                type="password"
                placeholder="••••••••"
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#003527] text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-[#064e3b] transition-all shadow-xs cursor-pointer"
            >
              {loading ? 'Signing In...' : 'Sign In to Dispatch Ops'}
            </button>
            {isDemo && (
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="w-full py-2 bg-[#fcf9f4] border border-[#ebe8e3] text-[#707974] rounded-xl text-xs font-semibold hover:bg-[#f0ede9] transition-all cursor-pointer"
              >
                Auto-Fill Demo Credentials (Dev Only)
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
