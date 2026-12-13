import type { LocalizedName } from './districts';

export interface MetroStationBase extends LocalizedName {
  slug: string;
}

export interface MetroLine {
  slug: string;
  name: LocalizedName;
  color: string;
  stations: readonly MetroStationBase[];
}

export interface TashkentMetroStation extends MetroStationBase {
  lineSlug: string;
  lineName: LocalizedName;
}

/**
 * Tashkent metro network (50 stations across the Chilonzor, O'zbekiston,
 * Yunusobod and overground Circle lines), used for search and clinic branch filters.
 * Station slugs are stable API identifiers.
 */
export const TASHKENT_METRO_LINES = [
  {
    slug: 'chilonzor',
    name: {
      uz: "Chilonzor yo'li",
      ru: 'Чиланзарская линия',
      en: 'Chilanzar line',
    },
    color: '#E31E24',
    stations: [
      {
        slug: 'buyuk-ipak-yoli',
        uz: "Buyuk Ipak Yo'li",
        ru: 'Буюк Ипак Йули',
        en: 'Buyuk Ipak Yuli',
      },
      { slug: 'pushkin', uz: 'Pushkin', ru: 'Пушкинская', en: 'Pushkin' },
      { slug: 'hamid-olimjon', uz: 'Hamid Olimjon', ru: 'Хамида Олимджана', en: 'Hamid Olimjon' },
      {
        slug: 'amir-temur-xiyoboni',
        uz: 'Amir Temur xiyoboni',
        ru: 'Сквер Амира Темура',
        en: 'Amir Temur Avenue',
      },
      {
        slug: 'mustaqillik-maydoni',
        uz: 'Mustaqillik maydoni',
        ru: 'Площадь Независимости',
        en: 'Independence Square',
      },
      { slug: 'paxtakor', uz: 'Paxtakor', ru: 'Пахтакор', en: 'Pakhtakor' },
      {
        slug: 'xalqlar-dostligi',
        uz: "Xalqlar Do'stligi",
        ru: 'Дружбы Народов',
        en: 'Friendship of Peoples',
      },
      { slug: 'milliy-bog', uz: "Milliy bog'", ru: 'Национальный парк', en: 'National Park' },
      { slug: 'novza', uz: 'Novza', ru: 'Новза', en: 'Novza' },
      { slug: 'mirzo-ulugbek', uz: "Mirzo Ulug'bek", ru: 'Мирзо Улугбека', en: 'Mirzo Ulugbek' },
      { slug: 'chilonzor', uz: 'Chilonzor', ru: 'Чиланзар', en: 'Chilanzar' },
      { slug: 'ozgarish', uz: "O'zgarish", ru: 'Узгариш', en: 'Ozgarish' },
      { slug: 'olmazor', uz: 'Olmazor', ru: 'Алмазар', en: 'Almazar' },
      { slug: 'choshtepa', uz: 'Choshtepa', ru: 'Чоштепа', en: 'Choshtepa' },
      { slug: 'sergeli', uz: 'Sergeli', ru: 'Сергели', en: 'Sergeli' },
      { slug: 'chinor', uz: 'Chinor', ru: 'Чинар', en: 'Chinor' },
      { slug: 'yangihayot', uz: 'Yangihayot', ru: 'Янгихаёт', en: 'Yangihayot' },
    ],
  },
  {
    slug: 'ozbekiston',
    name: {
      uz: "O'zbekiston yo'li",
      ru: 'Узбекистанская линия',
      en: 'Uzbekistan line',
    },
    color: '#0072BC',
    stations: [
      { slug: 'beruniy', uz: 'Beruniy', ru: 'Беруни', en: 'Beruniy' },
      { slug: 'tinchlik', uz: 'Tinchlik', ru: 'Тинчлик', en: 'Tinchlik' },
      { slug: 'chorsu', uz: 'Chorsu', ru: 'Чорсу', en: 'Chorsu' },
      { slug: 'gafur-gulom', uz: "G'afur G'ulom", ru: 'Гафура Гуляма', en: 'Gafur Gulyam' },
      { slug: 'alisher-navoiy', uz: 'Alisher Navoiy', ru: 'Алишера Навои', en: 'Alisher Navoiy' },
      { slug: 'ozbekiston', uz: "O'zbekiston", ru: 'Узбекистан', en: 'Uzbekistan' },
      { slug: 'kosmonavtlar', uz: 'Kosmonavtlar', ru: 'Космонавтов', en: 'Kosmonavtlar' },
      { slug: 'oybek', uz: 'Oybek', ru: 'Айбек', en: 'Oybek' },
      { slug: 'toshkent', uz: 'Toshkent', ru: 'Ташкент', en: 'Tashkent' },
      { slug: 'mashinasozlar', uz: 'Mashinasozlar', ru: 'Машиностроителей', en: 'Mashinasozlar' },
      { slug: 'dostlik', uz: "Do'stlik", ru: 'Дружба', en: 'Dostlik' },
    ],
  },
  {
    slug: 'yunusobod',
    name: {
      uz: "Yunusobod yo'li",
      ru: 'Юнусабадская линия',
      en: 'Yunusabad line',
    },
    color: '#00A651',
    stations: [
      { slug: 'mingorik', uz: "Ming O'rik", ru: 'Мингурик', en: 'Ming Orik' },
      { slug: 'yunus-rajabiy', uz: 'Yunus Rajabiy', ru: 'Юнуса Раджаби', en: 'Yunus Rajabiy' },
      {
        slug: 'abdulla-qodiriy',
        uz: 'Abdulla Qodiriy',
        ru: 'Абдуллы Кадыри',
        en: 'Abdulla Qodiriy',
      },
      { slug: 'minor', uz: 'Minor', ru: 'Минор', en: 'Minor' },
      { slug: 'bodomzor', uz: 'Bodomzor', ru: 'Бодомзор', en: 'Bodomzor' },
      { slug: 'shahriston', uz: 'Shahriston', ru: 'Шахристан', en: 'Shahriston' },
      { slug: 'yunusobod', uz: 'Yunusobod', ru: 'Юнусабад', en: 'Yunusabad' },
      { slug: 'turkiston', uz: 'Turkiston', ru: 'Туркестан', en: 'Turkiston' },
    ],
  },
  {
    slug: 'halqa',
    name: {
      uz: "Yer usti halqa yo'li",
      ru: 'Наземная кольцевая линия',
      en: 'Overground Circle line',
    },
    color: '#FDB913',
    stations: [
      { slug: 'almas', uz: 'Almas', ru: 'Алмас', en: 'Almas' },
      { slug: 'matonat', uz: 'Matonat', ru: 'Матонат', en: 'Matonat' },
      { slug: 'qipchok', uz: 'Qipchoq', ru: 'Кипчак', en: 'Qipchoq' },
      { slug: 'qiyot', uz: 'Qiyot', ru: 'Киёт', en: 'Qiyot' },
      { slug: 'qoyliq', uz: "Qo'yliq", ru: 'Куйлюк', en: 'Qoyliq' },
      { slug: 'quruvchilar', uz: 'Quruvchilar', ru: 'Курувчилар', en: 'Quruvchilar' },
      { slug: 'rohat', uz: 'Rohat', ru: 'Рохат', en: 'Rohat' },
      { slug: 'texnopark', uz: 'Texnopark', ru: 'Технопарк', en: 'Texnopark' },
      { slug: 'tolarik', uz: 'Tolarik', ru: 'Толарик', en: 'Tolarik' },
      { slug: 'turon', uz: 'Turon', ru: 'Турон', en: 'Turon' },
      { slug: 'tuzel', uz: 'Tuzel', ru: 'Тузель', en: 'Tuzel' },
      { slug: 'xonobod', uz: 'Xonobod', ru: 'Ханабад', en: 'Xonobod' },
      { slug: 'yangiobod', uz: 'Yangiobod', ru: 'Янгиабад', en: 'Yangiobod' },
      { slug: 'yashnobod', uz: 'Yashnobod', ru: 'Яшнабад', en: 'Yashnabad' },
    ],
  },
] as const satisfies readonly MetroLine[];

