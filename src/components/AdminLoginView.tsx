import { Lock, AlertCircle, ArrowLeft, LogIn, LogOut } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import type { AuthUserProfile } from '../types';

interface AdminLoginViewProps {
  currentUser: AuthUserProfile | null;
  authError: string;
  signingIn: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBack: () => void;
}

export function AdminLoginView({
  currentUser,
  authError,
  signingIn,
  onSignInWithGoogle,
  onSignOut,
  onBack,
}: AdminLoginViewProps) {
  const isNonAdminSignedIn = currentUser !== null && !currentUser.isAdmin;

  return (
    <div className="max-w-md mx-auto px-4 py-14 sm:py-20 animate-panel-fade">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to website
      </button>

      <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
        <div className="w-10 h-10 rounded-md bg-[#0A192F]/5 border border-[#D4AF37]/40 flex items-center justify-center text-[#AA851E] mb-5">
          <Lock className="w-5 h-5" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Administrator Sign In
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Sign in with an authorized Google administrator account to manage bookings, edit hall pricing, and upload hall photographs to the cloud database.
        </p>

        {isNonAdminSignedIn ? (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Access Restricted
              </div>
              <p>
                Signed in as <span className="font-mono">{currentUser.email}</span>, which does not have administrator privileges.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out & Switch Account
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {authError && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onSignInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {signingIn ? 'Signing In...' : 'Sign In with Google'}
            </button>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
          <p className="font-medium text-slate-800">Multi-Admin Access:</p>
          <p>
            Primary owner:{' '}
            <span className="font-mono text-slate-900 select-all">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
          </p>
          <p className="text-slate-500">
            Any additional Gmail address added under <strong>Account → Authorized Administrators</strong> in the Admin Panel can also sign in here with Google.
          </p>
        </div>
      </div>
    </div>
  );
}
