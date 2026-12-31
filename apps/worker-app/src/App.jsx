import { View, Text, TouchableOpacity, TextInput, Image } from '@pest-free/ui-kit';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Briefcase,
  MapPin,
  Wallet,
  Award,
  AlertCircle,
  Phone,
  HeartPulse,
  Sliders,
  Send,
  X,
  Bot,
  Menu,
  CheckCircle2,
} from 'lucide-react';
import { useAppStore } from './lib/api/store.js';
import { answerWorkerSafetyQuestion } from './lib/api/index.js';
import { auth, httpClient } from '@pest-free/api-client';

import WorkerOverviewSection from './pages/WorkerOverviewSection.jsx';
import ActiveJobWorkspaceSection from './pages/ActiveJobWorkspaceSection.jsx';
import RouteSection from './pages/RouteSection.jsx';
import SafetySection from './pages/SafetySection.jsx';

function useToast() {
  const [toasts, setToasts] = useState([]);
  const show = (msg, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  };
  return { toasts, show };
}

function ToastStack({ toasts }) {
  return (
    <View className="toast-stack" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            className={`toast-item ${t.type}`}
          >
            <CheckCircle2 size={16} />
            <Text style={{ color: 'inherit' }}>{t.msg}</Text>
          </motion.div>
        ))}
      </AnimatePresence>
    </View>
  );
}

function ModalDialog({ open, onClose, title, icon: Icon, danger, children }) {
  if (!open) return null;
  return (
    <View className="modal-backdrop" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        className="modal-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: 580 }}
      >
        <View className="modal-header">
          <View style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {Icon && (
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: danger ? 'var(--danger-light)' : 'var(--primary-light)',
                  color: danger ? 'var(--danger)' : 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={20} />
              </View>
            )}
            <Text className="modal-title" style={{ fontSize: '1.15rem', fontWeight: 800 }}>{title}</Text>
          </View>
          <TouchableOpacity
            className="btn-icon"
            onClick={onClose}
            onPress={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </TouchableOpacity>
        </View>
        <View className="modal-body">{children}</View>
      </motion.div>
    </View>
  );
}

function normalizeWorkerPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  return String(raw || '').trim();
}

