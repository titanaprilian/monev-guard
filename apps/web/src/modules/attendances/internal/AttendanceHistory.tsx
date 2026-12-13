import { useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAttendanceRange, useTodayAttendance } from './useAttendanceData';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

interface AttendanceMonth {
  year: number;
  month: number;
}

function currentJakartaDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function monthFromDate(date: string): AttendanceMonth {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)) - 1,
  };
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftMonth(month: AttendanceMonth, amount: number): AttendanceMonth {
  const date = new Date(Date.UTC(month.year, month.month + amount, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

function formatMonth(month: AttendanceMonth): string {
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(month.year, month.month, 1)));
}

function monthRange(month: AttendanceMonth) {
  const startDate = formatDate(month.year, month.month, 1);
  const endDay = new Date(
    Date.UTC(month.year, month.month + 1, 0)
  ).getUTCDate();
  return { startDate, endDate: formatDate(month.year, month.month, endDay) };
}

function calendarWeeks(month: AttendanceMonth): Array<Array<number | null>> {
  const daysInMonth = new Date(
    Date.UTC(month.year, month.month + 1, 0)
  ).getUTCDate();
  const firstWeekday = new Date(
    Date.UTC(month.year, month.month, 1)
  ).getUTCDay();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % WEEKDAY_LABELS.length !== 0) cells.push(null);
  return Array.from(
    { length: cells.length / WEEKDAY_LABELS.length },
    (_, index) =>
      cells.slice(
        index * WEEKDAY_LABELS.length,
        (index + 1) * WEEKDAY_LABELS.length
      )
  );
}

function formatCalendarDate(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  PRESENT: 'Present',
  ABSENT: 'Absent',
  ON_LEAVE: 'On leave',
  PERMIT: 'Permit',
  SICK: 'Sick',
};

const APPROVAL_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: 'Submitted',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

function formatEnumLabel(
  value: string,
  overrides: Record<string, string>
): string {
  const normalized = value.trim().toUpperCase();
  if (overrides[normalized]) return overrides[normalized];
  return normalized
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function formatAttendanceStatus(status: string): string {
  return formatEnumLabel(status, ATTENDANCE_STATUS_LABELS);
}

function formatApprovalStatus(status: string | null | undefined): string {
  if (!status) return 'Not reviewed';
  return formatEnumLabel(status, APPROVAL_STATUS_LABELS);
}

const ATTENDANCE_STATUS_BADGE_CLASSES: Record<string, string> = {
  PRESENT:
    'border-[var(--success)]/30 bg-[var(--success)]/10 text-[var(--success)]',
  ABSENT: 'border-[var(--error)]/30 bg-[var(--error)]/10 text-[var(--error)]',
  ON_LEAVE:
    'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]',
  PERMIT:
    'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]',
  SICK: 'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]',
};

function AttendanceStatusBadge({ status }: { status: string }) {
  const colorClass =
    ATTENDANCE_STATUS_BADGE_CLASSES[status.toUpperCase()] ??
    'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-xs font-medium ${colorClass}`}
    >
      <AttendanceStatusMarker status={status} />
      <span>{formatAttendanceStatus(status)}</span>
    </span>
  );
}

