import React, { useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { Badge, statusVariant } from './Badge';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { LoadingSpinner } from './LoadingSpinner';
import { useApprovalDetails, useApproveTimesheet, useRejectTimesheet } from '../../hooks/useApprovals';
import { useAppStore } from '../../store/useAppStore';
import type { ApprovalStatus } from '../../types';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { sanitizeRichText } from '../../utils/sanitizeRichText';

interface TimesheetReviewModalProps {
  approvalId: string | null;
  readOnly?: boolean;
  onClose: () => void;
}

export const TimesheetReviewModal: React.FC<TimesheetReviewModalProps> = ({ approvalId, readOnly = false, onClose }) => {
	const dialogRef = useRef<HTMLElement>(null);
	useDialogAccessibility(dialogRef, onClose, !!approvalId);
  const { role, currentUser } = useAppStore();
  const { data, isLoading, isError, isFetching, refetch } = useApprovalDetails(approvalId);
  const approveMutation = useApproveTimesheet();
  const rejectMutation = useRejectTimesheet();

  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectTouched, setRejectTouched] = useState(false);
  const [modalConfig, setModalConfig] = useState<{ isOpen: boolean; title: string; message: string; type: 'alert' | 'confirm'; onConfirm: () => void } | null>(null);

  if (!approvalId) return null;

  const isReadOnly = readOnly || role === 'employee' || (currentUser && data?.approval?.employee?.id !== currentUser.id && role !== 'manager' && role !== 'admin' && role !== 'hr' && role !== 'ceo');

  const isRejectDisabled = !rejectReason.trim() || rejectReason.trim().length < 15 || new Set(rejectReason.trim().toLowerCase().replace(/[^a-z]/g, '').split('')).size < 3 || rejectMutation.isPending;

  const handleApprove = () => {
    setModalConfig({
      isOpen: true,
      title: 'Confirm Approval',
      message: 'Are you sure you want to approve this timesheet?',
      type: 'confirm',
      onConfirm: () => {
        setModalConfig(null);
        approveMutation.mutate(approvalId, {
          onSuccess: () => {
            setModalConfig({
              isOpen: true,
              title: 'Success',
              message: 'Timesheet successfully approved.',
              type: 'alert',
              onConfirm: () => {
                setModalConfig(null);
                onClose();
              }
            });
          },
        });
      }
    });
  };

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRejectDisabled) {
      setRejectTouched(true);
      return;
    }
    setModalConfig({
      isOpen: true,
      title: 'Confirm Rejection',
      message: 'Are you sure you want to reject this timesheet?',
      type: 'confirm',
      onConfirm: () => {
        setModalConfig(null);
        rejectMutation.mutate(
          { id: approvalId, comments: rejectReason.trim() },
          {
            onSuccess: () => {
              setModalConfig({
                isOpen: true,
                title: 'Success',
                message: 'Timesheet successfully rejected.',
                type: 'alert',
                onConfirm: () => {
                  setModalConfig(null);
                  onClose();
                }
              });
            },
          }
        );
      }
    });
  };

  const renderFieldError = (message?: string) => {
    if (!message) return null;
    return (
      <div className="review-modal__field-error">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 5v3.5M8 11h.01" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{message}</span>
      </div>
    );
  };

  return (
    <div className="drawer-overlay review-modal__overlay" onClick={onClose}>
      <section
        ref={dialogRef}
        className="drawer-panel review-modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="timesheet-review-title"
        aria-describedby="timesheet-review-description"
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="review-modal__header">
          <div>
            <h2 id="timesheet-review-title" className="review-modal__title">Timesheet Review & Task Audit</h2>
            <div id="timesheet-review-description" className="review-modal__subtitle">Examine daily distribution and individual work logs before acting</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="review-modal__close-btn"
            aria-label="Close timesheet review"
          >
            ×
          </button>
        </div>

        {/* Content Body */}
        <div className="review-modal__body">
          {isLoading ? (
            <div className="review-modal__loading">
              <LoadingSpinner message="Loading audit details for timesheet…" size="md" />
            </div>
          ) : isError || !data ? (
            <EmptyState
              icon="error"
              title="Timesheet details unavailable"
              subtitle="Could not load audit details for this timesheet."
              action={{ label: isFetching ? 'Retrying…' : 'Try again', onClick: () => void refetch() }}
              compact
            />
          ) : (
            <div className="review-modal__content">
              {/* Employee Summary Card */}
              <div className="review-modal__card">
                <div className="review-modal__card-info">
                  <Avatar initials={data.approval.employee.initials} color={data.approval.employee.color} size="lg" />
                  <div>
                    <div className="review-modal__user-name">{data.approval.employee.name}</div>
                    {data.approval.employee.designation && (
                      <div className="review-modal__user-sub">
                        {data.approval.employee.designation}
                      </div>
                    )}
                    <div className="review-modal__user-date">
                      Date: <strong>{data.approval.submittedDate || data.approval.weekStart}</strong>
                    </div>
                  </div>
                </div>
                <div className="review-modal__card-stats">
                  <Badge variant={statusVariant(data.approval.status as ApprovalStatus)}>{data.approval.status}</Badge>
                  <div>
                    <span className="review-modal__hours-val">{data.approval.hours.toFixed(1)}</span>
                    <span className="review-modal__hours-max"> / 40.0 hrs</span>
                  </div>
                </div>
              </div>

              {/* Status Comments Banner */}
              {data.approval.comments && (
                <div className={`review-modal__banner review-modal__banner--${data.approval.status === 'Rejected' ? 'rejected' : 'approved'}`}>
                  <span>💬</span>
                  <div>
                    <strong>{data.approval.status === 'Rejected' ? 'Rejection Note:' : 'Review Note:'}</strong> {data.approval.comments}
                  </div>
                </div>
              )}

              {/* Tasks Breakdown Table */}
              <div>
                <div className="review-modal__section-header">
                  <div className="review-modal__section-title">
                    <span>Logged Work Tasks</span>
                    <span className="review-modal__badge-count">
                      {data.logs.length}
                    </span>
                  </div>
                </div>

                {data.logs.length === 0 ? (
                  <div className="review-modal__empty">
                    No granular work log tasks recorded for this period. Total hours were logged directly on the timesheet.
                  </div>
                ) : (
                  <div className="review-modal__table-wrapper">
                    <table className="review-modal__table">
                      <caption className="sr-only">Work log entries for the selected timesheet</caption>
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Project</th>
                          <th scope="col">Task & Description</th>
                          <th scope="col" className="review-modal__th-right">Hours</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.logs.slice().sort((a: any, b: any) => String(a.date || '').localeCompare(String(b.date || ''))).map((log: any, idx: number) => (
                          <tr key={log.id || idx}>
                            <td>
                              {log.date ? new Date(log.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '—'}
                            </td>
                            <td>
                              <span className="review-modal__proj-chip">
                                {log.projectName}
                              </span>
                            </td>
                            <td>
                              <div className="review-modal__task-name">{log.taskName}</div>
                              {log.taskDescription && log.taskDescription.trim() && log.taskDescription !== '<p></p>' && (
                                <div
                                  className="rich-text-content review-modal__task-desc"
                                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(log.taskDescription) }}
                                />
                              )}
                            </td>
                            <td className="review-modal__td-hours">
                              {log.hours.toFixed(1)}h
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={3} className="review-modal__td-right">Total Audited Hours:</td>
                          <td className="review-modal__td-right">
                            {data.logs.reduce((acc: number, l: any) => acc + (Number(l.hours) || 0), 0).toFixed(1)}h
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Drawer Sticky Footer Action Bar */}
        <div className="review-modal__footer">
          {data && (
            isReadOnly ? (
              <div className="review-modal__readonly-bar">
                <div className="review-modal__readonly-pill">
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#2563eb" strokeWidth="1.6" aria-hidden="true">
                    <path d="M1 8s3-5.5 7-5.5S15 8 15 8s-3 5.5-7 5.5S1 8 1 8z"/>
                    <circle cx="8" cy="8" r="2.5"/>
                  </svg>
                  <span>View-Only Access · Fellow Employee Timesheet</span>
                </div>
                <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>
                  Close
                </button>
              </div>
            ) : showRejectInput ? (
              <form onSubmit={handleRejectSubmit} className="review-modal__reject-form">
                <label className="review-modal__reject-label" htmlFor="review-reject-reason">
                  Rejection Comments for Employee <span className="form-group__required">*</span>
                </label>
                <div>
                  <textarea
                    id="review-reject-reason"
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                    onBlur={() => setRejectTouched(true)}
                    placeholder="Specify required corrections or discrepancies in hours/tasks…"
                    rows={3}
                    required
                    aria-required="true"
                    aria-invalid={rejectTouched && isRejectDisabled ? 'true' : undefined}
                    aria-describedby={rejectTouched && isRejectDisabled ? 'review-reject-reason-error' : undefined}
                    className={`review-modal__textarea ${rejectTouched && !rejectReason.trim() ? 'review-modal__textarea--error' : ''}`}
                  />
                  {rejectTouched && isRejectDisabled && !rejectMutation.isPending && (
                    <div id="review-reject-reason-error" role="alert">
                      {renderFieldError(!rejectReason.trim()
                        ? 'Rejection comments are required.'
                        : rejectReason.trim().length < 15
                          ? 'Enter at least 15 characters.'
                          : 'Use a clear reason with at least three different letters.')}
                    </div>
                  )}
                </div>
                <div className="review-modal__action-row">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setShowRejectInput(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn--sm review-modal__btn-confirm-reject"
                    disabled={isRejectDisabled}
                  >
                    Confirm Rejection
                  </button>
                </div>
              </form>
            ) : (
              <div className="review-modal__action-row">
                <div className="review-modal__action-btns">
                  {/* Reject button — only shown when not already Rejected */}
                  {data.approval.status !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => setShowRejectInput(true)}
                      disabled={approveMutation.isPending || rejectMutation.isPending}
                      className="review-modal__btn-reject"
                    >
                      ✕ Reject…
                    </button>
                  )}
                  {/* Approve button — only shown when not already Approved */}
                  {data.approval.status !== 'Approved' && (
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={approveMutation.isPending || rejectMutation.isPending}
                      className="review-modal__btn-approve"
                    >
                      {approveMutation.isPending ? 'Approving…' : data.approval.status === 'Rejected' ? '✓ Approve (Overrule Rejection)' : '✓ Approve Timesheet'}
                    </button>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      </section>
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
