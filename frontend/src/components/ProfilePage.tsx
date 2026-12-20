import React from 'react';
import { Activity, ArrowLeft, ArrowRight, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react';
import type { AuthSession } from '../types/nexus';

interface ProfilePageProps {
  session: AuthSession;
  onGoHome: () => void;
  onGoWorkspace: () => void;
  onSignOut: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  session,
  onGoHome,
  onGoWorkspace,
  onSignOut,
}) => (
  <div className="min-h-screen bg-[#252a30] text-[#eceff4] flex flex-col">
    <header className="bg-[#1b1f24] border-b border-[#3a414a] px-6 py-3 flex items-center justify-between shadow-sm">
      <button
        type="button"
        onClick={onGoHome}
        aria-label="NEXUS home"
        className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fbbf24]"
      >
        <div className="w-8 h-8 rounded-md bg-[#b45309] border border-[#f59e0b]/40 flex items-center justify-center">
          <Activity size={17} className="text-[#eceff4]" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-wide">
            NEXUS <span className="text-[#fbbf24]">WinterGuard</span>
          </div>
          <div className="text-[11px] text-[#9aa5b1]">
            Municipal Grid &amp; Infrastructure Resilience Dispatch
          </div>
        </div>
      </button>
      <button type="button" className="btn btn-danger btn-sm" onClick={onSignOut}>
        <LogOut size={13} />
        Sign Out
      </button>
    </header>

    <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-10">
      <div className="mb-5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24]">
          Account
        </div>
        <h1 className="text-2xl font-bold mt-1 mb-0">Your Profile</h1>
        <p className="text-sm text-[#9aa5b1] mt-2">
          Review the profile details for this demo session.
        </p>
      </div>

      <section className="bg-[#30363e] border border-[#434b56] rounded-xl shadow-xl overflow-hidden">
        <div className="h-1 w-full bg-[#d97706]" />
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-4 mb-7">
            <div className="w-14 h-14 rounded-full bg-[#92400e] border border-[#f59e0b]/50 flex items-center justify-center text-[#fef3c7]">
              <UserRound size={25} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold truncate">{session.display_name}</h2>
              <p className="text-sm text-[#9aa5b1] truncate">{session.email}</p>
            </div>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#434b56] bg-[#262b32] p-4">
              <dt className="text-xs text-[#9aa5b1] flex items-center gap-2">
                <UserRound size={14} className="text-[#fbbf24]" />
                Display name
              </dt>
              <dd className="text-sm font-semibold mt-2">{session.display_name}</dd>
            </div>
            <div className="rounded-lg border border-[#434b56] bg-[#262b32] p-4">
              <dt className="text-xs text-[#9aa5b1] flex items-center gap-2">
                <Mail size={14} className="text-[#fbbf24]" />
                Email address
              </dt>
              <dd className="text-sm font-semibold mt-2 break-all">{session.email}</dd>
            </div>
            <div className="rounded-lg border border-[#434b56] bg-[#262b32] p-4 sm:col-span-2">
              <dt className="text-xs text-[#9aa5b1] flex items-center gap-2">
                <ShieldCheck size={14} className="text-[#6ee7b7]" />
                Workspace role
              </dt>
              <dd className="text-sm font-semibold mt-2">{session.role}</dd>
            </div>
          </dl>

          <div className="mt-5 rounded-lg border border-[#586370] bg-[#262b32] p-4 text-xs leading-relaxed text-[#cbd2d9]">
            This is a browser-session demo profile, not a permanent account. Your password is not
            saved.
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={onGoWorkspace}>
              Continue to Workspace
              <ArrowRight size={14} />
            </button>
            <button type="button" className="btn" onClick={onGoHome}>
              <ArrowLeft size={14} />
              Back to Home
            </button>
          </div>
        </div>
      </section>
    </main>
  </div>
);
