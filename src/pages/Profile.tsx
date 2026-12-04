import { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { useAuthStore } from '../store/useAuthStore';
import { supabase } from '../lib/supabase';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { 
  User, 
  Mail, 
  LogOut, 
  Check, 
  Pencil, 
  Shield, 
  AlertTriangle, 
  BookOpen, 
  ChevronRight, 
  ChevronDown,
  Sparkles, 
  Settings as SettingsIcon,
  Sun,
  Moon,
  Monitor,
  Globe,
  Tag,
  DownloadCloud,
  RefreshCw,
  CheckCircle2,
  Calendar
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { format, differenceInDays, startOfDay } from 'date-fns';
import { cn } from '../utils/cn';

import { ConfirmModal } from '../components/modals/ConfirmModal';
import { BudgetDurationModal } from '../components/modals/BudgetDurationModal';
import { useStore } from '../store/useStore';
import { deleteAllUserData, deleteUserAccount, resetSyncFlag } from '../lib/supabaseSync';
import { useAppUpdate } from '../hooks/useAppUpdate';

export function Profile() {
  const { user, profile, updateProfile, signOut } = useAuthStore();
  const { config, updateConfig, resetData } = useStore();
  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState(false);
  const [isDeleteDataModalOpen, setIsDeleteDataModalOpen] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [isDurationModalOpen, setIsDurationModalOpen] = useState(false);
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    currentVersion,
    latestVersion,
    hasUpdate,
    isChecking: isCheckingUpdate,
    checkStatus: updateCheckStatus,
    statusMessage: updateStatusMessage,
    checkForUpdate,
    openModal: openUpdateModal,
  } = useAppUpdate(false);

  // Ref-based guard prevents double-submission even if isDeleting state hasn't
  // propagated yet (React batching gap on rapid double-click or double-tap).
  const isRunning = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Keep displayName in sync when profile loads asynchronously
  useEffect(() => {
    if (profile?.displayName && !isEditing) {
      setDisplayName(profile.displayName);
    }
  }, [profile?.displayName, isEditing]);

  // Authentication provider
  const provider = user?.app_metadata?.provider || 'email';
  const isGoogle = provider === 'google';

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);
    setSaveMessage(null);
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (error) throw error;
      
      updateProfile({ displayName });
      setIsEditing(false);
      setSaveMessage({ type: 'success', text: 'Profile updated successfully.' });
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setSaveMessage(null), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setSaveMessage({ type: 'error', text: 'Failed to update profile. Please try again.' });
    } finally {
      setIsSaving(false);
    }
  };

  const displayInitial = (profile?.displayName || user?.email || 'U').charAt(0).toUpperCase();

  const handleDeleteAllData = async () => {
    // Double-submission guard: synchronous check before any async work.
    if (isRunning.current) return;
    isRunning.current = true;
    setIsDeleting(true);
    setSaveMessage(null);

    try {
      // deleteAllUserData now derives user identity from the live session JWT
      // internally — the caller never supplies a user_id.
      await deleteAllUserData();

      // 1. Reset Zustand state (empties transactions, people, config)
      resetData();

      // 2. Explicitly clear persisted localStorage so stale data cannot
      //    rehydrate on the next page load.
      try { 
        localStorage.removeItem('pacewise-storage-v2'); 
        localStorage.removeItem('pacewise-insights-time-filter');
      } catch { /* ignore */ }

      // 3. Reset the sync flag so the next mount triggers a clean re-sync
      //    against the now-empty Supabase tables.
      resetSyncFlag();

      setIsDeleteDataModalOpen(false);
      setSaveMessage({ type: 'success', text: 'All your PaceWise data has been permanently deleted.' });
      setTimeout(() => setSaveMessage(null), 6000);
    } catch (error) {
      console.error('Failed to delete data:', error);
      setSaveMessage({ type: 'error', text: 'Failed to delete data. Please try again.' });
    } finally {
      isRunning.current = false;
      setIsDeleting(false);
    }
  };

  const handleDeleteAccount = async () => {
    // Double-submission guard: synchronous check before any async work.
    if (isRunning.current) return;
    isRunning.current = true;

    // Fetch a fresh session token to authenticate the Edge Function call.
    // This is the only place we read the session token — never from a caller arg.
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      setSaveMessage({
        type: 'error',
        text: 'Could not verify your session. Please sign out and sign back in before deleting your account.',
      });
      setIsDeleteAccountModalOpen(false);
      isRunning.current = false;
      return;
    }

    setIsDeleting(true);
    setSaveMessage(null);

    try {
      // Step 1: Delete all application data first.
      // Identity is derived from the session inside deleteAllUserData — no user_id passed.
      await deleteAllUserData();

      // Step 2: Invoke the Edge Function to delete the Supabase Auth user.
      // The function validates the JWT server-side and uses user.id from the token.
      await deleteUserAccount(session.access_token);

      // Step 3: Clear Zustand state and localStorage.
      resetData();
      try { localStorage.removeItem('pacewise-storage-v2'); } catch { /* ignore */ }

      // Step 4: Sign out (clears Supabase session, sets user to null → Auth page renders).
      await signOut();
    } catch (error) {
      console.error('Failed to delete account:', error);
      // Provide context-aware messaging: if data deletion succeeded but Auth deletion failed,
      // the user still has an account — they can retry.
      setSaveMessage({
        type: 'error',
        text: 'Failed to delete account. Your data may have been partially removed. Please try again or contact support.',
      });
      isRunning.current = false;
      setIsDeleting(false);
      setIsDeleteAccountModalOpen(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-3xl pb-20 sm:pb-0">
      {/* Header */}
      <header className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)] text-white flex items-center justify-center font-bold shadow-sm">
          <User size={20} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-dark)]">Profile & Settings</h1>
          <p className="text-[var(--color-gray-dark)] text-sm mt-0.5">Manage your account, preferences, and personal information.</p>
        </div>
      </header>

      {/* Save Message Toast */}
      {saveMessage && (
        <div
          className={`p-4 rounded-2xl animate-in fade-in flex items-center gap-3 text-sm font-bold ${
            saveMessage.type === 'success' ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
          }`}
          style={saveMessage.type === 'success' ? {
            background: 'var(--positive-bg)',
            border: '1px solid var(--positive-border)',
            color: 'var(--positive-text)',
          } : undefined}
        >
          {saveMessage.type === 'success' ? (
            <Check size={18} style={{color: 'var(--positive-accent)'}} />
          ) : (
            <AlertTriangle size={18} className="text-red-500" />
          )}
          <span>{saveMessage.text}</span>
        </div>
      )}

      {/* Account Card */}
      <Card className="border border-[var(--color-gray-light)] shadow-sm overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-2">
            <User size={18} className="text-[var(--color-primary)]" />
            <CardTitle className="text-lg">Account</CardTitle>
          </div>
        </CardHeader>
        
        <div className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
          
          {/* Profile Header section */}
          <div className="flex flex-row items-center gap-4 sm:gap-6">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-red-500 to-amber-500 rounded-full flex items-center justify-center font-bold text-white text-2xl sm:text-3xl shadow-md shrink-0 overflow-hidden border-2 sm:border-4 border-white dark:border-[var(--color-surface)]">
              {profile?.avatarUrl && failedAvatarUrl !== profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(profile.avatarUrl)}
                  className="w-full h-full object-cover"
                />
              ) : (
                displayInitial
              )}
            </div>
            
            <div className="flex-1 min-w-0 pt-1">
              {isEditing ? (
                <div className="flex flex-col sm:flex-row items-start gap-2">
                  <Input 
                    value={displayName} 
                    onChange={(e) => setDisplayName(e.target.value)} 
                    placeholder="Enter your name"
                    className="w-full max-w-[300px] font-bold text-base sm:text-lg"
                    autoFocus
                  />
                  <div className="flex gap-2 w-full sm:w-auto">
                    <Button 
                      variant="success" 
                      onClick={handleSave} 
                      disabled={isSaving || !displayName.trim()}
                      className="gap-1 shadow-sm px-4 h-11 flex-1 sm:flex-none justify-center"
                    >
                      <Check size={16} /> Save
                    </Button>
                    <Button 
                      variant="ghost" 
                      onClick={() => {
                        setDisplayName(profile?.displayName || '');
                        setIsEditing(false);
                      }}
                      disabled={isSaving}
                      className="h-11 flex-1 sm:flex-none justify-center"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-row items-center justify-between gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--color-dark)] tracking-tight truncate">
                      {profile?.displayName || 'Set your name'}
                    </h2>
                    <p className="text-[var(--color-gray-dark)] text-sm sm:text-base mt-0.5 truncate">{user?.email}</p>
                  </div>
                  <button 
                    onClick={() => setIsEditing(true)}
                    className="p-2 sm:p-2.5 shrink-0 text-[var(--color-gray-dark)] hover:text-[var(--color-primary)] hover:bg-[var(--color-surface-light)] rounded-full transition-colors cursor-pointer"
                    title="Edit Name"
                  >
                    <Pencil size={18} />
                  </button>
                </div>
              )}
            </div>
          </div>
          
          <hr className="border-[var(--color-gray-light)]" />
          
          {/* Information Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="bg-[var(--color-bg-light)] p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-[var(--color-gray-light)] flex flex-col justify-center">
              <p className="text-[11px] sm:text-xs font-bold text-[var(--color-gray-dark)] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Mail size={14} /> Email Address
              </p>
              <p className="font-semibold text-sm sm:text-base text-[var(--color-dark)] truncate">
                {user?.email}
              </p>
            </div>
            
            <div className="bg-[var(--color-bg-light)] p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-[var(--color-gray-light)] flex flex-col justify-center">
              <p className="text-[11px] sm:text-xs font-bold text-[var(--color-gray-dark)] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Shield size={14} /> Authentication
              </p>
              <div className="flex items-center gap-2 font-semibold text-sm sm:text-base text-[var(--color-dark)]">
                {isGoogle ? (
                  <>
                    <svg viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Google OAuth
                  </>
                ) : (
                  <>Email & Password</>
                )}
              </div>
            </div>
          </div>
          
        </div>
      </Card>
      
      {/* App Preferences & Settings */}
      <Card className="border border-[var(--color-gray-light)] shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              <SettingsIcon size={18} className="text-[var(--color-primary)]" />
              <CardTitle className="text-base sm:text-lg">Preferences & Settings</CardTitle>
            </div>
            <span className="text-xs text-[var(--color-gray-dark)] font-medium">Appearance & Regional</span>
          </div>
        </CardHeader>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Appearance & Theme */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)] mb-2 flex items-center gap-1.5">
              <Sparkles size={14} className="text-amber-500" /> Appearance & Theme
            </label>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-[var(--color-surface-light)] p-1.5 rounded-2xl border border-[var(--color-gray-light)]">
              <button 
                type="button"
                onClick={() => updateConfig({ theme: 'light' })}
                className={cn(
                  "py-2.5 px-2 text-xs font-bold rounded-xl transition-all flex flex-col sm:flex-row justify-center items-center gap-1.5 sm:gap-2 cursor-pointer",
                  config.theme === 'light' 
                    ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-gray-light)]" 
                    : "text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]"
                )}
              >
                <Sun size={16} />
                <span>Light</span>
              </button>

              <button 
                type="button"
                onClick={() => updateConfig({ theme: 'dark' })}
                className={cn(
                  "py-2.5 px-2 text-xs font-bold rounded-xl transition-all flex flex-col sm:flex-row justify-center items-center gap-1.5 sm:gap-2 cursor-pointer",
                  config.theme === 'dark' 
                    ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-gray-light)]" 
                    : "text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]"
                )}
              >
                <Moon size={16} />
                <span>Dark</span>
              </button>

              <button 
                type="button"
                onClick={() => updateConfig({ theme: 'system' })}
                className={cn(
                  "py-2.5 px-2 text-xs font-bold rounded-xl transition-all flex flex-col sm:flex-row justify-center items-center gap-1.5 sm:gap-2 cursor-pointer",
                  config.theme === 'system' 
                    ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-gray-light)]" 
                    : "text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]"
                )}
              >
                <Monitor size={16} />
                <span>System</span>
              </button>
            </div>
          </div>

          <hr className="border-[var(--color-gray-light)]" />

          {/* Currency Preference */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)] mb-2 flex items-center gap-1.5">
              <Globe size={14} className="text-[var(--color-primary)]" /> Currency Symbol
            </label>
            <select
              value={config.currency || '₹'}
              onChange={(e) => updateConfig({ currency: e.target.value })}
              className="w-full sm:w-64 bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] rounded-xl px-3 py-2.5 text-sm font-bold text-[var(--color-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] cursor-pointer"
            >
              <option value="₹">₹ (INR - Indian Rupee)</option>
              <option value="$">$ (USD - Dollar)</option>
              <option value="€">€ (EUR - Euro)</option>
              <option value="£">£ (GBP - Pound)</option>
            </select>
          </div>

          <hr className="border-[var(--color-gray-light)]" />

          {/* Budget Cycle & Duration */}
          <button
            type="button"
            onClick={() => setIsDurationModalOpen(true)}
            className="w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/50 border border-[var(--color-gray-light)] transition-all group cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 text-[var(--color-primary)] flex items-center justify-center font-bold shadow-sm shrink-0 group-hover:scale-105 transition-transform">
                <Calendar size={20} />
              </div>
              <div>
                <p className="font-bold text-sm sm:text-base text-[var(--color-dark)] group-hover:text-[var(--color-primary)] transition-colors">
                  Budget Cycle & Duration
                </p>
                <p className="text-xs text-[var(--color-gray-dark)] mt-0.5">
                  {config.startDate && config.endDate
                    ? `${format(new Date(config.startDate), 'dd MMM')} – ${format(new Date(config.endDate), 'dd MMM yyyy')} (${Math.max(1, differenceInDays(startOfDay(new Date(config.endDate)), startOfDay(new Date(config.startDate))) + 1)} days)`
                    : 'Customize start & end dates (e.g. 1st – 14th)'}
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-[var(--color-gray-dark)] group-hover:text-[var(--color-primary)] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </button>

          {/* Categories & Customization Quick Link */}
          <Link 
            to="/categories"
            className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/50 border border-[var(--color-gray-light)] transition-all group cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold shadow-sm shrink-0 group-hover:scale-105 transition-transform">
                <Tag size={20} />
              </div>
              <div>
                <p className="font-bold text-sm sm:text-base text-[var(--color-dark)] group-hover:text-[var(--color-primary)] transition-colors">
                  Categories & Types
                </p>
                <p className="text-xs text-[var(--color-gray-dark)] mt-0.5">
                  Customize, reorder, and add spending categories & bill types.
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-[var(--color-gray-dark)] group-hover:text-[var(--color-primary)] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>
        </div>
      </Card>
      
      {/* Help & Knowledge Section */}
      <Card className="border border-[var(--color-gray-light)] shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              <BookOpen size={18} className="text-[var(--color-primary)]" />
              <CardTitle className="text-base sm:text-lg">Help & Knowledge</CardTitle>
            </div>
            <span className="text-xs text-[var(--color-gray-dark)] font-medium">Guides & FAQs</span>
          </div>
        </CardHeader>
        
        <div className="p-4 sm:p-6 space-y-3">
          <Link 
            to="/guide"
            className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/50 border border-[var(--color-gray-light)] transition-all group cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-amber-500 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
                <Sparkles size={20} />
              </div>
              <div>
                <p className="font-bold text-sm sm:text-base text-[var(--color-dark)] group-hover:text-[var(--color-primary)] transition-colors">
                  How PaceWise Works
                </p>
                <p className="text-xs text-[var(--color-gray-dark)] mt-0.5">
                  Learn about daily pacing, Lent vs Borrowed vs Paid for Me, and rollover rules.
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-[var(--color-gray-dark)] group-hover:text-[var(--color-primary)] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>
        </div>
      </Card>
      
      {/* App Version & Updates (Android APK only) */}
      {Capacitor.isNativePlatform() && (
        <Card className="border border-[var(--color-gray-light)] shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <DownloadCloud size={18} className="text-[var(--color-primary)]" />
                <CardTitle className="text-base sm:text-lg">App Updates</CardTitle>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] text-[var(--color-dark)]">
                v{currentVersion}
              </span>
            </div>
          </CardHeader>
          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-base text-[var(--color-dark)] flex items-center gap-2">
                  PaceWise for Android
                  {hasUpdate && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF453A]/10 text-[#FF453A] border border-[#FF453A]/25 animate-pulse">
                      v{latestVersion} Available
                    </span>
                  )}
                </p>
                <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] mt-0.5">
                  Installed version: <span className="font-mono font-bold">v{currentVersion}</span> • Sideloaded APK releases via GitHub.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {hasUpdate ? (
                  <Button
                    onClick={openUpdateModal}
                    className="w-full sm:w-auto h-11 bg-[var(--color-primary)] hover:opacity-95 text-white font-extrabold gap-2 shadow-sm whitespace-nowrap justify-center rounded-xl"
                  >
                    <DownloadCloud size={16} /> View Update
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => checkForUpdate(true)}
                    disabled={isCheckingUpdate}
                    className="w-full sm:w-auto h-11 border-[var(--color-gray-light)] font-bold gap-2 shadow-sm whitespace-nowrap justify-center rounded-xl text-[var(--color-dark)] hover:bg-[var(--color-surface-light)]"
                  >
                    <RefreshCw size={16} className={cn(isCheckingUpdate && 'animate-spin')} />
                    {isCheckingUpdate ? 'Checking...' : 'Check for Updates'}
                  </Button>
                )}
              </div>
            </div>

            {/* Status feedback banner */}
            {updateStatusMessage && (
              <div
                className={cn(
                  'p-3 rounded-xl border text-xs font-bold flex items-center gap-2 animate-in fade-in',
                  updateCheckStatus === 'update-available' && 'bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A]',
                  updateCheckStatus === 'up-to-date' && 'bg-green-500/10 border-green-500/25 text-green-600 dark:text-green-400',
                  updateCheckStatus === 'error' && 'bg-red-500/10 border-red-500/25 text-red-500'
                )}
              >
                {updateCheckStatus === 'up-to-date' && <CheckCircle2 size={16} />}
                {updateCheckStatus === 'update-available' && <DownloadCloud size={16} />}
                <span>{updateStatusMessage}</span>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Account Actions */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User size={18} className="text-[var(--color-dark)]" />
            <CardTitle className="text-base sm:text-lg">Session</CardTitle>
          </div>
        </CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="w-full sm:w-auto">
            <p className="font-semibold text-base text-[var(--color-dark)]">Sign Out of PaceWise</p>
            <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] mt-0.5">You will need to sign back in to access your data.</p>
          </div>
          <Button 
            variant="outline" 
            className="w-full sm:w-auto h-11 border-[var(--color-gray-light)] font-bold gap-2 shadow-sm whitespace-nowrap justify-center"
            onClick={() => setIsSignOutConfirmOpen(true)}
          >
            <LogOut size={18} /> Sign Out
          </Button>
        </div>
      </Card>

      {/* Danger Zone (Collapsible / Gated Section) */}
      <Card className={cn(
        "transition-all duration-200 border",
        showDangerZone 
          ? "border-red-300 dark:border-red-900/60 shadow-sm" 
          : "border-[var(--color-gray-light)] hover:border-red-200 dark:hover:border-red-900/40"
      )}>
        <button
          type="button"
          onClick={() => setShowDangerZone(!showDangerZone)}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left cursor-pointer select-none group"
          aria-expanded={showDangerZone}
        >
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0",
              showDangerZone 
                ? "bg-red-500/10 text-red-600 dark:text-red-400" 
                : "bg-[var(--color-surface-light)] text-[var(--color-gray-dark)] group-hover:text-red-500 group-hover:bg-red-500/10"
            )}>
              <AlertTriangle size={18} />
            </div>
            <div>
              <p className={cn(
                "font-bold text-base transition-colors",
                showDangerZone ? "text-red-600 dark:text-red-400" : "text-[var(--color-dark)] group-hover:text-red-600"
              )}>
                Danger Zone
              </p>
              <p className="text-xs text-[var(--color-gray-dark)] mt-0.5">
                {showDangerZone 
                  ? "Irreversible account and data deletion options" 
                  : "Tap to reveal data wiping and account deletion options"}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 shrink-0 ml-2">
            <span className={cn(
              "text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors hidden sm:inline-block",
              showDangerZone 
                ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/40" 
                : "bg-[var(--color-surface-light)] text-[var(--color-gray-dark)] border-[var(--color-gray-light)] group-hover:border-red-200"
            )}>
              {showDangerZone ? "Hide Options" : "Show Options"}
            </span>
            <ChevronDown 
              size={18} 
              className={cn(
                "text-[var(--color-gray-dark)] transition-transform duration-200",
                showDangerZone && "rotate-180 text-red-500"
              )} 
            />
          </div>
        </button>

        {showDangerZone && (
          <div className="px-4 pb-5 sm:px-6 sm:pb-6 pt-2 space-y-5 border-t border-red-100 dark:border-red-900/30 animate-in fade-in duration-200">
            <div className="p-3 bg-red-500/5 rounded-xl border border-red-200/50 dark:border-red-900/30 text-xs text-red-600 dark:text-red-400 font-medium">
              ⚠️ <strong>Warning:</strong> Actions in this section are permanent and cannot be undone. Please proceed with caution.
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="w-full sm:w-auto">
                <p className="font-semibold text-base text-[var(--color-dark)]">Delete All My Data</p>
                <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] mt-0.5">Permanently remove your budgets, transactions, people and other PaceWise data. Your account remains active.</p>
              </div>
              <Button 
                variant="outline" 
                className="w-full sm:w-auto h-11 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 dark:hover:bg-red-900/20 font-bold shadow-sm whitespace-nowrap justify-center"
                onClick={() => setIsDeleteDataModalOpen(true)}
              >
                Delete All My Data
              </Button>
            </div>

            <hr className="border-red-100 dark:border-red-900/30" />

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="w-full sm:w-auto">
                <p className="font-semibold text-base text-[var(--color-dark)]">Delete My Account</p>
                <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] mt-0.5">Permanently delete your PaceWise account and all associated data.</p>
              </div>
              <Button 
                className="w-full sm:w-auto h-11 bg-red-600 hover:bg-red-700 text-white font-bold shadow-sm whitespace-nowrap justify-center"
                onClick={() => setIsDeleteAccountModalOpen(true)}
              >
                Delete My Account
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Sign Out Modal */}
      <ConfirmModal
        isOpen={isSignOutConfirmOpen}
        onClose={() => setIsSignOutConfirmOpen(false)}
        onConfirm={signOut}
        title="Sign Out of PaceWise?"
        description="Are you sure you want to sign out? You will need to sign back in to access your budget and transactions."
        confirmText="Sign Out"
        cancelText="Cancel"
        variant="destructive"
        icon={<LogOut size={20} />}
      />

      {/* Delete All Data Modal */}
      <ConfirmModal
        isOpen={isDeleteDataModalOpen}
        onClose={() => setIsDeleteDataModalOpen(false)}
        onConfirm={handleDeleteAllData}
        title="Delete all your data?"
        description="This will permanently delete your budgets, transactions, people and all other PaceWise data. Your account will remain active."
        confirmText="Delete All Data"
        cancelText="Cancel"
        variant="destructive"
        requiredMatchText="DELETE"
        isLoading={isDeleting}
      />

      {/* Delete Account Modal */}
      <ConfirmModal
        isOpen={isDeleteAccountModalOpen}
        onClose={() => setIsDeleteAccountModalOpen(false)}
        onConfirm={handleDeleteAccount}
        title="Delete your account?"
        description="This permanently deletes your PaceWise account and all associated data. You will not be able to recover it."
        confirmText="Delete Account Permanently"
        cancelText="Cancel"
        variant="destructive"
        requiredMatchText="DELETE MY ACCOUNT"
        isLoading={isDeleting}
      />

      {/* Budget Duration Modal */}
      <BudgetDurationModal
        isOpen={isDurationModalOpen}
        onClose={() => setIsDurationModalOpen(false)}
      />
    </div>
  );
}
