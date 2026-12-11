export type SiapkerjaProfileSummary = {
  fullname: string;
  mitra: string | null;
  position: string | null;
  participantId: string | null;
  startDate: string | null;
  endDate: string | null;
  companyAddress: string | null;
};

export type SiapkerjaConnectionStatus =
  | { connected: false }
  | {
      connected: true;
      siapkerjaUsername: string;
      lastVerifiedAt: Date;
      profile: SiapkerjaProfileSummary;
    };

export type ConnectSiapkerjaInput = {
  username: string;
  password: string;
};

export interface SiapkerjaService {
  getConnectionStatus(userId: string): Promise<SiapkerjaConnectionStatus>;
  connect(
    userId: string,
    input: ConnectSiapkerjaInput
  ): Promise<SiapkerjaConnectionStatus>;
  verify(userId: string): Promise<SiapkerjaConnectionStatus>;
  disconnect(userId: string): Promise<SiapkerjaConnectionStatus>;
}

export class InvalidSiapkerjaInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidSiapkerjaInputError';
  }
}

export class InvalidSiapkerjaCredentialsError extends Error {
  constructor(message: string = 'invalid SiapKerja credentials') {
    super(message);
    this.name = 'InvalidSiapkerjaCredentialsError';
  }
}

export class SiapkerjaNotConnectedError extends Error {
  constructor(message: string = 'no connected SiapKerja account') {
    super(message);
    this.name = 'SiapkerjaNotConnectedError';
  }
}

export class SiapkerjaUpstreamError extends Error {
  constructor(
    message: string = 'SiapKerja is unavailable, try again later',
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'SiapkerjaUpstreamError';
  }
}
