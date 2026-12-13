// Mock dataset for Shifobook — culturally authentic Uzbek healthcare data
// Serves as automatic fallback when FastAPI backend is offline or returns empty results

import type { DoctorSearchCard } from '@shifobook/shared';

// Doctor cards (12 entries)
const doctors: DoctorSearchCard[] = [
  {
    id: 'doc-001',
    fullName: 'Dr. Sardor Karimov',
    avatarUrl: '/images/doctor-1.jpg',
    specialtySlug: 'therapist',
    specialtyName: { uz: 'Terapevt', ru: 'Терапевт', en: 'General Practitioner' },
    experienceYears: 8,
    clinicId: 'clinic-001',
    clinicName: { uz: 'ShifoMed Klinikasi', ru: 'Шифомедик клиника', en: 'ShifoMed Clinic' },
    branch: {
      id: 'branch-001',
      district: 'yunusobod',
      metroStation: 'buyuk-ipak-yoli',
      address: { uz: 'Yunusobod ko\'chasi, 15', ru: 'ул. Юнусабадская, 15' },
    },
    ratingAvg: 4.8,
    reviewCount: 124,
    priceTiyin: '15000',
    primaryServiceId: 'service-001',
    slots: [],
  },
  {
    id: 'doc-002',
    fullName: 'Dr. Dilnoza Rakhimova',
    avatarUrl: '/images/doctor-2.jpg',
    specialtySlug: 'gynecologist',
    specialtyName: { uz: 'Ginekolog', ru: 'Гинеколог', en: 'Gynecologist' },
    experienceYears: 12,
    clinicId: 'clinic-002',
    clinicName: { uz: 'Akfa Medline Diagnostic', ru: 'Акфа МедилайнДиагностический', en: 'Akfa Medline Diagnostic' },
    branch: {
      id: 'branch-002',
      district: 'chilonzor',
      metroStation: 'amir-temur-xiyoboni',
      address: { uz: 'Chilonzor ko\'chasi, 22', ru: 'ул. Чиланзарская, 22' },
    },
    ratingAvg: 4.9,
    reviewCount: 217,
    priceTiyin: '20000',
    primaryServiceId: 'service-002',
    slots: [],
  },
  {
    id: 'doc-003',
    fullName: 'Dr. Jamshid Tursunov',
    avatarUrl: '/images/doctor-3.jpg',
    specialtySlug: 'cardiologist',
    specialtyName: { uz: 'Kardiolog', ru: 'Кардиолог', en: 'Cardiologist' },
    experienceYears: 15,
    clinicId: 'clinic-003',
    clinicName: { uz: "Sog'lom Hayot Med", ru: 'Соглом Хоит Мед', en: 'Healthy Life Med' },
    branch: {
      id: 'branch-003',
      district: 'mirobod',
      metroStation: 'mustaqillik-maydoni',
      address: { uz: 'Mirobod ko\'chasi, 8', ru: 'ул. Мироободская, 8' },
    },
    ratingAvg: 4.7,
    reviewCount: 302,
    priceTiyin: '25000',
    primaryServiceId: 'service-003',
    slots: [],
  },
  {
    id: 'doc-004',
    fullName: 'Dr. Shoira Usmanova',
    avatarUrl: '/images/doctor-4.jpg',
    specialtySlug: 'pediatrician',
    specialtyName: { uz: 'Pediatr', ru: 'Педиатр', en: 'Pediatrician' },
    experienceYears: 6,
    clinicId: 'clinic-004',
    clinicName: { uz: 'Oila Klinikasi', ru: 'Семейная клиника', en: 'Family Clinic' },
    branch: {
      id: 'branch-004',
      district: 'yakkasaroy',
      metroStation: 'paxtakor',
      address: { uz: 'Yakkasaroy ko\'chasi, 10', ru: 'ул. Яккасарайская, 10' },
    },
    ratingAvg: 4.8,
    reviewCount: 189,
    priceTiyin: '12000',
    primaryServiceId: 'service-004',
    slots: [],
  },
  {
    id: 'doc-005',
    fullName: 'Dr. Anvar Alimov',
    avatarUrl: '/images/doctor-5.jpg',
    specialtySlug: 'dentist',
    specialtyName: { uz: 'Stomatolog', ru: 'Стоматолог', en: 'Dentist' },
    experienceYears: 10,
    clinicId: 'clinic-001',
    clinicName: { uz: 'ShifoMed Klinikasi', ru: 'Шифомедик клиника', en: 'ShifoMed Clinic' },
    branch: {
      id: 'branch-005',
      district: 'shayxontohur',
      metroStation: 'chorsu',
      address: { uz: 'Shayxontohur ko\'chasi, 5', ru: 'ул. Шайхантахурская, 5' },
    },
    ratingAvg: 4.6,
    reviewCount: 156,
    priceTiyin: '18000',
    primaryServiceId: 'service-005',
    slots: [],
  },
  {
    id: 'doc-006',
    fullName: 'Dr. Mokhichehra Turaeva',
    avatarUrl: '/images/doctor-6.jpg',
    specialtySlug: 'ultrasound',
    specialtyName: { uz: 'UZI shifokori', ru: 'Врач УЗИ', en: 'Ultrasound Specialist' },
    experienceYears: 9,
    clinicId: 'clinic-005',
    clinicName: { uz: 'Navruz Medical Center', ru: 'Навурз Медицинский центр', en: 'Navruz Medical Center' },
    branch: {
      id: 'branch-006',
      district: 'yunusobod',
      metroStation: '',
      address: { uz: 'Uchtepa ko\'chasi, 3', ru: 'ул. Самаркандская, 3' },
    },
    ratingAvg: 4.9,
    reviewCount: 421,
    priceTiyin: '30000',
    primaryServiceId: 'service-006',
    slots: [],
  },
  {
    id: 'doc-007',
    fullName: 'Dr. Firduxot Juraeva',
    avatarUrl: '/images/doctor-7.jpg',
    specialtySlug: 'dermatologist',
    specialtyName: { uz: 'Dermatolog', ru: 'Дерматолог', en: 'Dermatologist' },
    experienceYears: 5,
    clinicId: 'clinic-001',
    clinicName: { uz: 'ShifoMed Klinikasi', ru: 'Шифомедик клиника', en: 'ShifoMed Clinic' },
    branch: {
      id: 'branch-007',
      district: 'yunusobod',
      metroStation: 'buyuk-ipak-yoli',
      address: { uz: 'Yunusobod ko\'chasi, 15', ru: 'ул. Юнусабадская, 15' },
    },
    ratingAvg: 4.5,
    reviewCount: 98,
    priceTiyin: '15000',
    primaryServiceId: 'service-007',
    slots: [],
  },
  {
    id: 'doc-008',
    fullName: 'Dr. Zafar Sobirov',
    avatarUrl: '/images/doctor-8.jpg',
    specialtySlug: 'orthodontist',
    specialtyName: { uz: 'Ortodont', ru: 'Ортодонт', en: 'Orthodontist' },
    experienceYears: 7,
    clinicId: 'clinic-002',
    clinicName: { uz: 'Akfa Medline Diagnostic', ru: 'Акфа МедилайнДиагностический', en: 'Akfa Medline Diagnostic' },
    branch: {
      id: 'branch-008',
      district: 'chilonzor',
      metroStation: 'amir-temur-xiyoboni',
      address: { uz: 'Chilonzor ko\'chasi, 22', ru: 'ул. Чиланзарская, 22' },
    },
    ratingAvg: 4.7,
    reviewCount: 234,
    priceTiyin: '22000',
    primaryServiceId: 'service-008',
    slots: [],
  },
  {
    id: 'doc-009',
    fullName: 'Dr. Lola Saidova',
    avatarUrl: '/images/doctor-9.jpg',
    specialtySlug: 'general practitioner',
    specialtyName: { uz: 'Terapevt', ru: 'Терапевт', en: 'General Practitioner' },
    experienceYears: 11,
    clinicId: 'clinic-003',
    clinicName: { uz: "Sog'lom Hayot Med", ru: 'Соглом Хоит Мед', en: 'Healthy Life Med' },
    branch: {
      id: 'branch-009',
      district: 'mirobod',
      metroStation: 'mustaqillik-maydoni',
      address: { uz: 'Mirobod ko\'chasi, 8', ru: 'ул. Мироободская, 8' },
    },
    ratingAvg: 4.6,
    reviewCount: 278,
    priceTiyin: '18000',
    primaryServiceId: 'service-009',
    slots: [],
  },
  {
    id: 'doc-010',
    fullName: 'Dr. Bahodir Mirzayev',
    avatarUrl: '/images/doctor-10.jpg',
    specialtySlug: 'urologist',
    specialtyName: { uz: 'Urolog', ru: 'Уролог', en: 'Urologist' },
    experienceYears: 8,
    clinicId: 'clinic-004',
    clinicName: { uz: 'Oila Klinikasi', ru: 'Семейная клиника', en: 'Family Clinic' },
    branch: {
      id: 'branch-010',
      district: 'yakkasaroy',
      metroStation: 'paxtakor',
      address: { uz: 'Yakkasaroy ko\'chasi, 10', ru: 'ул. Яккасарайская, 10' },
    },
    ratingAvg: 4.5,
    reviewCount: 112,
    priceTiyin: '20000',
    primaryServiceId: 'service-010',
    slots: [],
  },
  {
    id: 'doc-011',
    fullName: 'Dr. Nilufar Rajabova',
    avatarUrl: '/images/doctor-11.jpg',
    specialtySlug: 'endocrinologist',
    specialtyName: { uz: 'Endokrinolog', ru: 'Эндокринолог', en: 'Endocrinologist' },
    experienceYears: 9,
    clinicId: 'clinic-001',
    clinicName: { uz: 'Dialab Express', ru: 'Диаб Экспресс', en: 'Dialab Express' },
    branch: {
      id: 'branch-011',
      district: 'shayxontohur',
      metroStation: 'chorsu',
      address: { uz: 'Shayxontohur ko\'chasi, 5', ru: 'ул. Шайхантахурская, 5' },
    },
    ratingAvg: 4.8,
    reviewCount: 167,
    priceTiyin: '28000',
    primaryServiceId: 'service-011',
    slots: [],
  },
  {
    id: 'doc-012',
    fullName: 'Dr. Otabek Juraev',
    avatarUrl: '/images/doctor-12.jpg',
    specialtySlug: 'ent',
    specialtyName: { uz: 'LOR', ru: 'ЛОР', en: 'ENT Specialist' },
    experienceYears: 6,
    clinicId: 'clinic-005',
    clinicName: { uz: 'Navruz Medical Center', ru: 'Навурз Медицинский центр', en: 'Navruz Medical Center' },
    branch: {
      id: 'branch-012',
      district: 'yunusobod',
      metroStation: '',
      address: { uz: 'Uchtepa ko\'chasi, 3', ru: 'ул. Самаркандская, 3' },
    },
    ratingAvg: 4.6,
    reviewCount: 134,
    priceTiyin: '20000',
    primaryServiceId: 'service-012',
    slots: [],
  },
] as const;

