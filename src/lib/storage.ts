import type { Hall } from '../types';

/**
 * Default community hall templates used for initial Firestore setup by the admin.
 * No hall photographs are hardcoded — photos are uploaded strictly by the admin.
 */
export function getDefaultHalls(): Hall[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hall-grand-emerald',
      name: 'Grand Pavilion Hall',
      tagline: 'Main banquet auditorium for weddings, receptions, and civic galas',
      description:
        'A pillar-free main hall with acoustic timber paneling, elevated performance stage, bridal green rooms, and a dedicated dining annex built for large family celebrations and town gatherings.',
      location: 'Central Civic Precinct, North Wing',
      address: '42 Maple Avenue, Central Civic Precinct',
      capacity: 450,
      areaSqFt: 6200,
      parkingSpaces: 120,
      hourlyRate: 4500,
      perGuestRate: 50,
      fullDayRate: 36000,
      openTime: '08:00',
      closeTime: '23:00',
      facilities: [
        'Central Air Conditioning',
        'Elevated Stage & Podium',
        'Acoustic Sound System',
        'Commercial Catering Kitchen',
        'Two Dressing Rooms',
        'Generator Backup',
        'Valet Parking Area',
        'Wheelchair Access',
      ],
      status: 'open',
      updatedAt: now,
    },
    {
      id: 'hall-courtyard-suite',
      name: 'Courtyard Terrace Hall',
      tagline: 'Bright mid-size venue for birthdays, meetings, and workshops',
      description:
        'An adaptable daylight-filled hall opening onto a shaded paved terrace. Well suited for birthday celebrations, community meetings, seminars, anniversary dinners, and cultural rehearsals.',
      location: 'Garden District, East Annex',
      address: '18 Cedar Street, Garden District',
      capacity: 180,
      areaSqFt: 2800,
      parkingSpaces: 45,
      hourlyRate: 2400,
      perGuestRate: 40,
      fullDayRate: 19200,
      openTime: '08:00',
      closeTime: '22:00',
      facilities: [
        'Air Conditioning',
        'Projector & 120-inch Screen',
        'Wireless Microphones',
        'High-Speed Wi-Fi',
        'Pantry & Serving Counter',
        'Flexible Round & Classroom Seating',
        'Outdoor Terrace Patio',
        'Power Backup',
      ],
      status: 'open',
      updatedAt: now,
    },
  ];
}
