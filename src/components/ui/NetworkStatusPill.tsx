import { useState, useEffect, useRef } from 'react';
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, X, DownloadCloud } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useStore } from '../../store/useStore';
import { useUpdateStore } from '../../hooks/useAppUpdate';
import { flushPendingSyncQueue, lastSyncError, lastDiscardedCount, clearSyncAlerts } from '../../lib/supabaseSync';

export function NetworkStatusPill() {
  const { isOnline } = useNetworkStatus();
  const pendingQueue = useStore((state) => state.pendingSyncQueue) || [];
  const clearPendingQueue = useStore((state) => state.clearPendingQueue);
  const pendingCount = pendingQueue.length;
  const isNative = Capacitor.isNativePlatform();
  const hasUpdate = useUpdateStore((state) => (isNative ? state.hasUpdate : false));
  const latestVersion = useUpdateStore((state) => state.latestVersion);
  const openUpdateModal = useUpdateStore((state) => state.openModal);

  const [isOpen, setIsOpen] = useState(false);
  const [showSyncedSuccess, setShowSyncedSuccess] = useState(false);
  const [discardWarning, setDiscardWarning] = useState<{ count: number; error: string | null } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const prevPendingCountRef = useRef(pendingCount);
  const prevOnlineRef = useRef(isOnline);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const justReconnected = !prevOnlineRef.current && isOnline;
    const justFlushedQueue = prevPendingCountRef.current > 0 && pendingCount === 0 && isOnline;

    if (justReconnected || justFlushedQueue) {
      if (justFlushedQueue && lastDiscardedCount > 0) {
        setShowSyncedSuccess(false);
        setDiscardWarning({ count: lastDiscardedCount, error: lastSyncError });
      } else {
        setShowSyncedSuccess(true);
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          setShowSyncedSuccess(false);
          setIsOpen(false);
        }, 2500);
      }
    }

    prevOnlineRef.current = isOnline;
    prevPendingCountRef.current = pendingCount;

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isOnline, pendingCount]);

  // Close popover on click outside
  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // If online, 0 pending, no warning, no success pulse, and no pending app update, render nothing
  if (isOnline && pendingCount === 0 && !showSyncedSuccess && !discardWarning && !hasUpdate) {
    return null;
  }

  const handleManualSync = async () => {
    if (!isOnline || isManualSyncing) return;
    setIsManualSyncing(true);
    setSyncError(null);
    try {
      const res = await flushPendingSyncQueue();
      if (res.lastError) {
        setSyncError(res.lastError);
      }
    } finally {
      setIsManualSyncing(false);
    }
  };

  return (
    <div
      ref={popoverRef}
      className="fixed top-3 right-4 z-40 sm:top-4 sm:right-6 select-none"
    >
      {/* Small corner icon button */}
      {!isOnline ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="relative w-8 h-8 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-500 flex items-center justify-center shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer"
          title="Offline — changes saved locally. Tap for details."
        >
          <WifiOff size={15} className="animate-pulse" />
          {pendingCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-black text-[9px] font-black flex items-center justify-center shadow-sm">
              {pendingCount}
            </span>
          )}
        </button>
      ) : pendingCount > 0 ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="relative w-8 h-8 rounded-full bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-blue-400 flex items-center justify-center shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer"
          title={`Syncing ${pendingCount} offline change(s)... Tap for details.`}
        >
          <RefreshCw size={14} className="animate-spin" />
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-white text-[9px] font-black flex items-center justify-center shadow-sm">
            {pendingCount}
          </span>
        </button>
      ) : discardWarning ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="relative w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer"
          title="Some offline items could not be synced"
        >
          <AlertTriangle size={15} />
        </button>
      ) : showSyncedSuccess ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer animate-in fade-in duration-200"
          title="All changes synced"
        >
          <CheckCircle2 size={16} />
        </button>
      ) : hasUpdate ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="relative w-8 h-8 rounded-full bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-400 flex items-center justify-center shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer"
          title={`Update v${latestVersion} available — Tap for details`}
        >
          <DownloadCloud size={15} />
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-indigo-500 border border-[#141416] animate-pulse" />
        </button>
      ) : null}

      {/* Popover Card showing full text when clicked */}
      {isOpen && (
        <div className="absolute right-0 top-10 w-72 sm:w-80 p-4 rounded-2xl bg-[#141416]/95 border border-[#27272a] shadow-2xl backdrop-blur-xl z-50 text-left animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#27272a]">
            <div className="flex items-center gap-2">
              {!isOnline ? (
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <WifiOff size={15} />
                </div>
              ) : pendingCount > 0 ? (
                <div className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                  <RefreshCw size={15} className="animate-spin" />
                </div>
              ) : discardWarning ? (
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={15} />
                </div>
              ) : showSyncedSuccess ? (
                <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={15} />
                </div>
              ) : (
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                  <DownloadCloud size={15} />
                </div>
              )}
              <div>
                <h4 className="text-xs font-bold text-white">
                  {!isOnline
                    ? 'Offline Mode'
                    : pendingCount > 0
                    ? 'Syncing with Cloud'
                    : discardWarning
                    ? 'Sync Warning'
                    : showSyncedSuccess
                    ? 'Cloud Synchronized'
                    : `Update v${latestVersion} Ready`}
                </h4>
                <p className="text-[10px] text-zinc-400">
                  {!isOnline
                    ? 'Working locally on device'
                    : pendingCount > 0
                    ? `${pendingCount} item(s) uploading`
                    : discardWarning
                    ? `${discardWarning.count} item(s) skipped`
                    : showSyncedSuccess
                    ? 'All changes saved to cloud'
                    : 'New PaceWise APK available'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <X size={14} />
            </button>
          </div>

          <div className="py-2.5 text-[11px] text-zinc-300 space-y-1.5 leading-relaxed">
            {!isOnline ? (
              <>
                <p>
                  You are currently offline. All your transactions, edits, and receipts are safely saved in local device storage.
                </p>
                {pendingCount > 0 && (
                  <p className="text-amber-400 font-medium">
                    ⚡ {pendingCount} change(s) will automatically upload once an internet connection is re-established.
                  </p>
                )}
              </>
            ) : pendingCount > 0 ? (
              <>
                <p>
                  Connecting to cloud storage to synchronize {pendingCount} pending change(s).
                </p>
                <div className="max-h-24 overflow-y-auto space-y-1 pt-1">
                  {pendingQueue.slice(0, 4).map((q) => (
                    <div key={`${q.table}-${q.action}-${q.id}`} className="flex items-center justify-between text-[10px] px-2 py-1 rounded-lg bg-zinc-900/80 border border-zinc-800 text-zinc-300">
                      <span className="font-mono truncate">{q.table}</span>
                      <span className="uppercase font-bold text-blue-400 shrink-0 ml-2">{q.action}</span>
                    </div>
                  ))}
                  {pendingCount > 4 && (
                    <p className="text-[10px] text-zinc-500 text-center">+{pendingCount - 4} more...</p>
                  )}
                </div>
                {syncError && (
                  <p className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2 py-1.5 break-words">
                    {syncError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isManualSyncing}
                  className="mt-2 w-full py-1.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
                >
                  <RefreshCw size={13} className={isManualSyncing ? 'animate-spin' : ''} />
                  {isManualSyncing ? 'Syncing...' : 'Retry Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPendingQueue();
                    setSyncError(null);
                    setIsOpen(false);
                  }}
                  className="w-full py-1 px-3 rounded-xl text-[10px] font-semibold text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70 transition-colors cursor-pointer"
                >
                  Clear Stuck Queue
                </button>
              </>
            ) : discardWarning ? (
              <div className="space-y-2">
                <p className="text-amber-400 font-medium">
                  {discardWarning.count} stale/invalid item(s) were removed from the sync queue because Supabase rejected them.
                </p>
                {discardWarning.error && (
                  <p className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2 py-1.5 break-words">
                    {discardWarning.error}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearSyncAlerts();
                    setDiscardWarning(null);
                    setIsOpen(false);
                  }}
                  className="w-full py-1.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ) : showSyncedSuccess ? (
              <p className="text-emerald-400 font-medium">
                ✓ Your budget and transactions are fully synchronized with your PaceWise cloud account.
              </p>
            ) : null}

            {hasUpdate && (
              <div className="pt-1 space-y-2">
                <p className="text-zinc-300">
                  PaceWise <span className="font-bold text-indigo-400">v{latestVersion}</span> is available to download and install.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    openUpdateModal();
                  }}
                  className="w-full py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
                >
                  <DownloadCloud size={13} />
                  View & Install Update
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
