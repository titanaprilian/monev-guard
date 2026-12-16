import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { useGuardConfig } from '@/modules/guard';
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

function logbookDetailRows(attendance: MagangHubAttendance) {
  const log = attendance.dailyLog;
  return [
    { label: 'Activity log', value: log?.activity || '—' },
    { label: 'Lesson learned', value: log?.lessonLearned || '—' },
    { label: 'Obstacles', value: log?.obstacles || '—' },
  ];
}

function AttendanceDetails({
  attendance,
}: {
  attendance: MagangHubAttendance;
}) {
  return (
    <div className="space-y-4">
      <section aria-label="Attendance details">
        <dl className="grid gap-3">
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
            label="Check-in time (WIB)"
            value={formatTimestamp(attendanceCheckInTime(attendance))}
          />
          <DetailRow
            label="Check-out time (WIB)"
            value={formatTimestamp(attendance.checkOutTime)}
          />
          <DetailRow
            label="Leave reason"
            value={attendance.leaveReason ?? '—'}
          />
          <DetailRow label="Notes" value={attendance.notes ?? '—'} />
        </dl>
      </section>

      <section aria-label="Logbook entry" className="border-t border-c pt-3">
        <h4 className="text-xs font-medium text-fg">Logbook</h4>
        <dl className="mt-2 grid gap-3">
          {logbookDetailRows(attendance).map((row) => (
            <div key={row.label}>
              <dt className="text-xs text-muted">{row.label}</dt>
              <dd className="mt-0.5 text-sm text-fg whitespace-pre-wrap break-words">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

const TILE_BASE_CLASSES =
  'flex h-14 w-full flex-col items-center justify-center gap-1 rounded-[12px] border bg-[var(--panel)] text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-sheet-hover hover:border-[var(--border-strong)]';

function CalendarDayCell({
  date,
  day,
  statusLabel,
  attendanceStatus,
  isToday,
  isSelected,
  quiet,
  onSelect,
}: {
  date: string;
  day: number;
  statusLabel: string;
  attendanceStatus: string | undefined;
  isToday: boolean;
  isSelected: boolean;
  quiet: boolean;
  onSelect: (date: string) => void;
}) {
  const stateClasses = isSelected
    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)] ring-2 ring-inset ring-[var(--primary)]'
    : `${tileStatusClasses(attendanceStatus)} ${
        attendanceStatus ? 'text-fg' : quiet ? 'text-muted' : 'text-fg'
      } ${isToday && !attendanceStatus ? 'ring-2 ring-inset ring-[var(--primary)]' : ''}`;
  return (
    <td className="p-1 align-top">
      <button
        type="button"
        aria-label={`${formatCalendarDate(date)}, ${statusLabel}`}
        aria-current={isToday ? 'date' : undefined}
        aria-pressed={isSelected}
        onClick={() => onSelect(date)}
        className={`${TILE_BASE_CLASSES} ${stateClasses} ${isToday ? 'font-semibold' : ''}`}
      >
        <time dateTime={date}>{day}</time>
        {attendanceStatus && (
          <AttendanceStatusMarker
            status={attendanceStatus}
            selected={isSelected}
          />
        )}
      </button>
    </td>
  );
}

function tileStatusClasses(status: string | undefined): string {
  switch (status?.toUpperCase()) {
    case 'PRESENT':
      return 'border-[var(--success)] ring-2 ring-inset ring-[var(--success)]';
    case 'ABSENT':
      return 'border-[var(--error)] ring-2 ring-inset ring-[var(--error)]';
    case 'ON_LEAVE':
    case 'PERMIT':
    case 'SICK':
      return 'border-[var(--warning)] ring-2 ring-inset ring-[var(--warning)]';
    default:
      return status
        ? 'border-[var(--border-strong)] ring-2 ring-inset ring-[var(--border-strong)]'
        : 'border-[var(--border)]';
  }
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

type RangeState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: MagangHubAttendance[] };

function DayDetailPanel({
  selectedDate,
  state,
  selectedAttendance,
  onRetry,
}: {
  selectedDate: string | null;
  state: RangeState;
  selectedAttendance: MagangHubAttendance | undefined;
  onRetry: () => void;
}) {
  return (
    <section
      aria-label="Selected day details"
      className="sheet min-w-0 lg:min-h-[24rem]"
    >
      <div className="border-b border-c px-4 py-3">
        <h3 className="text-sm font-medium text-fg">
          {selectedDate
            ? `Attendance for ${formatCalendarDate(selectedDate)}`
            : 'Day details'}
        </h3>
        <p className="text-xs text-muted">
          Read-only attendance information from Monev.
        </p>
      </div>
      <div className="p-4">
        {!selectedDate && (
          <p className="text-sm text-muted">
            Select a day to see its attendance and logbook record.
          </p>
        )}
        {selectedDate && state.status === 'loading' && (
          <p role="status" aria-busy="true" className="text-sm text-muted">
            Loading attendance details...
          </p>
        )}
        {selectedDate && state.status === 'error' && (
          <AttendanceErrorState message={state.message} onRetry={onRetry} />
        )}
        {selectedDate && state.status === 'ready' && selectedAttendance && (
          <AttendanceDetails attendance={selectedAttendance} />
        )}
        {selectedDate && state.status === 'ready' && !selectedAttendance && (
          <p className="text-sm text-muted">
            No attendance record for this date.
          </p>
        )}
      </div>
      <div className="border-t border-c bg-panel px-4 py-3">
        <Link
          to="/log-rotations"
          className="text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
        >
          Open the logbook queue
        </Link>
      </div>
    </section>
  );
}

export function AttendanceHistory({
  siapkerjaConnected,
}: {
  siapkerjaConnected?: boolean;
} = {}) {
  const { state: guardState } = useGuardConfig();
  const lookupConnected =
    guardState.status === 'ready'
      ? guardState.config.siapkerjaConnected
      : undefined;
  const disconnected =
    siapkerjaConnected === false ||
    (siapkerjaConnected === undefined && lookupConnected === false);
  const effectiveConnected =
    siapkerjaConnected ?? lookupConnected ?? guardState.status === 'error';
  const [month, setMonth] = useState(() => monthFromDate(currentJakartaDate()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const today = currentJakartaDate();
  const currentMonth = monthFromDate(today);
  const { startDate, endDate } = monthRange(month);
  const { state, refresh } = useAttendanceRange(
    startDate,
    endDate,
    effectiveConnected
  );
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
    setSelectedDate(date);
  };

  if (disconnected) {
    return (
      <section aria-labelledby="attendance-history-heading" className="sheet">
        <div className="px-4 py-3 border-b border-c">
          <h2
            id="attendance-history-heading"
            className="text-sm font-medium text-fg"
          >
            Attendance history
          </h2>
          <p className="text-xs text-muted">Read-only records from Monev.</p>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-sm text-muted">
            Connect your SiapKerja account to load attendance records.
          </p>
          <Link
            to="/profile"
            className="inline-block text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
          >
            Connect SiapKerja in Account Settings
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="attendance-history-heading" className="sheet">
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

      <div className="grid items-start gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          {state.status === 'loading' && (
            <p
              role="status"
              aria-busy="true"
              className="text-xs mono text-muted"
            >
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
                          className="p-1"
                        >
                          <div className="h-14" />
                        </td>
                      );
                    }

                    const date = formatDate(month.year, month.month, day);
                    const attendance = recordsByDate.get(date);
                    const statusLabel =
                      state.status === 'loading'
                        ? 'attendance loading'
                        : state.status === 'error'
                          ? 'attendance unavailable'
                          : attendance
                            ? formatAttendanceStatus(attendance.status)
                            : 'no attendance record';

                    return (
                      <CalendarDayCell
                        key={date}
                        date={date}
                        day={day}
                        statusLabel={statusLabel}
                        attendanceStatus={attendance?.status}
                        isToday={date === today}
                        isSelected={selectedDate === date}
                        quiet={
                          date > today ||
                          weekdayIndex === 0 ||
                          weekdayIndex === 6
                        }
                        onSelect={openDay}
                      />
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

        <DayDetailPanel
          selectedDate={selectedDate}
          state={state}
          selectedAttendance={selectedAttendance}
          onRetry={() => void refresh()}
        />
      </div>
    </section>
  );
}

export function TodayAttendanceCard() {
  const { state, refresh } = useTodayAttendance();

  return (
    <section
      aria-labelledby="today-attendance-heading"
      className="sheet sheet-lift"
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
