import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Cloud,
  CloudCheck,
  LogIn,
  LogOut,
  Pin,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  PortfolioSnapshotRecord,
  deletePortfolioSnapshotFromFirestore,
  savePortfolioSnapshotToFirestore,
  signInWithGooglePopup,
  signOutFirebaseUser,
  subscribeToFirebaseAuth,
  subscribeToOperatorSnapshots,
  updatePortfolioSnapshotStatusInFirestore,
  upsertOperatorProfileInFirestore,
} from '../firebase/firebaseClient';
import {
  KryptThemeMode,
  OpenPositionItem,
  RestingOrderItem,
  SimulationState,
  computePortfolioMetrics,
} from '../simulation/engine';
import {
  loadPersistedOpenPositions,
  loadPersistedRestingOrders,
  syncTradingBookToFirestore,
} from '../services/tradingBookFirestoreSync';
import { useLiveRuntimeFlags } from './ManualTradeTicketCard';

interface FirebaseCloudSyncBarProps {
  simState: SimulationState;
  positions?: OpenPositionItem[];
  restingOrders?: RestingOrderItem[];
  themeMode?: KryptThemeMode;
  compact?: boolean;
}

type FirestoreSyncState = 'idle' | 'initializing' | 'synced' | 'error' | 'unverified';

