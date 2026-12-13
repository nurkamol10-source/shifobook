export interface LocalizedName {
  uz: string;
  ru: string;
  en: string;
}

export interface TashkentDistrict extends LocalizedName {
  slug: string;
}

/**
 * The 12 administrative districts of Tashkent city.
 * Slugs are stable API identifiers — never rename them after launch.
 */
export const TASHKENT_DISTRICTS = [
  {
    slug: 'bektemir',
    uz: 'Bektemir',
    ru: 'Бектемирский',
    en: 'Bektemir',
  },
  {
    slug: 'chilonzor',
    uz: 'Chilonzor',
    ru: 'Чиланзарский',
    en: 'Chilanzar',
  },
  {
    slug: 'mirobod',
    uz: 'Mirobod',
    ru: 'Мирабадский',
    en: 'Mirabad',
  },
  {
    slug: 'mirzo-ulugbek',
    uz: "Mirzo Ulug'bek",
    ru: 'Мирзо-Улугбекский',
    en: 'Mirzo Ulugbek',
  },
  {
    slug: 'olmazor',
    uz: 'Olmazor',
    ru: 'Алмазарский',
    en: 'Almazar',
  },
  {
    slug: 'sergeli',
    uz: 'Sergeli',
    ru: 'Сергелийский',
    en: 'Sergeli',
  },
  {
    slug: 'shayxontohur',
    uz: 'Shayxontohur',
    ru: 'Шайхантахурский',
    en: 'Shaykhantahur',
  },
  {
    slug: 'uchtepa',
    uz: 'Uchtepa',
    ru: 'Учтепинский',
    en: 'Uchtepa',
  },
  {
    slug: 'yakkasaroy',
    uz: 'Yakkasaroy',
    ru: 'Яккасарайский',
    en: 'Yakkasaray',
  },
  {
    slug: 'yashnobod',
    uz: 'Yashnobod',
    ru: 'Яшнабадский',
    en: 'Yashnabad',
  },
  {
    slug: 'yunusobod',
    uz: 'Yunusobod',
    ru: 'Юнусабадский',
    en: 'Yunusabad',
  },
  {
    slug: 'yangihayot',
    uz: 'Yangihayot',
    ru: 'Янгихаётский',
    en: 'Yangihayot',
  },
] as const satisfies readonly TashkentDistrict[];

export type TashkentDistrictSlug = (typeof TASHKENT_DISTRICTS)[number]['slug'];

export const TASHKENT_DISTRICT_SLUGS = TASHKENT_DISTRICTS.map((district) => district.slug) as [
  TashkentDistrictSlug,
  ...TashkentDistrictSlug[],
];

export function getTashkentDistrict(slug: string): TashkentDistrict | undefined {
  return TASHKENT_DISTRICTS.find((district) => district.slug === slug);
}

export function isTashkentDistrictSlug(slug: string): slug is TashkentDistrictSlug {
  return TASHKENT_DISTRICTS.some((district) => district.slug === slug);
}

export function getDistrictName(slug: TashkentDistrictSlug, locale: keyof LocalizedName): string {
  const district = getTashkentDistrict(slug);
  return district ? district[locale] : slug;
}