// Clinics (6 entries)
type Clinic = {
  id: string;
  name: { uz: string; ru: string; en: string };
  isVerified: boolean;
  rating: number;
  reviewCount: number;
  address: { uz: string; ru: string; en: string };
  phone: string;
  workingHours: string;
  branches: Array<{
    id: string;
    district: string;
    metroStation?: string;
    address: { uz: string; ru: string };
    phone: string;
  }>;
  services: string[];
};

const clinics: Clinic[] = [
  {
    id: 'clinic-001',
    name: { uz: 'ShifoMed Klinikasi', ru: 'Шифомедик клиника', en: 'ShifoMed Clinic' },
    isVerified: true,
    rating: 4.8,
    reviewCount: 342,
    address: { uz: 'Yunusobod, Tashkent', ru: 'Юнусабад, Ташкент', en: 'Yunusabad, Tashkent' },
    phone: '+998 71 123-45-67',
    workingHours: '08:00 - 20:00',
    branches: [
      {
        id: 'branch-001',
        district: 'yunusobod',
        metroStation: 'buyuk-ipak-yoli',
        address: { uz: 'Yunusobod ko\'chasi, 15', ru: 'ул. Юнусабадская, 15' },
        phone: '+998 71 123-45-67',
      },
    ],
    services: ['therapist', 'cardiologist', 'dentist', 'ultrasound'],
  },
  {
    id: 'clinic-002',
    name: { uz: 'Akfa Medline Diagnostic', ru: 'Акфа МедилайнДиагностический', en: 'Akfa Medline Diagnostic' },
    isVerified: true,
    rating: 4.9,
    reviewCount: 217,
    address: { uz: 'Chilonzor, Tashkent', ru: 'Чиланзар, Ташкент', en: 'Chilanzar, Tashkent' },
    phone: '+998 71 234-56-78',
    workingHours: '24/7',
    branches: [
      {
        id: 'branch-002',
        district: 'chilonzor',
        metroStation: 'amir-temur-xiyoboni',
        address: { uz: 'Chilonzor ko\'chasi, 22', ru: 'ул. Чиланзарская, 22' },
        phone: '+998 71 234-56-78',
      },
    ],
    services: ['gynecologist', 'pediatrician', 'dentist', 'laboratory'],
  },
  {
    id: 'clinic-003',
    name: { uz: "Sog'lom Hayot Med", ru: 'Соглом Хоит Мед', en: 'Healthy Life Med' },
    isVerified: false,
    rating: 4.6,
    reviewCount: 158,
    address: { uz: 'Mirzo Ulug\'bek, Tashkent', ru: 'Мирообод, Ташкент', en: 'Mirzo Ulugbek, Tashkent' },
    phone: '+998 71 345-67-89',
    workingHours: '09:00 - 18:00',
    branches: [
      {
        id: 'branch-003',
        district: 'mirobod',
        metroStation: 'mustaqillik-maydoni',
        address: { uz: 'Mirobod ko\'chasi, 8', ru: 'ул. Мироободская, 8' },
        phone: '+998 71 345-67-89',
      },
    ],
    services: ['cardiologist', 'ultrasound', 'mri', 'ct'],
  },
  {
    id: 'clinic-004',
    name: { uz: 'Dialab Express', ru: 'Диаб Экспресс', en: 'Dialab Express' },
    isVerified: true,
    rating: 4.7,
    reviewCount: 289,
    address: { uz: 'Shayxontohur, Tashkent', ru: 'Шайхантахур, Ташкент', en: 'Shaykhantahur, Tashkent' },
    phone: '+998 71 456-78-90',
    workingHours: '08:00 - 21:00',
    branches: [
      {
        id: 'branch-004',
        district: 'shayxontohur',
        metroStation: 'chorsu',
        address: { uz: 'Shayxontohur ko\'chasi, 5', ru: 'ул. Шайхантахурская, 5' },
        phone: '+998 71 456-78-90',
      },
    ],
    services: ['dentist', 'urologist', 'general practitioner'],
  },
  {
    id: 'clinic-005',
    name: { uz: 'Oila Klinikasi', ru: 'Семейная клиника', en: 'Family Clinic' },
    isVerified: false,
    rating: 4.5,
    reviewCount: 123,
    address: { uz: 'Yakkasaroy, Tashkent', ru: 'Яккасарай, Ташкент', en: 'Yakkasaray, Tashkent' },
    phone: '+998 71 567-89-01',
    workingHours: '09:00 - 17:00',
    branches: [
      {
        id: 'branch-005',
        district: 'yakkasaroy',
        metroStation: 'paxtakor',
        address: { uz: 'Yakkasaroy ko\'chasi, 10', ru: 'ул. Яккасарайская, 10' },
        phone: '+998 71 567-89-01',
      },
    ],
    services: ['pediatrician', 'gynecologist', 'general practitioner'],
  },
  {
    id: 'clinic-006',
    name: { uz: 'Navruz Medical Center', ru: 'Навурз Медицинский центр', en: 'Navruz Medical Center' },
    isVerified: true,
    rating: 4.8,
    reviewCount: 412,
    address: { uz: 'Samarqand region, Uchtepa', ru: 'Учтепе, Самаркандская обл.', en: 'Uchtepa, Samarkand region' },
    phone: '+998 94 123-45-67',
    workingHours: '24/7',
    branches: [
      {
        id: 'branch-006',
        district: 'yunusobod',
        metroStation: '',
        address: { uz: 'Uchtepa ko\'chasi, 3', ru: 'ул. Самаркандская, 3' },
        phone: '+998 94 123-45-67',
      },
    ],
    services: ['ultrasound', 'mri', 'laboratory', 'general practitioner'],
  },
] as const;