export const FirebaseCloudSyncBar: React.FC<FirebaseCloudSyncBarProps> = ({
  simState,
  positions,
  restingOrders,
  themeMode = 'dark',
  compact = false,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [snapshots, setSnapshots] = useState<PortfolioSnapshotRecord[]>([]);
  const [syncState, setSyncState] = useState<FirestoreSyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [customLabel, setCustomLabel] = useState<string>('');
  const { flags: runtimeFlags } = useLiveRuntimeFlags();

  const resolvedPositions = positions ?? loadPersistedOpenPositions();
  const resolvedOrders = restingOrders ?? loadPersistedRestingOrders();

  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSyncState('idle');
        setSyncError(null);
        setSnapshots([]);
      }
    });
    return () => unsub();
  }, []);

  // Ensure parent /operators/{uid} exists BEFORE subscribing to /operators/{uid}/snapshots
  // (required by hasValidParentOperator in firestore.rules) and never show "Synced" on error.
  useEffect(() => {
    if (!authReady || !user) {
      setSnapshots([]);
      setSyncState('idle');
      setSyncError(null);
      return;
    }

    if (!user.emailVerified) {
      setSnapshots([]);
      setSyncState('unverified');
      setSyncError('Email verification is required for Firestore cloud sync.');
      return;
    }

    let cancelled = false;
    let unsubSnapshots: (() => void) | null = null;

    setSyncState('initializing');
    setSyncError(null);

    const bootstrapParentAndSubscribe = async () => {
      try {
        await upsertOperatorProfileInFirestore({
          uid: user.uid,
          displayName: user.displayName || 'QUORUM Operator',
          councilEnabled: runtimeFlags.council_enabled,
          autoTradeEnabled: runtimeFlags.auto_trade_enabled,
          whaleAlertsEnabled: runtimeFlags.whale_alerts_enabled,
          slaTargetMs: 700,
          themeMode,
        });

        if (cancelled) return;

        unsubSnapshots = subscribeToOperatorSnapshots(
          user.uid,
          (items) => {
            if (cancelled) return;
            setSnapshots(items);
            setSyncState('synced');
            setSyncError(null);
          },
          (err) => {
            if (cancelled) return;
            const reason = err?.message || 'Missing or insufficient permissions';
            setSyncState('error');
            setSyncError(reason);
            setStatusMsg(null);
          }
        );
      } catch (err) {
        if (cancelled) return;
        const reason =
          err instanceof Error
            ? err.message
            : 'Missing or insufficient permissions creating operator profile';
        setSyncState('error');
        setSyncError(reason);
        setStatusMsg(null);
      }
    };

    void bootstrapParentAndSubscribe();

    return () => {
      cancelled = true;
      if (unsubSnapshots) {
        unsubSnapshots();
      }
    };
  }, [
    authReady,
    user,
    runtimeFlags.council_enabled,
    runtimeFlags.auto_trade_enabled,
    runtimeFlags.whale_alerts_enabled,
    themeMode,
  ]);

  const handleSignIn = async () => {
    setBusy(true);
    setStatusMsg(null);
    setSyncError(null);
    try {
      const signedInUser = await signInWithGooglePopup();
      if (signedInUser.emailVerified) {
        setSyncState('initializing');
        await upsertOperatorProfileInFirestore({
          uid: signedInUser.uid,
          displayName: signedInUser.displayName || 'QUORUM Operator',
          councilEnabled: runtimeFlags.council_enabled,
          autoTradeEnabled: runtimeFlags.auto_trade_enabled,
          whaleAlertsEnabled: runtimeFlags.whale_alerts_enabled,
          slaTargetMs: 700,
          themeMode,
        });
        await syncTradingBookToFirestore({
          operatorId: signedInUser.uid,
          positions: resolvedPositions,
          restingOrders: resolvedOrders,
          displayName: signedInUser.displayName || 'QUORUM Operator',
          councilEnabled: runtimeFlags.council_enabled,
          autoTradeEnabled: runtimeFlags.auto_trade_enabled,
          whaleAlertsEnabled: runtimeFlags.whale_alerts_enabled,
          themeMode,
        });
        setSyncState('synced');
        setStatusMsg('Firebase Cloud Profile & Trading Book synced');
      } else {
        setSyncState('unverified');
        setSyncError('Signed in, but email verification is required for Firestore sync.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      setSyncState('error');
      setSyncError(msg.slice(0, 140));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutFirebaseUser();
      setSyncState('idle');
      setSyncError(null);
      setStatusMsg('Signed out of Firebase Cloud');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncBook = async () => {
    if (!user) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const summary = await syncTradingBookToFirestore({
        operatorId: user.uid,
        positions: resolvedPositions,
        restingOrders: resolvedOrders,
        displayName: user.displayName || 'QUORUM Operator',
        councilEnabled: runtimeFlags.council_enabled,
        autoTradeEnabled: runtimeFlags.auto_trade_enabled,
        whaleAlertsEnabled: runtimeFlags.whale_alerts_enabled,
        themeMode,
      });
      setSyncState('synced');
      setSyncError(null);
      setStatusMsg(
        `Synced book to Firestore (${summary.positionsUpserted} pos, ${summary.ordersUpserted} orders updated)`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Trading book sync failed';
      setSyncState('error');
      setSyncError(msg.slice(0, 140));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!user) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const metrics = computePortfolioMetrics(simState);
      const label =
        customLabel.trim() ||
        `Kalshi Snapshot · $${simState.balance.toFixed(2)} (${
          runtimeFlags.council_enabled ? 'Council ON' : 'Council BYPASSED'
        })`;
      await savePortfolioSnapshotToFirestore({
        operatorId: user.uid,
        label,
        balance: simState.balance,
        sessionPnl: metrics.sessionPnl,
        winRatePct: metrics.winRatePct,
        councilEnabled: runtimeFlags.council_enabled,
        autoTradeEnabled: runtimeFlags.auto_trade_enabled,
        whaleAlertsEnabled: runtimeFlags.whale_alerts_enabled,
        displayName: user.displayName || 'QUORUM Operator',
        themeMode,
      });
      setCustomLabel('');
      setSyncState('synced');
      setSyncError(null);
      setStatusMsg('Saved portfolio snapshot to Firestore');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Snapshot save failed';
      setSyncState('error');
      setSyncError(msg.slice(0, 140));
    } finally {
      setBusy(false);
    }
  };

  const hasError = syncState === 'error' || Boolean(syncError);

  if (compact) {
    return (
      <div
        data-testid="topbar-firebase-cloud-pill"
        className="inline-flex items-center gap-1.5"
      >
        {user ? (
          <>
            <button
              type="button"
              data-testid="topbar-firebase-save-snapshot-btn"
              disabled={busy}
              onClick={handleSaveSnapshot}
              title={
                hasError
                  ? `Sync Error: ${syncError}`
                  : `Firebase Cloud (${user.displayName || user.email || 'Operator'}) — Click to save portfolio snapshot`
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors cursor-pointer text-[10px] font-mono-num ${
                hasError
                  ? 'bg-[#EF4444]/15 border-[#EF4444]/50 text-[#FCA5A5] hover:bg-[#EF4444]/25'
                  : syncState === 'synced'
                    ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981]/20'
                    : 'bg-[#F59E0B]/10 border-[#F59E0B]/40 text-[#FCD34D] hover:bg-[#F59E0B]/20'
              }`}
            >
              {hasError ? (
                <AlertTriangle className="w-3 h-3" />
              ) : (
                <CloudCheck className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">
                {hasError
                  ? 'Sync Error'
                  : syncState === 'synced'
                    ? `Cloud (${snapshots.length})`
                    : syncState === 'unverified'
                      ? 'Verify Email'
                      : 'Syncing...'}
              </span>
            </button>
            <button
              type="button"
              data-testid="topbar-firebase-signout-btn"
              disabled={busy}
              onClick={handleSignOut}
              title="Sign out of Firebase Cloud"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#EF4444] transition-colors cursor-pointer text-[10px]"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </>
        ) : (
          <button
            type="button"
            data-testid="topbar-firebase-signin-btn"
            disabled={busy || !authReady}
            onClick={handleSignIn}
            title="Sign in with Google to sync operator profile, open positions, and resting orders to Firebase Firestore"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:border-[#10B981] hover:text-[#F5F5F3] transition-colors cursor-pointer text-[10px] font-mono-num"
          >
            <Cloud className="w-3 h-3 text-[#6E6D68]" />
            <span className="hidden sm:inline">Cloud sync</span>
          </button>
        )}
      </div>
    );
  }

  const badgeStyles = hasError
    ? 'bg-[#EF4444]/15 border-[#EF4444]/50 text-[#FCA5A5]'
    : syncState === 'synced'
      ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
      : syncState === 'initializing' || syncState === 'unverified'
        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FCD34D]'
        : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A]';

  const badgeLabel = hasError
    ? 'Sync Error'
    : !user
      ? 'Ready · Google auth'
      : syncState === 'unverified'
        ? 'Verify Email Required'
        : syncState === 'initializing'
          ? 'Syncing...'
          : `Synced · ${user.displayName || 'Operator'}`;

  return (
    <div
      data-testid="dashboard-firebase-cloud-card"
      data-sync-state={syncState}
      className="krypt-card p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-medium text-[#A1A09A]">
              Cloud persistence (<code className="font-mono-num text-[#F5F5F3]">operators</code> · <code className="font-mono-num text-[#F5F5F3]">openPositions</code> · <code className="font-mono-num text-[#F5F5F3]">restingOrders</code>)
            </h2>
            <span
              data-testid="firebase-connection-badge"
              className={`px-2 py-0.5 rounded text-[10px] font-mono-num border ${badgeStyles}`}
            >
              {badgeLabel}
            </span>
            <span
              data-testid="firebase-book-counts-badge"
              className="px-2 py-0.5 rounded text-[10px] font-mono-num tabular-nums bg-[#0D0D0C] border border-[#242422] text-[#6E6D68]"
            >
              {resolvedPositions.length} open positions · {resolvedOrders.length} resting orders
            </span>
          </div>
          <p className="text-[11px] text-[#6E6D68]">
            Firestore sync for open positions, resting orders, operator runtime flags, and portfolio checkpoints across sessions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <button
                type="button"
                data-testid="firebase-card-sync-book-btn"
                disabled={busy}
                onClick={handleSyncBook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] text-xs font-mono-num font-medium cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync trading book</span>
              </button>
              <button
                type="button"
                data-testid="firebase-card-save-snapshot-btn"
                disabled={busy}
                onClick={handleSaveSnapshot}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#10B981]/10 border border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981]/20 text-xs font-mono-num font-medium cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save snapshot</span>
              </button>
              <button
                type="button"
                data-testid="firebase-card-signout-btn"
                disabled={busy}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#EF4444] text-xs font-mono-num cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="firebase-card-signin-btn"
              disabled={busy || !authReady}
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] text-xs font-mono-num font-medium cursor-pointer transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Sign in with Google</span>
            </button>
          )}
        </div>
      </div>

      {hasError && syncError && (
        <div
          data-testid="firebase-sync-error-banner"
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 text-[11px] font-mono-num text-[#FCA5A5]"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444] shrink-0 mt-0.5" />
          <span>Sync Error: {syncError}</span>
        </div>
      )}

      {user && !hasError && (
        <div className="space-y-2 pt-2 border-t border-[#242422]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={80}
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Optional snapshot label (max 80 chars)..."
              aria-label="Cloud Snapshot Label"
              className="flex-1 px-2.5 py-1 rounded bg-[#0D0D0C] border border-[#242422] text-xs text-[#F5F5F3] font-mono-num focus:outline-none focus:border-[#10B981]"
            />
          </div>

          {snapshots.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {snapshots.slice(0, 4).map((snap) => (
                <div
                  key={snap.id}
                  data-testid={`firebase-snapshot-item-${snap.id}`}
                  className="flex items-center justify-between gap-2 p-2.5 rounded bg-[#0D0D0C] border border-[#242422] text-[11px] font-mono-num tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="text-[#F5F5F3] font-medium truncate">{snap.label}</div>
                    <div className="text-[10px] text-[#A1A09A]">
                      Bal ${snap.balance.toFixed(2)} · P&amp;L{' '}
                      {snap.sessionPnl >= 0 ? '+$' : '-$'}
                      {Math.abs(snap.sessionPnl).toFixed(2)} · Win {snap.winRatePct.toFixed(1)}% ·{' '}
                      <span className="uppercase text-[#6E6D68]">{snap.status}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {snap.status !== 'archived' && (
                      <>
                        <button
                          type="button"
                          title={snap.status === 'pinned' ? 'Unpin snapshot' : 'Pin snapshot'}
                          onClick={() =>
                            void updatePortfolioSnapshotStatusInFirestore(
                              user.uid,
                              snap.id,
                              snap.status === 'pinned' ? 'active' : 'pinned'
                            )
                          }
                          className="p-1 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#10B981] cursor-pointer"
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Archive snapshot (locks terminal state)"
                          onClick={() =>
                            void updatePortfolioSnapshotStatusInFirestore(
                              user.uid,
                              snap.id,
                              'archived'
                            )
                          }
                          className="p-1 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete snapshot"
                          onClick={() =>
                            void deletePortfolioSnapshotFromFirestore(user.uid, snap.id)
                          }
                          className="p-1 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              data-testid="firebase-empty-snapshots-msg"
              className="text-[11px] text-[#6E6D68] font-mono-num"
            >
              No snapshots yet. Click &ldquo;Save snapshot&rdquo; to persist current telemetry.
            </div>
          )}
        </div>
      )}

      {statusMsg && !hasError && (
        <div
          data-testid="firebase-cloud-status-msg"
          className="text-[10.5px] font-mono-num text-[#A1A09A]"
        >
          {statusMsg}
        </div>
      )}
    </div>
  );
};
