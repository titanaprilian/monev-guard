import { describe, expect, it } from 'vitest';
import type { MagangHubProfile } from '@repo/contracts';
import { toProfileSummary } from '../../../src/modules/siapkerja/internal/profile-summary';

function makeProfile(
  overrides: Partial<MagangHubProfile> = {}
): MagangHubProfile {
  return {
    id: 'participant-42',
    name: 'Ani Lestari',
    email: null,
    photoUrl: null,
    raw: {},
    ...overrides,
  };
}

describe('toProfileSummary', () => {
  it('maps participant, mitra, position, dates, and address from the intern record', () => {
    const summary = toProfileSummary(
      makeProfile({
        name: 'Ani',
        companyName: 'PT Maju',
        raw: {
          full_name: 'Ani Lestari',
          active_internship: {
            id: 'intern-1',
            participant_id: 'participant-42',
            position: 'Frontend Developer',
            start_date: '2026-01-05',
            end_date: '2026-06-05',
            mitra: {
              name: 'PT Maju',
              address: 'Jl. Jenderal Sudirman 1, Jakarta',
            },
          },
        },
      }),
      'fallback-user'
    );

    expect(summary).toEqual({
      fullname: 'Ani Lestari',
      mitra: 'PT Maju',
      position: 'Frontend Developer',
      participantId: 'participant-42',
      startDate: '2026-01-05',
      endDate: '2026-06-05',
      companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta',
    });
  });

  it('falls back to the normalized profile and empty intern record', () => {
    const summary = toProfileSummary(
      makeProfile({ name: 'Budi', companyName: 'CV Karya', raw: {} }),
      'fallback-user'
    );

    expect(summary).toEqual({
      fullname: 'Budi',
      mitra: 'CV Karya',
      position: null,
      participantId: 'participant-42',
      startDate: null,
      endDate: null,
      companyAddress: null,
    });
  });

  it('reads the first internships entry and camelCase keys', () => {
    const summary = toProfileSummary(
      makeProfile({
        name: '',
        raw: {
          internships: [
            {
              participantId: 'participant-7',
              position: 'Data Analyst',
              startDate: '2026-02-01',
              endDate: '2026-07-01',
              company: {
                name: 'PT Data',
                company_address: 'Jl. Gatot Subroto 2',
              },
            },
          ],
        },
      }),
      'fallback-user'
    );

    expect(summary).toEqual({
      fullname: 'fallback-user',
      mitra: 'PT Data',
      position: 'Data Analyst',
      participantId: 'participant-7',
      startDate: '2026-02-01',
      endDate: '2026-07-01',
      companyAddress: 'Jl. Gatot Subroto 2',
    });
  });
});
