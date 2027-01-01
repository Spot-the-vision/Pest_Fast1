const easyHiCareLogo = '/easyhicare-logo.png';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { httpClient } from '@pest-free/api-client';

import Toast from '../components/Toast';
import ProfileModal from '../components/ProfileModal';
import SectionHeader from '../components/SectionHeader';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import ServicesManagement from '../components/ServicesManagement';
import { DEFAULT_AGENCY_SERVICES } from '@pest-free/shared-config';
import { allocateTechnicianForSlot } from '@pest-free/shared-utils';
import { StatCard, WorkerCard } from '../components/Cards';
import { WorkerKycDossierModal, ClientHistoryModal } from '../components/modals/AgencyModals';

// ─── Main Agency Dashboard ────────────────────────────────────────────────────
export default function AgencyDashboard({ onLogout, agencyUser = null }) {
  const [timeframe, setTimeframe] = useState('today');
  const [focusedWorker, setFocusedWorker] = useState(null);
  const [targetStatus, setTargetStatus] = useState('Central Dispatch Node');
  const [isRecentering, setIsRecentering] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [selectedKycDossier, setSelectedKycDossier] = useState(null);
  const [toast, setToast] = useState({ message: null, type: 'info' });
  const [activeSectionFilter, setActiveSectionFilter] = useState('all'); // 'all' | 'stats' | 'tracking' | 'bookings' | 'services' | 'kyc' | 'clients' | 'analytics' | 'settings'
  const [agencyServices, setAgencyServices] = useState(DEFAULT_AGENCY_SERVICES);

  React.useEffect(() => {
    let isMounted = true;
    httpClient.get('/agency/services')
      .then(res => {
        if (isMounted && res && res.data && Array.isArray(res.data.services) && res.data.services.length > 0) {
          setAgencyServices(res.data.services);
        }
      })
      .catch(() => {
        fetch('/api/state')
          .then(r => r.json())
          .then(data => {
            if (isMounted && data && Array.isArray(data.agencyServices) && data.agencyServices.length > 0) {
              setAgencyServices(data.agencyServices);
            }
          })
          .catch(() => {});
      });

    // Also fetch agency profile, booking queue, KYC applications & mapped fleet
    if (httpClient.getAuthToken()) {
      httpClient.get('/agency/me')
        .then(res => {
          const ag = res?.data?.agency;
          if (isMounted && ag) {
            setProfile(prev => ({
              ...prev,
              name: ag.ownerName || prev.name,
              email: ag.email || prev.email,
              phone: ag.phone || prev.phone,
              agencyName: ag.name || prev.agencyName,
              agencyCode: `${ag.name || 'Agency'} #${ag.uniqueRegistrationCode || ag.id}`,
              uniqueRegistrationCode: ag.uniqueRegistrationCode || prev.uniqueRegistrationCode,
              gstin: ag.gstin || prev.gstin,
            }));
          }
        })
        .catch(() => {});
    }

    const syncAgencyLive = () => {
      if (!httpClient.getAuthToken()) return;
      httpClient.get('/agency/kyc/applications')
        .then(res => {
          const apps = res?.data?.applications;
          if (isMounted && Array.isArray(apps)) {
            setWorkerApplications(apps.filter(a => a.agencyApprovalStatus === 'PENDING' || a.status === 'PENDING').map(a => ({
              id: a.id,
              name: a.name,
              phone: a.phone,
              email: a.email || `${(a.name || 'tech').toLowerCase().replace(/[^a-z0-9]/g, '.')}@easyhicare.in`,
              applied: a.submittedAt ? new Date(a.submittedAt).toLocaleString('en-IN') : 'Recently',
              city: a.city || 'Bangalore',
              specialization: a.specialization || 'General Pest Control',
              experience: a.experience || '2 Years',
              aadhaar: a.maskedAadhaar || '****  ****  0000',
              pan: a.maskedPan || 'XXXXX0000X',
              pestLicense: a.cibLicenseNumber || 'CIB-KA-PENDING',
              licenseStatus: a.adminKycStatus === 'APPROVED' ? 'Admin Verified' : 'Pending Admin KYC',
              agencyApprovalStatus: a.agencyApprovalStatus || a.status,
              adminKycStatus: a.adminKycStatus || 'PENDING',
              agencyCode: a.agencyCode,
              references: a.references || 'Registered via Agency Code',
              vehicle: a.vehicle || 'Two-Wheeler',
              avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCZukDRTejlh_FFQ0BTP1KltQEx25abYLOf91fBjfPTP5ziTyXg-jYQKUN6X1dsXKOX9iY41LAiAtxVaPHp1lOIJD8wFZEuJ93bCiEvUqOZPvrhoM4AXEzT3MLiYKTKH_YdePFYWtc2SDA1PlWmaUK-4DZvtCg3nF382rehBClqg4ue4esUM4CWVwrdd9Nh5XEYcxpMlVIVz5fIw2tdvTcSaHxo7O7spWDtARNX99ipjhhMRTuMKaqZuA',
            })));
          }
        })
        .catch(() => {});

      httpClient.get('/agency/workers')
        .then(res => {
          const list = res?.data?.workers;
          if (isMounted && Array.isArray(list) && list.length > 0) {
            setWorkers(list.map((w, idx2) => ({
              id: w.id,
              name: w.name,
              role: w.role || 'Field Technician',
              phone: w.phone,
              license: w.cibLicense || 'CIB-KA-VERIFIED',
              rating: String(w.rating || '4.9'),
              reviews: w.completedJobsCount || 12,
              weeklyEarned: '₹4,200',
              weeklyJobs: `${w.activeLoad || 0} Active`,
              monthlyEarned: '₹18,500',
              monthlyJobs: `${w.completedJobsCount || 0} Jobs`,
              overallEarned: '₹42,000',
              totalJobs: w.completedJobsCount || 0,
              tasks: Number(w.activeLoad ?? 0),
              lat: Number(w.lastKnownLocation?.lat ?? 12.9716 + idx2 * 0.01),
              lng: Number(w.lastKnownLocation?.lng ?? 77.5946 + idx2 * 0.01),
              kycStatus: w.kycStatus || 'APPROVED',
              available: w.isOnDuty !== false,
              status: Number(w.activeLoad ?? 0) === 0 ? 'Available · Standby' : 'On-Duty · Active Job',
              location: w.city || 'Bangalore Hub',
              avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAuxXXV1jSNUTXU41FXe-ba2wm-yh3SQqTmGNaAzsq7zpDOpfqxL6en2hA6lwFVq3VPmM8gjG9iHolEgfNAVHt6caHvUx8YdMQKrEgGohtqxuebI1Vnq2-kgMRQazq5oQD9WjycPYgittV2pouwUegwchEjF97nd1_qA41sbIUlT8BaaWsRjf873RX-lmoWAoQeLJPeMd9HJ_id66kUCWWnvg2Npc6hQ6s0yh3AtYVC2CbWoAbpscfhPA',
            })));
          }
        })
        .catch(() => {});
    };

    if (httpClient.getAuthToken()) {
      syncAgencyLive();
    }
    const pollId = setInterval(syncAgencyLive, 3500);

    httpClient.get('/agency/bookings')
      .then(res => {
        if (isMounted && res && res.data && Array.isArray(res.data.bookings) && res.data.bookings.length > 0) {
          const apiBookings = res.data.bookings.map(b => ({
            id: b.id,
            bookingReference: b.bookingReference,
            client: b.customerName,
            address: b.workAddress,
            service: b.serviceNames ? b.serviceNames.join(' + ') : 'Pest Control',
            time: b.timeSlot,
            day: b.day,
            scheduledDate: b.scheduledDate,
            coords: b.serviceCoordinates,
            priority: b.dispatchType === 'emergency' ? 'urgent' : 'normal',
            status: b.status ? b.status.replace(/_/g, ' ') : 'Pending Assignment',
          }));
          setBookings(apiBookings);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      clearInterval(pollId);
    };
  }, [agencyUser]);

  const handleUpdateService = async (updatedSvc) => {
    const next = agencyServices.map(s => s.id === updatedSvc.id ? updatedSvc : s);
    setAgencyServices(next);
    try {
      await httpClient.patch('/agency/services/' + updatedSvc.id, updatedSvc);
    } catch (_) {
      if (import.meta.env?.VITE_DATA_SOURCE === 'mock') {
        try {
          await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agencyServices: next }),
          });
        } catch (_) {}
      }
    }
  };

  const handleResetServices = async () => {
    setAgencyServices(DEFAULT_AGENCY_SERVICES);
    try {
      await httpClient.post('/agency/services/reset', {});
    } catch (_) {
      if (import.meta.env?.VITE_DATA_SOURCE === 'mock') {
        try {
          await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agencyServices: DEFAULT_AGENCY_SERVICES }),
          });
        } catch (_) {}
      }
    }
    showToast('Reset all services to factory baseline rates and warranties', 'info');
  };

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [profile, setProfile] = useState({
    name: 'Marcus Sterling',
    email: 'marcus@ecopest.com',
    phone: agencyUser?.phone || '+91 98001 12345',
    agencyName: agencyUser?.agencyName || 'EcoPest Solutions',
    uniqueRegistrationCode: agencyUser?.uniqueRegistrationCode || 'EHC-AGY-8821',
    agencyCode: `${agencyUser?.agencyName || 'EcoPest Solutions'} #${agencyUser?.uniqueRegistrationCode || 'EHC-AGY-8821'}`,
    role: 'Chief Operations Dispatcher',
    shift: 'Shift A (07:00 - 19:00 IST)',
  });

  React.useEffect(() => {
    if (!agencyUser) return;
    setProfile(prev => ({
      ...prev,
      name: agencyUser.name || prev.name,
      email: agencyUser.email || prev.email,
      phone: agencyUser.phone || prev.phone,
      agencyName: agencyUser.agencyName || prev.agencyName,
      uniqueRegistrationCode: agencyUser.uniqueRegistrationCode || prev.uniqueRegistrationCode,
      agencyCode: `${agencyUser.agencyName || prev.agencyName} #${agencyUser.uniqueRegistrationCode || prev.uniqueRegistrationCode}`,
    }));
  }, [agencyUser]);

  // Settings state
  const [settingsState, setSettingsState] = useState({
    notifications: true,
    gpsSync: true,
    bioCertAlerts: true,
    darkMode: false,
    autoDispatch: true,
  });

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast({ message: null, type: 'info' }), 3000);
  };

  // ── Bookings Queue Data ──
  const [selectedTechByBooking, setSelectedTechByBooking] = useState({});
  const [bookings, setBookings] = useState([
    { id: 'BK-4021', client: 'Priya Nair', address: 'Tower B, Prestige Lakeside, Varthur', service: 'Mosquito Fogging', time: 'Today, 4:00 PM', hoursUntilSlot: 1.5, coords: { lat: 12.9592, lng: 77.7453 }, priority: 'urgent', status: 'Pending Assignment' },
    { id: 'BK-4022', client: 'Amit Sharma', address: 'Plot 12, HRBR Layout, Kalyan Nagar', service: 'Cockroach Gel Treatment', time: 'Today, 8:30 PM', hoursUntilSlot: 6.0, coords: { lat: 13.0221, lng: 77.6412 }, priority: 'normal', status: 'Pending Assignment' },
    { id: 'BK-4023', client: 'Sunita Reddy', address: 'Flat 5A, Brigade Cosmos, Nagavara', service: 'Termite Inspection', time: 'Tomorrow, 10:00 AM', day: 'tomorrow', coords: { lat: 13.0451, lng: 77.6269 }, priority: 'normal', status: 'Awaiting Confirmation' },
    { id: 'BK-4024', client: 'Kiran Mehta', address: 'Villa 9, Sobha City, Thanisandra', service: 'Rodent Perimeter Defense', time: 'Weekend, 2:00 PM', day: 'weekend', coords: { lat: 13.0621, lng: 77.6382 }, priority: 'critical', status: 'Urgent — Critical Infestation' },
  ]);

  // ── Worker Applications (Received from Worker Module) ──
  const [workerApplications, setWorkerApplications] = useState([
    {
      id: 'WK-KYC-201',
      name: 'Suresh Patil',
      phone: '+91 93212 44511',
      email: 'suresh.patil@gmail.com',
      applied: 'Today, 9:15 AM',
      city: 'Indiranagar, Bangalore',
      specialization: 'Termite Drill & Inject',
      experience: '4 Years',
      aadhaar: '****  ****  8821',
      pan: 'XXXXX0001X',
      pestLicense: 'PL-KA-2024-8812',
      licenseStatus: 'Verified Active',
      references: 'Ramesh Kumar, BioSafe Hub',
      vehicle: 'Electric Scooter (Ola S1)',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCZukDRTejlh_FFQ0BTP1KltQEx25abYLOf91fBjfPTP5ziTyXg-jYQKUN6X1dsXKOX9iY41LAiAtxVaPHp1lOIJD8wFZEuJ93bCiEvUqOZPvrhoM4AXEzT3MLiYKTKH_YdePFYWtc2SDA1PlWmaUK-4DZvtCg3nF382rehBClqg4ue4esUM4CWVwrdd9Nh5XEYcxpMlVIVz5fIw2tdvTcSaHxo7O7spWDtARNX99ipjhhMRTuMKaqZuA'
    },
    {
      id: 'WK-KYC-202',
      name: 'Fatima Shaikh',
      phone: '+91 99001 77234',
      email: 'fatima.shaikh@gmail.com',
      applied: 'Today, 10:40 AM',
      city: 'Whitefield, Bangalore',
      specialization: 'Mosquito Bio-Fogging',
      experience: '2 Years',
      aadhaar: '****  ****  4490',
      pan: 'XXXXX0002X',
      pestLicense: 'PL-KA-2024-9901',
      licenseStatus: 'Verified Active',
      references: 'Anita Desai, EcoPest Solutions',
      vehicle: 'Electric Scooter (Ather 450)',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDkaPzIIoO_vRIVtFyi4s_zxbN1g2yz6liZRQGDo1gHSjH5x0S129nsvXC9bjJxVXYZxafWrhRQ7CjExwbKHztDqniWZVmqGPWio_ItXFUDKvy2IA6zVVAhJcJ-J_nH3Yz58VbJ35DaL4iOaKyy2FkL_YB4t_qR-sYQmmlOBbUSjNjuqNqLDO9PbeOIhmvai0_hi8UuPE_e6Gr57HwHV9eMG7dRr3t3o0unluwZGb_W3wF1ztb7XU2P-Q'
    },
    {
      id: 'WK-KYC-203',
      name: 'Arun Nambiar',
      phone: '+91 88012 30012',
      email: 'arun.nambiar@gmail.com',
      applied: 'Yesterday, 5:00 PM',
      city: 'Koramangala, Bangalore',
      specialization: 'Cockroach Gel Treatment',
      experience: '6 Years',
      aadhaar: '****  ****  7710',
      pan: 'XXXXX0003X',
      pestLicense: 'PL-KA-2023-4481',
      licenseStatus: 'Expiring in 30 days',
      references: 'Vikram Solanki, EcoPest Solutions',
      vehicle: 'Petrol Bike (Honda Activa)',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBoRsJ_V_oP6EAIozS1snSEgA5HohnU-xZbGWU71ZQvQ2ZUpfG5FaANjh9GFbm4LxACR-WBLGDufaQNiO1mFq4QTBYTW_HuFc2TBrpWWzEt60Qr0AJaxp1cg0TELsjANQBDwT7cPXkvycQA5kW0RyE_dqrsf9Y8p9InFdlIV4vGlbtWqBAVV37HiaCjTfIKwjDwjw_wCrbeVghDAJqkIP3tKjvSXAsO3Z04XDf8JE1cOgz7hhx1VUV_uA'
    }
  ]);

  // ── Active Fleet Technicians & Individual Earnings Performance ──
  const [workers, setWorkers] = useState([
    {
      id: 1,
      name: 'Rajesh Kumar',
      role: 'Sr. Applicator & Drill Lead',
      phone: '+91 98765 43210',
      license: 'CIB-KA-8812',
      rating: '4.92',
      reviews: 142,
      weeklyEarned: '₹7,840',
      weeklyJobs: '10 Jobs',
      monthlyEarned: '₹31,450',
      monthlyJobs: '42 Jobs',
      overallEarned: '₹1,56,800',
      totalJobs: 184,
      tasks: 3,
      lat: 12.9784,
      lng: 77.6408,
      status: 'On-Duty · In Field',
      location: 'Sector 4, Indiranagar',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAuxXXV1jSNUTXU41FXe-ba2wm-yh3SQqTmGNaAzsq7zpDOpfqxL6en2hA6lwFVq3VPmM8gjG9iHolEgfNAVHt6caHvUx8YdMQKrEgGohtqxuebI1Vnq2-kgMRQazq5oQD9WjycPYgittV2pouwUegwchEjF97nd1_qA41sbIUlT8BaaWsRjf873RX-lmoWAoQeLJPeMd9HJ_id66kUCWWnvg2Npc6hQ6s0yh3AtYVC2CbWoAbpscfhPA'
    },
    {
      id: 2,
      name: 'Anita Desai',
      role: 'Gel Specialist & Odorless Lead',
      phone: '+91 97123 88491',
      license: 'CIB-KA-9904',
      rating: '5.00',
      reviews: 98,
      weeklyEarned: '₹6,420',
      weeklyJobs: '8 Jobs',
      monthlyEarned: '₹26,800',
      monthlyJobs: '34 Jobs',
      overallEarned: '₹1,24,500',
      totalJobs: 112,
      tasks: 0,
      lat: 12.9592,
      lng: 77.7453,
      status: 'Available · Standby Near Varthur',
      location: 'Palm Meadows Villa 18',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCrC9rrAJYVTRqQ_Oxh3qJJ0vv8yBc1LYbR-ijWb7mt55USG8ahSKFzTTlmp2LF9Yi2iS5ScP69as2vCxXdpfOHtVKqjRqnqr8DnKPZIxZpV6YSh2tBL_T5jxLwnJ_BOL4Z0bpYxe5fY76Xn1a9HqGVQrTTdDqeqog3ZK7_DoEoasUAU88PdvV6PUfHt3WJi2JrSPHHwlMifsvCXsqDHOaJvIJEa3A8sRA-ZYFYqol7cCckZtmTv4Wn0Q'
    },
    {
      id: 3,
      name: 'Vikram Solanki',
      role: 'Termite Drill Lead',
      phone: '+91 94560 11234',
      license: 'CIB-KA-7721',
      rating: '4.88',
      reviews: 210,
      weeklyEarned: '₹9,120',
      weeklyJobs: '11 Jobs',
      monthlyEarned: '₹36,900',
      monthlyJobs: '46 Jobs',
      overallEarned: '₹1,88,400',
      totalJobs: 235,
      tasks: 4,
      lat: 12.9352,
      lng: 77.6245,
      status: 'On-Duty · Active Drill',
      location: 'Koramangala 5th Block',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDoVlUSKBUsHDH0wML_zIBiMWolKYsV-pyk2TeO4IT6XK6yWWL_DS8avVlBAdr88R6Vty0-K1ppdRFXq82I4wx6AhWDv7RgQ6GzIn4E7HjN28nlX5793EiQhNKGYjWpA61mScDJQqOICLnawzJYCY8UVYrtpWkpoQMgZcI0pirkzo-5A8aBb6qxf7IXzT0Xmr0SMD-PiOPOdSP14QuFkWQnUbMI9zMe4ByMghqxpULcS8RM1n10_UifFA'
    },
    {
      id: 4,
      name: 'Arjun Sharma',
      role: 'Master Applicator (CIB&RC)',
      phone: '+91 98765 43210',
      license: 'CHL-2024-889',
      rating: '4.92',
      reviews: 428,
      weeklyEarned: '₹11,400',
      weeklyJobs: '14 Jobs',
      monthlyEarned: '₹44,800',
      monthlyJobs: '58 Jobs',
      overallEarned: '₹2,34,500',
      totalJobs: 48,
      tasks: 0,
      lat: 12.9279,
      lng: 77.5838,
      status: 'Available · Standby',
      location: 'Jayanagar 4th Block',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAuxXXV1jSNUTXU41FXe-ba2wm-yh3SQqTmGNaAzsq7zpDOpfqxL6en2hA6lwFVq3VPmM8gjG9iHolEgfNAVHt6caHvUx8YdMQKrEgGohtqxuebI1Vnq2-kgMRQazq5oQD9WjycPYgittV2pouwUegwchEjF97nd1_qA41sbIUlT8BaaWsRjf873RX-lmoWAoQeLJPeMd9HJ_id66kUCWWnvg2Npc6hQ6s0yh3AtYVC2CbWoAbpscfhPA'
    },
  ]);

  const handleApproveWorkerKYC = async (app) => {
    try {
      if (httpClient.getAuthToken() && app.id) {
        await httpClient.post(`/agency/kyc/applications/${app.id}/approve`, {});
      }
      setWorkerApplications(prev => prev.filter(a => a.id !== app.id));
      setSelectedKycDossier(null);
      if (app.adminKycStatus === 'APPROVED') {
        const newWorker = {
          id: app.id || Date.now(),
          name: app.name,
          role: (app.specialization || 'Pest').split(' ')[0] + ' Specialist',
          phone: app.phone,
          license: app.pestLicense || 'CIB-KA-2024',
          rating: '5.0',
          reviews: 1,
          weeklyEarned: '₹0',
          weeklyJobs: '0 Jobs',
          monthlyEarned: '₹0',
          monthlyJobs: '0 Jobs',
          overallEarned: '₹0',
          totalJobs: 0,
          tasks: 0,
          lat: 12.9716,
          lng: 77.5946,
          status: 'Available · Standby',
          location: app.city,
          avatar: app.avatar
        };
        setWorkers(prev => [newWorker, ...prev]);
        showToast(`✅ ${app.name} approved by Agency & Admin KYC — live in Active Fleet!`, 'success');
      } else {
        showToast(`✅ Agency approved ${app.name} (${app.id}). Awaiting final Admin KYC verification before deployment.`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Failed to approve worker KYC', 'error');
    }
  };

  const handleRejectWorkerKYC = async (appId, appName) => {
    try {
      if (httpClient.getAuthToken() && appId) {
        await httpClient.post(`/agency/kyc/applications/${appId}/reject`, { reason: 'Agency review declined' });
      }
      setWorkerApplications(prev => prev.filter(a => a.id !== appId));
      setSelectedKycDossier(null);
      showToast(`❌ ${appName}'s registration rejected & applicant notified.`);
    } catch (err) {
      showToast(err.message || 'Failed to reject worker KYC', 'error');
    }
  };

  const handleFocusWorker = (workerId, workerName) => {
    setFocusedWorker(workerId);
    setTargetStatus(`Tracking: ${workerName}`);
    showToast(`Tracking ${workerName} on the map`, 'success');
    setTimeout(() => { setFocusedWorker(null); setTargetStatus('Central Dispatch Node'); }, 3200);
  };

  const handleRecenter = () => {
    setTargetStatus('Central Dispatch Node (Whitefield & Indiranagar)');
    setIsRecentering(true);
    showToast('Map recentered to Central Dispatch Node', 'success');
    setTimeout(() => setIsRecentering(false), 1200);
  };

  // ── Client Directory Data ──
  const clients = [
    { name: 'Meera Venkatesh', phone: '+91 99801 23412', treatment: 'Termite Eradication - Drill & Inject', tech: 'Rajesh Kumar', techInitials: 'RK', techBg: 'bg-[#003527] text-white', warranty: '2-Year Standard Bio-Shield', statusLabel: 'Active • 688 Days Left', statusBg: 'bg-emerald-50 text-emerald-800 border border-emerald-200', statusDot: 'bg-emerald-500', address: 'Apt 402, Green Glen Palms, Bellandur, Bangalore' },
    { name: 'Siddharth Rao', phone: '+91 98450 78201', treatment: 'Cockroach Odorless Gel Treatment', tech: 'Anita Desai', techInitials: 'AD', techBg: 'bg-[#fea619] text-[#1c1c19]', warranty: '90-Day Kitchen Warranty', statusLabel: 'Expiring Soon • 5 Days', statusBg: 'bg-[#fea619]/20 text-[#855300] border border-[#fea619]/30', statusDot: 'bg-[#fea619] animate-pulse', address: 'Flat 11B, Prestige Ozone, Whitefield, Bangalore' },
    { name: 'Rohan & Priya Sen', phone: '+91 97401 55320', treatment: 'Mosquito Barrier Fogging', tech: 'Vikram Solanki', techInitials: 'VS', techBg: 'bg-[#064e3b] text-white', warranty: '45-Day Lawn Blanket', statusLabel: 'Active • Expires in 31 Days', statusBg: 'bg-emerald-50 text-emerald-800 border border-emerald-200', statusDot: 'bg-emerald-500', address: 'Villa 34, Palm Meadows, Airport Road, Bangalore' },
    { name: 'Dr. Ananya Murthy', phone: '+91 96112 00983', treatment: 'Rodent Ultrasonic Perimeter Defense', tech: 'Rajesh Kumar', techInitials: 'RK', techBg: 'bg-[#003527] text-white', warranty: '1-Year Commercial Warranty', statusLabel: 'Renewed • Active', statusBg: 'bg-emerald-50 text-emerald-800 border border-emerald-200', statusDot: 'bg-emerald-500', address: 'Bungalow 7, Defence Colony, Indiranagar, Bangalore' },
  ];

  return (
    <div className="bg-[#FFF4C2] text-[#1D2B1A] text-sm min-h-screen flex selection:bg-[#fea619]/30" style={{ backgroundColor: '#FFF4C2' }}>
      {/* ── Mobile Sidebar Backdrop ── */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* ── Signature Dark Forest Green Sidebar ── */}
      <Sidebar
        activeSection={activeSectionFilter}
        onSelectSection={sec => setActiveSectionFilter(sec)}
        workerKycCount={workerApplications.length}
        bookingsCount={bookings.length}
        servicesCount={agencyServices.length}
        showToast={showToast}
        onOpenProfile={() => setShowProfileModal(true)}
        profile={profile}
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />

      <Toast message={toast.message} type={toast.type} />
      <ProfileModal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        showToast={showToast}
        onLogout={onLogout}
        profile={profile}
        onSaveProfile={setProfile}
      />

      {/* ── Main Dashboard View (pl-0 lg:pl-72 Responsive) ── */}
      <div className="w-full pl-0 lg:pl-72 flex flex-col min-h-screen">
        <Header
          onSelectSection={sec => setActiveSectionFilter(sec)}
          onToast={showToast}
          onOpenSidebar={() => setMobileSidebarOpen(true)}
        />

        <main className="flex-1 pt-16 px-6 pb-12 bg-[#FFF4C2]" style={{ backgroundColor: '#FFF4C2' }}>
          {/* ── Page Title + Timeframe ── */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-6 border-b border-[#ebe8e3] mb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] uppercase tracking-wider text-[#855300] font-bold bg-[#fea619]/20 px-2.5 py-0.5 rounded-full border border-[#fea619]/30">
                  Operational Command v4.2
                </span>
                <span className="w-1 h-1 rounded-full bg-[#fea619]" />
                <span className="text-[11px] text-[#707974] font-medium">Central Bio-Dispatch Hub</span>
              </div>
              <h1 className="text-2xl font-black text-[#003527] tracking-tight leading-tight">{profile.agencyName || 'EcoPest'} Agency Dashboard</h1>
              <p className="text-sm text-[#707974] mt-0.5">Live telemetry, field personnel tracking, worker module approvals, and active warranty ledgers.</p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center p-1 rounded-xl bg-white border border-[#ebe8e3] shadow-xs">
                {['today', 'week', 'month'].map(t => (
                  <button key={t} type="button"
                    onClick={() => { setTimeframe(t); showToast(`Viewing ${t === 'today' ? 'Today' : t === 'week' ? 'This Week' : 'This Month'}`); }}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all capitalize cursor-pointer ${
                      timeframe === t
                        ? 'bg-[#003527] text-white shadow-xs'
                        : 'text-[#707974] hover:text-[#1c1c19] hover:bg-[#f6f3ee]'
                    }`}
                  >
                    {t === 'today' ? 'Today' : t === 'week' ? 'This Week' : 'This Month'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#ebe8e3] shadow-xs">
                <span className="material-symbols-outlined text-[#fea619] text-[18px]">calendar_today</span>
                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] uppercase tracking-wider text-[#707974] font-semibold">Schedule Window</span>
                  <span className="text-xs font-bold text-[#1c1c19]">Oct 24, 2024 · Shift A</span>
                </div>
                <button type="button" onClick={() => setActiveSectionFilter('bookings')} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fea619]/20 text-[#855300] text-[11px] font-bold hover:bg-[#fea619] hover:text-[#1c1c19] transition-colors cursor-pointer border border-[#fea619]/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#fea619] animate-ping" />4 Pending
                </button>
              </div>
            </div>
          </div>

          {/* Contextual Filter Indicator when a specific section is selected from left menu */}
          {activeSectionFilter !== 'all' && (
            <div className="flex items-center justify-between p-3.5 mb-6 rounded-2xl bg-white border border-[#ebe8e3] shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#003527]/10 flex items-center justify-center text-[#003527]">
                  <span className="material-symbols-outlined text-[18px]">filter_list</span>
                </span>
                <div>
                  <div className="text-xs font-bold text-[#003527]">
                    Active View: <span className="capitalize">{
                      activeSectionFilter === 'stats' ? 'Executive Stats & Telemetry' :
                      activeSectionFilter === 'tracking' ? 'Live Urban GPS Tracking' :
                      activeSectionFilter === 'bookings' ? 'Operations Bar' :
                      activeSectionFilter === 'services' ? 'Services, Tariffs & Warranty Engine' :
                      activeSectionFilter === 'kyc' ? 'Worker KYC Approvals' :
                      activeSectionFilter === 'clients' ? 'Client Directory' :
                      activeSectionFilter === 'analytics' ? 'Analytics & Reports' :
                      activeSectionFilter === 'settings' ? 'System Settings' : activeSectionFilter
                    }</span>
                  </div>
                  <div className="text-[11px] text-[#707974]">Filtered via left navigation menu</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSectionFilter('all');
                  showToast('Showing all operational sections', 'info');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#003527] text-white text-xs font-bold hover:bg-[#064e3b] transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <span className="material-symbols-outlined text-[15px]">dashboard</span>
                Show All Sections
              </button>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 1: Executive Telemetry & Performance Stats
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'stats') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs">
              <SectionHeader
                icon="analytics"
                title="Executive Telemetry & Performance Metrics"
                subtitle="Real-time service velocity, dispatch SLAs, and commercial contract diagnostics"
                badge="Live Core"
                action={
                  <button
                    type="button"
                    onClick={() => setActiveSectionFilter('analytics')}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#fbf7ee] border border-[#ebe8e3] hover:bg-[#f0ede9] text-[#003527] font-bold text-xs transition-all cursor-pointer shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">bar_chart</span>
                    Detailed Analytics View
                  </button>
                }
              />
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard label="Active Fleet Roster" icon="electric_moped" iconBg="bg-[#003527]/10" iconColor="text-[#003527]" value={workers.length.toString()} sub="/ 22 Units"
                  badge={<><span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" /></span>{workers.length} Active · 4 Offline</>}
                  onClick={() => setActiveSectionFilter('tracking')} />
                <StatCard label="Jobs Dispatched" icon="assignment_turned_in" iconBg="bg-[#fea619]/20" iconColor="text-[#855300]" value="42" sub="Allotted Today"
                  badge={<><span className="material-symbols-outlined text-[14px] text-[#fea619]">priority_high</span>6 Critical · Avg 2.3/tech</>}
                  onClick={() => setActiveSectionFilter('bookings')} />
                <StatCard label="Total Completed" icon="verified" iconBg="bg-[#003527]/10" iconColor="text-[#003527]" value="36" sub="Done" progress progressValue={85.7}
                  badge={<>85.7% Completion · <span className="text-[#707974]">6 in-progress</span></>}
                  onClick={() => setActiveSectionFilter('analytics')} />
                <StatCard label="Client Directory" icon="domain" iconBg="bg-[#f0ede9]" iconColor="text-[#003527]" value="128" sub="Subscribed"
                  badge={<><span className="material-symbols-outlined text-[14px] text-[#003527]">nest_eco_leaf</span>100% Bio-Certified · 14 Sectors</>}
                  onClick={() => setActiveSectionFilter('clients')} />
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 2: Live Urban GPS Tracking & Fleet Operations
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'tracking') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs">
              <SectionHeader
                icon="location_searching"
                title="Live Urban Fleet GPS Tracking & Field Dispatch"
                subtitle="Continuous 15-second geo-lock telemetry across Bangalore urban sectors"
                badge={`${workers.length} Field Units Deployed`}
                action={
                  <div className="flex items-center gap-2">
                    <Link
                      to="/agency/worker-fleet"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#ebe8e3] hover:bg-[#f6f3ee] text-[#003527] font-bold text-xs transition-all shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[15px]">electric_moped</span>
                      Full Fleet Rosters
                    </Link>
                    <button
                      type="button"
                      onClick={handleRecenter}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#003527] text-white font-bold text-xs hover:bg-[#064e3b] transition-all cursor-pointer shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[15px]">my_location</span>
                      Recenter Map
                    </button>
                  </div>
                }
              />

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Map */}
                <div className="xl:col-span-7 flex flex-col gap-3">
                  <div className="relative w-full h-[460px] rounded-2xl overflow-hidden bg-[#e5e2dd] border border-[#ebe8e3] shadow-xs">
                    <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBRs8gDCt8ya7cA_eQmmbI1HAZ8nHR-irxaIk6u_YMA5Ho-grbr8nh18kAJjn8e_o-F4Ca3ZVV-tohIyal-ccC5ETual5uDUasczBIs956Z-PoAYwlCuJy-87rCojpfHuBvsumVXl67GUDUCF18YScouDpdl_b6NPDCZ8SEPzmk2p57Bc6hwrbdMQVVXBEs9FWYbICRPS2z17TyyJr3sRzdH66O4zWBaE1PDTXx8nLQrdsyq0omLcn-eA')" }} />
                    <div className="absolute inset-0 bg-[#003527]/10" />

                    {/* HUD */}
                    <div className="absolute top-3 left-3 p-2.5 rounded-xl bg-white/95 backdrop-blur-md shadow-md flex items-center gap-4 z-20 border border-[#ebe8e3]">
                      {[['bg-emerald-500', `Active: ${workers.length}`], ['bg-[#fea619]', 'En Route: 4'], ['bg-gray-400', 'Idle: 4']].map(([color, label]) => (
                        <div key={label} className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${color}`} />
                          <span className="font-bold text-[#1c1c19] text-[11px]">{label}</span>
                        </div>
                      ))}
                    </div>

                    {/* Worker Pins */}
                    {workers.map((w, i) => {
                      const positions = [
                        { top: '28%', left: '34%' },
                        { top: '52%', left: '62%' },
                        { top: '70%', left: '22%' },
                        { top: '40%', left: '75%' },
                        { top: '65%', left: '50%' }
                      ];
                      const pos = positions[i % positions.length];
                      return (
                        <div key={w.id} className={`absolute transform -translate-x-1/2 -translate-y-1/2 z-20 cursor-pointer transition-all duration-300 hover:scale-110 ${focusedWorker === w.id ? 'scale-125' : ''} ${isRecentering ? 'animate-bounce' : ''}`}
                          style={pos} onClick={() => handleFocusWorker(w.id, w.name)}>
                          <div className="relative flex flex-col items-center">
                            {focusedWorker === w.id && <div className="absolute w-14 h-14 rounded-full bg-[#003527]/25 animate-ping" />}
                            <div className="w-10 h-10 rounded-full bg-white shadow-xl flex items-center justify-center p-0.5 border-2 border-[#003527]">
                              <img src={w.avatar} alt={w.name} className="w-full h-full rounded-full object-cover" />
                            </div>
                            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-white text-[#003527] text-[10px] font-bold shadow-md whitespace-nowrap border border-[#ebe8e3]">
                              {w.name.split(' ')[0]} · {w.location.split(',')[0]}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Cluster Badge */}
                    <div className="absolute top-[38%] left-[78%] z-10">
                      <div className="px-3 py-1 rounded-full bg-[#003527] text-white text-[11px] font-bold flex items-center gap-1.5 shadow-md border border-white/20">
                        <span className="material-symbols-outlined text-[13px] text-[#fea619]">nest_eco_leaf</span>Cluster 4: High Density
                      </div>
                    </div>

                    {/* Dispatch Banner */}
                    <div className="absolute bottom-3 left-3 right-3 p-3.5 rounded-2xl bg-white/95 backdrop-blur-md shadow-lg flex items-center justify-between gap-3 z-20 border border-[#ebe8e3]">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#fea619]/20 text-[#855300] flex items-center justify-center shrink-0 border border-[#fea619]/30">
                          <span className="material-symbols-outlined text-[20px]">electric_scooter</span>
                        </div>
                        <div className="flex flex-col leading-tight">
                          <span className="text-xs sm:text-sm font-bold text-[#003527]">{targetStatus}</span>
                          <span className="text-[11px] text-[#707974]">ETA: 12 mins · Flat 402, Green Glen Palms</span>
                        </div>
                      </div>
                      <button type="button" onClick={() => showToast('Route ping sent to nearest technician', 'success')} className="px-4 py-2 rounded-xl bg-[#003527] text-white text-xs font-bold hover:bg-[#064e3b] transition-all whitespace-nowrap cursor-pointer shadow-xs">
                        Direct Route Ping
                      </button>
                    </div>
                  </div>
                </div>

                {/* Worker Fleet Cards */}
                <div className="xl:col-span-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-[#003527] text-base">Active Technician Units</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#003527]/10 text-[#003527] text-[11px] font-bold">{workers.length} Online</span>
                    </div>
                    <button type="button" onClick={() => showToast('Technicians sorted by GPS proximity to central hub')} className="flex items-center gap-1 text-[#707974] hover:text-[#003527] text-[12px] font-semibold transition-colors cursor-pointer">
                      <span className="material-symbols-outlined text-[16px]">tune</span>By Proximity
                    </button>
                  </div>
                  <div className="flex flex-col gap-3 max-h-[460px] overflow-y-auto pr-1">
                    {workers.map(w => (
                      <WorkerCard key={w.id} worker={w} onFocus={handleFocusWorker} focused={focusedWorker === w.id} recentering={isRecentering} onToast={showToast} />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 3: Operations Bar (Bookings Queue - Opens Inline Like KYC)
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'bookings') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs" id="sec-bookings">
              <SectionHeader
                icon="approval_delegation"
                title="Operations Bar · Bookings Dispatch Queue"
                subtitle="Immediate customer appointments requiring field technician assignment and slot confirmation"
                badge={`${bookings.length} Pending Assignment`}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4">
                {bookings.map(b => {
                  const allocation = allocateTechnicianForSlot(workers, b);
                  const recommended = allocation.recommendedWorker;
                  const chosenId = selectedTechByBooking[b.id] || recommended?.id || workers[0]?.id;
                  const chosenTech = workers.find(w => String(w.id) === String(chosenId)) || recommended || workers[0];
                  return (
                  <div key={b.id} className="min-w-0 overflow-hidden rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] hover:bg-white p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-[#003527]/30 transition-all">
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[#1c1c19] text-sm break-words">{b.client}</div>
                          <div className="text-[11px] text-[#707974] flex items-start gap-1 mt-0.5 min-w-0">
                            <span className="material-symbols-outlined text-[13px] text-[#003527] shrink-0 mt-0.5">home_pin</span>
                            <span className="break-words min-w-0">{b.address}</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-[#003527] bg-[#fbf7ee] border border-[#ebe8e3] px-2 py-0.5 rounded-lg shrink-0 max-w-full truncate">{b.id}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap mb-2 min-w-0">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#003527]/10 text-[#003527] max-w-full break-words">
                          <span className="material-symbols-outlined text-[13px] shrink-0">pest_control</span>
                          <span className="break-words">{b.service}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#707974] break-words">
                          <span className="material-symbols-outlined text-[13px] shrink-0">schedule</span>{b.time}
                        </span>
                      </div>
                      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold mb-2 break-words ${b.priority === 'urgent' ? 'bg-[#fea619]/20 text-[#855300] border border-[#fea619]/30' : b.priority === 'critical' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-[#f0ede9] text-[#707974] border border-[#ebe8e3]'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${b.priority === 'urgent' ? 'bg-[#fea619] animate-pulse' : b.priority === 'critical' ? 'bg-red-500 animate-pulse' : 'bg-[#707974]'}`} />
                        <span className="min-w-0 break-words">{b.status}</span>
                      </div>

                      {/* Smart Slot Allocation Recommendation */}
                      <div className="rounded-xl bg-[#003527]/5 border border-[#003527]/15 p-2.5 text-[11px] space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="font-bold text-[#003527] uppercase tracking-wide text-[10px]">
                            {allocation.strategyLabel}
                          </span>
                          {recommended?.distanceKm != null && (
                            <span className="text-[10px] font-bold text-[#707974] shrink-0">
                              {recommended.distanceKm} km · {recommended.totalJobs ?? 0} total jobs
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#5c6560] leading-snug break-words m-0">
                          {allocation.reason}
                        </p>
                        <select
                          aria-label={`Select technician for ${b.client}`}
                          value={String(chosenId || '')}
                          onChange={(e) => setSelectedTechByBooking(prev => ({ ...prev, [b.id]: e.target.value }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#ebe8e3] text-[11px] font-bold text-[#003527] outline-none"
                        >
                          {allocation.rankedWorkers.map((w, idx) => (
                            <option key={w.id} value={String(w.id)}>
                              {idx === 0 ? '★ Auto: ' : ''}{w.name} ({w.activeTasks === 0 ? 'Free' : `${w.activeTasks} active`}, {w.distanceKm} km, {w.totalJobs ?? 0} jobs)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#ebe8e3] min-w-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const workerName = chosenTech?.name || 'Recommended Technician';
                            if (httpClient.getAuthToken()) {
                              await httpClient.post(`/agency/bookings/${b.id}/approve`, {
                                workerId: selectedTechByBooking[b.id] ? String(selectedTechByBooking[b.id]) : 'AUTO',
                              });
                            }
                            setBookings(prev => prev.filter(x => x.id !== b.id));
                            setWorkers(prev => prev.map(w => String(w.id) === String(chosenId) ? { ...w, tasks: (w.tasks || 0) + 1, totalJobs: (w.totalJobs || 0) + 1 } : w));
                            showToast(`✓ Assigned ${workerName} (${allocation.strategyLabel}) to ${b.client} (${b.id})`, 'success');
                          } catch (err) {
                            showToast(err.message || 'Failed to assign technician', 'error');
                          }
                        }}
                        className="flex-1 min-w-[110px] py-2 px-2.5 rounded-xl bg-[#003527] text-white text-[12px] font-bold hover:bg-[#064e3b] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <span className="material-symbols-outlined text-[15px] shrink-0">person_add</span>
                        <span className="truncate">Assign Tech</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const workerName = chosenTech?.name || 'Recommended Technician';
                            if (httpClient.getAuthToken()) {
                              await httpClient.post(`/agency/bookings/${b.id}/approve`, {
                                workerId: selectedTechByBooking[b.id] ? String(selectedTechByBooking[b.id]) : 'AUTO',
                              });
                            }
                            setBookings(prev => prev.filter(x => x.id !== b.id));
                            setWorkers(prev => prev.map(w => String(w.id) === String(chosenId) ? { ...w, tasks: (w.tasks || 0) + 1, totalJobs: (w.totalJobs || 0) + 1 } : w));
                            showToast(`✓ Confirmed booking ${b.id} with ${workerName} for ${b.time}`, 'success');
                          } catch (err) {
                            showToast(err.message || 'Failed to confirm booking', 'error');
                          }
                        }}
                        className="flex-1 min-w-[100px] py-2 px-2.5 rounded-xl bg-white border border-[#ebe8e3] text-[#003527] text-[12px] font-bold hover:bg-[#f6f3ee] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <span className="material-symbols-outlined text-[15px] shrink-0">check</span>
                        <span className="truncate">Confirm</span>
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION: Services, Dynamic Pricing, Warranties & Active Offers
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'services') && (
            <section className="mb-8" id="sec-services">
              <ServicesManagement
                services={agencyServices}
                onUpdateService={handleUpdateService}
                onResetDefaults={handleResetServices}
                showToast={showToast}
              />
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 4: Workers & KYC (First Worker Stats, Then KYC Approvals at Bottom)
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'kyc') && (
            <div className="flex flex-col gap-6 mb-8" id="sec-kyc">
              {/* TOP: Worker Fleet Roster & Individual Horizontal Performance Stats */}
              <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col shadow-xs">
                <SectionHeader
                  icon="badge"
                  title="Worker Fleet Statistics & Individual Real-time Performance"
                  subtitle="Detailed horizontal breakdown of every field technician: week earnings, month earnings, rating average, and overall lifetime statistics."
                  badge={`${workers.length} Active Field Technicians`}
                />

                {/* Professional Worker Fleet Roster Table: Fits page, single header row, no horizontal slide */}
                <div className="w-full rounded-2xl border border-[#ebe8e3] bg-white overflow-hidden mt-3 shadow-2xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#f6f3ee] border-b border-[#ebe8e3] text-[10px] font-bold uppercase tracking-wider text-[#707974]">
                        <th className="py-2.5 px-4 font-bold">Technician</th>
                        <th className="py-2.5 px-3 font-bold">Status & Zone</th>
                        <th className="py-2.5 px-3 font-bold text-right">This Week</th>
                        <th className="py-2.5 px-3 font-bold text-right">This Month</th>
                        <th className="py-2.5 px-3 font-bold text-center">Rating</th>
                        <th className="py-2.5 px-3 font-bold text-right">Overall Lifetime</th>
                        <th className="py-2.5 px-4 font-bold text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ebe8e3] text-xs">
                      {workers.map(w => (
                        <tr key={w.id} className="hover:bg-[#fcf9f4] transition-colors">
                          {/* 1. Technician Info & Small Avatar */}
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="relative shrink-0">
                                <img
                                  src={w.avatar}
                                  alt={w.name}
                                  className="w-6 h-6 rounded-full object-cover aspect-square border border-[#ebe8e3] shrink-0"
                                />
                                <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500 ring-1 ring-white" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-[#1c1c19] text-xs leading-tight whitespace-nowrap">{w.name}</div>
                                <div className="text-[10px] text-[#707974] whitespace-nowrap">{w.role}</div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Status & Zone */}
                          <td className="py-2.5 px-3">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span>{w.status.split('·')[0].trim()}</span>
                              <span className="text-emerald-400">•</span>
                              <span className="text-[#707974] font-normal">{w.location}</span>
                            </div>
                          </td>

                          {/* 3. This Week */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <span className="font-bold text-[#003527]">{w.weeklyEarned}</span>
                            <span className="text-[10px] text-[#707974] ml-1">({w.weeklyJobs})</span>
                          </td>

                          {/* 4. This Month */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <span className="font-bold text-[#003527]">{w.monthlyEarned}</span>
                            <span className="text-[10px] text-[#707974] ml-1">({w.monthlyJobs})</span>
                          </td>

                          {/* 5. Rating */}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-0.5 font-bold text-[#855300]">
                              {w.rating} <span className="text-[#fea619] text-[10px]">★</span>
                            </span>
                            <span className="text-[10px] text-[#707974] ml-1">({w.reviews})</span>
                          </td>

                          {/* 6. Overall Lifetime */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <span className="font-bold text-[#003527]">{w.overallEarned}</span>
                            <span className="text-[10px] text-[#707974] ml-1">({w.totalJobs} jobs)</span>
                          </td>

                          {/* 7. Action (Phone Call) */}
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            <a
                              href={`tel:${w.phone}`}
                              onClick={() => showToast(`Dialing ${w.name} (${w.phone})...`, 'info')}
                              className="inline-flex p-1 rounded-md bg-[#f6f3ee] hover:bg-[#003527] hover:text-white border border-[#ebe8e3] text-[#003527] transition-all cursor-pointer shadow-2xs"
                              title={`Call ${w.name}`}
                            >
                              <span className="material-symbols-outlined text-[14px]">call</span>
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* BOTTOM: Worker Module KYC Approvals */}
              <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col shadow-xs">
                <SectionHeader
                  icon="how_to_reg"
                  title="Worker Module KYC Approvals & Registration Queue"
                  subtitle="Direct applications submitted by field technicians via the Worker Mobile Module. Inspect CIB&RC permits and approve to grant live dispatch rights."
                  badge={`${workerApplications.length} Awaiting Verification`}
                />

                {workerApplications.length === 0 ? (
                  <div className="p-10 rounded-2xl bg-[#fcf9f4] border border-dashed border-[#ebe8e3] text-center flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[#003527] text-[44px]">task_alt</span>
                    <h3 className="font-bold text-[#003527] text-base">All Worker Applications Vetted!</h3>
                    <p className="text-xs text-[#707974] max-w-md">
                      Zero pending KYC reviews from the worker module. All registered technicians are actively certified and deployed into the field roster.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {workerApplications.map(app => (
                      <div key={app.id} className="rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] hover:bg-white p-5 flex flex-col justify-between gap-4 transition-all shadow-xs hover:shadow-md hover:border-[#003527]/30">
                        <div className="flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                <img src={app.avatar} alt={app.name} className="w-12 h-12 rounded-2xl object-cover border border-[#ebe8e3]" />
                                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#fea619] ring-2 ring-white animate-pulse" />
                              </div>
                              <div>
                                <h3 className="font-black text-[#1c1c19] text-sm">{app.name}</h3>
                                <div className="text-[11px] text-[#707974] flex items-center gap-1 mt-0.5">
                                  <span className="material-symbols-outlined text-[12px] text-[#003527]">location_on</span>
                                  {app.city}
                                </div>
                                <div className="text-[10px] text-[#707974] font-mono mt-0.5">{app.id} • {app.applied}</div>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#fea619]/20 text-[#855300] text-[10px] font-bold shrink-0 border border-[#fea619]/30">
                              Worker KYC
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#003527]/10 text-[#003527] text-[11px] font-bold">
                              <span className="material-symbols-outlined text-[12px]">pest_control</span>
                              {app.specialization}
                            </span>
                            <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#ebe8e3] text-[#707974] text-[11px] font-semibold">
                              <span className="material-symbols-outlined text-[12px]">work_history</span>
                              {app.experience}
                            </span>
                            <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#ebe8e3] text-[#707974] text-[11px] font-semibold">
                              <span className="material-symbols-outlined text-[12px]">two_wheeler</span>
                              {app.vehicle.split('(')[0]}
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-white border border-[#ebe8e3] text-[11px] space-y-1.5 shadow-2xs">
                            <div className="flex justify-between items-center">
                              <span className="text-[#707974]">Pest Permit License:</span>
                              <span className="font-mono font-bold text-[#003527]">{app.pestLicense}</span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-[#707974]">License Status:</span>
                              <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                                <span className="material-symbols-outlined text-[13px]">verified</span>
                                {app.licenseStatus}
                              </span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-[#707974]">Direct Phone:</span>
                              <span className="font-mono font-semibold text-[#1c1c19]">{app.phone}</span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-[#707974]">Aadhaar (Audited):</span>
                              <span className="font-mono text-[#707974]">{app.aadhaar}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 pt-2 border-t border-[#ebe8e3]">
                          <button
                            type="button"
                            onClick={() => setSelectedKycDossier(app)}
                            className="w-full py-1.5 rounded-xl bg-white hover:bg-[#f6f3ee] text-[#003527] font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer border border-[#ebe8e3] shadow-xs"
                          >
                            <span className="material-symbols-outlined text-[15px]">policy</span>
                            Inspect Full Dossier
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRejectWorkerKYC(app.id, app.name)}
                              className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer border border-red-200"
                            >
                              <span className="material-symbols-outlined text-[14px]">close</span>
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveWorkerKYC(app)}
                              className="flex-1 py-2 rounded-xl bg-[#003527] hover:bg-[#064e3b] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px]">check_circle</span>
                              Approve &amp; Deploy
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 5: Client Directory (Specifically displays Name, Mobile No,
              Service Conducted, Name of Worker, Warranty, Address as requested!)
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'clients') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs" id="sec-clients">
              <SectionHeader
                icon="policy"
                title="Client Directory & Active Warranty Ledgers"
                subtitle="Complete verified client registry with assigned technician records, warranty validities, and treatment locations"
                badge="128 Verified Contracts"
              />

              <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <input type="text" placeholder="Search client, mobile no, service, address..." className="w-full pl-9 pr-4 py-2 rounded-xl bg-white border border-[#ebe8e3] text-[#1c1c19] text-xs focus:outline-none focus:ring-2 focus:ring-[#003527]/20 transition-all shadow-xs" />
                    <span className="material-symbols-outlined absolute left-3 top-2.5 text-[17px] text-[#707974]">search</span>
                  </div>
                  <button type="button" onClick={() => showToast('Filtered: Clients with warranty expiring within 30 days', 'warning')} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#ebe8e3] text-[#1c1c19] text-xs font-semibold hover:bg-[#f6f3ee] transition-colors cursor-pointer shadow-xs">
                    <span className="material-symbols-outlined text-[17px] text-[#fea619]">filter_list</span>Expiring Soon
                  </button>
                </div>

                {/* Table with EXACTLY the requested fields:
                    Name, Mobile No, Service Conducted, Name of Worker, Warranty, Address of Client */}
                <div className="overflow-x-auto rounded-2xl border border-[#ebe8e3] shadow-xs">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-[#fcf9f4] border-b border-[#ebe8e3] text-[11px] uppercase tracking-wider text-[#707974] font-bold">
                        <th className="py-3 px-5">Name</th>
                        <th className="py-3 px-4">Mobile No</th>
                        <th className="py-3 px-4">Service Conducted</th>
                        <th className="py-3 px-4">Name of Worker</th>
                        <th className="py-3 px-4">Warranty</th>
                        <th className="py-3 px-5">Address of Client</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ebe8e3] bg-white">
                      {clients.map((c, idx) => (
                        <tr key={idx} className="hover:bg-[#fcf9f4]/60 transition-colors text-xs">
                          {/* 1. Name */}
                          <td className="py-4 px-5">
                            <span className="font-bold text-[#1c1c19] text-sm">{c.name}</span>
                          </td>
                          {/* 2. Mobile No */}
                          <td className="py-4 px-4 font-mono font-semibold text-[#003527]">
                            <a href={`tel:${c.phone}`} className="hover:underline flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">call</span>
                              {c.phone}
                            </a>
                          </td>
                          {/* 3. Service Conducted */}
                          <td className="py-4 px-4 font-semibold text-[#1c1c19]">
                            {c.treatment}
                          </td>
                          {/* 4. Name of Worker */}
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <div className={`w-7 h-7 rounded-full ${c.techBg} flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs`}>
                                {c.techInitials}
                              </div>
                              <span className="font-bold text-[#1c1c19]">{c.tech}</span>
                            </div>
                          </td>
                          {/* 5. Warranty */}
                          <td className="py-4 px-4">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${c.statusBg}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${c.statusDot}`} />
                              {c.warranty}
                            </span>
                          </td>
                          {/* 6. Address of Client */}
                          <td className="py-4 px-5 text-[#707974] max-w-xs">
                            <div className="flex items-start gap-1">
                              <span className="material-symbols-outlined text-[14px] text-[#003527] shrink-0 mt-0.5">home_pin</span>
                              <span>{c.address}</span>
                            </div>
                          </td>
                          {/* Action */}
                          <td className="py-4 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedClient(c)}
                              className="px-3.5 py-1.5 rounded-xl bg-[#fbf7ee] hover:bg-[#003527] hover:text-white text-[#003527] text-xs font-bold border border-[#ebe8e3] transition-all cursor-pointer shadow-xs"
                            >
                              History
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 6: Analytics & Reports (Opens Inline Like KYC)
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'analytics') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs" id="sec-analytics">
              <SectionHeader
                icon="bar_chart"
                title="Analytics & Executive Performance Reports"
                subtitle="Monthly dispatch velocity, customer rating indices, and revenue metrics"
                badge="October 2024"
                action={
                  <button
                    type="button"
                    onClick={() => showToast('Full monthly analytics report exported as PDF', 'success')}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#003527] text-white font-bold text-xs hover:bg-[#064e3b] transition-all cursor-pointer shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">download</span>
                    Export PDF
                  </button>
                }
              />

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
                {[
                  { label: 'Jobs This Month', value: '184', change: '+12%', up: true, icon: 'task_alt' },
                  { label: 'Revenue Generated', value: '₹2.4L', change: '+8%', up: true, icon: 'payments' },
                  { label: 'Avg Response Time', value: '14 min', change: '-3 min', up: true, icon: 'timer' },
                  { label: 'Client Satisfaction', value: '4.9 ★', change: '+0.1', up: true, icon: 'star' },
                  { label: 'Warranty Renewals', value: '34', change: '+5', up: true, icon: 'autorenew' },
                  { label: 'Cancellation Rate', value: '1.2%', change: '-0.4%', up: true, icon: 'cancel' },
                ].map(s => (
                  <div key={s.label} className="p-3.5 rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] shadow-xs">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="material-symbols-outlined text-[#003527] text-[16px]">{s.icon}</span>
                      <span className="text-[10px] uppercase tracking-wider text-[#707974] font-bold">{s.label}</span>
                    </div>
                    <div className="text-xl font-black text-[#003527]">{s.value}</div>
                    <div className={`flex items-center gap-0.5 text-[10px] font-bold mt-0.5 ${s.up ? 'text-emerald-700' : 'text-[#855300]'}`}>
                      <span className="material-symbols-outlined text-[12px]">{s.up ? 'trending_up' : 'trending_down'}</span>
                      {s.change} vs last month
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Top Performers */}
                <div className="rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] p-5 shadow-xs">
                  <h3 className="font-bold text-[#003527] text-sm mb-3">🏆 Top Performers — October</h3>
                  <div className="flex flex-col gap-2">
                    {[
                      { name: 'Rajesh Kumar', jobs: 52, rating: '4.9', revenue: '₹68K' },
                      { name: 'Anita Desai', jobs: 41, rating: '5.0', revenue: '₹54K' },
                      { name: 'Vikram Solanki', jobs: 38, rating: '4.8', revenue: '₹49K' },
                    ].map((w, i) => (
                      <div key={w.name} className="flex items-center justify-between py-2 border-b border-[#ebe8e3] last:border-0 text-xs">
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${i === 0 ? 'bg-[#fea619] text-[#1c1c19]' : 'bg-[#f0ede9] text-[#707974]'}`}>#{i + 1}</span>
                          <span className="font-bold text-[#1c1c19]">{w.name}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[#707974]">
                          <span>{w.jobs} jobs</span>
                          <span className="text-[#855300] font-bold">{w.rating} ★</span>
                          <span className="text-[#003527] font-bold">{w.revenue}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Jobs Completed Chart */}
                <div className="rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] p-5 shadow-xs flex flex-col justify-between">
                  <h3 className="font-bold text-[#003527] text-sm mb-3">Jobs Completed — Last 7 Days</h3>
                  <div className="flex items-end gap-2 h-28 pt-2">
                    {[28, 35, 42, 38, 51, 46, 36].map((val, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <div className="w-full rounded-t-lg bg-[#003527] transition-all duration-500 hover:bg-[#064e3b]" style={{ height: `${(val / 55) * 88}px` }} />
                        <span className="text-[10px] text-[#707974] font-medium">{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              SECTION 7: Settings (Opens Inline Like KYC)
          ═══════════════════════════════════════════════════════════════════════ */}
          {(activeSectionFilter === 'all' || activeSectionFilter === 'settings') && (
            <section className="rounded-3xl border border-[#ebe8e3] bg-white p-6 flex flex-col mb-8 shadow-xs" id="sec-settings">
              <SectionHeader
                icon="tune"
                title="Agency Configuration & Operating Preferences"
                subtitle="Dispatch automation rules, push notifications, and bio-certification alerts"
                badge="Active Hub"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Agency info */}
                <div className="p-5 rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-[#003527] text-sm mb-3 flex items-center gap-2">
                      <span className="material-symbols-outlined text-[#003527] text-[18px]">business</span>Agency Hub Info
                    </h3>
                    <div className="flex flex-col gap-2.5 text-xs">
                      <div className="flex items-center justify-between py-1 border-b border-[#ebe8e3]">
                        <span className="text-[#707974]">Agency Name</span>
                        <span className="font-bold text-[#1c1c19]">EcoPest Solutions</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-[#ebe8e3]">
                        <span className="text-[#707974]">Agency ID</span>
                        <span className="font-bold text-[#003527]">#PF-8821</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-[#ebe8e3]">
                        <span className="text-[#707974]">Operating License Tier</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#fea619]/20 text-[#855300] font-bold">Commercial Pro</span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-[#707974]">Registered Base City</span>
                        <span className="font-bold text-[#1c1c19]">Bangalore Urban, Karnataka</span>
                      </div>
                    </div>
                  </div>
                  <button type="button" onClick={() => showToast('Agency profile update request submitted to Root Admin', 'success')} className="mt-4 w-full py-2.5 rounded-xl bg-[#003527] text-white text-xs font-bold hover:bg-[#064e3b] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs">
                    <span className="material-symbols-outlined text-[16px]">save</span>Save Agency Profile
                  </button>
                </div>

                {/* Toggles */}
                <div className="p-5 rounded-2xl border border-[#ebe8e3] bg-[#fcf9f4] shadow-xs">
                  <h3 className="font-bold text-[#003527] text-sm mb-2 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#003527] text-[18px]">notifications_active</span>System Preferences
                  </h3>
                  {[
                    { k: 'notifications', label: 'Push Notifications', sub: 'New bookings, critical infestation alerts' },
                    { k: 'gpsSync', label: 'GPS Auto-Sync (15s)', sub: 'Live worker position continuous refresh' },
                    { k: 'bioCertAlerts', label: 'Bio-Cert Expiry Alerts', sub: 'Notify 7 days before warranty expires' },
                    { k: 'autoDispatch', label: 'Auto-Dispatch Mode', sub: 'Auto-assign nearest available technician' },
                    { k: 'darkMode', label: 'Dark Mode Theme', sub: 'Switch interface contrast' },
                  ].map(t => (
                    <div key={t.k} className="flex items-center justify-between py-2.5 border-b border-[#ebe8e3] last:border-0 gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-[#1c1c19] text-xs">{t.label}</div>
                        <div className="text-[10px] text-[#707974]">{t.sub}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsState(s => ({ ...s, [t.k]: !s[t.k] }));
                          showToast(`${t.label} ${!settingsState[t.k] ? 'enabled' : 'disabled'}`);
                        }}
                        className={`relative w-10 h-5 rounded-full transition-colors duration-200 cursor-pointer shrink-0 ${settingsState[t.k] ? 'bg-[#003527]' : 'bg-[#e5e2dd]'}`}
                      >
                        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${settingsState[t.k] ? 'translate-x-5' : 'translate-x-0.5'}`} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* ── Worker KYC Dossier Modal ── */}
      <WorkerKycDossierModal
        selectedKycDossier={selectedKycDossier}
        onClose={() => setSelectedKycDossier(null)}
        onApprove={handleApproveWorkerKYC}
        onReject={handleRejectWorkerKYC}
      />

      {/* ── Client History Modal ── */}
      <ClientHistoryModal
        selectedClient={selectedClient}
        onClose={() => setSelectedClient(null)}
        showToast={showToast}
      />
    </div>
  );
}