function WorkerLogin({ onLogin }) {
  const isDemo = Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true');
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register_step1' | 'register_step2' | 'pending_kyc'
  const [loginMethod, setLoginMethod] = useState('pin'); // 'pin' | 'otp'
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginDemoOtp, setLoginDemoOtp] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Registration Step 1: Personal details + Agency Unique Registration Code
  const [regForm, setRegForm] = useState({
    phone: '',
    fullName: '',
    email: '',
    city: 'Bengaluru',
    specialization: 'Termite Drill & Inject',
    experience: '3 Years',
    vehicle: 'Electric Scooter',
    pin: '',
    agencyCode: '',
    aadhaarLast4: '',
    panLast4: '',
    pestLicense: '',
    policeRef: '',
    documentNames: [],
  });
  const [resolvedAgency, setResolvedAgency] = useState(null);
  const [pendingApp, setPendingApp] = useState(null);

  // Poll approval status while waiting for Agency + Admin KYC approval
  useEffect(() => {
    if (authMode !== 'pending_kyc' || !pendingApp?.phone) return undefined;
    const poll = async () => {
      try {
        const res = await auth.getWorkerApplicationStatus(pendingApp.phone);
        if (res.data?.application) {
          setPendingApp(res.data.application);
        }
      } catch (_) {}
    };
    const id = setInterval(poll, 4000);
    return () => clearInterval(id);
  }, [authMode, pendingApp?.phone]);

  const handleResolveAgencyCode = async (codeVal) => {
    const clean = (codeVal !== undefined ? codeVal : regForm.agencyCode).trim();
    if (!clean) {
      setResolvedAgency(null);
      return null;
    }
    try {
      const res = await auth.resolveAgencyCode(clean);
      if (res.data?.agency) {
        setResolvedAgency(res.data.agency);
        setError('');
        return res.data.agency;
      }
    } catch (err) {
      setResolvedAgency(null);
      setError(err.message || 'Invalid Agency Unique Registration Code.');
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const cleanPhone = normalizeWorkerPhone(phone);

    if (loginMethod === 'pin') {
      const cleanPin = pin.trim();
      if (!cleanPhone || !cleanPin) {
        setError('Please enter your technician phone and 4-digit PIN.');
        return;
      }
      setLoading(true);
      try {
        const res = await httpClient.post('/auth/worker/login', { phone: cleanPhone, pin: cleanPin });
        if (res && res.data && (res.data.token || res.data.accessToken)) {
          httpClient.setAuthToken(res.data.token || res.data.accessToken);
          onLogin(res.data.user);
          return;
        }
      } catch (apiErr) {
        if (apiErr.code === 'KYC_PENDING_APPROVAL') {
          try {
            const st = await auth.getWorkerApplicationStatus(cleanPhone);
            if (st.data?.application) {
              setPendingApp(st.data.application);
              setAuthMode('pending_kyc');
              return;
            }
          } catch (_) {}
        }
        if (isDemo && apiErr.code === 'NETWORK_ERROR') {
          onLogin();
          return;
        }
        setError(apiErr.message || 'Authentication failed. Please check credentials.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // OTP Login flow
    if (!loginOtpSent) {
      if (!/^\+91[6-9]\d{9}$/.test(cleanPhone)) {
        setError('Enter a valid 10-digit Indian mobile number (+91XXXXXXXXXX).');
        return;
      }
      setLoading(true);
      try {
        const res = await auth.requestWorkerOtp(cleanPhone);
        setPhone(cleanPhone);
        setLoginOtpSent(true);
        setLoginDemoOtp(res.data?.demoOtp || '');
        setInfoMsg(`OTP sent to ${cleanPhone}`);
      } catch (apiErr) {
        if (apiErr.code === 'KYC_PENDING_APPROVAL') {
          try {
            const st = await auth.getWorkerApplicationStatus(cleanPhone);
            if (st.data?.application) {
              setPendingApp(st.data.application);
              setAuthMode('pending_kyc');
              return;
            }
          } catch (_) {}
        }
        setError(apiErr.message || 'Unable to dispatch OTP.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await auth.verifyWorkerOtp(cleanPhone, loginOtp.trim());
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

  const handleGoToStep2 = async (e) => {
    e.preventDefault();
    setError('');
    const normalized = normalizeWorkerPhone(regForm.phone);
    if (!/^\+91[6-9]\d{9}$/.test(normalized)) {
      setError('Enter a valid 10-digit Indian mobile number (+91XXXXXXXXXX).');
      return;
    }
    if (regForm.fullName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regForm.email.trim())) {
      setError('Full name and valid email address are required.');
      return;
    }
    if (!/^\d{4}$/.test(regForm.pin.trim())) {
      setError('Create a 4-digit login PIN.');
      return;
    }
    const agy = resolvedAgency || (await handleResolveAgencyCode(regForm.agencyCode));
    if (!agy) {
      setError('Enter a valid Unique Agency Registration Code (e.g. EHC-AGY-8821) issued to your agency.');
      return;
    }
    setRegForm((f) => ({ ...f, phone: normalized }));
    setAuthMode('register_step2');
  };

  const handleSubmitRegistration = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4}$/.test(regForm.aadhaarLast4.trim())) {
      setError('Enter last 4 digits of your Aadhaar card (masked verification).');
      return;
    }
    if (regForm.panLast4.trim().length < 4 || regForm.pestLicense.trim().length < 3) {
      setError('PAN reference and CIB&RC Pest License number are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await auth.registerWorker({
        ...regForm,
        phone: normalizeWorkerPhone(regForm.phone),
      });
      if (res.data?.application) {
        setPendingApp(res.data.application);
        setPhone(res.data.application.phone);
        setPin(regForm.pin);
        setAuthMode('pending_kyc');
        setInfoMsg(res.data.message || 'Submitted! Waiting for Agency & Admin KYC verification.');
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Please review your details.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinueAfterApproval = async () => {
    setError('');
    setLoading(true);
    try {
      const targetPhone = pendingApp?.phone || normalizeWorkerPhone(phone);
      const targetPin = regForm.pin || pin;
      if (targetPin) {
        const res = await httpClient.post('/auth/worker/login', { phone: targetPhone, pin: targetPin });
        if (res.data?.token) {
          httpClient.setAuthToken(res.data.token);
          onLogin(res.data.user);
          return;
        }
      }
      setAuthMode('login');
      setPhone(targetPhone);
      setInfoMsg('KYC verified! Sign in with your mobile number & PIN/OTP to enter the console.');
    } catch (err) {
      setError(err.message || 'Please sign in with your registered PIN or OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoFill = () => {
    setAuthMode('login');
    setLoginMethod('pin');
    setPhone('+91 98765 43210');
    setPin('4829');
    setError('');
  };

  const isDualVerified = pendingApp && pendingApp.agencyApprovalStatus === 'APPROVED' && pendingApp.adminKycStatus === 'APPROVED';

  return (
    <View style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fcf9f4', padding: 16 }}>
      <View style={{ width: '100%', maxWidth: 460, backgroundColor: '#ffffff', borderRadius: 24, padding: 28, border: '1px solid #ebe8e3', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <View style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <img
            src="/easyhicare-logo.png"
            alt="Easy HiCare Logo"
            style={{ height: 48, width: 'auto', maxWidth: 96, borderRadius: 12, border: '1px solid #ebe8e3', padding: 4, backgroundColor: '#ffffff' }}
          />
          <View>
            <Text style={{ fontSize: '1.1rem', fontWeight: 800, color: '#003527', margin: 0 }}>Easy HiCare Worker</Text>
            <Text style={{ fontSize: '0.75rem', color: '#707974', margin: 0 }}>Field Technician Onboarding &amp; Console</Text>
          </View>
        </View>

        {/* Top Switch Tabs */}
        <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, backgroundColor: '#fbf7ee', padding: 4, borderRadius: 12, border: '1px solid #ebe8e3' }}>
          <button
            type="button"
            onClick={() => { setAuthMode('login'); setError(''); }}
            style={{
              padding: '8px 10px',
              borderRadius: 9,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 700,
              backgroundColor: authMode === 'login' ? '#003527' : 'transparent',
              color: authMode === 'login' ? '#ffffff' : '#5A6B56',
            }}
          >
            Technician Sign In
          </button>
          <button
            type="button"
            onClick={() => { setAuthMode('register_step1'); setError(''); }}
            style={{
              padding: '8px 10px',
              borderRadius: 9,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 700,
              backgroundColor: authMode !== 'login' ? '#003527' : 'transparent',
              color: authMode !== 'login' ? '#ffffff' : '#5A6B56',
            }}
          >
            Register &amp; KYC
          </button>
        </View>

        {error && (
          <View style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: 11, borderRadius: 12 }}>
            <Text style={{ fontSize: '0.76rem', color: '#b91c1c', margin: 0, fontWeight: 600 }}>{error}</Text>
          </View>
        )}

        {infoMsg && (
          <View style={{ backgroundColor: '#e6f7ed', border: '1px solid #a7f3d0', padding: 11, borderRadius: 12 }}>
            <Text style={{ fontSize: '0.76rem', color: '#065f46', margin: 0, fontWeight: 600 }}>{infoMsg}</Text>
          </View>
        )}

        {authMode === 'login' && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <View style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => { setLoginMethod('pin'); setError(''); }}
                style={{ flex: 1, padding: '6px 10px', borderRadius: 8, fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', border: '1px solid #ebe8e3', backgroundColor: loginMethod === 'pin' ? '#E9F5EE' : '#ffffff', color: '#003527' }}
              >
                Mobile + PIN
              </button>
              <button
                type="button"
                onClick={() => { setLoginMethod('otp'); setError(''); }}
                style={{ flex: 1, padding: '6px 10px', borderRadius: 8, fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', border: '1px solid #ebe8e3', backgroundColor: loginMethod === 'otp' ? '#E9F5EE' : '#ffffff', color: '#003527' }}
              >
                Mobile + OTP
              </button>
            </View>

            <View style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Text style={{ fontSize: '0.75rem', fontWeight: 700, color: '#707974', margin: 0 }}>Mobile Number</Text>
              <input
                type="tel"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setLoginOtpSent(false); }}
                placeholder="+91 98765 43210"
                required
                style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid #ebe8e3', fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box' }}
              />
            </View>

            {loginMethod === 'pin' ? (
              <View style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Text style={{ fontSize: '0.75rem', fontWeight: 700, color: '#707974', margin: 0 }}>4-Digit Field PIN</Text>
                <input
                  type="password"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  required
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid #ebe8e3', fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box', letterSpacing: '0.2em' }}
                />
              </View>
            ) : (
              loginOtpSent && (
                <View style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <View style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: '0.75rem', fontWeight: 700, color: '#707974', margin: 0 }}>4-Digit Mobile OTP</Text>
                    {loginDemoOtp && <Text style={{ fontSize: '0.72rem', fontWeight: 800, color: '#855300' }}>Dev OTP: {loginDemoOtp}</Text>}
                  </View>
                  <input
                    type="text"
                    maxLength={4}
                    value={loginOtp}
                    onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    required
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid #ebe8e3', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box', letterSpacing: '0.25em', textAlign: 'center', fontWeight: 800 }}
                  />
                </View>
              )
            )}

            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '12px', backgroundColor: '#003527', color: '#ffffff', borderRadius: 12, fontWeight: 700, fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em', border: 'none', cursor: 'pointer', marginTop: 4 }}
            >
              {loading
                ? 'Please wait...'
                : loginMethod === 'otp' && !loginOtpSent
                ? 'Send Login OTP'
                : 'Sign In to Console'}
            </button>

            <button
              type="button"
              onClick={async () => {
                setError('');
                const normalized = normalizeWorkerPhone(phone);
                if (!/^\+91[6-9]\d{9}$/.test(normalized)) {
                  setError('Enter your registered mobile number first to check KYC status.');
                  return;
                }
                try {
                  const res = await auth.getWorkerApplicationStatus(normalized);
                  if (res.data?.application) {
                    setPendingApp(res.data.application);
                    setAuthMode('pending_kyc');
                  }
                } catch (err) {
                  setError(err.message || 'No pending KYC application found for this phone.');
                }
              }}
              style={{ width: '100%', padding: '8px', backgroundColor: '#fbf7ee', color: '#003527', borderRadius: 12, fontSize: '0.75rem', fontWeight: 700, border: '1px solid #ebe8e3', cursor: 'pointer' }}
            >
              Check Submitted KYC Approval Status
            </button>

            {isDemo && (
              <button
                type="button"
                onClick={handleDemoFill}
                style={{ width: '100%', padding: '8px', backgroundColor: '#fcf9f4', color: '#707974', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, border: '1px solid #ebe8e3', cursor: 'pointer' }}
              >
                Auto-Fill Demo Technician (Dev Only)
              </button>
            )}
          </form>
        )}

        {/* REGISTER STEP 1: Profile + Agency Unique Code Mapping */}
        {authMode === 'register_step1' && (
          <form onSubmit={handleGoToStep2} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Text style={{ fontSize: '0.78rem', fontWeight: 800, color: '#003527' }}>
              Step 1 of 2 · Technician Details &amp; Agency Code Mapping
            </Text>

            <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Mobile Number *</Text>
                <input
                  type="tel"
                  value={regForm.phone}
                  onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 00011"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>4-Digit Field PIN *</Text>
                <input
                  type="password"
                  maxLength={4}
                  value={regForm.pin}
                  onChange={(e) => setRegForm((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                  placeholder="1234"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
            </View>

            <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Full Name *</Text>
                <input
                  type="text"
                  value={regForm.fullName}
                  onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="e.g. Kiran Kumar"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Email Address *</Text>
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="kiran@example.com"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
            </View>

            <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>City / Operating Zone *</Text>
                <input
                  type="text"
                  value={regForm.city}
                  onChange={(e) => setRegForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Indiranagar, Bengaluru"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Specialization *</Text>
                <select
                  value={regForm.specialization}
                  onChange={(e) => setRegForm((f) => ({ ...f, specialization: e.target.value }))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                >
                  <option value="Termite Drill & Inject">Termite Drill &amp; Inject</option>
                  <option value="Cockroach Gel Treatment">Cockroach Gel Treatment</option>
                  <option value="Mosquito Bio-Fogging">Mosquito Bio-Fogging</option>
                  <option value="Bedbug Thermal Steam">Bedbug Thermal Steam</option>
                  <option value="Rodent Perimeter Defense">Rodent Perimeter Defense</option>
                </select>
              </View>
            </View>

            <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Experience</Text>
                <input
                  type="text"
                  value={regForm.experience}
                  onChange={(e) => setRegForm((f) => ({ ...f, experience: e.target.value }))}
                  placeholder="3 Years"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Vehicle Details</Text>
                <input
                  type="text"
                  value={regForm.vehicle}
                  onChange={(e) => setRegForm((f) => ({ ...f, vehicle: e.target.value }))}
                  placeholder="Electric Scooter"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
            </View>

            <View style={{ padding: 10, borderRadius: 12, backgroundColor: '#FFF8D6', border: '1px solid #DEC978', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Text style={{ fontSize: '0.74rem', fontWeight: 800, color: '#003527' }}>
                Agency Unique Registration Code * (Auto-Maps to Agency)
              </Text>
              <View style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={regForm.agencyCode}
                  onChange={(e) => {
                    setRegForm((f) => ({ ...f, agencyCode: e.target.value.toUpperCase() }));
                    setResolvedAgency(null);
                  }}
                  placeholder="e.g. EHC-AGY-8821"
                  required
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: '1px solid #DEC978', fontSize: '0.84rem', fontWeight: 800, letterSpacing: '0.04em' }}
                />
                <button
                  type="button"
                  onClick={() => handleResolveAgencyCode()}
                  style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: '#003527', color: '#ffffff', fontSize: '0.74rem', fontWeight: 700, border: 'none', cursor: 'pointer' }}
                >
                  Verify Code
                </button>
              </View>
              {resolvedAgency && (
                <Text style={{ fontSize: '0.74rem', fontWeight: 800, color: '#065f46' }}>
                  ✓ Mapped to: {resolvedAgency.name} ({resolvedAgency.city})
                </Text>
              )}
            </View>

            <button
              type="submit"
              style={{ width: '100%', padding: '12px', backgroundColor: '#003527', color: '#ffffff', borderRadius: 12, fontWeight: 700, fontSize: '0.85rem', border: 'none', cursor: 'pointer', marginTop: 4 }}
            >
              Next: KYC Documents Submission →
            </button>
          </form>
        )}

        {/* REGISTER STEP 2 (Next Page): Compliance & Documents */}
        {authMode === 'register_step2' && (
          <form onSubmit={handleSubmitRegistration} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Text style={{ fontSize: '0.78rem', fontWeight: 800, color: '#003527' }}>
              Step 2 of 2 · Documents &amp; Compliance Verification
            </Text>
            {resolvedAgency && (
              <Text style={{ fontSize: '0.74rem', fontWeight: 700, color: '#065f46', backgroundColor: '#E9F5EE', padding: '6px 10px', borderRadius: 8 }}>
                Target Agency: {resolvedAgency.name} ({resolvedAgency.uniqueRegistrationCode || regForm.agencyCode})
              </Text>
            )}

            <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Aadhaar Last 4 Digits *</Text>
                <input
                  type="text"
                  maxLength={4}
                  value={regForm.aadhaarLast4}
                  onChange={(e) => setRegForm((f) => ({ ...f, aadhaarLast4: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                  placeholder="4819"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
              <View>
                <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>PAN Card Ref (Last 4) *</Text>
                <input
                  type="text"
                  maxLength={10}
                  value={regForm.panLast4}
                  onChange={(e) => setRegForm((f) => ({ ...f, panLast4: e.target.value.toUpperCase() }))}
                  placeholder="34K1"
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </View>
            </View>

            <View>
              <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>CIB&amp;RC / Pest Applicator License Number *</Text>
              <input
                type="text"
                value={regForm.pestLicense}
                onChange={(e) => setRegForm((f) => ({ ...f, pestLicense: e.target.value }))}
                placeholder="CIB-KA-2025-1102"
                required
                style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #ebe8e3', fontSize: '0.82rem', boxSizing: 'border-box' }}
              />
            </View>

            <View>
              <Text style={{ fontSize: '0.72rem', fontWeight: 700, color: '#707974' }}>Upload KYC &amp; Permit Documents (PDF / Image)</Text>
              <input
                type="file"
                multiple
                accept=".pdf,image/*"
                onChange={(e) => {
                  const names = Array.from(e.target.files || []).map((file) => file.name);
                  setRegForm((f) => ({ ...f, documentNames: names }));
                }}
                style={{ width: '100%', padding: '8px', borderRadius: 10, border: '1px dashed #DEC978', fontSize: '0.76rem', boxSizing: 'border-box' }}
              />
              {regForm.documentNames.length > 0 && (
                <Text style={{ fontSize: '0.7rem', color: '#065f46', marginTop: 4 }}>
                  Attached: {regForm.documentNames.join(', ')}
                </Text>
              )}
            </View>

            <View style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => setAuthMode('register_step1')}
                style={{ padding: '10px 14px', borderRadius: 12, border: '1px solid #ebe8e3', backgroundColor: '#ffffff', color: '#003527', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={loading}
                style={{ flex: 1, padding: '11px', backgroundColor: '#003527', color: '#ffffff', borderRadius: 12, fontWeight: 700, fontSize: '0.82rem', border: 'none', cursor: 'pointer' }}
              >
                {loading ? 'Submitting KYC...' : 'Submit for Agency & Admin Approval'}
              </button>
            </View>
          </form>
        )}

        {/* STEP 3: Pending Dual Approval Gate (Agency Approval + Admin KYC) */}
        {authMode === 'pending_kyc' && pendingApp && (
          <View style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: isDualVerified ? '#e6f7ed' : '#FFF8D6', border: `1.5px solid ${isDualVerified ? '#2E9E5B' : '#DEC978'}` }}>
              <Text style={{ fontSize: '0.9rem', fontWeight: 800, color: '#003527', display: 'block' }}>
                {isDualVerified ? '✅ KYC Verified Successfully!' : '⏳ Awaiting Agency & Admin KYC Approval'}
              </Text>
              <Text style={{ fontSize: '0.76rem', color: '#5A6B56', marginTop: 4, display: 'block' }}>
                Applicant: <strong>{pendingApp.name}</strong> ({pendingApp.phone}) &bull; Mapped to <strong>{pendingApp.agencyName}</strong> ({pendingApp.agencyCode})
              </Text>
            </View>

            <View style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <View style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, border: '1px solid #ebe8e3', backgroundColor: '#fcf9f4' }}>
                <Text style={{ fontSize: '0.78rem', fontWeight: 700 }}>1. Agency Approval ({pendingApp.agencyName})</Text>
                <Text style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: 99, backgroundColor: pendingApp.agencyApprovalStatus === 'APPROVED' ? '#D1FAE5' : '#FEF3C7', color: pendingApp.agencyApprovalStatus === 'APPROVED' ? '#065F46' : '#855300' }}>
                  {pendingApp.agencyApprovalStatus || 'PENDING'}
                </Text>
              </View>
              <View style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, border: '1px solid #ebe8e3', backgroundColor: '#fcf9f4' }}>
                <Text style={{ fontSize: '0.78rem', fontWeight: 700 }}>2. Admin KYC Verification (CIB&amp;RC &amp; Docs)</Text>
                <Text style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: 99, backgroundColor: pendingApp.adminKycStatus === 'APPROVED' ? '#D1FAE5' : '#FEF3C7', color: pendingApp.adminKycStatus === 'APPROVED' ? '#065F46' : '#855300' }}>
                  {pendingApp.adminKycStatus || 'PENDING'}
                </Text>
              </View>
            </View>

            <View style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await auth.getWorkerApplicationStatus(pendingApp.phone);
                    if (res.data?.application) setPendingApp(res.data.application);
                  } catch (_) {}
                }}
                style={{ flex: 1, padding: '10px', borderRadius: 12, border: '1px solid #ebe8e3', backgroundColor: '#ffffff', color: '#003527', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                Refresh Status
              </button>
              {isDualVerified && (
                <button
                  type="button"
                  onClick={handleContinueAfterApproval}
                  style={{ flex: 1, padding: '10px', borderRadius: 12, border: 'none', backgroundColor: '#003527', color: '#ffffff', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}
                >
                  Continue to Console →
                </button>
              )}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

// MAIN WORKER PORTAL APP
export default function App() {
  const isDemo = Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true');
  const [isAuthenticated, setIsAuthenticated] = useState(isDemo);
  const [loggedInWorker, setLoggedInWorker] = useState(null);
  const [activeSection, setActiveSection] = useState('overview'); // 'overview' | 'workspace' | 'route' | 'earnings' | 'safety'
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const {
    booking,
    dutyStatus,
    setDutyStatus,
    earnings,
    syncFromRemote,
  } = useAppStore();
  const { toasts, show: toast } = useToast();

  useEffect(() => {
    if (typeof syncFromRemote === 'function') {
      syncFromRemote();
    }
    const id = setInterval(() => {
      if (typeof syncFromRemote === 'function') {
        syncFromRemote();
      }
    }, 3000);
    return () => clearInterval(id);
  }, [syncFromRemote]);

  const toggleDuty = (st) => setDutyStatus(st);

  // If active section is invalid (e.g. removed 'earnings'), fallback to overview
  useEffect(() => {
    if (!['overview', 'workspace', 'route', 'safety'].includes(activeSection)) {
      setActiveSection('overview');
    }
  }, [activeSection]);

  const navItems = [
    {
      id: 'overview',
      label: 'Worker Overview & Stats',
      icon: Award,
      badge: '99.4% SLA',
    },
    {
      id: 'workspace',
      label: 'Active Jobs & Workspace',
      icon: Briefcase,
      badge: booking?.status && booking.status !== 'CANCELLED' ? booking.status.replace(/_/g, ' ') : 'Idle',
    },
    {
      id: 'route',
      label: "Today's Route & Stops",
      icon: MapPin,
      badge: '4 Completed',
    },
    {
      id: 'safety',
      label: 'Safety Hub & Precautions',
      icon: ShieldCheck,
      badge: '3 Sheets',
    },
  ];

  const sectionHeaders = {
    overview: {
      title: 'Worker Operations & Performance Overview',
      subtitle: 'Dynamic performance analytics, active doorstep dispatch gate, and prioritized service queue',
    },
    workspace: {
      title: 'Active Jobs & Doorstep Route Workspace',
      subtitle: 'Live Leaflet OpenStreetMap navigation, arrival OTP verification, and end-of-service PIN settlement',
    },
    route: {
      title: "Today's Completed Route History & Warranty Registry",
      subtitle: 'Verified audit log of completed treatments with client locality, chemical formulations, and warranties',
    },
    safety: {
      title: 'CIB&RC Chemical Safety Data Sheets & AI Assistant',
      subtitle: 'Verified dilution ratios, mandatory PPE checklists, and emergency exposure protocols',
    },
  };

  // AI Assistant Chat State for Modal
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiChatLog, setAiChatLog] = useState([
    {
      role: 'assistant',
      text: 'Hello Arjun! I am your Grounded Chemical Safety Assistant. Ask me about dilution ratios, required PPE, re-entry wait times, or first-aid for Deltamethrin 2.5% EC, Imidacloprid 30.5% SC, or Fipronil 0.05% Gel.',
    },
  ]);

  const askAiModal = (customPrompt) => {
    const q = (customPrompt ?? aiQuestion).trim();
    if (!q) return;
    const res = answerWorkerSafetyQuestion(q);
    setAiChatLog((prev) => [
      ...prev,
      { role: 'user', text: q },
      { role: 'assistant', text: res.answer, known: res.known },
    ]);
    if (!customPrompt) setAiQuestion('');
  };

  if (!isAuthenticated) {
    return (
      <WorkerLogin
        onLogin={(user) => {
          setLoggedInWorker(user?.technician || null);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  return (
    <View className="web-layout">
      <ToastStack toasts={toasts} />

      {/* EMERGENCY SOS MODAL */}
      <ModalDialog
        open={sosModalOpen}
        onClose={() => setSosModalOpen(false)}
        title="Emergency Spill, Exposure & SOS Hotline"
        icon={AlertCircle}
        danger
      >
        <p style={{ color: 'var(--ink-muted)', marginBottom: 16, lineHeight: 1.5 }}>
          In the event of accidental chemical ingestion, skin contact, or ocular exposure, follow CSDS protocols immediately and contact poison control.
        </p>
        <View style={{ display: 'grid', gap: 12 }}>
          <a
            href="tel:108"
            className="btn btn-danger btn-lg btn-block"
            onClick={() => toast('Dialing 108 Emergency Ambulance...', 'error')}
          >
            <Phone size={18} /> Dial 108 Emergency Ambulance
          </a>
          <a
            href="tel:1800112233"
            className="btn btn-outline btn-lg btn-block"
            onClick={() => toast('Calling National Poisons Information Centre...', 'info')}
          >
            <HeartPulse size={18} /> National Poisons Centre (1800-116-117)
          </a>
        </View>
      </ModalDialog>

      {/* TECHNICIAN SETTINGS & KYC MODAL */}
      <ModalDialog
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        title="Technician Profile & Compliance Settings"
        icon={Sliders}
      >
        <View style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <View style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: 'var(--primary)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.4rem',
                fontWeight: 800,
                border: '2px solid #FFFFFF',
                boxShadow: '0 4px 12px rgba(31,91,58,0.25)',
              }}
            >
              AS
            </View>
            <View>
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Arjun Sharma</h3>
              <Text style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                Certified Applicator &bull; Easy HiCare South Central Hub
              </Text>
            </View>
          </View>

          <View className="field-grid">
            <View className="field-box">
              <View className="field-label">Aadhaar Card</View>
              <View className="field-value">XXXX-XXXX-4819</View>
              <View className="field-sub">Govt UIDAI Verified</View>
            </View>
            <View className="field-box">
              <View className="field-label">PAN Number</View>
              <View className="field-value">ABCPS1234K</View>
              <View className="field-sub">Tax ID Linked</View>
            </View>
            <View className="field-box">
              <View className="field-label">Mobile Number</View>
              <View className="field-value">+91 98765 43210</View>
              <View className="field-sub">SMS Dispatch Active</View>
            </View>
            <View className="field-box">
              <View className="field-label">Email ID</View>
              <View className="field-value">arjun.sharma@easyhicare.in</View>
              <View className="field-sub">Corporate Email</View>
            </View>
          </View>

          <View className="field-box">
            <View className="field-label">CIB&RC Government Applicator License</View>
            <View className="field-value">CHL-2024-889 (Valid till Oct 2029)</View>
            <View className="field-sub">Class 1 Chemical Safety Certified</View>
          </View>

          <TouchableOpacity
            className="btn btn-outline btn-block"
            onClick={() => {
              setSettingsModalOpen(false);
              toast('Settings & documents are up to date.', 'info');
            }}
          >
            Close Settings
          </TouchableOpacity>
        </View>
      </ModalDialog>

      {/* AI CHEMICAL SAFETY ASSISTANT MODAL (Opened via floating bubble) */}
      <ModalDialog
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="AI Grounded Chemical Safety Assistant"
        icon={Bot}
      >
        <View style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <View style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              'Dilution ratio for Deltamethrin?',
              'What PPE for Imidacloprid?',
              'First aid for Fipronil eye splash?',
              'Re-entry time for Termite Shield?',
            ].map((q, idx) => (
              <TouchableOpacity
                key={idx}
                className="stage-pill-btn"
                style={{ fontSize: '0.78rem', padding: '4px 10px' }}
                onClick={() => askAiModal(q)}
              >
                {q}
              </TouchableOpacity>
            ))}
          </View>

          <View
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              padding: 14,
              height: 280,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {aiChatLog.map((m, i) => (
              <View
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: m.role === 'user' ? 'var(--primary)' : '#FFFFFF',
                  color: m.role === 'user' ? '#FFFFFF' : 'var(--ink)',
                  border: m.role === 'user' ? 'none' : '1px solid var(--border-strong)',
                  fontSize: '0.88rem',
                  lineHeight: 1.45,
                }}
              >
                {m.text}
              </View>
            ))}
          </View>

          <View style={{ display: 'flex', gap: 10 }}>
            <TextInput
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && askAiModal()}
              placeholder="Ask about dilution, PPE, re-entry time, or first aid..."
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid var(--border-strong)',
                background: 'var(--surface)',
                fontSize: '0.9rem',
              }}
            />
            <TouchableOpacity className="btn btn-primary" onClick={() => askAiModal()}>
              <Send size={15} /> Ask
            </TouchableOpacity>
          </View>
        </View>
      </ModalDialog>

      {/* FLOATING CIRCULAR AI ASSISTANT BUBBLE (Bottom-Right with Airy Pulse) */}
      <View
        className="floating-ai-bubble"
        onClick={() => setAiModalOpen(true)}
        title="Ask AI Chemical Safety Assistant"
        style={{
          position: 'fixed',
          bottom: 28,
          right: 28,
          width: 62,
          height: 62,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #1F5B3A, #143F28)',
          boxShadow: '0 8px 24px rgba(31,91,58,0.38)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          zIndex: 1000,
          border: '2.5px solid rgba(255,255,255,0.9)',
          transition: 'transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        }}
      >
        <Bot size={28} color="#FFFFFF" />
        <View
          style={{
            position: 'absolute',
            top: -2,
            right: -2,
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: '#E8A317',
            border: '2px solid #FFFFFF',
            boxShadow: '0 0 8px #E8A317',
          }}
        />
        <View
          className="pulse-ring"
          style={{
            position: 'absolute',
            inset: -6,
            borderRadius: '50%',
            border: '2px solid rgba(31,91,58,0.5)',
            animation: 'aiPulse 2s cubic-bezier(0.24, 0, 0.38, 1) infinite',
            pointerEvents: 'none',
          }}
        />
      </View>

      {/* Mobile Overlay Backdrop */}
      {sidebarOpen && (
        <div
          className="mobile-backdrop-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR NAVIGATION */}
      <View className={`web-sidebar ${sidebarOpen ? 'mobile-open' : ''}`} accessibilityRole="navigation" aria-label="Technician Operations Navigation">
        {/* Brand Header with Easy HiCare Logo */}
        <View className="sidebar-brand" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Image
            src="/easyhicare-logo.png"
            alt="Easy HiCare Logo"
            style={{ height: 44, width: 'auto', maxWidth: 96, borderRadius: 8, objectFit: 'contain', background: '#FFFFFF', padding: '2px 6px' }}
          />
          <View style={{ display: 'flex', flexDirection: 'column' }}>
            <Text className="brand-title" style={{ fontSize: '1.15rem', fontWeight: 800 }}>Easy HiCare</Text>
            <Text className="brand-subtitle" style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.75)' }}>Pest Solutions &bull; Technician</Text>
          </View>
        </View>

        {/* 5 Navigation Items */}
        <View className="sidebar-nav">
          <Text className="nav-section-label">Operations Console</Text>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                className={`sidebar-nav-btn ${isActive ? 'active' : ''}`}
                onPress={() => {
                  setActiveSection(item.id);
                  setSidebarOpen(false);
                }}
                onClick={() => {
                  setActiveSection(item.id);
                  setSidebarOpen(false);
                }}
                accessibilityRole="button"
                title={item.label}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span className="sidebar-nav-label">{item.label}</span>
                {item.badge && <Text className="nav-pill-count">{item.badge}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* BOTTOM LEFT: Technician Profile & KYC Card */}
        <View
          style={{
            margin: '12px 14px',
            padding: '14px',
            borderRadius: 14,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <View style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'var(--accent)',
                color: 'var(--ink)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1rem',
                boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
              }}
            >
              {(loggedInWorker?.name || 'Arjun Sharma').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: 800, fontSize: '0.95rem' }}>{loggedInWorker?.name || 'Arjun Sharma'}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.72rem' }}>Lic: {loggedInWorker?.licenseCode || 'CHL-2024-889'}</Text>
            </View>
            <Text className="badge badge-green" style={{ fontSize: '0.68rem', padding: '2px 6px' }}>KYC ✓</Text>
          </View>

          <View style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.72)', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Text>Aadhaar: <strong style={{ color: '#FFFFFF' }}>XXXX-XXXX-4819</strong></Text>
            <Text>Agency: <strong style={{ color: '#FFFFFF' }}>{loggedInWorker?.agencyName || 'EcoPest Solutions'}</strong></Text>
            <Text>Hub: {loggedInWorker?.city || 'South Central BLR Hub'}</Text>
          </View>

          <View style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            <TouchableOpacity
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: 'none',
                textAlign: 'center',
                cursor: 'pointer',
              }}
              onClick={() => setSettingsModalOpen(true)}
            >
              Settings
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: 8,
                background: 'rgba(201,59,43,0.25)',
                color: '#FCA5A5',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: '1px solid rgba(201,59,43,0.4)',
                textAlign: 'center',
                cursor: 'pointer',
              }}
              onClick={() => {
                httpClient.setAuthToken(null);
                setLoggedInWorker(null);
                setIsAuthenticated(false);
                toast('Logged out of session.', 'info');
              }}
            >
              Log Out
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={{
              padding: '4px 8px',
              background: 'transparent',
              color: 'rgba(255,255,255,0.6)',
              fontSize: '0.7rem',
              border: 'none',
              textAlign: 'center',
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
            onClick={() => setSosModalOpen(true)}
          >
            Spill / Exposure SOS Hotline
          </TouchableOpacity>
        </View>
      </View>

      {/* MAIN OPERATIONS WORKDECK */}
      <View className="web-main">
        {/* TOPBAR with Easy HiCare Certifications */}
        <View className="web-topbar">
          <View style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <TouchableOpacity
              className="btn btn-outline btn-sm mobile-menu-btn"
              style={{ padding: '8px 10px', borderRadius: 9 }}
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title="Toggle Technician Menu"
            >
              <Menu size={18} />
            </TouchableOpacity>
            <Image
              src="/easyhicare-logo.png"
              alt="Easy HiCare Logo"
              style={{ height: 38, width: 'auto', maxWidth: 84, borderRadius: 6, objectFit: 'contain', background: '#FFFFFF', padding: '2px 5px', border: '1px solid var(--border)' }}
            />
            <View style={{ display: 'flex', flexDirection: 'column' }}>
              <View style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                <Text className="topbar-title" style={{ fontSize: '1.45rem', fontWeight: 800 }}>
                  {sectionHeaders[activeSection]?.title || 'Technician Portal'}
                </Text>
                <Text className="badge badge-green" style={{ fontSize: '0.75rem', padding: '3px 8px' }}>
                  Govt Approved CIB&RC &bull; ISO 9001:2015
                </Text>
              </View>
              <Text className="topbar-subtitle">
                {sectionHeaders[activeSection]?.subtitle || 'Certified Pest Solutions'}
              </Text>
            </View>
          </View>

          <View className="topbar-right">
            <View className="duty-toggle-group" style={{ display: 'flex', alignItems: 'center', background: '#FFFFFF', padding: 4, borderRadius: 14, border: '1.5px solid var(--border-strong)', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
              <TouchableOpacity
                className={`duty-btn ${dutyStatus === 'ON_DUTY' ? 'active-on' : ''}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 10,
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  minWidth: 104,
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  transition: 'background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease',
                  background: dutyStatus === 'ON_DUTY' ? '#003527' : 'transparent',
                  color: dutyStatus === 'ON_DUTY' ? '#FFFFFF' : '#707974',
                  boxShadow: dutyStatus === 'ON_DUTY' ? '0 2px 8px rgba(0, 53, 39, 0.25)' : 'none',
                }}
                onPress={() => {
                  toggleDuty('ON_DUTY');
                  toast('Technician Status: ON DUTY (Radar Active & Ready for Assignment)', 'success');
                }}
                onClick={() => {
                  toggleDuty('ON_DUTY');
                  toast('Technician Status: ON DUTY (Radar Active & Ready for Assignment)', 'success');
                }}
                accessibilityRole="button"
                title="Active On Duty Status"
              >
                <span style={{ position: 'relative', display: 'flex', height: 12, width: 12, alignItems: 'center', justifyContent: 'center' }}>
                  {dutyStatus === 'ON_DUTY' && (
                    <span style={{ position: 'absolute', display: 'inline-flex', height: '100%', width: '100%', borderRadius: '50%', background: '#34D399', opacity: 0.8, animation: 'ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite' }} />
                  )}
                  <span style={{ position: 'relative', display: 'inline-flex', borderRadius: '50%', height: 9, width: 9, background: dutyStatus === 'ON_DUTY' ? '#10B981' : '#9CA3AF', boxShadow: dutyStatus === 'ON_DUTY' ? '0 0 10px #10B981, 0 0 4px #34D399' : 'none' }} />
                </span>
                <Text style={{ color: 'inherit', fontWeight: '800' }}>On Duty</Text>
              </TouchableOpacity>

              <TouchableOpacity
                className={`duty-btn ${dutyStatus === 'ON_JOB' ? 'active-job' : ''}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 10,
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  minWidth: 104,
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  transition: 'background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease',
                  background: dutyStatus === 'ON_JOB' ? '#FEA619' : 'transparent',
                  color: dutyStatus === 'ON_JOB' ? '#1C1C19' : '#707974',
                  boxShadow: dutyStatus === 'ON_JOB' ? '0 2px 8px rgba(254, 166, 25, 0.3)' : 'none',
                }}
                onPress={() => {
                  toggleDuty('ON_JOB');
                  toast('Technician Status: ON JOB (Active Doorstep Treatment)', 'info');
                }}
                onClick={() => {
                  toggleDuty('ON_JOB');
                  toast('Technician Status: ON JOB (Active Doorstep Treatment)', 'info');
                }}
                accessibilityRole="button"
                title="On Active Job Status"
              >
                <span style={{ position: 'relative', display: 'flex', height: 12, width: 12, alignItems: 'center', justifyContent: 'center' }}>
                  {dutyStatus === 'ON_JOB' && (
                    <span style={{ position: 'absolute', display: 'inline-flex', height: '100%', width: '100%', borderRadius: '50%', background: '#FBBF24', opacity: 0.8, animation: 'ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite' }} />
                  )}
                  <span style={{ position: 'relative', display: 'inline-flex', borderRadius: '50%', height: 9, width: 9, background: dutyStatus === 'ON_JOB' ? '#D97706' : '#9CA3AF', boxShadow: dutyStatus === 'ON_JOB' ? '0 0 10px #F59E0B' : 'none' }} />
                </span>
                <Text style={{ color: 'inherit', fontWeight: '800' }}>On Job</Text>
              </TouchableOpacity>

              <TouchableOpacity
                className={`duty-btn ${dutyStatus === 'OFF_DUTY' ? 'active-off' : ''}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 10,
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  minWidth: 104,
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  transition: 'background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease',
                  background: dutyStatus === 'OFF_DUTY' ? '#1C1C19' : 'transparent',
                  color: dutyStatus === 'OFF_DUTY' ? '#FFFFFF' : '#707974',
                }}
                onPress={() => {
                  toggleDuty('OFF_DUTY');
                  toast('Technician Status: OFF DUTY (Standby / Off Shift)', 'info');
                }}
                onClick={() => {
                  toggleDuty('OFF_DUTY');
                  toast('Technician Status: OFF DUTY (Standby / Off Shift)', 'info');
                }}
                accessibilityRole="button"
                title="Off Duty Status"
              >
                <span style={{ display: 'inline-flex', borderRadius: '50%', height: 9, width: 9, background: dutyStatus === 'OFF_DUTY' ? '#EF4444' : '#D1D5DB', boxShadow: dutyStatus === 'OFF_DUTY' ? '0 0 8px rgba(239, 68, 68, 0.6)' : 'none' }} />
                <Text style={{ color: 'inherit', fontWeight: '800' }}>Off Duty</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* PAGE CONTENT */}
        <View className="web-page">
          {activeSection === 'overview' && (
            <WorkerOverviewSection toast={toast} onNavigate={setActiveSection} />
          )}
          {activeSection === 'workspace' && (
            <ActiveJobWorkspaceSection toast={toast} onNavigate={setActiveSection} />
          )}
          {activeSection === 'route' && (
            <RouteSection toast={toast} onNavigate={setActiveSection} />
          )}
          {activeSection === 'safety' && (
            <SafetySection toast={toast} openExposureModal={() => setSosModalOpen(true)} />
          )}
        </View>
      </View>
    </View>
  );
}
