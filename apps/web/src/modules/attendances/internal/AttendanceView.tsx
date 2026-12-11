import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { useAttendanceRange, useTodayAttendance } from './useAttendanceData';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const JAKARTA_TIME_ZONE = 'Asia/Jakarta';
const EMPTY_RECORDS: MagangHubAttendance[] = [];

interface CalendarMonth {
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

function monthFromDate(date: string): CalendarMonth {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)) - 1,
  };
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftMonth(month: CalendarMonth, amount: number): CalendarMonth {
  const date = new Date(Date.UTC(month.year, month.month + amount, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

function formatMonth(month: CalendarMonth): string {
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(month.year, month.month, 1)));
}

function formatTimestamp(value: string | null): string {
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

function attendanceTone(status: string): string {
  switch (status.toUpperCase()) {
    case 'PRESENT':
      return 'bg-[var(--success)]';
    case 'ABSENT':
      return 'bg-[var(--error)]';
    case 'ON_LEAVE':
    case 'PERMIT':
    case 'SICK':
      return 'bg-[var(--warning)]';
    default:
      return 'bg-[var(--primary)]';
  }
}

function attendanceAbbreviation(status: string): string {
  return status.length > 3 ? status.slice(0, 3) : status;
}

function monthRange(month: CalendarMonth) {
  const startDate = formatDate(month.year, month.month, 1);
  const endDay = new Date(
    Date.UTC(month.year, month.month + 1, 0)
  ).getUTCDate();
  return { startDate, endDate: formatDate(month.year, month.month, endDay) };
}

function AttendanceDetails({
  date,
  attendance,
}: {
  date: string;
  attendance: MagangHubAttendance | undefined;
}) {
  if (!attendance) {
    return (
      <section className="bg-card border border-c rounded">
        <div className="px-4 py-3 border-b border-c">
          <h2 className="text-sm font-medium text-fg">{date}</h2>
        </div>
        <p className="px-4 py-5 text-sm text-muted">
          No attendance record for this date.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-card border border-c rounded">
      <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-fg">Attendance details</h2>
        <span className="text-xs mono text-muted">{date}</span>
      </div>
      <dl className="divide-y divide-[var(--border)]">
        <DetailRow label="Status" value={attendance.status} />
        <DetailRow
          label="Approval status"
          value={attendance.approvalStatus ?? 'Not reviewed'}
        />
        <DetailRow
          label="Check-in time"
          value={formatTimestamp(attendanceCheckInTime(attendance))}
          dateTime={attendanceCheckInTime(attendance)}
        />
        <DetailRow
          label="Check-out time"
          value={formatTimestamp(attendance.checkOutTime ?? null)}
          dateTime={attendance.checkOutTime}
        />
        <DetailRow
          label="Created at"
          value={formatTimestamp(attendance.createdAt)}
          dateTime={attendance.createdAt}
        />
        <DetailRow
          label="Reviewed at"
          value={formatTimestamp(attendance.reviewedAt)}
          dateTime={attendance.reviewedAt}
        />
        <DetailRow label="Leave reason" value={attendance.leaveReason ?? '—'} />
        <DetailRow label="Notes" value={attendance.notes ?? '—'} />
        <DetailRow
          label="Coordinates"
          value={
            attendance.latitude === null || attendance.longitude === null
              ? '—'
              : `${attendance.latitude}, ${attendance.longitude}`
          }
        />
      </dl>
      {attendance.dailyLog?.activity && (
        <div className="px-4 py-3 border-t border-c">
          <p className="text-xs mono text-muted uppercase tracking-wide mb-1">
            Daily log
          </p>
          <p className="text-sm text-fg">{attendance.dailyLog.activity}</p>
        </div>
      )}
    </section>
  );
}

function DetailRow({
  label,
  value,
  dateTime,
}: {
  label: string;
  value: string;
  dateTime?: string | null;
}) {
  return (
    <div className="px-4 py-2.5 grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] gap-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm text-fg mono break-words">
        {dateTime ? <time dateTime={dateTime}>{value}</time> : value}
      </dd>
    </div>
  );
}

function AttendanceErrorState({
  message,
  onRetry,
  className = '',
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div
      className={`${className} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
    >
      <p role="alert" className="text-sm text-[var(--error)]">
        {message}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function AttendanceView() {
  const [month, setMonth] = useState(() => monthFromDate(currentJakartaDate()));
  const [selectedDate, setSelectedDate] = useState(currentJakartaDate);
  const { startDate, endDate } = monthRange(month);
  const { state, refresh } = useAttendanceRange(startDate, endDate);
  const records = state.status === 'ready' ? state.data : EMPTY_RECORDS;
  const recordsByDate = useMemo(
    () => new Map(records.map((record) => [record.date, record])),
    [records]
  );
  const selectedAttendance = recordsByDate.get(selectedDate);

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

  const selectMonth = (amount: number) => {
    const nextMonth = shiftMonth(month, amount);
    setMonth(nextMonth);
    setSelectedDate(formatDate(nextMonth.year, nextMonth.month, 1));
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b-2 border-c">
        <div>
          <h1 className="text-lg font-semibold text-fg">Attendance history</h1>
          <p className="text-xs text-muted">
            Review your Monev attendance records by month.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refresh()}
          disabled={state.status === 'loading'}
          aria-busy={state.status === 'loading'}
        >
          <RefreshCw
            size={14}
            strokeWidth={2}
            className={state.status === 'loading' ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {state.status === 'loading' ? 'Refreshing...' : 'Refresh'}
        </Button>
      </header>

      <section className="bg-card border border-c rounded">
        <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Previous month"
            onClick={() => selectMonth(-1)}
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </Button>
          <h2 className="text-sm font-medium text-fg" aria-live="polite">
            {formatMonth(month)}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Next month"
            onClick={() => selectMonth(1)}
          >
            <ChevronRight size={15} aria-hidden="true" />
          </Button>
        </div>

        {state.status === 'loading' && (
          <p
            role="status"
            aria-busy="true"
            className="p-4 text-xs mono text-muted"
          >
            Loading attendance history...
          </p>
        )}
        {state.status === 'error' && (
          <AttendanceErrorState
            message={state.message}
            onRetry={() => void refresh()}
            className="p-4"
          />
        )}
        {state.status === 'ready' && (
          <div className="p-3 sm:p-4">
            <div
              className="grid grid-cols-7 gap-1"
              role="group"
              aria-label={`${formatMonth(month)} attendance calendar`}
            >
              {WEEKDAY_LABELS.map((label) => (
                <div
                  key={label}
                  className="py-2 text-center text-[10px] mono uppercase text-muted"
                >
                  {label}
                </div>
              ))}
              {cells.map((day, index) => {
                if (day === null) {
                  return <div key={`blank-${index}`} aria-hidden="true" />;
                }
                const date = formatDate(month.year, month.month, day);
                const record = recordsByDate.get(date);
                const selected = selectedDate === date;
                const approval = record?.approvalStatus;
                const accessibleLabel = record
                  ? `${date}, ${record.status}, ${approval ?? 'not reviewed'}`
                  : `${date}, no attendance record`;

                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={accessibleLabel}
                    aria-pressed={selected}
                    onClick={() => setSelectedDate(date)}
                    className={`min-h-[4.25rem] rounded border p-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? 'border-primary bg-panel' : 'border-c hover-bg'}`}
                  >
                    <span className="block text-xs mono tabular-nums text-fg">
                      {day}
                    </span>
                    {record && (
                      <span className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className={`h-2 w-2 rounded-full ${attendanceTone(record.status)}`}
                          aria-hidden="true"
                        />
                        <span className="text-[9px] mono text-muted">
                          {attendanceAbbreviation(record.status)}
                        </span>
                        {approval && (
                          <span
                            className="text-[9px] mono text-primary"
                            title={`Approval: ${approval}`}
                          >
                            {approval === 'APPROVED'
                              ? 'OK'
                              : approval.slice(0, 3)}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted">
              <span>Dots show attendance status.</span>
              <span>Short labels show status and approval.</span>
            </div>
            {records.length === 0 && (
              <p className="mt-4 border-t border-c pt-3 text-sm text-muted">
                No attendance records for this month.
              </p>
            )}
          </div>
        )}
      </section>

      {state.status === 'ready' && (
        <AttendanceDetails
          date={selectedDate}
          attendance={selectedAttendance}
        />
      )}
    </div>
  );
}

export function TodayAttendanceCard() {
  const { state, refresh } = useTodayAttendance();

  return (
    <section className="bg-card border border-c rounded">
      <div className="px-4 py-3 border-b border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-fg">Today’s attendance</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/attendances"
            className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
          >
            Calendar &amp; history
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            disabled={state.status === 'loading'}
            aria-busy={state.status === 'loading'}
          >
            <RefreshCw
              size={14}
              strokeWidth={2}
              className={
                state.status === 'loading' ? 'animate-spin' : undefined
              }
              aria-hidden="true"
            />
            {state.status === 'loading' ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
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
          <p className="text-sm font-medium text-fg">
            Attendance recorded · {status.attendance.status}
          </p>
          <p className="text-xs text-muted">
            Check-in {formatTimestamp(attendanceCheckInTime(status.attendance))}
          </p>
          {status.dailyLog && (
            <p className="text-sm text-fg">{status.dailyLog.activity}</p>
          )}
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
      return (
        <p className="text-sm text-muted">
          {status.reason === 'siapkerja_not_connected'
            ? 'Connect your SiapKerja account to load attendance.'
            : 'Your SiapKerja profile is missing its participant ID.'}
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