// Lab Packages (5 entries)
type LabPackage = {
  id: string;
  title: { uz: string; ru: string };
  clinicId: string;
  priceTiyin: string;
  preparation: { uz: string; ru: string };
  durationMin: number;
};

const labPackages: LabPackage[] = [
  {
    id: 'lab-001',
    title: { uz: 'Ummoni tahlil', ru: 'Общий анализ' },
    clinicId: 'clinic-001',
    priceTiyin: '25000',
    preparation: { uz: '24 soat usedin yemag', ru: '24 часа перед сдачей не есть' },
    durationMin: 30,
  },
  {
    id: 'lab-002',
    title: { uz: 'Soxoron tahlili', ru: 'Биохимический анализ' },
    clinicId: 'clinic-002',
    priceTiyin: '35000',
    preparation: { uz: 'Tushlikdan oldin shurub o\'liq bo\'lmaslik', ru: 'За 4 часа до анализа ничего не есть' },
    durationMin: 45,
  },
  {
    id: 'lab-003',
    title: { uz: 'Hijyena tahlili', ru: 'Гинекологический анализ' },
    clinicId: 'clinic-003',
    priceTiyin: '30000',
    preparation: { uz: '3 kun usedin sex relation bo\'lmaslik', ru: '3 дня перед анализом воздержание' },
    durationMin: 20,
  },
  {
    id: 'lab-004',
    title: { uz: 'Krov tahlili', ru: 'Кровный счет' },
    clinicId: 'clinic-004',
    priceTiyin: '20000',
    preparation: { uz: 'Usedin yoshmqichalikka yemag', ru: 'За 6 часов перед сдачей не есть' },
    durationMin: 25,
  },
  {
    id: 'lab-005',
    title: { uz: 'UZI shifokorichiga directed', ru: 'Направление к УЗИ-врачу' },
    clinicId: 'clinic-005',
    priceTiyin: '28000',
    preparation: { uz: 'Abdomendagi maxralarni to\'laymading', ru: 'Не ешьте 6 часов перед' },
    durationMin: 35,
  },
] as const;

// Mock API fetch wrappers
// These return the mock data when the real API is unavailable/empty

export const mockFetchPublic = async (): Promise<DoctorSearchCard[] | typeof clinics | typeof labPackages | null> => {
  // Simulate network latency
  await new Promise(resolve => setTimeout(resolve, 400));

  // Use a global to track which path was requested (for demo purposes)
  // In production, this would be replaced with actual path detection
  const path = (global as any).lastMockPath || '/doctors/search';

  if (path.includes('/doctors/search')) {
    return doctors;
  }
  if (path.includes('/labs/my')) {
    return labPackages;
  }
  if (path.includes('/clinic/') || path === '/clinics') {
    return clinics;
  }

  return null;
};

// Simulate authenticated fetch fallback
export const mockFetchWithAuth = async (): Promise<DoctorSearchCard[] | null> => {
  await new Promise(resolve => setTimeout(resolve, 300));
  return null;
};
