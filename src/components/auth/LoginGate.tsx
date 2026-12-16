import React, { useState } from 'react';
import { ShieldCheck, Lock, Globe } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { BRAND_ASSETS } from '../../types/erp.ts';

export const LoginGate: React.FC = () => {
  const { signIn, settings } = useApp();
  const [signingIn, setSigningIn] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#0F2744] text-white p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <img
                src={settings.logoUrl || BRAND_ASSETS.logo}
                alt="CODEHUSTLERS Logo"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover bg-white"
              />
              <span className="text-lg font-bold tracking-tight whitespace-nowrap">
                {settings.companyName || 'CODEHUSTLERS'}
              </span>
            </div>

            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight mb-3 text-balance">
              Internal Business & Project Management Platform
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-8">
              Unified workspace for client CRM, atomic project referencing, task workflows, quotations, invoicing, BDT payment ledgers, scheduled alarms, and team collaboration.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/15 pt-6 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-orange-400 shrink-0" />
              <span>Role-based access enforced by database security policies</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-orange-400 shrink-0" />
              <span>Unique yearly reference sequences (CH-PROJ, CH-INV, CH-QUO)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-orange-400 shrink-0" />
              <span>Real-time multi-device sync · Default timezone Asia/Dhaka</span>
            </div>
          </div>
        </div>

        <div className="p-8 lg:p-10 flex flex-col justify-center">
          <div className="mb-8">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
              Sign in to Workspace
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Authenticate with your authorized Google workspace account to access your role-scoped dashboard.
            </p>
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-white bg-[#0F2744] hover:bg-[#173963] dark:bg-orange-600 dark:hover:bg-orange-500 rounded-xl transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {signingIn ? 'Connecting...' : 'Continue with Google'}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300">Access Tiers</p>
            <p>Super Admin (CEO) · Admin (Project Manager) · Accountant · Employee</p>
          </div>
        </div>
      </div>
    </div>
  );
};
