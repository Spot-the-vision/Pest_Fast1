import React, { useState, useEffect, Suspense, lazy } from 'react';
import CustomerView from './CustomerView.jsx';

const WorkerApp = lazy(() => import('../../worker-app/src/App.jsx'));
const AgencyApp = lazy(() => import('../../agency-dashboard/src/App.jsx'));
const AdminApp = lazy(() => import('../../admin-dashboard/src/App.jsx'));

// Ensure all sub-portal stylesheet rules (KPI cards, grid layouts, labels) are loaded
import '../../worker-app/src/index.css';
import '../../agency-dashboard/src/index.css';
import '../../admin-dashboard/src/index.css';

/**
 * Universal Route Resolver
 * Maps browser pathname, hash, or search to one of the 4 unified portals with ZERO top bar overhead
 */
function resolvePortal(pathname, hash = '', search = '') {
  const p = (pathname || '').toLowerCase();
  const h = (hash || '').toLowerCase();
  const s = (search || '').toLowerCase();

  if (p.startsWith('/admin') || h.includes('admin') || s.includes('portal=admin')) return 'admin';
  if (p.startsWith('/agency') || h.includes('agency') || s.includes('portal=agency')) return 'agency';
  if (p.startsWith('/technician') || p.startsWith('/worker') || h.includes('technician') || h.includes('worker') || s.includes('portal=technician') || s.includes('portal=worker')) return 'technician';
  if (p.startsWith('/customer') || h.includes('customer') || s.includes('portal=customer')) return 'customer';
  return 'customer'; // Default home is Customer Portal
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('Unified Portal Caught Error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center bg-[#FFF4C2] text-[#1D2B1A]">
          <div className="max-w-md w-full bg-white p-8 rounded-2xl border-2 border-[#EFE3A6] shadow-md">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto mb-4 font-bold text-xl">
              ⚠️
            </div>
            <h2 className="text-xl font-black text-[#003527] mb-2">Portal Display Interrupted</h2>
            <p className="text-xs text-[#707974] mb-4">
              {this.state.error?.message || 'An unexpected rendering error occurred while loading this view.'}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}
                className="px-4 py-2 bg-[#003527] text-white rounded-xl text-xs font-bold hover:bg-[#143F28] transition-colors"
              >
                Reload Dashboard
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  window.location.href = '/';
                }}
                className="px-4 py-2 bg-white text-[#003527] border border-[#003527] rounded-xl text-xs font-bold hover:bg-emerald-50 transition-colors"
              >
                Back to Home
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function UnifiedPortalApp() {
  const [activePortal, setActivePortal] = useState(() =>
    resolvePortal(window.location.pathname, window.location.hash, window.location.search)
  );

  useEffect(() => {
    const handleRoute = () => {
      setActivePortal(resolvePortal(window.location.pathname, window.location.hash, window.location.search));
    };

    window.addEventListener('popstate', handleRoute);
    window.addEventListener('hashchange', handleRoute);
    return () => {
      window.removeEventListener('popstate', handleRoute);
      window.removeEventListener('hashchange', handleRoute);
    };
  }, []);

  return (
    <div className="unified-portal-root min-h-screen bg-[#FFF4C2] text-[#1D2B1A]" style={{ backgroundColor: '#FFF4C2' }}>
      <ErrorBoundary>
        <Suspense fallback={
          <div className="flex items-center justify-center min-h-screen bg-[#FFF4C2] text-[#003527] font-bold text-sm">
            Loading Easy HiCare Portal...
          </div>
        }>
          {activePortal === 'customer' && <CustomerView />}
          {activePortal === 'technician' && <WorkerApp />}
          {activePortal === 'agency' && <AgencyApp />}
          {activePortal === 'admin' && <AdminApp />}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
