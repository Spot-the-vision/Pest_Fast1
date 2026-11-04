const easyHiCareLogo = '/easyhicare-logo.png';
import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import AgencyDashboard from './pages/Dashboard';
import WorkerFleet from './pages/WorkerFleet';
import { httpClient } from '@pest-free/api-client';

const isDemo = Boolean(import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true');

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(isDemo);

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <Router>
      <div className="bg-[#fcf9f4] text-[#1c1c19] min-h-screen">
        <Routes>
          <Route path="/" element={<AgencyDashboard onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency" element={<AgencyDashboard onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency/*" element={<AgencyDashboard onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
          <Route path="/worker-fleet" element={<WorkerFleet onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
          <Route path="/agency/worker-fleet" element={<WorkerFleet onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
          <Route path="*" element={<AgencyDashboard onLogout={() => { httpClient.setAuthToken(null); setIsAuthenticated(false); }} />} />
        </Routes>
      </div>
    </Router>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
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

  const fillDemoCredentials = () => {
    setEmail('agency@ecopest.com');
    setPassword('password123');
    setError('');
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#fcf9f4] p-4">
      <form onSubmit={handleLogin} className="bg-white border border-[#ebe8e3] p-8 rounded-3xl shadow-xl w-full max-w-sm space-y-4">
        <div className="flex items-center justify-center gap-3 mb-2">
          <img
            src={easyHiCareLogo}
            alt="Easy HiCare Logo"
            className="h-12 w-auto max-w-[105px] rounded-xl bg-white p-1.5 object-contain border border-[#ebe8e3] shadow-xs"
          />
          <div>
            <h2 className="font-black text-lg text-[#003527]">Easy HiCare Agency</h2>
            <p className="text-[11px] text-[#707974]">Operations &amp; Fleet Dispatch Portal</p>
          </div>
        </div>

        <div className="bg-[#fcf9f4] border border-[#ebe8e3] p-2.5 rounded-xl text-xs text-[#707974] text-center font-medium">
          EcoPest Solutions (Bangalore Hub #PF-8821)
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="text-xs font-bold text-[#707974] block mb-1">Agency Email</label>
          <input 
            value={email} 
            onChange={e => setEmail(e.target.value)} 
            type="email" 
            placeholder="agency@ecopest.com"
            required
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none focus:ring-2 focus:ring-[#003527]/20" 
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
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#ebe8e3] bg-white text-[#1c1c19] focus:outline-none focus:ring-2 focus:ring-[#003527]/20" 
          />
        </div>

        <button 
          type="submit" 
          className="w-full py-2.5 bg-[#003527] text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-[#064e3b] transition-all shadow-xs cursor-pointer active:scale-[0.98]"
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
    </div>
  );
}
