import { Language, PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

const TIYIN_PER_UZS = 100n;
const priceTiyin = (uzs: number): bigint => BigInt(uzs) * TIYIN_PER_UZS;

interface ServiceSeed {
  nameUz: string;
  nameRu: string;
  priceUzs: number;
  durationMin: number;
  isPrimary?: boolean;
  isHomeVisitAvailable?: boolean;
  homeVisitFeeUzs?: number;
  recallMonths?: number;
}

interface ScheduleSeed {
  days: readonly number[];
  startTime: string;
  endTime: string;
  breakStart?: string;
  breakEnd?: string;
}

interface DoctorSeed {
  id: string;
  fullName: string;
  specialtySlug: string;
  experienceYears: number;
  bioUz: string;
  bioRu: string;
  slotDurationMin: number;
  schedule: ScheduleSeed;
  services: readonly ServiceSeed[];
}

interface BranchSeed {
  id: string;
  nameUz: string;
  nameRu: string;
  district: string;
  metroStation: string;
  addressUz: string;
  addressRu: string;
  lat: number;
  lng: number;
  phone: string;
  doctors: readonly DoctorSeed[];
}

interface ClinicSeed {
  id: string;
  nameUz: string;
  nameRu: string;
  slug: string;
  isVerified: boolean;
  commissionBps: number;
  branches: readonly BranchSeed[];
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6] as const;
const WEEKDAYS_FRIDAY = [1, 2, 3, 4, 5] as const;
const WEEKDAYS_TUESDAY_SATURDAY = [2, 3, 4, 5, 6] as const;

const ALL_CLINICS: readonly ClinicSeed[] = [
  {
    id: 'cseedclinic0000000000001',
    nameUz: 'Shifo Plus klinikasi',
    nameRu: 'Клиника Shifo Plus',
    slug: 'shifo-plus',
    isVerified: true,
    commissionBps: 1000,
    branches: [
      {
        id: 'cseedbranch0000000000001',
        nameUz: 'Shifo Plus — Chilonzor',
        nameRu: 'Shifo Plus — Чиланзар',
        district: 'chilonzor',
        metroStation: 'novza',
        addressUz: "Chilonzor tumani, Bunyodkor shoh ko'chasi, 12",
        addressRu: 'Чиланзарский район, проспект Бунёдкор, 12',
        lat: 41.2856,
        lng: 69.2034,
        phone: '+998712000101',
        doctors: [
          {
            id: 'cseeddoctor0000000000001',
            fullName: 'Aziz Karimov',
            specialtySlug: 'dentist',
            experienceYears: 12,
            bioUz:
              "12 yillik tajribaga ega stomatolog. Estetik plombalash, tish gigienasi va profilaktik davolash bo'yicha mutaxassis.",
            bioRu:
              'Стоматолог с 12-летним опытом. Специализируется на эстетической реставрации, профессиональной гигиене и профилактическом лечении.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '09:00',
              endTime: '18:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: "Boshlang'ich konsultatsiya",
                nameRu: 'Первичная консультация',
                priceUzs: 150_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: 'Professional tish tozalash',
                nameRu: 'Профессиональная чистка зубов',
                priceUzs: 450_000,
                durationMin: 45,
                recallMonths: 6,
              },
              {
                nameUz: 'Tish plombasi (kompozit)',
                nameRu: 'Пломбирование зуба (композит)',
                priceUzs: 350_000,
                durationMin: 45,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000002',
            fullName: 'Dilnoza Yusupova',
            specialtySlug: 'therapist',
            experienceYears: 9,
            bioUz:
              "Ichki kasalliklar bo'yicha terapevt. Profilaktik ko'riklar, EKG va surunkali kasalliklarni kuzatish.",
            bioRu:
              'Терапевт по внутренним болезням. Профилактические осмотры, ЭКГ и наблюдение хронических пациентов.',
            slotDurationMin: 20,
            schedule: {
              days: WEEKDAYS_FRIDAY,
              startTime: '08:30',
              endTime: '16:30',
              breakStart: '12:30',
              breakEnd: '13:30',
            },
            services: [
              {
                nameUz: 'Terapevt konsultatsiyasi',
                nameRu: 'Консультация терапевта',
                priceUzs: 120_000,
                durationMin: 20,
                isPrimary: true,
              },
              {
                nameUz: 'EKG + terapevt xulosasi',
                nameRu: 'ЭКГ + заключение терапевта',
                priceUzs: 220_000,
                durationMin: 30,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000003',
            fullName: 'Sardor Tursunov',
            specialtySlug: 'pediatrician',
            experienceYears: 7,
            bioUz:
              "Bolalar salomatligi bo'yicha pediatr. Emlash, o'sish-rivojlanish monitoringi va profilaktik ko'riklar.",
            bioRu:
              'Педиатр. Вакцинация, мониторинг роста и развития, профилактические осмотры детей.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Pediatr konsultatsiyasi',
                nameRu: 'Консультация педиатра',
                priceUzs: 130_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: "Bolalar profilaktik ko'rigi",
                nameRu: 'Профилактический осмотр ребёнка',
                priceUzs: 250_000,
                durationMin: 45,
                isHomeVisitAvailable: true,
                homeVisitFeeUzs: 120_000,
                recallMonths: 12,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cseedclinic0000000000002',
    nameUz: 'Medion Diagnostika markazi',
    nameRu: 'Диагностический центр Medion',
    slug: 'medion-diagnostics',
    isVerified: true,
    commissionBps: 1200,
    branches: [
      {
        id: 'cseedbranch0000000000002',
        nameUz: 'Medion — Yunusobod',
        nameRu: 'Medion — Юнусабад',
        district: 'yunusobod',
        metroStation: 'yunusobod',
        addressUz: "Yunusobod tumani, Amir Temur shoh ko'chasi, 108",
        addressRu: 'Юнусабадский район, проспект Амира Темура, 108',
        lat: 41.3502,
        lng: 69.2856,
        phone: '+998712000202',
        doctors: [
          {
            id: 'cseeddoctor0000000000004',
            fullName: 'Kamola Rahimova',
            specialtySlug: 'ultrasound',
            experienceYears: 11,
            bioUz:
              "11 yillik UZI diagnostikasi tajribasi. Qorin bo'shlig'i, buyrak va akusherlik tekshiruvlari.",
            bioRu:
              '11 лет опыта УЗИ-диагностики. Исследования брюшной полости, почек и акушерские УЗИ.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS_FRIDAY,
              startTime: '08:30',
              endTime: '16:30',
              breakStart: '12:30',
              breakEnd: '13:30',
            },
            services: [
              {
                nameUz: "Qorin bo'shlig'i UZI",
                nameRu: 'УЗИ брюшной полости',
                priceUzs: 180_000,
                durationMin: 30,
                isPrimary: true,
                isHomeVisitAvailable: true,
                homeVisitFeeUzs: 150_000,
              },
              {
                nameUz: 'Buyrak UZI',
                nameRu: 'УЗИ почек',
                priceUzs: 160_000,
                durationMin: 30,
              },
              {
                nameUz: 'Homiladorlik UZI',
                nameRu: 'УЗИ беременности',
                priceUzs: 220_000,
                durationMin: 30,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000005',
            fullName: 'Bekzod Alimov',
            specialtySlug: 'cardiologist',
            experienceYears: 15,
            bioUz:
              '15 yillik kardiologiya tajribasi. Yurak-qon tomir kasalliklari diagnostikasi va gipertoniya nazorati.',
            bioRu:
              '15 лет в кардиологии. Диагностика сердечно-сосудистых заболеваний и контроль гипертонии.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '10:00',
              endTime: '18:00',
              breakStart: '13:30',
              breakEnd: '14:30',
            },
            services: [
              {
                nameUz: 'Kardiolog konsultatsiyasi',
                nameRu: 'Консультация кардиолога',
                priceUzs: 200_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: 'EKG tekshiruvi',
                nameRu: 'ЭКГ-исследование',
                priceUzs: 90_000,
                durationMin: 20,
              },
              {
                nameUz: 'Exokardiografiya',
                nameRu: 'Эхокардиография',
                priceUzs: 380_000,
                durationMin: 40,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000006',
            fullName: 'Jahongir Umarov',
            specialtySlug: 'mri',
            experienceYears: 8,
            bioUz:
              "MRT diagnostikasi bo'yicha mutaxassis. Bosh miya, umurtqa pog'onasi va bo'g'imlar tekshiruvi.",
            bioRu:
              'Специалист по МРТ-диагностике. Исследования головного мозга, позвоночника и суставов.',
            slotDurationMin: 40,
            schedule: {
              days: WEEKDAYS_FRIDAY,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Bosh miya MRT',
                nameRu: 'МРТ головного мозга',
                priceUzs: 850_000,
                durationMin: 40,
                isPrimary: true,
              },
              {
                nameUz: "Umurtqa pog'onasi MRT",
                nameRu: 'МРТ позвоночника',
                priceUzs: 950_000,
                durationMin: 40,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cseedclinic0000000000003',
    nameUz: 'Dental House klinikasi',
    nameRu: 'Клиника Dental House',
    slug: 'dental-house',
    isVerified: true,
    commissionBps: 1000,
    branches: [
      {
        id: 'cseedbranch0000000000003',
        nameUz: 'Dental House — Mirzo Ulugbek',
        nameRu: 'Dental House — Мирзо Улугбек',
        district: 'mirzo-ulugbek',
        metroStation: 'mirzo-ulugbek',
        addressUz: "Mirzo Ulug'bek tumani, Mustaqillik shoh ko'chasi, 45",
        addressRu: 'Мирзо-Улугбекский район, проспект Мустакиллик, 45',
        lat: 41.3252,
        lng: 69.3312,
        phone: '+998712000303',
        doctors: [
          {
            id: 'cseeddoctor0000000000007',
            fullName: 'Malika Abdullaeva',
            specialtySlug: 'dentist',
            experienceYears: 10,
            bioUz: "Estetik stomatologiya, tish oqartirish va vinirlar bo'yicha mutaxassis.",
            bioRu: 'Специалист по эстетической стоматологии, отбеливанию зубов и винирам.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '10:00',
              endTime: '19:00',
              breakStart: '14:00',
              breakEnd: '15:00',
            },
            services: [
              {
                nameUz: 'Konsultatsiya + diagnostika',
                nameRu: 'Консультация + диагностика',
                priceUzs: 120_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: 'Tish oqartirish',
                nameRu: 'Отбеливание зубов',
                priceUzs: 1_200_000,
                durationMin: 60,
                recallMonths: 12,
              },
              {
                nameUz: 'Keramik vinir (1 tish)',
                nameRu: 'Керамический винир (1 зуб)',
                priceUzs: 3_500_000,
                durationMin: 90,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000008',
            fullName: 'Rustam Nazarov',
            specialtySlug: 'orthodontist',
            experienceYears: 16,
            bioUz: '16 yillik ortodontiya tajribasi. Breket tizimlari va okklyuziya korreksiyasi.',
            bioRu: '16 лет в ортодонтии. Брекет-системы и коррекция окклюзии.',
            slotDurationMin: 40,
            schedule: {
              days: WEEKDAYS_TUESDAY_SATURDAY,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Ortodont konsultatsiyasi',
                nameRu: 'Консультация ортодонта',
                priceUzs: 200_000,
                durationMin: 40,
                isPrimary: true,
              },
              {
                nameUz: "Breket tizimi (1 jag')",
                nameRu: 'Брекет-система (1 челюсть)',
                priceUzs: 8_000_000,
                durationMin: 90,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000009',
            fullName: 'Shahnoza Ismoilova',
            specialtySlug: 'dentist',
            experienceYears: 6,
            bioUz: "Bolalar stomatologiyasi. Qo'rquvsiz davolash va sut tishlari bilan ishlash.",
            bioRu: 'Детская стоматология. Лечение без страха и работа с молочными зубами.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '09:00',
              endTime: '18:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Bolalar stomatologiyasi konsultatsiyasi',
                nameRu: 'Консультация детского стоматолога',
                priceUzs: 150_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: 'Sut tishini olib tashlash',
                nameRu: 'Удаление молочного зуба',
                priceUzs: 200_000,
                durationMin: 30,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cseedclinic0000000000004',
    nameUz: 'Kardio Life klinikasi',
    nameRu: 'Клиника Kardio Life',
    slug: 'kardio-life',
    isVerified: true,
    commissionBps: 1100,
    branches: [
      {
        id: 'cseedbranch0000000000004',
        nameUz: 'Kardio Life — Yakkasaroy',
        nameRu: 'Kardio Life — Яккасарай',
        district: 'yakkasaroy',
        metroStation: 'kosmonavtlar',
        addressUz: "Yakkasaroy tumani, Shota Rustaveli ko'chasi, 18",
        addressRu: 'Яккасарайский район, улица Шота Руставели, 18',
        lat: 41.2895,
        lng: 69.2601,
        phone: '+998712000404',
        doctors: [
          {
            id: 'cseeddoctor0000000000010',
            fullName: 'Farhod Qodirov',
            specialtySlug: 'cardiologist',
            experienceYears: 18,
            bioUz:
              '18 yillik kardiologiya tajribasi. Yuklama testlari, gipertoniya va yurak yetishmovchiligi.',
            bioRu:
              '18 лет в кардиологии. Нагрузочные тесты, гипертония и сердечная недостаточность.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS_FRIDAY,
              startTime: '10:00',
              endTime: '18:00',
              breakStart: '13:30',
              breakEnd: '14:30',
            },
            services: [
              {
                nameUz: 'Kardiolog konsultatsiyasi',
                nameRu: 'Консультация кардиолога',
                priceUzs: 250_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: 'Yuklama testi (veloergometriya)',
                nameRu: 'Нагрузочный тест (велоэргометрия)',
                priceUzs: 550_000,
                durationMin: 60,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000011',
            fullName: 'Zulfiya Mirzaeva',
            specialtySlug: 'cardiologist',
            experienceYears: 12,
            bioUz: 'Kardiolog. Holter monitoringi va yurak ritmi buzilishlari diagnostikasi.',
            bioRu: 'Кардиолог. Холтеровское мониторирование и диагностика нарушений ритма сердца.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Kardiolog konsultatsiyasi',
                nameRu: 'Консультация кардиолога',
                priceUzs: 220_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: '24 soatlik EKG (Holter)',
                nameRu: 'Суточное ЭКГ (Холтер)',
                priceUzs: 450_000,
                durationMin: 40,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000012',
            fullName: 'Otabek Sultonov',
            specialtySlug: 'therapist',
            experienceYears: 8,
            bioUz: 'Terapevt. Arterial bosim nazorati va yurak-qon tomir profilaktikasi.',
            bioRu: 'Терапевт. Контроль артериального давления и сердечно-сосудистая профилактика.',
            slotDurationMin: 20,
            schedule: {
              days: WEEKDAYS_FRIDAY,
              startTime: '08:00',
              endTime: '16:00',
              breakStart: '12:00',
              breakEnd: '13:00',
            },
            services: [
              {
                nameUz: 'Terapevt konsultatsiyasi',
                nameRu: 'Консультация терапевта',
                priceUzs: 110_000,
                durationMin: 20,
                isPrimary: true,
              },
              {
                nameUz: 'Qon bosimini kuzatish',
                nameRu: 'Мониторинг артериального давления',
                priceUzs: 80_000,
                durationMin: 20,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cseedclinic0000000000005',
    nameUz: 'Bolajon bolalar klinikasi',
    nameRu: 'Детская клиника Bolajon',
    slug: 'bolajon-pediatrics',
    isVerified: false,
    commissionBps: 900,
    branches: [
      {
        id: 'cseedbranch0000000000005',
        nameUz: 'Bolajon — Sergeli',
        nameRu: 'Bolajon — Сергели',
        district: 'sergeli',
        metroStation: 'sergeli',
        addressUz: "Sergeli tumani, Yangi Sergeli ko'chasi, 7",
        addressRu: 'Сергелийский район, улица Янги Сергели, 7',
        lat: 41.2226,
        lng: 69.2226,
        phone: '+998712000505',
        doctors: [
          {
            id: 'cseeddoctor0000000000013',
            fullName: 'Gulnora Hasanova',
            specialtySlug: 'pediatrician',
            experienceYears: 14,
            bioUz:
              '14 yillik pediatriya tajribasi. Chaqaloqlar va maktab yoshidagi bolalar salomatligi.',
            bioRu: '14 лет в педиатрии. Здоровье новорождённых и детей школьного возраста.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '08:00',
              endTime: '16:00',
              breakStart: '12:00',
              breakEnd: '13:00',
            },
            services: [
              {
                nameUz: 'Pediatr konsultatsiyasi',
                nameRu: 'Консультация педиатра',
                priceUzs: 140_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: "Yangi tug'ilgan chaqaloq ko'rigi",
                nameRu: 'Осмотр новорождённого',
                priceUzs: 180_000,
                durationMin: 40,
                isHomeVisitAvailable: true,
                homeVisitFeeUzs: 100_000,
                recallMonths: 1,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000014',
            fullName: 'Timur Yuldashev',
            specialtySlug: 'pediatrician',
            experienceYears: 5,
            bioUz: "Pediatr. Emlash jadvali va sog'lom ovqatlanish bo'yicha maslahatlar.",
            bioRu: 'Педиатр. График вакцинации и консультации по здоровому питанию.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Pediatr konsultatsiyasi',
                nameRu: 'Консультация педиатра',
                priceUzs: 120_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: "Emlash bo'yicha maslahat",
                nameRu: 'Консультация по вакцинации',
                priceUzs: 100_000,
                durationMin: 20,
              },
            ],
          },
          {
            id: 'cseeddoctor0000000000015',
            fullName: 'Madina Ergasheva',
            specialtySlug: 'pediatrician',
            experienceYears: 9,
            bioUz: 'Pediatr-allergolog. Bolalarda allergik kasalliklar diagnostikasi va kuzatuvi.',
            bioRu:
              'Педиатр-аллерголог. Диагностика и наблюдение аллергических заболеваний у детей.',
            slotDurationMin: 30,
            schedule: {
              days: WEEKDAYS_TUESDAY_SATURDAY,
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Pediatr konsultatsiyasi',
                nameRu: 'Консультация педиатра',
                priceUzs: 130_000,
                durationMin: 30,
                isPrimary: true,
              },
              {
                nameUz: "Bolalar allergologiyasi ko'rigi",
                nameRu: 'Осмотр детского аллерголога',
                priceUzs: 210_000,
                durationMin: 40,
              },
            ],
          },
        ],
      },
    ],
  },
];

interface StaffSeed {
  phone: string;
  fullName: string;
  role: UserRole;
  language: Language;
  clinicId: string | null;
}

const STAFF: readonly StaffSeed[] = [
  {
    phone: '+998900000001',
    fullName: 'ShifoBook Super Admin',
    role: UserRole.SUPER_ADMIN,
    language: Language.UZ,
    clinicId: null,
  },
  {
    phone: '+998901000001',
    fullName: 'Shifo Plus Administrator',
    role: UserRole.CLINIC_ADMIN,
    language: Language.UZ,
    clinicId: 'cseedclinic0000000000001',
  },
  {
    phone: '+998901000002',
    fullName: 'Medion Administrator',
    role: UserRole.CLINIC_ADMIN,
    language: Language.RU,
    clinicId: 'cseedclinic0000000000002',
  },
  {
    phone: '+998901000003',
    fullName: 'Dental House Administrator',
    role: UserRole.CLINIC_ADMIN,
    language: Language.UZ,
    clinicId: 'cseedclinic0000000000003',
  },
  {
    phone: '+998901000004',
    fullName: 'Kardio Life Administrator',
    role: UserRole.CLINIC_ADMIN,
    language: Language.RU,
    clinicId: 'cseedclinic0000000000004',
  },
  {
    phone: '+998901000005',
    fullName: 'Bolajon Administrator',
    role: UserRole.CLINIC_ADMIN,
    language: Language.UZ,
    clinicId: 'cseedclinic0000000000005',
  },
  {
    phone: '+998902000001',
    fullName: 'Shifo Plus Receptionist',
    role: UserRole.RECEPTIONIST,
    language: Language.UZ,
    clinicId: 'cseedclinic0000000000001',
  },
  {
    phone: '+998902000002',
    fullName: 'Medion Receptionist',
    role: UserRole.RECEPTIONIST,
    language: Language.RU,
    clinicId: 'cseedclinic0000000000002',
  },
];

const PATIENTS: readonly StaffSeed[] = [
  {
    phone: '+998907777777',
    fullName: 'Demo Patient',
    role: UserRole.PATIENT,
    language: Language.UZ,
    clinicId: null,
  },
];

async function main(): Promise<void> {
  let clinicCount = 0;
  let branchCount = 0;
  let doctorCount = 0;
  let serviceCount = 0;
  let scheduleCount = 0;

  for (const [clinicIndex, clinic] of ALL_CLINICS.entries()) {
    await prisma.clinic.upsert({
      where: { id: clinic.id },
      update: {
        nameUz: clinic.nameUz,
        nameRu: clinic.nameRu,
        slug: clinic.slug,
        isVerified: clinic.isVerified,
        isActive: true,
        commissionBps: clinic.commissionBps,
      },
      create: {
        id: clinic.id,
        nameUz: clinic.nameUz,
        nameRu: clinic.nameRu,
        slug: clinic.slug,
        isVerified: clinic.isVerified,
        isActive: true,
        commissionBps: clinic.commissionBps,
      },
    });
    clinicCount += 1;

    for (const [branchIndex, branch] of clinic.branches.entries()) {
      await prisma.clinicBranch.upsert({
        where: { id: branch.id },
        update: {
          clinicId: clinic.id,
          nameUz: branch.nameUz,
          nameRu: branch.nameRu,
          city: 'Tashkent',
          district: branch.district,
          metroStation: branch.metroStation,
          addressUz: branch.addressUz,
          addressRu: branch.addressRu,
          lat: branch.lat,
          lng: branch.lng,
          phone: branch.phone,
        },
        create: {
          id: branch.id,
          clinicId: clinic.id,
          nameUz: branch.nameUz,
          nameRu: branch.nameRu,
          city: 'Tashkent',
          district: branch.district,
          metroStation: branch.metroStation,
          addressUz: branch.addressUz,
          addressRu: branch.addressRu,
          lat: branch.lat,
          lng: branch.lng,
          phone: branch.phone,
        },
      });
      branchCount += 1;

      for (const [doctorIndex, doctor] of branch.doctors.entries()) {
        await prisma.doctor.upsert({
          where: { id: doctor.id },
          update: {
            clinicId: clinic.id,
            branchId: branch.id,
            fullName: doctor.fullName,
            specialtySlug: doctor.specialtySlug,
            experienceYears: doctor.experienceYears,
            bioUz: doctor.bioUz,
            bioRu: doctor.bioRu,
            slotDurationMin: doctor.slotDurationMin,
            isActive: true,
          },
          create: {
            id: doctor.id,
            clinicId: clinic.id,
            branchId: branch.id,
            fullName: doctor.fullName,
            specialtySlug: doctor.specialtySlug,
            experienceYears: doctor.experienceYears,
            bioUz: doctor.bioUz,
            bioRu: doctor.bioRu,
            slotDurationMin: doctor.slotDurationMin,
            isActive: true,
          },
        });
        doctorCount += 1;

        for (const [serviceIndex, service] of doctor.services.entries()) {
          const serviceId = `cseedsvc${String(clinicIndex + 1).padStart(2, '0')}${String(
            branchIndex + 1,
          ).padStart(2, '0')}${String(doctorIndex + 1).padStart(2, '0')}${String(
            serviceIndex + 1,
          ).padStart(2, '0')}`;

          const data = {
            doctorId: doctor.id,
            nameUz: service.nameUz,
            nameRu: service.nameRu,
            priceTiyin: priceTiyin(service.priceUzs),
            durationMin: service.durationMin,
            isPrimary: service.isPrimary ?? false,
            isHomeVisitAvailable: service.isHomeVisitAvailable ?? false,
            homeVisitFeeTiyin:
              service.homeVisitFeeUzs === undefined ? null : priceTiyin(service.homeVisitFeeUzs),
            recallMonths: service.recallMonths ?? null,
          };

          await prisma.doctorService.upsert({
            where: { id: serviceId },
            update: data,
            create: { id: serviceId, ...data },
          });
          serviceCount += 1;
        }

        // Deactivate stale rules before re-applying the current weekly schedule.
        await prisma.doctorScheduleRule.updateMany({
          where: { doctorId: doctor.id, isActive: true },
          data: { isActive: false },
        });

        for (const dayOfWeek of doctor.schedule.days) {
          const rule = {
            startTime: doctor.schedule.startTime,
            endTime: doctor.schedule.endTime,
            breakStart: doctor.schedule.breakStart ?? null,
            breakEnd: doctor.schedule.breakEnd ?? null,
            isActive: true,
          };
          await prisma.doctorScheduleRule.upsert({
            where: { doctorId_dayOfWeek: { doctorId: doctor.id, dayOfWeek } },
            update: rule,
            create: { doctorId: doctor.id, dayOfWeek, ...rule },
          });
          scheduleCount += 1;
        }
      }
    }
  }

  for (const staff of [...STAFF, ...PATIENTS]) {
    await prisma.user.upsert({
      where: { phone: staff.phone },
      update: {
        fullName: staff.fullName,
        role: staff.role,
        language: staff.language,
        clinicId: staff.clinicId,
      },
      create: {
        phone: staff.phone,
        fullName: staff.fullName,
        role: staff.role,
        language: staff.language,
        clinicId: staff.clinicId,
      },
    });
  }

  console.log(
    [
      'Seed complete:',
      `${clinicCount} clinics`,
      `${branchCount} branches`,
      `${doctorCount} doctors`,
      `${serviceCount} services`,
      `${scheduleCount} schedule rules`,
      `${STAFF.length + PATIENTS.length} users`,
    ].join(' '),
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
\n

// Uzbek healthcare data from Shifobook frontend mock dataset
const UZBEK_CLINICS: readonly ClinicSeed[] = [
  {
    id: 'uzbclinic001',
    nameUz: 'ShifoMed Klinikasi',
    nameRu: 'Шифомедик клиника',
    slug: 'shifomed',
    isVerified: true,
    commissionBps: 1000,
    branches: [
      {
        id: 'uzbbranch001',
        nameUz: 'ShifoMed — Yunusobod',
        nameRu: 'ShifoMed — Юнусабад',
        district: 'yunusobod',
        metroStation: 'buyuk-ipak-yoli',
        addressUz: 'Yunusobod ko'chasi, 15',
        addressRu: 'ул. Юнусабадская, 15',
        lat: 41.3205,
        lng: 69.2512,
        phone: '+998711234567',
        doctors: [
          {
            id: 'uzbdoctor001',
            fullName: 'Dr. Sardor Karimov',
            specialtySlug: 'therapist',
            experienceYears: 8,
            bioUz: 'Tejoriy tanim, 8 yillik tajriba',
            bioRu: 'Терапевт с 8-летним стажем',
            slotDurationMin: 30,
            schedule: {
              days: [1, 2, 3, 4, 5, 6],
              startTime: '08:00',
              endTime: '20:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Terapevt konsultatsiyasi',
                nameRu: 'Консультация терапевта',
                priceUzs: 15000,
                durationMin: 30,
                isPrimary: true,
              },
            ],
          },
          {
            id: 'uzbdoctor002',
            fullName: 'Dr. Dilnoza Rakhimova',
            specialtySlug: 'gynecologist',
            experienceYears: 12,
            bioUz: 'Ginekolog, 12 yillik tajriba',
            bioRu: 'Гинеколог с 12-летним стажем',
            slotDurationMin: 30,
            schedule: {
              days: [1, 2, 3, 4, 5],
              startTime: '09:00',
              endTime: '18:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Ginekolog konsultatsiyasi',
                nameRu: 'Консультация гинеколога',
                priceUzs: 20000,
                durationMin: 30,
                isPrimary: true,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'uzbclinic002',
    nameUz: 'Akfa Medline Diagnostic',
    nameRu: 'Акфа МедилайнДиагностический',
    slug: 'akfa-medline',
    isVerified: true,
    commissionBps: 1200,
    branches: [
      {
        id: 'uzbbranch002',
        nameUz: 'Akfa Medline — Chilonzor',
        nameRu: 'Akfa Medline — Чиланзар',
        district: 'chilonzor',
        metroStation: 'amir-temur-xiyoboni',
        addressUz: 'Chilonzor ko'chasi, 22',
        addressRu: 'ул. Чиланзарская, 22',
        lat: 41.3045,
        lng: 69.2789,
        phone: '+998712345678',
        doctors: [
          {
            id: 'uzbdoctor003',
            fullName: 'Dr. Jamshid Tursunov',
            specialtySlug: 'cardiologist',
            experienceYears: 15,
            bioUz: 'Kardiolog, 15 yillik tajriba',
            bioRu: 'Кардиолог с 15-летним стажем',
            slotDurationMin: 30,
            schedule: {
              days: [1, 2, 3, 4, 5, 6],
              startTime: '10:00',
              endTime: '18:00',
              breakStart: '13:30',
              breakEnd: '14:30',
            },
            services: [
              {
                nameUz: 'Kardiolog konsultatsiyasi',
                nameRu: 'Консультация кардиолога',
                priceUzs: 25000,
                durationMin: 30,
                isPrimary: true,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'uzbclinic003',
    nameUz: "Sog'lom Hayot Med",
    nameRu: 'Соглом Хоит Мед',
    slug: 'sog'lom-hayot',
    isVerified: false,
    commissionBps: 900,
    branches: [
      {
        id: 'uzbbranch003',
        nameUz: 'Sog'lom Hayot — Mirzo Ulug'bek',
        nameRu: 'Соглом Хоит — Мирзо Улугбек',
        district: 'mirobod',
        metroStation: 'mustaqillik-maydoni',
        addressUz: 'Mirobod ko'chasi, 8',
        addressRu: 'ул. Мироободская, 8',
        lat: 41.2912,
        lng: 69.2456,
        phone: '+998712345679',
        doctors: [
          {
            id: 'uzbdoctor004',
            fullName: 'Dr. Shoira Usmanova',
            specialtySlug: 'pediatrician',
            experienceYears: 6,
            bioUz: 'Pediatr, 6 yillik tajriba',
            bioRu: 'Педиатр с 6-летним стажем',
            slotDurationMin: 30,
            schedule: {
              days: [1, 2, 3, 4, 5, 6],
              startTime: '09:00',
              endTime: '17:00',
              breakStart: '13:00',
              breakEnd: '14:00',
            },
            services: [
              {
                nameUz: 'Pediatr konsultatsiyasi',
                nameRu: 'Консультация педиатра',
                priceUzs: 12000,
                durationMin: 30,
                isPrimary: true,
              },
            ],
          },
        ],
      },
    ],
  },
];

// Merge clinics for seeding
