import React, { useState } from 'react';
import { Activity, ArrowRight, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { nexusApi } from '../api/client';
import type { AuthSession } from '../types/nexus';

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [unlockInputs, setUnlockInputs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = await nexusApi.login(email, password);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setUnlockInputs(true);
    setEmail('engineer@northstar-grid.org');
    setPassword('WinterGuard@2026');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#252a30] text-[#eceff4] flex flex-col">
      {/* Control Room Header */}
      <header className="bg-[#1b1f24] border-b border-[#3a414a] px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#b45309] border border-[#f59e0b]/40 flex items-center justify-center">
            <Activity size={17} className="text-[#eceff4]" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-[#eceff4]">
              NEXUS <span className="text-[#fbbf24]">WinterGuard</span>
            </div>
            <div className="text-[11px] text-[#9aa5b1]">
              Municipal Grid &amp; Infrastructure Resilience Dispatch
            </div>
          </div>
        </div>
        <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
          Release v3.0
        </span>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#30363e] border border-[#434b56] rounded-lg shadow-xl overflow-hidden">
          <div className="h-1 w-full bg-[#d97706]" />
          <div className="p-6">
            <div className="mb-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24] mb-1">
                Authorized Dispatcher Access
              </div>
              <h1 className="text-lg font-bold text-[#eceff4] m-0">
                Operator &amp; Engineer Sign In
              </h1>
              <p className="text-xs text-[#cbd2d9] mt-1 mb-0 leading-relaxed">
                Sign in with your email and password to import an electrical or municipal dataset
                and run winter infrastructure contingency analysis.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 px-3 py-2 rounded-md bg-[#4c1d24] border border-[#b91c1c] text-[#fecaca] text-xs"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              autoComplete="off"
              className="flex flex-col gap-3.5"
            >
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#cbd2d9] flex items-center gap-1.5">
                  <Mail size={13} className="text-[#f59e0b]" />
                  Email Address
                </span>
                <input
                  type="email"
                  name="nexus_operator_email"
                  required
                  autoComplete="new-password"
                  readOnly={!unlockInputs}
                  onFocus={() => setUnlockInputs(true)}
                  data-lpignore="true"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@utility-grid.org"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#cbd2d9] flex items-center gap-1.5">
                  <Lock size={13} className="text-[#f59e0b]" />
                  Password
                </span>
                <input
                  type="password"
                  name="nexus_operator_pass"
                  required
                  minLength={4}
                  autoComplete="new-password"
                  readOnly={!unlockInputs}
                  onFocus={() => setUnlockInputs(true)}
                  data-lpignore="true"
                  className="input-field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password (min 4 chars)"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="btn btn-primary w-full py-2 mt-1"
              >
                {busy ? 'Authenticating...' : 'Sign In to Console'}
                <ArrowRight size={14} />
              </button>
            </form>

            <div className="mt-4 pt-4 border-t border-[#434b56] flex flex-col gap-2.5">
              <button
                type="button"
                onClick={fillDemo}
                className="btn btn-sm w-full justify-center"
              >
                <KeyRound size={13} className="text-[#fbbf24]" />
                Populate Demo Engineer Credentials
              </button>
              <div className="flex items-start gap-2 text-[11px] text-[#cbd2d9] bg-[#262b32] border border-[#434b56] rounded-md p-2.5">
                <ShieldCheck size={14} className="text-[#6ee7b7] shrink-0 mt-0.5" />
                <span>
                  Decision-support simulation environment. No live SCADA, substation breaker, or
                  utility control interface is connected.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
