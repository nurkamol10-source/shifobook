import type { LocalizedName } from './districts';

export type SpecialtyCategory =
  'dental' | 'diagnostics' | 'cardiology' | 'pediatrics' | 'women' | 'primary' | 'ent' | 'other';

export interface MedicalSpecialty extends LocalizedName {
  slug: string;
  category: SpecialtyCategory;
  /** Lucide icon name used by the patient web category grid. */
  icon: string;
}

/**
 * Medical specialty catalog used by search, doctor profiles and the home category grid.
 * Slugs are stable API identifiers (`Doctor.specialtySlug`) — never rename them after launch.
 */
export const SPECIALTIES = [
  {
    slug: 'dentist',
    uz: 'Stomatolog',
    ru: 'Стоматолог',
    en: 'Dentist',
    category: 'dental',
    icon: 'Tooth',
  },
  {
    slug: 'orthodontist',
    uz: 'Ortodont',
    ru: 'Ортодонт',
    en: 'Orthodontist',
    category: 'dental',
    icon: 'Smile',
  },
  {
    slug: 'cardiologist',
    uz: 'Kardiolog',
    ru: 'Кардиолог',
    en: 'Cardiologist',
    category: 'cardiology',
    icon: 'HeartPulse',
  },
  {
    slug: 'pediatrician',
    uz: 'Pediatr',
    ru: 'Педиатр',
    en: 'Pediatrician',
    category: 'pediatrics',
    icon: 'Baby',
  },
  {
    slug: 'gynecologist',
    uz: 'Ginekolog',
    ru: 'Гинеколог',
    en: 'Gynecologist',
    category: 'women',
    icon: 'Flower2',
  },
  {
    slug: 'therapist',
    uz: 'Terapevt',
    ru: 'Терапевт',
    en: 'General Practitioner',
    category: 'primary',
    icon: 'Stethoscope',
  },
  {
    slug: 'ultrasound',
    uz: 'UZI shifokori',
    ru: 'Врач УЗИ',
    en: 'Ultrasound Specialist',
    category: 'diagnostics',
    icon: 'ScanLine',
  },
  {
    slug: 'mri',
    uz: 'MRT diagnostikasi',
    ru: 'МРТ-диагностика',
    en: 'MRI Diagnostics',
    category: 'diagnostics',
    icon: 'Scan',
  },
  {
    slug: 'ct',
    uz: 'KT diagnostikasi',
    ru: 'КТ-диагностика',
    en: 'CT Diagnostics',
    category: 'diagnostics',
    icon: 'ScanSearch',
  },
  {
    slug: 'laboratory',
    uz: 'Laboratoriya tahlillari',
    ru: 'Лабораторные анализы',
    en: 'Laboratory Tests',
    category: 'diagnostics',
    icon: 'FlaskConical',
  },
  {
    slug: 'lor',
    uz: 'LOR (quloq, tomoq, burun)',
    ru: 'ЛОР (оториноларинголог)',
    en: 'ENT Specialist',
    category: 'ent',
    icon: 'Ear',
  },
  {
    slug: 'dermatologist',
    uz: 'Dermatolog',
    ru: 'Дерматолог',
    en: 'Dermatologist',
    category: 'other',
    icon: 'Sparkles',
  },
  {
    slug: 'neurologist',
    uz: 'Nevrolog',
    ru: 'Невролог',
    en: 'Neurologist',
    category: 'other',
    icon: 'Brain',
  },
  {
    slug: 'ophthalmologist',
    uz: 'Oftalmolog',
    ru: 'Офтальмолог',
    en: 'Ophthalmologist',
    category: 'other',
    icon: 'Eye',
  },
  {
    slug: 'orthopedist',
    uz: 'Ortoped-traumatolog',
    ru: 'Ортопед-травматолог',
    en: 'Orthopedist',
    category: 'other',
    icon: 'Bone',
  },
  {
    slug: 'endocrinologist',
    uz: 'Endokrinolog',
    ru: 'Эндокринолог',
    en: 'Endocrinologist',
    category: 'other',
    icon: 'Activity',
  },
  {
    slug: 'urologist',
    uz: 'Urolog',
    ru: 'Уролог',
    en: 'Urologist',
    category: 'other',
    icon: 'Droplets',
  },
  {
    slug: 'gastroenterologist',
    uz: 'Gastroenterolog',
    ru: 'Гастроэнтеролог',
    en: 'Gastroenterologist',
    category: 'other',
    icon: 'Pill',
  },
  {
    slug: 'surgeon',
    uz: 'Jarroh',
    ru: 'Хирург',
    en: 'Surgeon',
    category: 'other',
    icon: 'Scissors',
  },
  {
    slug: 'allergist',
    uz: 'Allergolog',
    ru: 'Аллерголог',
    en: 'Allergist',
    category: 'other',
    icon: 'Wind',
  },
  {
    slug: 'physiotherapist',
    uz: 'Fizioterapevt',
    ru: 'Физиотерапевт',
    en: 'Physiotherapist',
    category: 'other',
    icon: 'Zap',
  },
  {
    slug: 'psychiatrist',
    uz: 'Psixiatr',
    ru: 'Психиатр',
    en: 'Psychiatrist',
    category: 'other',
    icon: 'HeartHandshake',
  },
] as const satisfies readonly MedicalSpecialty[];

export type MedicalSpecialtySlug = (typeof SPECIALTIES)[number]['slug'];

export const SPECIALTY_SLUGS = SPECIALTIES.map((specialty) => specialty.slug) as [
  MedicalSpecialtySlug,
  ...MedicalSpecialtySlug[],
];

/** Home 2×4 category grid, in display order. */
export const HOME_SPECIALTY_SLUGS = [
  'dentist',
  'ultrasound',
  'cardiologist',
  'pediatrician',
  'gynecologist',
  'therapist',
  'laboratory',
  'lor',
] as const satisfies readonly MedicalSpecialtySlug[];

export const SPECIALTY_BY_CATEGORY: Record<SpecialtyCategory, readonly MedicalSpecialtySlug[]> = {
  dental: ['dentist', 'orthodontist'],
  diagnostics: ['ultrasound', 'mri', 'ct', 'laboratory'],
  cardiology: ['cardiologist'],
  pediatrics: ['pediatrician'],
  women: ['gynecologist'],
  primary: ['therapist'],
  ent: ['lor'],
  other: SPECIALTIES.filter((specialty) => specialty.category === 'other').map(
    (specialty) => specialty.slug,
  ) as MedicalSpecialtySlug[],
};

export function getSpecialty(slug: string): MedicalSpecialty | undefined {
  return SPECIALTIES.find((specialty) => specialty.slug === slug);
}

export function isMedicalSpecialtySlug(slug: string): slug is MedicalSpecialtySlug {
  return SPECIALTIES.some((specialty) => specialty.slug === slug);
}

export function getSpecialtyName(slug: string, locale: keyof LocalizedName): string {
  return getSpecialty(slug)?.[locale] ?? slug;
}

export function getHomeSpecialties(): readonly MedicalSpecialty[] {
  return HOME_SPECIALTY_SLUGS.map((slug) => {
    const specialty = getSpecialty(slug);
    if (!specialty) throw new Error(`Unknown specialty slug: ${slug}`);
    return specialty;
  });
}
