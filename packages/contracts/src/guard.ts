export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export const AUTO_CLOCK_IN_WINDOW = { from: '17:00', to: '23:00' } as const;

export const DEFAULT_CLOCK_IN_TIME = AUTO_CLOCK_IN_WINDOW.from;

export const DEFAULT_OFF_DAYS: readonly Weekday[] = ['saturday', 'sunday'];

export type GuardConfig = {
  autoAbsen: boolean;
  clockInTime: string;
  offDays: Weekday[];
  skipNationalHolidays: boolean;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  siapkerjaConnected: boolean;
  locationFromProfile: boolean;
};

export type UpdateGuardConfigInput = {
  autoAbsen: boolean;
  clockInTime: string;
  offDays: Weekday[];
  skipNationalHolidays: boolean;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export interface GuardService {
  getConfig(userId: string): Promise<GuardConfig>;
  updateConfig(
    userId: string,
    input: UpdateGuardConfigInput
  ): Promise<GuardConfig>;
}

export class InvalidGuardInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGuardInputError';
  }
}

export class GuardRequiresSiapkerjaError extends Error {
  constructor(
    message: string = 'connect a SiapKerja account before enabling auto-absen'
  ) {
    super(message);
    this.name = 'GuardRequiresSiapkerjaError';
  }
}