export type MetroLineSlug = (typeof TASHKENT_METRO_LINES)[number]['slug'];

export type TashkentMetroStationSlug =
  (typeof TASHKENT_METRO_LINES)[number]['stations'][number]['slug'];

export const TASHKENT_METRO_STATIONS: readonly TashkentMetroStation[] =
  TASHKENT_METRO_LINES.flatMap((line) =>
    line.stations.map((station) => ({
      ...station,
      lineSlug: line.slug,
      lineName: line.name,
    })),
  );

export const TASHKENT_METRO_STATION_SLUGS = TASHKENT_METRO_STATIONS.map(
  (station) => station.slug,
) as [TashkentMetroStationSlug, ...TashkentMetroStationSlug[]];

export function getMetroStation(slug: string): TashkentMetroStation | undefined {
  return TASHKENT_METRO_STATIONS.find((station) => station.slug === slug);
}

export function getMetroLine(slug: string): MetroLine | undefined {
  return TASHKENT_METRO_LINES.find((line) => line.slug === slug);
}

export function getMetroStationsByLine(lineSlug: string): readonly TashkentMetroStation[] {
  return TASHKENT_METRO_STATIONS.filter((station) => station.lineSlug === lineSlug);
}

export function isTashkentMetroStationSlug(slug: string): slug is TashkentMetroStationSlug {
  return TASHKENT_METRO_STATIONS.some((station) => station.slug === slug);
}
