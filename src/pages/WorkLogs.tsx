import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { useWorkLogs, useSubmitWeek, useDeleteWorkLog } from '../hooks/useWorkLogs';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { useProjects } from '../hooks/useProjects';
import { LogTaskDrawer } from '../components/ui/LogTaskDrawer';
import { WeeklySummaryModal } from '../components/ui/WeeklySummaryModal';
import { TaskDescriptionModal } from '../components/ui/TaskDescriptionModal';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { TableSkeleton, Skeleton } from '../components/ui/LoadingState';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { Badge, statusVariant } from '../components/ui/Badge';
import { formatDisplayDate, getISOWeekString, getDateFromISOWeekString } from '../utils/date';
import type { TaskStatus } from '../types';

const DAYS  = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const addDaysToDateString = (dateStr: string, days: number): string => {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const getWeekRangeForDateString = (dateStr: string): { start: string; end: string } => {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const startD = new Date(d);
  startD.setDate(d.getDate() + diffToMon);
  const endD = new Date(startD);
  endD.setDate(startD.getDate() + 6);
  return {
    start: startD.toISOString().slice(0, 10),
    end: endD.toISOString().slice(0, 10),
  };
};

const formatWeekRangeLabel = (startStr: string, endStr: string): string => {
  const s = new Date(startStr + 'T12:00:00');
  const e = new Date(endStr + 'T12:00:00');
  const sMonth = s.toLocaleDateString('en-US', { month: 'short' });
  const eMonth = e.toLocaleDateString('en-US', { month: 'short' });
  const sDay = s.getDate();
  const eDay = e.getDate();
  const year = s.getFullYear();
  if (sMonth === eMonth) {
    return `${sMonth} ${sDay} – ${eDay}, ${year}`;
  }
  return `${sMonth} ${sDay} – ${eMonth} ${eDay}, ${year}`;
};

// ─── Ticket provider meta ─────────────────────────────────────────────────────
const PROVIDER_META: Record<string, { bg: string; color: string; abbr: string }> = {
  Jira:   { bg: '#eff6ff', color: '#2563eb', abbr: 'JIRA'   },
  GitHub: { bg: '#f3f4f6', color: '#374151', abbr: 'GITHUB' },
  Linear: { bg: '#f5f3ff', color: '#7c3aed', abbr: 'LINEAR' },
};

// ─── Project color helper ─────────────────────────────────────────────────────
const projColor = (name: string) =>
  name.includes('Core')        ? '#3b82f6'
  : name.includes('Analytics') ? '#22c55e'
  : name.includes('Client')    ? '#a855f7'
  : name.includes('Mobile')    ? '#f97316'
  : '#0891b2';

// ─── Work Logs Page ───────────────────────────────────────────────────────────
export const WorkLogs: React.FC = () => {
  const navigate = useNavigate();
  const { role } = useAppStore();
  const [view, setView]               = useState<'list' | 'grid'>('list');
  const [showDrawer, setShowDrawer]   = useState(false);
  const [isReadOnlyDrawer, setIsReadOnlyDrawer] = useState(false);
  const [editingLog, setEditingLog]   = useState<any | null>(null);
  const [drawerDefaultProject, setDrawerDefaultProject] = useState<string | undefined>(undefined);
  const [viewDescLog, setViewDescLog] = useState<any | null>(null);
  const [search, setSearch]           = useState('');
  const [dateMode, setDateMode]       = useState<'day' | 'week'>('week');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [page, setPage]               = useState(1);
  const [gridProjectIds, setGridProjectIds] = useState<string[]>([]);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showWeeklySummaryModal, setShowWeeklySummaryModal] = useState(false);
  const pageSize = 10;
  const todayStr = new Date().toISOString().slice(0, 10);
  const [modalConfig, setModalConfig] = useState<{ isOpen: boolean; title: string; message: string; type: 'alert' | 'confirm'; onConfirm: () => void } | null>(null);

  const { data: workLogs = [], isLoading, isFetching, isError, refetch } = useWorkLogs({ search });
  const { data: projects = [] } = useProjects();
  const {
    isOnline,
    queuedLogs,
    waitingCount,
    failedCount,
    totalUnsyncedCount,
    isSyncing,
    syncNow,
    retryEntry,
    discardEntry,
  } = useOfflineSync();
  const submitWeekMutation = useSubmitWeek();
  const deleteWorkLogMutation = useDeleteWorkLog();

  const filteredBySearch = workLogs.filter((l: any) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const taskName = (l.taskName || '').toLowerCase();
    const projName = (l.projectName || '').toLowerCase();
    const taskDesc = (l.taskDescription || l.description || '').toLowerCase();
    const ticketsMatch = (l.tickets || []).some((t: any) =>
      (typeof t === 'string' ? t : t.ticketNumber || '').toLowerCase().includes(q)
    );
    return taskName.includes(q) || projName.includes(q) || taskDesc.includes(q) || ticketsMatch;
  });

  const filtered = React.useMemo(() => {
    const list = filteredBySearch.filter((l: any) => {
      if (!l.date) return false;
      const logDate = String(l.date).split('T')[0];
      if (dateMode === 'day') {
        return logDate === selectedDate;
      } else {
        const { start, end } = getWeekRangeForDateString(selectedDate);
        return logDate >= start && logDate <= end;
      }
    });
    return list.sort((a: any, b: any) => {
      const dA = String(a.date || '').split('T')[0];
      const dB = String(b.date || '').split('T')[0];
      return dA.localeCompare(dB);
    });
  }, [filteredBySearch, dateMode, selectedDate]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const dateNavLabel = React.useMemo(() => {
    if (dateMode === 'day') {
      const d = new Date(selectedDate + 'T12:00:00');
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } else {
      const { start, end } = getWeekRangeForDateString(selectedDate);
      return formatWeekRangeLabel(start, end);
    }
  }, [dateMode, selectedDate]);

  const gridDays = React.useMemo(() => {
    const { start } = getWeekRangeForDateString(selectedDate);
    const d = new Date(start + 'T12:00:00');
    const daysList: { name: string; label: string; dateStr: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const cur = new Date(d);
      cur.setDate(d.getDate() + i);
      const dateStr = cur.toISOString().slice(0, 10);
      const month = cur.toLocaleDateString('en-US', { month: 'short' });
      const day = cur.getDate();
      daysList.push({
        name: DAYS[i] || '',
        label: `${month} ${day}`,
        dateStr,
      });
    }
    return daysList;
  }, [selectedDate]);

  const totalHours = filtered.reduce((s: number, l: { hours: number }) => s + (l.hours || 0), 0);

  const selectedWeekRange = React.useMemo(
    () => getWeekRangeForDateString(selectedDate),
    [selectedDate]
  );

  const selectedWeekLogs = React.useMemo(() => {
    return workLogs.filter((l: any) => {
      if (!l.date) return false;
      const logDate = String(l.date).split('T')[0];
      return logDate >= selectedWeekRange.start && logDate <= selectedWeekRange.end;
    });
  }, [workLogs, selectedWeekRange]);

  const selectedWeekUnsyncedLogs = React.useMemo(
    () => selectedWeekLogs.filter((l: any) => Boolean(l.isOfflineQueued)),
    [selectedWeekLogs]
  );

  const failedQueuedLogs = React.useMemo(
    () => queuedLogs.filter((q) => q.syncState === 'failed'),
    [queuedLogs]
  );

  const isSubmitBlockedByOffline = !isOnline;
  const isSubmitBlockedByUnsynced = selectedWeekUnsyncedLogs.length > 0;
  const submitBlockReason = isSubmitBlockedByOffline
    ? 'Timesheet submission requires an active internet connection.'
    : isSubmitBlockedByUnsynced
    ? `Cannot submit week while ${selectedWeekUnsyncedLogs.length} offline entr${
        selectedWeekUnsyncedLogs.length === 1 ? 'y is' : 'ies are'
      } waiting to sync.`
    : '';

  const displayedProjects = React.useMemo(() => {
    if (gridProjectIds.length > 0) {
      return gridProjectIds
        .map(id => projects.find((p: { id: string }) => p.id === id))
        .filter(Boolean) as typeof projects;
    }
    if (projects.length === 0) return [];
    const withLogs = projects.filter((p: { id: string }) =>
      workLogs.some((l: { projectId?: string }) => l.projectId === p.id)
    );
    return (withLogs.length > 0 ? withLogs : projects.slice(0, 2)) as typeof projects;
  }, [gridProjectIds, projects, workLogs]);

  const unaddedProjects = React.useMemo(() => {
    const displayedIds = new Set(displayedProjects.map((p: { id: string }) => p.id));
    return projects.filter((p: { id: string }) => !displayedIds.has(p.id));
  }, [projects, displayedProjects]);

  const handleRemoveProject = (idToRemove: string) => {
    const current = gridProjectIds.length > 0
      ? gridProjectIds
      : displayedProjects.map((p: { id: string }) => p.id);
    setGridProjectIds(current.filter(id => id !== idToRemove));
  };

  const handleAddProject = (idToAdd: string) => {
    const current = gridProjectIds.length > 0
      ? gridProjectIds
      : displayedProjects.map((p: { id: string }) => p.id);
    if (!current.includes(idToAdd)) {
      setGridProjectIds([...current, idToAdd]);
    }
  };

  const handleSubmitWeek = () => {
    if (!isOnline) {
      setModalConfig({
        isOpen: true,
        title: 'Offline Mode',
        message: 'Timesheet submission is online-only. Please reconnect to the internet and allow queued entries to sync before submitting your week.',
        type: 'alert',
        onConfirm: () => setModalConfig(null),
      });
      return;
    }
    if (selectedWeekUnsyncedLogs.length > 0) {
      setModalConfig({
        isOpen: true,
        title: 'Unsynced Offline Entries',
        message: `This week has ${selectedWeekUnsyncedLogs.length} unsynced offline entr${
          selectedWeekUnsyncedLogs.length === 1 ? 'y' : 'ies'
        }. Please sync or resolve all queued entries before submitting the week.`,
        type: 'alert',
        onConfirm: () => setModalConfig(null),
      });
      return;
    }
    const { start } = getWeekRangeForDateString(selectedDate);
    submitWeekMutation.mutate(start, {
      onSuccess: (data: Record<string, unknown>) => {
        const mgrText = data?.managerName ? ` to ${data.managerName}` : '';
        setModalConfig({
          isOpen: true,
          title: 'Success',
          message: `Timesheet submitted for approval${mgrText}!`,
          type: 'alert',
          onConfirm: () => setModalConfig(null)
        });
      },
      onError: () => {
        setModalConfig({
          isOpen: true,
          title: 'Error',
          message: 'Failed to submit timesheet or already submitted.',
          type: 'alert',
          onConfirm: () => setModalConfig(null)
        });
      },
    });
  };

  if (isLoading && !workLogs.length && !search) {
    return (
      <div className="page-inner page-inner--fade">
        <div className="wl-panel__skeleton-header">
          <div>
            <Skeleton width="180px" height="2rem" className="wl-panel__skeleton-title" />
            <Skeleton width="280px" height="0.875rem" />
          </div>
          <Skeleton width="120px" height="2.25rem" borderRadius="0.5rem" />
        </div>
        <TableSkeleton rows={6} columns={6} />
      </div>
    );
  }

  if (isError && !workLogs.length) {
    return (
      <div className="page-inner">
        <EmptyState
          icon="error"
          title="Unable to load work logs"
          subtitle="We couldn't fetch your timesheet entries. Check your connection and try again."
          action={{ label: isFetching ? 'Retrying…' : 'Try again', onClick: () => void refetch() }}
        />
      </div>
    );
  }

  return (
    <div className="page-inner">
      <div className="page-header">
        <div className="page-header__row worklogs__header-row">
          <div>
            <h1 className="page-header__title">Work Logs</h1>
          </div>
          <button
            type="button"
            className="btn btn--primary worklogs__log-task-btn worklogs__log-task-btn--desktop"
            onClick={() => { setEditingLog(null); setIsReadOnlyDrawer(false); setShowDrawer(true); }}
          >
            + Log Task
          </button>
        </div>
      </div>

      {/* ── Daily / Weekly Progress & Date Control Hero Banner ── */}
      {(() => {
        const target = dateMode === 'day' ? 8 : 40;
        const remaining = Math.max(0, target - totalHours);
        const pct = Math.min(100, (totalHours / target) * 100);
        const isOver = totalHours > target;
        const barColor = isOver ? '#ef4444' : pct >= 75 ? '#f97316' : '#2563eb';
        const period = dateMode === 'day'
          ? new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
          : `Week of ${dateNavLabel}`;
        return (
          <div className="worklogs__hero-banner">
            {/* Left side: Date Navigator + Period Heading + Entry Count */}
            <div className="worklogs__hero-left">
              {/* Date Controls */}
              <div className="worklogs__hero-date-controls">
                <div className="worklogs__week-nav">
                  <button
                    type="button"
                    className="worklogs__week-btn"
                    onClick={() => setSelectedDate(prev => addDaysToDateString(prev, dateMode === 'day' ? -1 : -7))}
                    title={dateMode === 'day' ? 'Previous day' : 'Previous week'}
                    aria-label={dateMode === 'day' ? 'Previous day' : 'Previous week'}
                  >
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M10 12l-4-4 4-4"/></svg>
                  </button>

                  {dateMode === 'day' ? (
                    <input
                      type="date"
                      aria-label="Choose date"
                      className="worklogs__date-picker"
                      max={todayStr}
                      value={selectedDate}
                      onChange={e => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                      title="Choose a single date"
                    />
                  ) : (
                    <span className="worklogs__week-label">{dateNavLabel}</span>
                  )}

                  <button
                    type="button"
                    className="worklogs__week-btn"
                    onClick={() => setSelectedDate(prev => addDaysToDateString(prev, dateMode === 'day' ? 1 : 7))}
                    title={dateMode === 'day' ? 'Next day' : 'Next week'}
                    aria-label={dateMode === 'day' ? 'Next day' : 'Next week'}
                  >
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 12l4-4-4-4"/></svg>
                  </button>
                </div>
                {view === 'list' && (
                  <div className="worklogs__view-toggle" role="group" aria-label="Date range mode">
                    <button
                      type="button"
                      aria-pressed={dateMode === 'day'}
                      className={`worklogs__view-btn${dateMode === 'day' ? ' worklogs__view-btn--active' : ''}`}
                      onClick={() => { setDateMode('day'); setPage(1); }}
                    >Day</button>
                    <button
                      type="button"
                      aria-pressed={dateMode === 'week'}
                      className={`worklogs__view-btn${dateMode === 'week' ? ' worklogs__view-btn--active' : ''}`}
                      onClick={() => { setDateMode('week'); setPage(1); }}
                    >Week</button>
                  </div>
                )}
                <div className="worklogs__hero-entries-pill" aria-live="polite" aria-atomic="true">
                  {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} logged
                </div>
              </div>

              {/* Date Title & Count */}
              <div className="worklogs__hero-period">
                <div className="worklogs__hero-title" aria-live="polite" aria-atomic="true">
                  {period}
                </div>
                <div className="worklogs__hero-subtitle" aria-live="polite" aria-atomic="true">
                  {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} logged
                </div>
              </div>
            </div>

            {/* Right side: Flat layout of Stats & Circular Ring */}
            <div className="worklogs__hero-right">
              
              {/* Circular Progress Indicator */}
              <div className="worklogs__circular-ring">
                <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
                  <circle className="worklogs__circular-track" cx="30" cy="30" r="25" stroke="#f1f5f9" strokeWidth="6" fill="none" />
                  <circle
                    className={`worklogs__circular-progress${isOver ? ' worklogs__circular-progress--over' : ''}`}
                    cx="30"
                    cy="30"
                    r="25"
                    stroke={barColor}
                    strokeWidth="6"
                    fill="none"
                    strokeDasharray={157.08}
                    strokeDashoffset={157.08 - (pct / 100) * 157.08}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="worklogs__circular-val">
                  {Math.round(pct)}%
                </div>
              </div>

              {/* Vertical Separator */}
              <div className="worklogs__hero-divider" />

              {/* LOGGED STAT (Primary Highlight Metric) */}
              <div className="worklogs__hero-stat worklogs__hero-stat--logged">
                <div className="worklogs__stat-label">
                  LOGGED
                </div>
                <div className="worklogs__stat-val worklogs__stat-val--primary">
                  {totalHours.toFixed(1)}<span className="worklogs__stat-unit worklogs__stat-unit--primary">h</span>
                </div>
              </div>

              {/* TARGET STAT */}
              <div className="worklogs__hero-stat worklogs__hero-stat--target">
                <div className="worklogs__stat-label">
                  TARGET
                </div>
                <div className="worklogs__stat-val worklogs__stat-val--target">
                  {target.toFixed(1)}<span className="worklogs__stat-unit worklogs__stat-unit--target">h</span>
                </div>
              </div>

              {/* REMAINING / OVER STAT */}
              <div className={`worklogs__hero-stat ${isOver ? 'worklogs__hero-stat--over' : 'worklogs__hero-stat--remaining'}`}>
                <div className="worklogs__stat-label">
                  <span className="worklogs__stat-label-desktop">{isOver ? 'OVER TARGET' : 'REMAINING'}</span>
                  <span className="worklogs__stat-label-mobile">{isOver ? 'OVER' : 'LEFT'}</span>
                </div>
                <div className={`worklogs__stat-val ${isOver ? 'worklogs__stat-val--over' : 'worklogs__stat-val--remaining'}`}>
                  {isOver ? `+${(totalHours - target).toFixed(1)}` : remaining.toFixed(1)}<span className={`worklogs__stat-unit ${isOver ? 'worklogs__stat-unit--over' : 'worklogs__stat-unit--remaining'}`}>h</span>
                </div>
              </div>

            </div>

            <button
              type="button"
              className="btn btn--primary worklogs__log-task-btn worklogs__log-task-btn--mobile"
              onClick={() => { setEditingLog(null); setIsReadOnlyDrawer(false); setShowDrawer(true); }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M8 2.5v11M2.5 8h11" />
              </svg>
              <span>Log Task</span>
            </button>
          </div>
        );
      })()}

      {/* ── Offline & Sync Queue Status Banner ── */}
      {(!isOnline || totalUnsyncedCount > 0) && (
        <div
          className={`worklogs__sync-banner${
            failedCount > 0
              ? ' worklogs__sync-banner--error'
              : !isOnline
              ? ' worklogs__sync-banner--offline'
              : ' worklogs__sync-banner--pending'
          }`}
          role="region"
          aria-label="Offline and sync queue status"
        >
          <div className="worklogs__sync-banner-main">
            <div className="worklogs__sync-banner-info">
              <span className="worklogs__sync-banner-dot" aria-hidden="true" />
              <div>
                <div className="worklogs__sync-banner-title">
                  {!isOnline
                    ? 'You are working offline'
                    : isSyncing
                    ? 'Syncing queued offline entries…'
                    : failedCount > 0
                    ? `${failedCount} queued entr${failedCount === 1 ? 'y could' : 'ies could'} not be synced`
                    : `${waitingCount} offline entr${waitingCount === 1 ? 'y' : 'ies'} waiting to sync`}
                </div>
                <div className="worklogs__sync-banner-desc">
                  {!isOnline
                    ? `You can continue logging tasks offline. ${
                        totalUnsyncedCount > 0
                          ? `${totalUnsyncedCount} queued entr${totalUnsyncedCount === 1 ? 'y is' : 'ies are'} stored safely on your device and will sync automatically when your connection returns.`
                          : 'New entries will be saved locally and synced when you reconnect.'
                      }`
                    : failedCount > 0
                    ? 'Review the explanation below to edit the entry, retry sync, or sign in again. Queued entries are kept safely until resolved.'
                    : 'Your connection is active. Queued entries are removed from local storage only after the server confirms they are saved.'}
                </div>
              </div>
            </div>
            {isOnline && totalUnsyncedCount > 0 && (
              <div className="worklogs__sync-banner-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => void syncNow()}
                  disabled={isSyncing}
                >
                  {isSyncing ? 'Syncing…' : 'Sync All Now'}
                </button>
              </div>
            )}
          </div>

          {failedQueuedLogs.length > 0 && (
            <div className="worklogs__sync-failures" role="list" aria-label="Entries requiring attention">
              {failedQueuedLogs.map((item) => (
                <div key={item.clientId} className="worklogs__sync-failure-item" role="listitem">
                  <div className="worklogs__sync-failure-text">
                    <strong>{item.taskName}</strong> ({item.projectName || 'Project'} · {item.hours}h on {item.date}):{' '}
                    <span>{item.syncError || 'Sync failed. Please review or retry.'}</span>
                  </div>
                  <div className="worklogs__sync-failure-btns">
                    {item.syncErrorCode === 'AUTH_EXPIRED' ? (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => navigate('/login')}
                      >
                        Sign in again
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => {
                          const matchingRow = workLogs.find((w: any) => w.id === item.clientId) || {
                            ...item,
                            id: item.clientId,
                            isOfflineQueued: true,
                          };
                          setEditingLog(matchingRow);
                          setIsReadOnlyDrawer(false);
                          setShowDrawer(true);
                        }}
                      >
                        Edit &amp; Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => void retryEntry(item.clientId)}
                      disabled={!isOnline || isSyncing}
                    >
                      Retry Sync
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setModalConfig({
                          isOpen: true,
                          title: 'Discard Unsynced Entry',
                          message: `Discard queued offline entry "${item.taskName}"? This cannot be undone.`,
                          type: 'confirm',
                          onConfirm: () => {
                            void discardEntry(item.clientId);
                            setModalConfig(null);
                          },
                        });
                      }}
                    >
                      Discard
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Single Unified Toolbar (Search Left, View & Actions Right) ── */}
      <div className="worklogs__toolbar">
        {/* Search on Left */}
        <div className="worklogs__search">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="4.5"/><path d="M10.5 10.5L14 14"/>
          </svg>
          <input aria-label="Search tasks and tickets" type="search" placeholder="Search tasks, tickets..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        {/* Views & Actions on Right */}
        <div className="worklogs__toolbar-right">
          <div className="worklogs__view-toggle" role="group" aria-label="Work log view">
            <button
              type="button"
              aria-pressed={view === 'list'}
              className={`worklogs__view-btn${view === 'list' ? ' worklogs__view-btn--active' : ''}`}
              onClick={() => setView('list')}
            >Task Log</button>
            <button
              type="button"
              aria-pressed={view === 'grid'}
              className={`worklogs__view-btn${view === 'grid' ? ' worklogs__view-btn--active' : ''}`}
              onClick={() => { setView('grid'); setDateMode('week'); }}
            >Weekly Grid</button>
          </div>
          <button
            type="button"
            className="btn btn--secondary worklogs__summary-btn"
            onClick={() => setShowWeeklySummaryModal(true)}
            title="Generate an editable AI weekly summary draft for the selected week"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="15" height="15" aria-hidden="true">
              <path d="M8 1.5l1.6 3.9L13.5 7l-3.9 1.6L8 12.5 6.4 8.6 2.5 7l3.9-1.6L8 1.5z" strokeLinejoin="round" />
            </svg>
            <span>Draft weekly summary</span>
          </button>
          <button
            type="button"
            className="btn btn--ghost worklogs__submit-week-btn"
            onClick={handleSubmitWeek}
            disabled={submitWeekMutation.isPending || isSubmitBlockedByOffline || isSubmitBlockedByUnsynced}
            title={submitBlockReason || 'Submit this week’s timesheet for manager approval'}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M14 2L2 7l4 2 2 4 6-11z"/><path d="M6 9l3 3"/>
            </svg>
            {submitWeekMutation.isPending
              ? 'Submitting…'
              : isSubmitBlockedByOffline
              ? 'Submit Week (Online Only)'
              : isSubmitBlockedByUnsynced
              ? `Submit Week (${selectedWeekUnsyncedLogs.length} Unsynced)`
              : 'Submit Week'}
          </button>
        </div>
      </div>

      {/* ── LIST VIEW ── */}
      {/* ── LIST VIEW ── */}
      {view === 'list' ? (
        <div className="wl-panel">
          {isFetching && !isLoading && (
            <div className="wl-panel__updating-bar">
              <LoadingSpinner inline size="sm" /> Updating task list…
            </div>
          )}
          {/* Column headers */}
          <div className="wl-panel__table" role="table" aria-label="Logged work tasks">
          <div role="rowgroup">
          <div className="wl-panel__header" role="row">
            <div className="wl-panel__col wl-panel__col--task" role="columnheader">TASK</div>
            <div className="wl-panel__col wl-panel__col--project" role="columnheader">PROJECT</div>
            <div className="wl-panel__col wl-panel__col--desc" role="columnheader">DESC</div>
            <div className="wl-panel__col wl-panel__col--hours" role="columnheader">HOURS</div>
            <div className="wl-panel__col wl-panel__col--date" role="columnheader">DATE</div>
            <div className="wl-panel__col wl-panel__col--status-sm" role="columnheader">APPROVAL</div>
            <div className="wl-panel__col wl-panel__col--status-md" role="columnheader">PROGRESS</div>
            <div className="wl-panel__col wl-panel__col--actions" role="columnheader">ACTIONS</div>
          </div>
          </div>

          {/* Rows */}
          <div className="wl-panel__list" role="rowgroup">
            {paginated.map((log: any) => {
              const color = projColor(log.projectName || '');
              const isLocked = log.status === 'Approved' || log.status === 'Rejected' || log.timesheetStatus === 'Approved' || log.timesheetStatus === 'Rejected';
              return (
                <div key={log.id} className="wl-panel__row" role="row">

                  {/* Task (First Column) */}
                  <div className="wl-panel__col wl-panel__col--task" role="cell">
                    <button
                      type="button"
                      className="wl-panel__task-name wl-panel__task-name--link"
                      aria-label={`${isLocked ? 'View' : 'Edit'} ${log.taskName}`}
                      onClick={() => {
                        setEditingLog(log);
                        setIsReadOnlyDrawer(isLocked);
                        setShowDrawer(true);
                      }}
                      title={log.taskName}
                    >
                      {log.taskName}
                    </button>
                    {log.isOfflineQueued && log.syncError && (
                      <div className="wl-panel__sync-error-note" role="alert">
                        <span>{log.syncError}</span>
                        {isOnline && (
                          <button
                            type="button"
                            className="wl-panel__sync-retry-inline"
                            onClick={() => void retryEntry(log.clientId || log.id)}
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Project (Second Column) */}
                  <div className="wl-panel__col wl-panel__col--project" role="cell">
                    <span className="wl-panel__mobile-label">Project</span>
                    <div className="wl-panel__project-meta">
                      <span className="wl-panel__proj-name">{log.projectName || 'General'}</span>
                    </div>
                  </div>

                  {/* Description Column (Icon Only) */}
                  <div className="wl-panel__col wl-panel__col--desc" role="cell">
                    <button
                      type="button"
                      className="wl-panel__desc-btn"
                      onClick={() => setViewDescLog(log)}
                      aria-label={`View description for ${log.taskName}`}
                      title="View task description"
                    >
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 8s3-4.5 7-4.5 7 4.5 7 4.5-3 4.5-7 4.5-7-4.5-7-4.5z" />
                        <circle cx="8" cy="8" r="2" />
                      </svg>
                    </button>
                  </div>

                  {/* Hours */}
                  <div className="wl-panel__col wl-panel__col--hours" role="cell">
                    <span className="wl-panel__mobile-label">Hours</span>
                    <span className="wl-panel__hours">{log.hours}h</span>
                  </div>

                  {/* Date */}
                  <div className="wl-panel__col wl-panel__col--date" role="cell">
                    <span className="wl-panel__mobile-label">Date</span>
                    <span className="wl-panel__date">
                      {log.date
                        ? new Date(String(log.date).split('T')[0] + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                        : formatDisplayDate(selectedDate)}
                    </span>
                  </div>

                  {/* Approval Status */}
                  <div className="wl-panel__col wl-panel__col--status-sm" role="cell">
                    <span className="wl-panel__mobile-label">Approval</span>
                    <Badge variant={statusVariant(log.timesheetStatus || 'Pending')}>{log.timesheetStatus || 'Pending'}</Badge>
                  </div>

                  {/* Task Status */}
                  <div className="wl-panel__col wl-panel__col--status-md" role="cell">
                    <span className="wl-panel__mobile-label">Progress</span>
                    {(() => {
                      const s = (log.taskStatus || log.status || 'In Progress') as string;
                      const display = s === 'Approved' || s === 'Rejected' ? 'In Progress' : s;
                      const variant = display === 'Completed' ? 'completed' : display === 'In Progress' ? 'in-progress' : 'other';
                      return (
                        <span className={`wl-panel__task-status wl-panel__task-status--${variant}`}>
                          <span className={`wl-panel__task-status-dot wl-panel__task-status-dot--${variant}`} />
                          {display}
                        </span>
                      );
                    })()}
                  </div>

                  {/* Actions */}
                  <div className="wl-panel__col wl-panel__col--actions" role="cell">
                    <div className="wl-panel__actions">
                      <button
                        type="button"
                        className="wl-panel__edit-btn"
                        onClick={() => { setEditingLog(log); setIsReadOnlyDrawer(false); setShowDrawer(true); }}
                        aria-label={`Edit ${log.taskName}`}
                        title="Edit timesheet entry"
                      >
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M11.06 1.94a1.5 1.5 0 0 1 2.12 2.12L4.5 12.73 1.5 13.5l.77-3L11.06 1.94z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="wl-panel__delete-btn"
                        aria-label={`Delete ${log.taskName}`}
                        onClick={() => {
                          setModalConfig({
                            isOpen: true,
                            title: 'Confirm Delete',
                            message: `Delete timesheet entry "${log.taskName}"?`,
                            type: 'confirm',
                            onConfirm: () => {
                              if (log.isOfflineQueued) {
                                void discardEntry(log.clientId || log.id);
                              } else {
                                deleteWorkLogMutation.mutate(log.id);
                              }
                              setModalConfig(null);
                            }
                          });
                        }}
                        title="Delete timesheet entry"
                      >
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M2.5 4h11" />
                          <path d="M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4" />
                          <path d="M3.5 4l.8 9.2a1.5 1.5 0 0 0 1.5 1.3h4.4a1.5 1.5 0 0 0 1.5-1.3L12.5 4" />
                          <path d="M6.5 7v4.5" />
                          <path d="M9.5 7v4.5" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="wl-panel__empty" role="row">
                <div role="cell">
                  <EmptyState
                    icon="timesheets"
                    title={`No timesheet entries found for ${dateMode === 'day' ? formatDisplayDate(selectedDate) : dateNavLabel}`}
                    subtitle="Log a task to start tracking your hours for this period."
                    action={{
                      label: `+ Log Task for ${dateMode === 'day' ? formatDisplayDate(selectedDate) : 'This Week'}`,
                      onClick: () => { setEditingLog(null); setIsReadOnlyDrawer(false); setShowDrawer(true); },
                    }}
                  />
                </div>
              </div>
            )}
          </div>
          </div>
          <Pagination
            currentPage={page}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
            alwaysShow={true}
          />
        </div>

      ) : (
        /* ── WEEKLY GRID VIEW ── */
        <div className="worklogs__grid">
            <table className="worklogs__grid-table">
              <caption className="sr-only">Weekly work hours grouped by project and date</caption>
            <thead>
              <tr>
                <th scope="col" className="worklogs__grid-th worklogs__grid-th--proj">PROJECT</th>
                {gridDays.map((d, i) => (
                  <th scope="col" key={d.dateStr} className={`worklogs__grid-th worklogs__grid-th--day ${d.dateStr === selectedDate ? 'worklogs__grid-col--active' : ''}`}>
                    <span className="worklogs__grid-day-name">{d.name}</span>
                    <span className="worklogs__grid-day-date">{d.label}</span>
                  </th>
                ))}
                <th scope="col" className="worklogs__grid-th worklogs__grid-th--total">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {displayedProjects.map((p: { id: string; name: string }) => {
                const weekDateSet = new Set(gridDays.map(d => d.dateStr));
                const logs = workLogs.filter(
                  (l: { projectId: string; date?: string }) =>
                    l.projectId === p.id && l.date && weekDateSet.has(String(l.date).split('T')[0])
                );
                const rowTotal = logs.reduce((s: number, l: { hours: number }) => s + (l.hours || 0), 0);
                return (
                  <tr key={p.id} className="worklogs__grid-row">
                    <td className="worklogs__grid-td worklogs__grid-td--proj">
                      <div className="worklogs__grid-proj-info">
                        <div className="worklogs__grid-proj-meta">
                          <span
                            className="worklogs__grid-proj-dot"
                            style={{ backgroundColor: projColor(p.name) }}
                          />
                          <Link
                            className="worklogs__grid-proj-name"
                            to={`/projects/${p.id}`}
                          >
                            {p.name}
                          </Link>
                        </div>
                        {role !== 'manager' && (
                          <button
                            type="button"
                            className="worklogs__grid-remove-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveProject(p.id);
                            }}
                            title="Remove project row"
                            aria-label={`Remove ${p.name} row`}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                    {gridDays.map((day, i) => {
                      const dayLogs = logs.filter((l: any) => l.date && String(l.date).split('T')[0] === day.dateStr);
                      const h = dayLogs.reduce((acc: number, l: any) => acc + (l.hours || 0), 0);
                      return (
                        <td
                          key={day.dateStr}
                          className={`worklogs__grid-td worklogs__grid-td--day ${day.dateStr === selectedDate ? 'worklogs__grid-col--active' : ''}`}
                        >
                          {h > 0 ? (
                            <button
                              type="button"
                              className="worklogs__grid-hours worklogs__grid-hours--link"
                              aria-label={`Open ${h} hours of work on ${formatDisplayDate(day.dateStr)}`}
                              title="Click to edit task log"
                              onClick={() => {
                                const found = dayLogs[0];
                                if (found) {
                                  setEditingLog(found);
                                  setShowDrawer(true);
                                }
                              }}
                            >{Number.isInteger(h) ? h : h.toFixed(1)}</button>
                          ) : (
                            <button
                              type="button"
                              className={`worklogs__grid-dash ${day.dateStr > todayStr ? 'worklogs__grid-dash--disabled' : 'worklogs__grid-dash--clickable'}`}
                              aria-label={day.dateStr > todayStr ? `Cannot log time for ${formatDisplayDate(day.dateStr)}` : `Log time for ${formatDisplayDate(day.dateStr)}`}
                              title={day.dateStr > todayStr ? 'Cannot log tasks for future dates' : 'Click to log task for this date'}
                              onClick={() => {
                                if (day.dateStr > todayStr) {
                                  setModalConfig({
                                    isOpen: true,
                                    title: 'Invalid Date',
                                    message: 'Cannot log tasks for future dates.',
                                    type: 'alert',
                                    onConfirm: () => setModalConfig(null)
                                  });
                                  return;
                                }
                                setSelectedDate(day.dateStr);
                                setEditingLog(null);
                                setDrawerDefaultProject(p.id);
                                setIsReadOnlyDrawer(false);
                                setShowDrawer(true);
                              }}
                            >–</button>
                          )}
                        </td>
                      );
                    })}
                    <td className="worklogs__grid-td worklogs__grid-td--total">
                      <span className="worklogs__grid-total-val">{rowTotal.toFixed(1)}h</span>
                    </td>
                  </tr>
                );
              })}

              {/* Add project row */}
              {role !== 'manager' && (
                <tr className="worklogs__grid-add-row">
                  <td colSpan={9} className="worklogs__grid-add-td">
                    <div className="worklogs__grid-add-wrapper">
                      <button
                        type="button"
                        className="worklogs__grid-add-btn"
                        onClick={() => setShowAddMenu(!showAddMenu)}
                        aria-expanded={showAddMenu}
                        aria-controls="worklog-project-options"
                      >
                        <span className="worklogs__grid-add-icon">+</span> Add project row
                      </button>
                      {showAddMenu && (
                        <div id="worklog-project-options" className="worklogs__grid-dropdown" role="group" aria-label="Available projects">
                          {unaddedProjects.length > 0 ? (
                            unaddedProjects.map((p: any) => (
                              <button
                                type="button"
                                key={p.id}
                                className="worklogs__grid-dropdown-item"
                                aria-label={`Add ${p.name} to weekly grid`}
                                onClick={() => {
                                  handleAddProject(p.id);
                                  setShowAddMenu(false);
                                }}
                              >
                                <span
                                  className="worklogs__grid-dropdown-dot"
                                  style={{ backgroundColor: projColor(p.name) }}
                                />
                                {p.name}
                              </button>
                            ))
                          ) : (
                            <div className="worklogs__grid-dropdown-empty">All available projects added</div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="worklogs__grid-footer-row">
                <td className="worklogs__grid-td worklogs__grid-td--footer-label">DAILY TOTAL</td>
                {gridDays.map((day, i) => {
                  const dayTotal = filtered
                    .filter((l: any) => l.date && String(l.date).split('T')[0] === day.dateStr)
                    .reduce((acc: number, l: any) => acc + (l.hours || 0), 0);
                  return (
                    <td
                      key={day.dateStr}
                      className={`worklogs__grid-td worklogs__grid-td--footer-day ${day.dateStr === selectedDate ? 'worklogs__grid-col--active' : ''}`}
                    >
                      {dayTotal > 0 ? (
                        <span className="worklogs__grid-footer-val">{dayTotal.toFixed(1)}h</span>
                      ) : (
                        <span className="worklogs__grid-dash">–</span>
                      )}
                    </td>
                  );
                })}
                <td className="worklogs__grid-td worklogs__grid-td--footer-total">
                  <span className="worklogs__grid-footer-grand">{totalHours.toFixed(1)}h</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {showDrawer && (
        <LogTaskDrawer
          editingLog={editingLog}
          defaultDate={selectedDate}
          defaultProject={drawerDefaultProject}
          isReadOnly={isReadOnlyDrawer}
          onClose={() => {
            setShowDrawer(false);
            setEditingLog(null);
            setDrawerDefaultProject(undefined);
          }}
        />
      )}

      {viewDescLog && (
        <TaskDescriptionModal
          log={viewDescLog}
          onClose={() => setViewDescLog(null)}
        />
      )}

      {showWeeklySummaryModal && (
        <WeeklySummaryModal
          weekStart={selectedWeekRange.start}
          weekEnd={selectedWeekRange.end}
          weekLabel={formatWeekRangeLabel(selectedWeekRange.start, selectedWeekRange.end)}
          entries={selectedWeekLogs.map((l: any) => ({
            projectName: l.projectName || 'Internal Task',
            taskName: l.taskName,
            taskDescription: l.taskDescription || l.description || '',
            hours: Number(l.hours) || 0,
            date: String(l.date || '').split('T')[0],
            taskStatus: l.taskStatus || l.status,
            isOfflineQueued: Boolean(l.isOfflineQueued),
          }))}
          isOnline={isOnline}
          onClose={() => setShowWeeklySummaryModal(false)}
        />
      )}

      {modalConfig && modalConfig.isOpen && (
        <ConfirmModal
          title={modalConfig.title}
          message={modalConfig.message}
          type={modalConfig.type}
          onConfirm={modalConfig.onConfirm}
          onCancel={() => setModalConfig(null)}
        />
      )}
    </div>
  );
};