function AttendanceStatusMarker({
  status,
  selected = false,
}: {
  status: string;
  selected?: boolean;
}) {
  const normalized = status.toUpperCase();
  const selectedRing = selected ? 'ring-2 ring-[var(--primary-fg)]' : '';

  if (normalized === 'PRESENT') {
    return (
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full bg-[var(--success)] ${selectedRing}`}
      />
    );
  }
  if (normalized === 'ABSENT') {
    return (
      <span
        aria-hidden="true"
        className={`size-1.5 rotate-45 rounded-[1px] bg-[var(--error)] ${selectedRing}`}
      />
    );
  }
  if (
    normalized === 'ON_LEAVE' ||
    normalized === 'PERMIT' ||
    normalized === 'SICK'
  ) {
    return (
      <span
        aria-hidden="true"
        className={`h-1 w-2.5 rounded-full bg-[var(--warning)] ${selectedRing}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`size-1.5 rounded-full border-[1.5px] ${
        selected
          ? 'border-[var(--primary-fg)] bg-[var(--primary-fg)]'
          : 'border-[var(--primary)] bg-transparent'
      }`}
    />
  );
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString('en-GB', {
    timeZone: JAKARTA_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function attendanceCheckInTime(attendance: MagangHubAttendance): string | null {
  return attendance.checkInTime ?? attendance.createdAt;
}

function AttendanceDetails({
  attendance,
}: {
  attendance: MagangHubAttendance;
}) {
  return (
    <section
      className="mt-3 border-t border-c pt-3"
      aria-label="Attendance details"
    >
      <dl className="grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Status</dt>
          <dd className="mt-0.5 text-sm text-fg">
            <AttendanceStatusBadge status={attendance.status} />
          </dd>
        </div>
        <DetailRow
          label="Approval status"
          value={formatApprovalStatus(attendance.approvalStatus)}
        />
        <DetailRow
          label="Check-in time"
          value={formatTimestamp(attendanceCheckInTime(attendance))}
        />
        <DetailRow
          label="Check-out time"
          value={formatTimestamp(attendance.checkOutTime)}
        />
        <DetailRow label="Leave reason" value={attendance.leaveReason ?? '—'} />
        <DetailRow label="Notes" value={attendance.notes ?? '—'} />
      </dl>
    </section>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm text-fg">{value}</dd>
    </div>
  );
}

function RefreshButton({
  isLoading,
  onRefresh,
}: {
  isLoading: boolean;
  onRefresh: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onRefresh}
      disabled={isLoading}
      aria-busy={isLoading}
    >
      <RefreshCw
        size={14}
        strokeWidth={2}
        className={isLoading ? 'animate-spin' : undefined}
        aria-hidden="true"
      />
      {isLoading ? 'Refreshing...' : 'Refresh'}
    </Button>
  );
}

function AttendanceErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p role="alert" className="text-sm text-[var(--error)]">
        {message}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function AttendanceHistory() {
  const [month, setMonth] = useState(() => monthFromDate(currentJakartaDate()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const today = currentJakartaDate();
  const currentMonth = monthFromDate(today);
  const { startDate, endDate } = monthRange(month);
  const { state, refresh } = useAttendanceRange(startDate, endDate);
  const dayButtons = useRef(new Map<string, HTMLButtonElement>());
  const lastSelectedDate = useRef<string | null>(null);
  const recordsByDate = useMemo(() => {
    if (state.status !== 'ready') return new Map<string, MagangHubAttendance>();
    return new Map<string, MagangHubAttendance>(
      state.data.map((record) => [record.date, record])
    );
  }, [state]);
  const weeks = calendarWeeks(month);
  const isCurrentMonth =
    month.year === currentMonth.year && month.month === currentMonth.month;
  const selectedAttendance = selectedDate
    ? recordsByDate.get(selectedDate)
    : undefined;

  const selectMonth = (amount: number) => {
    setMonth((current) => shiftMonth(current, amount));
    setSelectedDate(null);
  };

  const openDay = (date: string) => {
    lastSelectedDate.current = date;
    setSelectedDate(date);
  };

  return (
    <section
      aria-labelledby="attendance-history-heading"
      className="bg-card border border-c rounded"
    >
      <div className="px-4 py-3 border-b border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2
            id="attendance-history-heading"
            className="text-sm font-medium text-fg"
          >
            Attendance history
          </h2>
          <p className="text-xs text-muted">Read-only records from Monev.</p>
        </div>
        <RefreshButton
          isLoading={state.status === 'loading'}
          onRefresh={() => void refresh()}
        />
      </div>

      <div className="px-4 py-3 border-b border-c flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Previous month"
          onClick={() => selectMonth(-1)}
        >
          <ChevronLeft size={15} aria-hidden="true" />
          Previous
        </Button>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium text-fg" aria-live="polite">
            {formatMonth(month)}
          </h3>
          {!isCurrentMonth && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMonth(currentMonth);
                setSelectedDate(null);
              }}
            >
              Today
            </Button>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Next month"
          onClick={() => selectMonth(1)}
          disabled={isCurrentMonth}
        >
          Next
          <ChevronRight size={15} aria-hidden="true" />
        </Button>
      </div>

      <div className="p-4 space-y-3">
        {state.status === 'loading' && (
          <p role="status" aria-busy="true" className="text-xs mono text-muted">
            Loading attendance history...
          </p>
        )}
        {state.status === 'error' && (
          <AttendanceErrorState
            message={state.message}
            onRetry={() => void refresh()}
          />
        )}
        <table
          aria-label={`${formatMonth(month)} attendance calendar`}
          aria-busy={state.status === 'loading'}
          className="w-full table-fixed border-collapse"
        >
          <thead>
            <tr>
              {WEEKDAY_LABELS.map((weekday) => (
                <th
                  key={weekday}
                  scope="col"
                  className="border-b border-c px-1 py-2 text-center text-xs font-medium text-muted"
                >
                  {weekday}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, weekIndex) => (
              <tr key={weekIndex}>
                {week.map((day, weekdayIndex) => {
                  if (day === null) {
                    return (
                      <td
                        key={`empty-${weekIndex}-${weekdayIndex}`}
                        aria-hidden="true"
                        className="border-b border-c p-0"
                      >
                        <div className="h-12 sm:h-14" />
                      </td>
                    );
                  }

                  const date = formatDate(month.year, month.month, day);
                  const attendance = recordsByDate.get(date);
                  const isToday = date === today;
                  const isSelected = selectedDate === date;
                  const statusLabel =
                    state.status === 'loading'
                      ? 'attendance loading'
                      : state.status === 'error'
                        ? 'attendance unavailable'
                        : attendance
                          ? formatAttendanceStatus(attendance.status)
                          : 'no attendance record';
                  const dateLabel = formatCalendarDate(date);
                  const todayRingClass = isToday
                    ? isSelected
                      ? 'ring-2 ring-inset ring-[var(--primary-fg)] font-semibold'
                      : 'ring-2 ring-inset ring-[var(--primary)] font-semibold'
                    : '';

                  return (
                    <td key={date} className="border-b border-c p-0 align-top">
                      <button
                        ref={(element) => {
                          if (element) dayButtons.current.set(date, element);
                          else dayButtons.current.delete(date);
                        }}
                        type="button"
                        aria-label={`${dateLabel}, ${statusLabel}`}
                        aria-current={isToday ? 'date' : undefined}
                        aria-pressed={isSelected}
                        onClick={() => openDay(date)}
                        className={`flex h-12 w-full flex-col items-center justify-center gap-1 text-xs focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-14 ${isSelected ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'text-fg hover:bg-[var(--hover)]'} ${todayRingClass}`}
                      >
                        <time dateTime={date}>{day}</time>
                        {attendance && (
                          <AttendanceStatusMarker
                            status={attendance.status}
                            selected={isSelected}
                          />
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div
          role="group"
          aria-label="Attendance status legend"
          className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted"
        >
          <span className="inline-flex items-center gap-1.5">
            <AttendanceStatusMarker status="PRESENT" />
            Present
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AttendanceStatusMarker status="ABSENT" />
            Absent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AttendanceStatusMarker status="ON_LEAVE" />
            Leave, permit, or sick
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AttendanceStatusMarker status="OTHER" />
            Other
          </span>
        </div>
        {state.status === 'ready' && recordsByDate.size === 0 && (
          <p className="text-sm text-muted">
            No attendance records for this month.
          </p>
        )}
      </div>

      <Dialog
        open={selectedDate !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedDate(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const date = lastSelectedDate.current;
            if (date) dayButtons.current.get(date)?.focus();
          }}
        >
          {selectedDate && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8 text-left">
                  Attendance for {formatCalendarDate(selectedDate)}
                </DialogTitle>
                <DialogDescription>
                  Read-only attendance information from Monev.
                </DialogDescription>
              </DialogHeader>
              {state.status === 'loading' && (
                <p
                  role="status"
                  aria-busy="true"
                  className="text-sm text-muted"
                >
                  Loading attendance details...
                </p>
              )}
              {state.status === 'error' && (
                <AttendanceErrorState
                  message={state.message}
                  onRetry={() => void refresh()}
                />
              )}
              {state.status === 'ready' && selectedAttendance && (
                <AttendanceDetails attendance={selectedAttendance} />
              )}
              {state.status === 'ready' && !selectedAttendance && (
                <p className="text-sm text-muted">
                  No attendance record for this date.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function TodayAttendanceCard() {
  const { state, refresh } = useTodayAttendance();

  return (
    <section
      aria-labelledby="today-attendance-heading"
      className="bg-card border border-c rounded"
    >
      <div className="px-4 py-3 border-b border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2
          id="today-attendance-heading"
          className="text-sm font-medium text-fg"
        >
          Today’s attendance
        </h2>
        <RefreshButton
          isLoading={state.status === 'loading'}
          onRefresh={() => void refresh()}
        />
      </div>
      <div className="p-4">
        {state.status === 'loading' && (
          <p role="status" aria-busy="true" className="text-xs mono text-muted">
            Checking Monev...
          </p>
        )}
        {state.status === 'error' && (
          <AttendanceErrorState
            message={state.message}
            onRetry={() => void refresh()}
          />
        )}
        {state.status === 'ready' && <TodayStatusContent status={state.data} />}
      </div>
    </section>
  );
}

function TodayStatusContent({ status }: { status: TodayAttendanceStatus }) {
  switch (status.status) {
    case 'already_absent':
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-fg">Attendance recorded</p>
            <AttendanceStatusBadge status={status.attendance.status} />
          </div>
          <p className="text-xs text-muted">
            Check-in {formatTimestamp(attendanceCheckInTime(status.attendance))}
          </p>
        </div>
      );
    case 'not_yet_absent':
      return (
        <p className="text-sm text-fg">
          No attendance recorded yet. Scheduled clock-in is{' '}
          <span className="mono tabular-nums">{status.clockInTime} WIB</span>.
        </p>
      );
    case 'off_day':
      return (
        <p className="text-sm text-fg">
          Today is your scheduled off-day ({status.weekday}).
        </p>
      );
    case 'holiday':
      return (
        <p className="text-sm text-fg">
          National holiday: {status.holiday.name}
        </p>
      );
    case 'unconfigured':
      if (status.reason === 'siapkerja_not_connected') {
        return (
          <div className="space-y-1.5">
            <p className="text-sm text-muted">
              Connect your SiapKerja account to load Monev attendance.
            </p>
            <Link
              to="/profile"
              className="inline-block text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
            >
              Connect SiapKerja in Account Settings
            </Link>
          </div>
        );
      }
      return (
        <p className="text-sm text-muted">
          Your SiapKerja profile is missing its participant ID.
        </p>
      );
    case 'error':
      return (
        <p role="alert" className="text-sm text-[var(--error)]">
          {status.message}
        </p>
      );
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}
