import {
  formatUlaanbaatarFromIso,
  getUlaanbaatarDateKey,
  getUlaanbaatarHour,
  getUlaanbaatarTimeStamp,
  getUlaanbaatarWeekday,
  normalizeStationEpochMs,
} from '../utils/time';

export type TabId = 'today' | 'map' | 'weather' | 'advice' | 'ai';

export type ColorThemeId = 'original' | 'dark';

export interface ColorThemeOption {
  id: ColorThemeId;
  name: string;
  swatchHex: string;
  accentHex: string;
  isDark: boolean;
}

export const COLOR_THEMES: ColorThemeOption[] = [
  {
    id: 'original',
    name: 'Цагаан Неон (Light)',
    swatchHex: '#f8fafc',
    accentHex: '#00e5ff',
    isDark: false,
  },
  {
    id: 'dark',
    name: 'Неон (Харанхуй)',
    swatchHex: '#0f131d',
    accentHex: '#00f0ff',
    isDark: true,
  },
];

export type MedicalConditionId =
  | 'none'
  | 'asthma'
  | 'heart'
  | 'respiratory'
  | 'allergy'
  | 'pregnancy'
  | 'sensitive_family';

export interface MedicalConditionOption {
  id: MedicalConditionId;
  label: string;
  description: string;
  safeLimit: number;
  dangerLimit: number;
}

export const MEDICAL_CONDITIONS: MedicalConditionOption[] = [
  {
    id: 'none',
    label: 'Онцгой эмгэггүй (Энгийн)',
    description: 'Стандарт агаарын чанарын үнэлгээ ба зөвлөгөө авах',
    safeLimit: 100,
    dangerLimit: 150,
  },
  {
    id: 'asthma',
    label: 'Астма / Багтраа',
    description: 'PM2.5 болон хүйтэн агаарын цочролд маш мэдрэг тул хатуу хязгаараар үнэлнэ',
    safeLimit: 60,
    dangerLimit: 100,
  },
  {
    id: 'heart',
    label: 'Зүрх судасны өвчин',
    description: 'Нарийн тоосонцор цусны даралт, зүрхний ачаалалд нөлөөлөх эрсдэлийг тооцно',
    safeLimit: 70,
    dangerLimit: 115,
  },
  {
    id: 'respiratory',
    label: 'Амьсгалын замын архаг өвчин (Бронхит)',
    description: 'Уушги болон гуурсан хоолойн цочролоос сэргийлэх горим',
    safeLimit: 65,
    dangerLimit: 105,
  },
  {
    id: 'allergy',
    label: 'Тоос болон утааны харшил',
    description: 'Салхитай болон тоосонцор ихтэй бүсийн анхааруулгыг чангаруулна',
    safeLimit: 75,
    dangerLimit: 120,
  },
  {
    id: 'pregnancy',
    label: 'Жирэмсэн эх',
    description: 'Эх болон ургийн аюулгүй байдлыг нэн тэргүүнд тавьсан зөвлөгөө',
    safeLimit: 65,
    dangerLimit: 105,
  },
  {
    id: 'sensitive_family',
    label: 'Бага насны хүүхэд эсвэл ахмад настай хамт',
    description: 'Гэр бүлийн эмзэг гишүүдийн хамт гадуур зорчих үнэлгээ',
    safeLimit: 75,
    dangerLimit: 115,
  },
];

export type PlaceCategory = 'crowded' | 'duureg' | 'area';
export type CrowdLevel = 'Маш их' | 'Их' | 'Дунд' | 'Бага';

export interface HourlyPoint {
  hour: string;
  aqi: number;
  pm25: number;
  temp: number;
  wind: number;
}

export interface DailyForecast {
  day: string;
  condition: string;
  high: number;
  low: number;
  wind: number;
  expectedAqi: number;
  precipProb?: number | null;
  source?: string;
}

export interface OfficialWeatherSource {
  name: string;
  org: string;
  url: string;
}

export interface OfficialMetarStation {
  icao: string;
  name: string;
  temp: number;
  feelsLike: number;
  dewPoint: number | null;
  humidity: number | null;
  windMs: number;
  windDir: string;
  pressureHpa: number | null;
  visibilityKm: number | null;
  condition: string;
  reportTime: string;
  rawMetar: string;
}

export interface OfficialForecastDay {
  date: string;
  high: number | null;
  low: number | null;
  condition: string;
  nightCondition?: string;
  windMs: number | null;
  precipProbDay: number | null;
  source: string;
}

export interface OfficialNamemStationForecast {
  city: string;
  days: Array<{
    date: string;
    tempDay: number | null;
    tempNight: number | null;
    phenoDay: string;
    phenoNight: string;
    windDay: number | null;
    windNight: number | null;
    precipProbDay: number | null;
    precipProbNight: number | null;
  }>;
}

export interface OfficialWeatherData {
  city: string;
  observedAt: string | null;
  forecastIssuedAt: string | null;
  sources: OfficialWeatherSource[];
  current: {
    stationCode: string;
    stationName: string;
    temp: number;
    feelsLike: number;
    dewPoint: number | null;
    humidity: number | null;
    windMs: number;
    windDir: string;
    pressureHpa: number | null;
    visibilityKm: number | null;
    condition: string;
    rawMetar: string;
  } | null;
  metarStations: OfficialMetarStation[];
  namemStations: OfficialNamemStationForecast[];
  forecastDays: OfficialForecastDay[];
}

export interface StationPollutants {
  pm25: number;
  pm10: number;
  no2: number;
  so2: number;
  co: number;
  o3: number;
}

export interface Station {
  id: string;
  name: string;
  fullDistrict: string;
  category: PlaceCategory;
  crowdLevel: CrowdLevel;
  crowdScore: number;
  placeSummary: string;
  aqi: number;
  pm25: number;
  pollutants?: StationPollutants;
  temp: number;
  feelsLike: number;
  wind: number;
  windDir: string;
  humidity: number;
  pressure: number;
  visibilityKm: number;
  weatherCondition: string;
  updatedAt: string;
  desktopPos: { top: number; left: number };
  mobilePos: { top: number; left: number };
  hourlyOffset: number;
  aliases: string[];
  isOuterDistrict?: boolean;
  isPredicted?: boolean;
  predictedSources?: Array<{ name: string; aqi: number; weightPct: number }>;
  sourceNote?: string;
  liveHourly?: HourlyPoint[];
  liveWeekly?: DailyForecast[];
  waqiUid?: number;
  isExactWaqi?: boolean;
  waqiStationName?: string;
  dominentpol?: string;
  waqiIaqi?: {
    pm25?: number;
    pm10?: number;
    no2?: number;
    so2?: number;
    co?: number;
    o3?: number;
  } | null;
  lat?: number;
  lon?: number;
}

export type AqiTierId =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

export interface AqiTierInfo {
  id: AqiTierId;
  shortLabel: string;
  fullLabel: string;
  pinBgClass: string;
  pinTextClass: string;
  neonPinClass: string;
  dotColorHex: string;
  neonTextClass: string;
  neonCardBorderClass: string;
  badgeClass: string;
  canvasGradientClass: string;
  headerTextClass: string;
  subHeaderTextClass: string;
}

export const STATIONS: Station[] = [
  // === ALL 9 DISTRICTS (ДҮҮРГҮҮД) ===
  {
    id: 'sukhbaatar_duureg',
    name: 'Сүхбаатар дүүрэг',
    fullDistrict: 'Төв дүүрэг · Сүхбаатар',
    category: 'duureg',
    crowdLevel: 'Их',
    crowdScore: 4.3,
    placeSummary: 'Төв дүүргийн станц — хотын төв болон хойд гэр хорооллын зааг.',
    aqi: 168,
    pm25: 88,
    temp: -14,
    feelsLike: -19,
    wind: 2,
    windDir: 'БХ',
    humidity: 68,
    pressure: 1028,
    visibilityKm: 3.2,
    weatherCondition: 'Утаатай, хүйтэн',
    updatedAt: '14:30',
    desktopPos: { top: 38, left: 51 },
    mobilePos: { top: 34, left: 50 },
    hourlyOffset: 4,
    aliases: ['sukhbaatar duureg', 'suhbaatar duureg', 'suhbaatar', 'sbd', 'сбд'],
  },
  {
    id: 'bayanzurkh_duureg',
    name: 'Баянзүрх дүүрэг',
    fullDistrict: 'Зүүн дүүрэг · Баянзүрх',
    category: 'duureg',
    crowdLevel: 'Маш их',
    crowdScore: 4.4,
    placeSummary: 'Хүн ам хамгийн олонтой дүүрэг, төв зам болон зүүн захын бүс.',
    aqi: 158,
    pm25: 79,
    temp: -14,
    feelsLike: -19,
    wind: 2,
    windDir: 'Б',
    humidity: 67,
    pressure: 1028,
    visibilityKm: 3.1,
    weatherCondition: 'Бага зэргийн утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 48, left: 62 },
    mobilePos: { top: 46, left: 68 },
    hourlyOffset: 3,
    aliases: ['bayanzurkh duureg', 'bayanzurh duureg', 'bayanzurkh', 'bayanzurh', 'bzd', 'бзд'],
  },
  {
    id: 'bayangol_duureg',
    name: 'Баянгол дүүрэг',
    fullDistrict: 'Баруун төв · Баянгол (Модны 2)',
    category: 'duureg',
    crowdLevel: 'Их',
    crowdScore: 4.2,
    placeSummary: 'Орон сууц, үйлчилгээ нягтаршсан баруун төвийн дүүрэг.',
    aqi: 174,
    pm25: 92,
    temp: -15,
    feelsLike: -20,
    wind: 1,
    windDir: 'БХ',
    humidity: 69,
    pressure: 1029,
    visibilityKm: 2.7,
    weatherCondition: 'Утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 48, left: 34 },
    mobilePos: { top: 47, left: 26 },
    hourlyOffset: 6,
    aliases: ['bayangol duureg', 'bayangol', 'bgd', 'бгд', 'modnii 2', 'модны 2', 'khoroolol', 'хороолол'],
  },
  {
    id: 'chingeltei_duureg',
    name: 'Чингэлтэй дүүрэг',
    fullDistrict: 'Хойд төв · Чингэлтэй (Хайлааст)',
    category: 'duureg',
    crowdLevel: 'Их',
    crowdScore: 3.9,
    placeSummary: 'Хойд уулын бэл ба төвийн хэсгийг хамарсан дүүрэг.',
    aqi: 186,
    pm25: 106,
    temp: -15,
    feelsLike: -20,
    wind: 1,
    windDir: 'Х',
    humidity: 71,
    pressure: 1029,
    visibilityKm: 2.2,
    weatherCondition: 'Өтгөвтөр утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 27, left: 46 },
    mobilePos: { top: 22, left: 45 },
    hourlyOffset: 9,
    aliases: ['chingeltei duureg', 'chingeltei', 'chd', 'чд', 'khailaast', 'hailaast', 'хайлааст'],
  },
  {
    id: 'songinokhairkhan_duureg',
    name: 'Сонгинохайрхан дүүрэг',
    fullDistrict: 'Баруун дүүрэг · Баянхошуу',
    category: 'duureg',
    crowdLevel: 'Их',
    crowdScore: 3.5,
    placeSummary: 'Баруун болон хойд гэр хорооллын томоохон дүүрэг, утааны ачаалал өндөр.',
    aqi: 210,
    pm25: 132,
    temp: -16,
    feelsLike: -21,
    wind: 1,
    windDir: 'Х',
    humidity: 74,
    pressure: 1030,
    visibilityKm: 1.8,
    weatherCondition: 'Өтгөн утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 22, left: 26 },
    mobilePos: { top: 18, left: 22 },
    hourlyOffset: 16,
    aliases: [
      'songinokhairkhan duureg',
      'songinohairhan duureg',
      'songinokhairkhan',
      'songinohairhan',
      'songino khairkhan',
      'songino hairhan',
      'shd',
      'схд',
      'bayankhoshuu',
      'bayanhoshuu',
      'баянхошуу',
    ],
  },
  {
    id: 'khan_uul_duureg',
    name: 'Хан-Уул дүүрэг',
    fullDistrict: 'Өмнөд дүүрэг · Нисэх / Яармаг',
    category: 'duureg',
    crowdLevel: 'Дунд',
    crowdScore: 4.6,
    placeSummary: 'Туул голын урд хөндий, салхины урсгал сайтай цэвэрхэн дүүрэг.',
    aqi: 44,
    pm25: 14,
    temp: -13,
    feelsLike: -18,
    wind: 4,
    windDir: 'БХ',
    humidity: 56,
    pressure: 1025,
    visibilityKm: 11.5,
    weatherCondition: 'Цэлмэг, салхитай',
    updatedAt: '14:30',
    desktopPos: { top: 71, left: 32 },
    mobilePos: { top: 68, left: 28 },
    hourlyOffset: -9,
    aliases: ['khan-uul duureg', 'han-uul', 'han uul', 'khan uul', 'hud', 'худ'],
  },
  {
    id: 'nalaikh_duureg',
    name: 'Налайх дүүрэг',
    fullDistrict: 'Зүүн өмнөд дүүрэг',
    category: 'duureg',
    crowdLevel: 'Дунд',
    crowdScore: 4.1,
    placeSummary: 'Улаанбаатараас зүүн өмнө зүгт орших дагуул дүүрэг.',
    aqi: 78,
    pm25: 27,
    temp: -15,
    feelsLike: -21,
    wind: 3,
    windDir: 'БХ',
    humidity: 60,
    pressure: 1027,
    visibilityKm: 8.0,
    weatherCondition: 'Цэлмэг, жихүүн',
    updatedAt: '14:30',
    desktopPos: { top: 76, left: 86 },
    mobilePos: { top: 80, left: 84 },
    hourlyOffset: -5,
    aliases: ['nalaikh duureg', 'nalaih duureg', 'nalaikh', 'nalaih', 'nd'],
  },
  {
    id: 'baganuur_duureg',
    name: 'Багануур дүүрэг',
    fullDistrict: 'Зүүн алслагдсан дүүрэг',
    category: 'duureg',
    isOuterDistrict: true,
    crowdLevel: 'Дунд',
    crowdScore: 3.8,
    placeSummary: 'Улаанбаатараас зүүн зүгт ~130 км зайд орших уул уурхай, эрчим хүчний дагуул дүүрэг.',
    aqi: 64,
    pm25: 19,
    temp: -16,
    feelsLike: -22,
    wind: 4,
    windDir: 'БХ',
    humidity: 58,
    pressure: 1028,
    visibilityKm: 9.5,
    weatherCondition: 'Цэлмэг, сэрүүн',
    updatedAt: '14:30',
    desktopPos: { top: 68, left: 93 },
    mobilePos: { top: 72, left: 92 },
    hourlyOffset: -7,
    aliases: ['baganuur duureg', 'baganuur', 'багануур', 'bnd', 'бнд'],
  },
  {
    id: 'bagakhangai_duureg',
    name: 'Багахангай дүүрэг',
    fullDistrict: 'Өмнөд алслагдсан дүүрэг',
    category: 'duureg',
    isOuterDistrict: true,
    crowdLevel: 'Бага',
    crowdScore: 3.2,
    placeSummary: 'Улаанбаатараас зүүн өмнө зүгт ~90 км зайд орших, агаар харьцангуй цэвэр дагуул дүүрэг.',
    aqi: 38,
    pm25: 11,
    temp: -15,
    feelsLike: -21,
    wind: 5,
    windDir: 'БХ',
    humidity: 54,
    pressure: 1028,
    visibilityKm: 13.0,
    weatherCondition: 'Тунгалаг цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 88, left: 89 },
    mobilePos: { top: 89, left: 88 },
    hourlyOffset: -10,
    aliases: ['bagakhangai duureg', 'bagahangai duureg', 'bagakhangai', 'bagahangai', 'багахангай', 'bhd', 'бхд'],
  },

  // === FAMOUS CROWDED PLACES ===
  {
    id: 'sukhbaatar_square',
    name: 'Сүхбаатарын талбай',
    fullDistrict: 'Төв хэсэг · Сүхбаатар дүүрэг',
    category: 'crowded',
    crowdLevel: 'Маш их',
    crowdScore: 4.8,
    placeSummary: 'Хотын төв талбай, явган зорчигч ба замын хөдөлгөөн өндөр.',
    aqi: 148,
    pm25: 68,
    temp: -14,
    feelsLike: -19,
    wind: 2,
    windDir: 'БХ',
    humidity: 66,
    pressure: 1028,
    visibilityKm: 3.6,
    weatherCondition: 'Утаатай, цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 47, left: 50 },
    mobilePos: { top: 44, left: 49 },
    hourlyOffset: 0,
    aliases: ['talbai', 'chinggis square', 'sukhbaatar square', 'suhbaatariin talbai'],
  },
  {
    id: 'uid_department_store',
    name: 'Улсын Их Дэлгүүр',
    fullDistrict: 'Энхтайваны өргөн чөлөө · Чингэлтэй',
    category: 'crowded',
    crowdLevel: 'Маш их',
    crowdScore: 4.9,
    placeSummary: 'Худалдаа үйлчилгээ, явган гудамжны хамгийн хөл хөдөлгөөнтэй бүс.',
    aqi: 156,
    pm25: 74,
    temp: -14,
    feelsLike: -18,
    wind: 2,
    windDir: 'Б',
    humidity: 67,
    pressure: 1028,
    visibilityKm: 3.3,
    weatherCondition: 'Бага зэргийн манантай',
    updatedAt: '14:30',
    desktopPos: { top: 47, left: 43 },
    mobilePos: { top: 45, left: 37 },
    hourlyOffset: 5,
    aliases: ['uid', 'ih delguur', 'ikh delguur', 'state department store', 'уид'],
  },
  {
    id: 'narantuul',
    name: 'Нарантуул зах',
    fullDistrict: 'Баянзүрх дүүрэг · Зүүн бүс',
    category: 'crowded',
    crowdLevel: 'Маш их',
    crowdScore: 5.0,
    placeSummary: 'Ил задгай худалдааны төв, утаа ба тоосонцор хуримтлагдах хандлагатай.',
    aqi: 178,
    pm25: 96,
    temp: -15,
    feelsLike: -20,
    wind: 1,
    windDir: 'ЗХ',
    humidity: 70,
    pressure: 1029,
    visibilityKm: 2.5,
    weatherCondition: 'Салхигүй, бүрхэг',
    updatedAt: '14:30',
    desktopPos: { top: 53, left: 66 },
    mobilePos: { top: 51, left: 74 },
    hourlyOffset: 10,
    aliases: ['narantuul', 'zah', 'zakh', 'black market'],
  },
  {
    id: 'shangrila_park',
    name: 'Шангри-Ла · Хүүхдийн парк',
    fullDistrict: 'Сүхбаатар дүүрэг · Олимпын гудамж',
    category: 'crowded',
    crowdLevel: 'Их',
    crowdScore: 4.4,
    placeSummary: 'Бизнес, үйлчилгээний төв болон амралтын хүрээлэн орчим.',
    aqi: 134,
    pm25: 56,
    temp: -13,
    feelsLike: -18,
    wind: 2,
    windDir: 'БХ',
    humidity: 64,
    pressure: 1027,
    visibilityKm: 4.1,
    weatherCondition: 'Сийрэг үүлтэй',
    updatedAt: '14:30',
    desktopPos: { top: 54, left: 53 },
    mobilePos: { top: 54, left: 56 },
    hourlyOffset: -4,
    aliases: ['shangri la', 'shangrila', 'park', 'huuhdiin park', 'khuukhdiin park'],
  },
  {
    id: 'gandan',
    name: 'Гандантэгчэнлин хийд',
    fullDistrict: 'Баянгол дүүрэг · Гандан',
    category: 'crowded',
    crowdLevel: 'Дунд',
    crowdScore: 4.1,
    placeSummary: 'Жуулчид болон иргэдийн зорин очдог түүхэн соёлын бүс.',
    aqi: 184,
    pm25: 104,
    temp: -15,
    feelsLike: -19,
    wind: 1,
    windDir: 'Х',
    humidity: 71,
    pressure: 1029,
    visibilityKm: 2.3,
    weatherCondition: 'Утаатай, тогтуун',
    updatedAt: '14:30',
    desktopPos: { top: 41, left: 37 },
    mobilePos: { top: 37, left: 28 },
    hourlyOffset: 8,
    aliases: ['gandan', 'gandantegchinlen', 'hiid', 'khiid'],
  },
  {
    id: 'national_park',
    name: 'Үндэсний цэцэрлэгт хүрээлэн',
    fullDistrict: 'Баянзүрх · Туул голын эрэг',
    category: 'crowded',
    crowdLevel: 'Их',
    crowdScore: 4.6,
    placeSummary: 'Туул голын хөндий дагуух алхалт, хүүхэд салхилуулах нээлттэй бүс.',
    aqi: 68,
    pm25: 22,
    temp: -13,
    feelsLike: -18,
    wind: 3,
    windDir: 'Б',
    humidity: 60,
    pressure: 1027,
    visibilityKm: 7.4,
    weatherCondition: 'Цэлмэг, сэвшээ салхитай',
    updatedAt: '14:30',
    desktopPos: { top: 62, left: 62 },
    mobilePos: { top: 69, left: 66 },
    hourlyOffset: -8,
    aliases: [
      'undesnii tsetserlegt hureelen',
      'tsetserlegt hureelen',
      'national park',
      'tsetserleg',
    ],
  },
  {
    id: 'zaisan_hill',
    name: 'Зайсан толгой',
    fullDistrict: 'Хан-Уул дүүрэг · Зайсан',
    category: 'crowded',
    crowdLevel: 'Дунд',
    crowdScore: 4.7,
    placeSummary: 'Уулын бэл, өндөрлөг цэг учир хотын төвөөс агаар цэвэр.',
    aqi: 38,
    pm25: 11,
    temp: -12,
    feelsLike: -17,
    wind: 4,
    windDir: 'БХ',
    humidity: 56,
    pressure: 1025,
    visibilityKm: 11.2,
    weatherCondition: 'Нарлаг, цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 76, left: 52 },
    mobilePos: { top: 82, left: 53 },
    hourlyOffset: -12,
    aliases: ['zaisan', 'zaisan tolgoi', 'buddha park'],
  },
  {
    id: 'hunnu_mall',
    name: 'Хүннү Молл · Яармаг',
    fullDistrict: 'Хан-Уул дүүрэг · Яармаг',
    category: 'crowded',
    crowdLevel: 'Их',
    crowdScore: 4.5,
    placeSummary: 'Баруун урд чиглэлийн худалдаа, хүүхдийн дотор тоглоомын төв.',
    aqi: 49,
    pm25: 16,
    temp: -13,
    feelsLike: -18,
    wind: 3,
    windDir: 'БХ',
    humidity: 58,
    pressure: 1026,
    visibilityKm: 9.8,
    weatherCondition: 'Цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 68, left: 33 },
    mobilePos: { top: 73, left: 26 },
    hourlyOffset: -6,
    aliases: ['hunnu', 'hunnu mall', 'yaarmag', 'yarmag'],
  },
  {
    id: 'misheel_expo',
    name: 'Мишээл Экспо · Цэцэрлэг',
    fullDistrict: 'Хан-Уул дүүрэг · Голын эрэг',
    category: 'crowded',
    crowdLevel: 'Их',
    crowdScore: 4.4,
    placeSummary: 'Үзэсгэлэн худалдаа болон Туул голын эргийн гэр бүлийн бүс.',
    aqi: 74,
    pm25: 25,
    temp: -13,
    feelsLike: -18,
    wind: 3,
    windDir: 'БХ',
    humidity: 59,
    pressure: 1026,
    visibilityKm: 7.8,
    weatherCondition: 'Цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 64, left: 41 },
    mobilePos: { top: 70, left: 39 },
    hourlyOffset: -5,
    aliases: ['misheel', 'misheel expo', 'misheel park'],
  },

  // === KEY SURROUNDING AREAS ===
  {
    id: 'zuun_ail',
    name: '100 айл',
    fullDistrict: 'Сүхбаатар дүүрэг · Хойд бүс',
    category: 'area',
    crowdLevel: 'Их',
    crowdScore: 3.8,
    placeSummary: 'Барилгын материалын зах болон хойд голын сав дагуух бүс.',
    aqi: 154,
    pm25: 76,
    temp: -15,
    feelsLike: -19,
    wind: 2,
    windDir: 'Х',
    humidity: 69,
    pressure: 1028,
    visibilityKm: 3.0,
    weatherCondition: 'Үүлэрхэг, утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 30, left: 60 },
    mobilePos: { top: 24, left: 61 },
    hourlyOffset: 6,
    aliases: ['100 ail', 'zuun ail'],
  },
  {
    id: 'tavan_shar',
    name: 'Таван шар · 1-р хороолол',
    fullDistrict: 'Сонгинохайрхан дүүрэг · Баруун бүс',
    category: 'area',
    crowdLevel: 'Их',
    crowdScore: 3.9,
    placeSummary: 'Баруун чиглэлийн гол замын зангилаа ба орон сууцны бүс.',
    aqi: 165,
    pm25: 84,
    temp: -15,
    feelsLike: -20,
    wind: 2,
    windDir: 'БХ',
    humidity: 68,
    pressure: 1029,
    visibilityKm: 2.9,
    weatherCondition: 'Утаатай',
    updatedAt: '14:30',
    desktopPos: { top: 45, left: 19 },
    mobilePos: { top: 43, left: 16 },
    hourlyOffset: 7,
    aliases: ['tavan shar', '5 shar', '1-r horoolol', '1r khoroolol'],
  },
  {
    id: 'nisekh',
    name: 'Нисэх · Спортын ордон',
    fullDistrict: 'Хан-Уул дүүрэг · Баруун урд бүс',
    category: 'area',
    crowdLevel: 'Бага',
    crowdScore: 4.5,
    placeSummary: 'Хотын салхины дээд талд байрлах тул агаар сэлгэлт сайтай.',
    aqi: 42,
    pm25: 13,
    temp: -13,
    feelsLike: -19,
    wind: 4,
    windDir: 'БХ',
    humidity: 55,
    pressure: 1025,
    visibilityKm: 12.0,
    weatherCondition: 'Цэлмэг, салхитай',
    updatedAt: '14:30',
    desktopPos: { top: 73, left: 19 },
    mobilePos: { top: 61, left: 19 },
    hourlyOffset: -10,
    aliases: ['nisekh', 'niseh', 'buyant ukhaa', 'buyant uhaa'],
  },
  {
    id: 'amgalan',
    name: 'Амгалан · Ботаник',
    fullDistrict: 'Баянзүрх дүүрэг · Зүүн хязгаар',
    category: 'area',
    crowdLevel: 'Дунд',
    crowdScore: 3.7,
    placeSummary: 'Зүүн захын суурьшлын бүс, өдрийн цагаар дундаж ачаалалтай.',
    aqi: 138,
    pm25: 61,
    temp: -14,
    feelsLike: -19,
    wind: 2,
    windDir: 'З',
    humidity: 65,
    pressure: 1027,
    visibilityKm: 4.4,
    weatherCondition: 'Үүлшинэ',
    updatedAt: '14:30',
    desktopPos: { top: 50, left: 82 },
    mobilePos: { top: 48, left: 84 },
    hourlyOffset: 1,
    aliases: ['amgalan', 'botanik', 'botanic'],
  },
  {
    id: 'gachuurt',
    name: 'Гачуурт · Туул чиглэл',
    fullDistrict: 'Зүүн амралтын бүс · Цэвэр агаар',
    category: 'area',
    crowdLevel: 'Бага',
    crowdScore: 4.9,
    placeSummary: 'Хотын утаанаас ангид, амралт зугаалга болон хүүхдүүдэд хамгийн таатай бүс.',
    aqi: 28,
    pm25: 8,
    temp: -15,
    feelsLike: -20,
    wind: 3,
    windDir: 'ЗХ',
    humidity: 54,
    pressure: 1026,
    visibilityKm: 15.0,
    weatherCondition: 'Тунгалаг цэлмэг',
    updatedAt: '14:30',
    desktopPos: { top: 42, left: 88 },
    mobilePos: { top: 38, left: 88 },
    hourlyOffset: -14,
    aliases: ['gachuurt', 'terelj', 'тэрэлж'],
  },
];

// === DAILY AUTO-RESET & LIVE POLLUTION GENERATOR ===
export function getLocalDateKey(date = new Date()): string {
  return getUlaanbaatarDateKey(date);
}

export function formatTimeStamp(date = new Date()): string {
  return getUlaanbaatarTimeStamp(date);
}

function seededNoise(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000; // 0..0.999
}

/**
 * Generates fresh daily air quality & weather readings keyed by the current calendar date
 * (YYYY-MM-DD) and optional manual refresh cycle, so every new day automatically resets
 * with new pollution and weather values.
 */
export function buildDailyStations(dateKey: string, refreshNonce = 0): Station[] {
  const now = new Date();
  const timeStr = formatTimeStamp(now);
  const hour = getUlaanbaatarHour(now);

  // Diurnal multiplier: morning rush (7-9) & evening inversion (18-23) are higher
  const hourMult =
    hour >= 18 || hour <= 2
      ? 1.12
      : hour >= 7 && hour <= 10
      ? 1.07
      : hour >= 12 && hour <= 16
      ? 0.96
      : 1.0;

  // Daily citywide weather shift (-18 to +18%)
  const dailyCityFactor = 0.88 + seededNoise(`${dateKey}:city:${refreshNonce}`) * 0.24;
  const dailyTempShift = Math.round((seededNoise(`${dateKey}:temp:${refreshNonce}`) - 0.5) * 6);
  const dailyWindShift = Math.round((seededNoise(`${dateKey}:wind:${refreshNonce}`) - 0.5) * 2);

  return STATIONS.map((base) => {
    const stationJitter = 0.92 + seededNoise(`${dateKey}:${base.id}:${refreshNonce}`) * 0.16;
    const aqi = Math.max(15, Math.round(base.aqi * dailyCityFactor * hourMult * stationJitter));
    const pm25 = Math.max(
      4,
      Math.round(base.pm25 * dailyCityFactor * hourMult * stationJitter)
    );
    const wind = Math.max(1, Math.min(7, base.wind + dailyWindShift));
    const temp = base.temp + dailyTempShift;
    const feelsLike = temp - Math.max(2, wind + 2);
    const visibilityKm = Number(Math.max(1.4, Math.min(16, 260 / Math.max(18, aqi))).toFixed(1));

    return {
      ...base,
      aqi,
      pm25,
      temp,
      feelsLike,
      wind,
      visibilityKm,
      updatedAt: `${dateKey.replace(/-/g, '.')} · ${timeStr}`,
    };
  });
}

// === SAFE JSON PARSER (prevents "Unexpected token '<', <!doctype..." HTML crash) ===
export async function safeParseJson<T>(
  response: Response
): Promise<{ ok: boolean; data: T | null; isHtmlFallback: boolean }> {
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    return { ok: false, data: null, isHtmlFallback: true };
  }
  try {
    return { ok: true, data: JSON.parse(trimmed) as T, isHtmlFallback: false };
  } catch {
    return { ok: false, data: null, isHtmlFallback: false };
  }
}

// Geographic coordinates (lat, lon) for all UB 9 districts, crowded places & areas
export const STATION_COORDS: Record<string, { lat: number; lon: number }> = {
  sukhbaatar_duureg: { lat: 47.9212, lon: 106.9186 },
  bayanzurkh_duureg: { lat: 47.9167, lon: 106.97 },
  bayangol_duureg: { lat: 47.9125, lon: 106.873 },
  chingeltei_duureg: { lat: 47.939, lon: 106.905 },
  songinokhairkhan_duureg: { lat: 47.918, lon: 106.805 },
  khan_uul_duureg: { lat: 47.893, lon: 106.885 },
  nalaikh_duureg: { lat: 47.7681, lon: 107.2606 },
  baganuur_duureg: { lat: 47.7819, lon: 108.3522 },
  bagakhangai_duureg: { lat: 47.349, lon: 107.484 },
  sukhbaatar_square: { lat: 47.9188, lon: 106.9176 },
  uid_department_store: { lat: 47.9165, lon: 106.9055 },
  narantuul: { lat: 47.9102, lon: 106.9585 },
  shangrila_park: { lat: 47.9124, lon: 106.9242 },
  gandan: { lat: 47.9225, lon: 106.8958 },
  national_park: { lat: 47.8938, lon: 106.9355 },
  zaisan_hill: { lat: 47.8842, lon: 106.9154 },
  hunnu_mall: { lat: 47.878, lon: 106.826 },
  misheel_expo: { lat: 47.8943, lon: 106.8825 },
  zuun_ail: { lat: 47.9329, lon: 106.9214 },
  tavan_shar: { lat: 47.911, lon: 106.819 },
  nisekh: { lat: 47.861, lon: 106.798 },
  amgalan: { lat: 47.9115, lon: 107.015 },
  gachuurt: { lat: 47.935, lon: 107.185 },
};

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// US EPA 2024 revised PM2.5 AQI breakpoints (AQI sub-index -> µg/m³)
function aqiToPm25(aqi: number): number {
  const v = Math.max(0, aqi);
  if (v <= 50) return Number(((v / 50) * 9.0).toFixed(1));
  if (v <= 100) return Math.round(9.1 + ((v - 51) / 49) * 26.3);
  if (v <= 150) return Math.round(35.5 + ((v - 101) / 49) * 19.9);
  if (v <= 200) return Math.round(55.5 + ((v - 151) / 49) * 69.9);
  if (v <= 300) return Math.round(125.5 + ((v - 201) / 99) * 99.9);
  return Math.round(225.5 + ((v - 301) / 199) * 99.9);
}

// US EPA PM10 AQI breakpoints (AQI sub-index -> µg/m³)
function aqiToPm10(aqi: number): number {
  const v = Math.max(0, aqi);
  if (v <= 50) return Math.round((v / 50) * 54);
  if (v <= 100) return Math.round(55 + ((v - 51) / 49) * 99);
  if (v <= 150) return Math.round(155 + ((v - 101) / 49) * 99);
  if (v <= 200) return Math.round(255 + ((v - 151) / 49) * 99);
  if (v <= 300) return Math.round(355 + ((v - 201) / 99) * 69);
  return Math.round(425 + ((v - 301) / 199) * 179);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function windDegToMongolian(deg?: number | null): string {
  if (!isFiniteNum(deg)) return 'БХ';
  const dirs = ['Х', 'ЗХ', 'З', 'ЗӨ', 'Ө', 'БӨ', 'Б', 'БХ'];
  const idx = ((Math.round(deg / 45) % 8) + 8) % 8;
  return dirs[idx] ?? 'БХ';
}

function wmoCodeToMongolian(code?: number | null): string {
  if (!isFiniteNum(code)) return 'Цэлмэг';
  if (code === 0) return 'Тунгалаг цэлмэг';
  if (code === 1 || code === 2) return 'Сийрэг үүлтэй';
  if (code === 3) return 'Үүлэрхэг';
  if (code === 45 || code === 48) return 'Манантай';
  if (code >= 71 && code <= 77) return 'Цастай';
  if (code >= 85 && code <= 86) return 'Цас орно';
  if (code >= 51 && code <= 67) return 'Хур тунадастай';
  return 'Тогтуун, сэрүүн';
}

interface LiveApiResponse {
  sourceLabel?: string;
  officialStations?: Array<{
    name: string;
    aqi: number;
    lat: number;
    lon: number;
    updatedAt: string;
  }>;
  openMeteoAq?: Array<{
    lat: number;
    lon: number;
    aqi: number;
    pm25: number;
    pm10?: number;
    no2?: number;
    so2?: number;
    co?: number;
    o3?: number;
    time: string;
  }>;
  hourlyAir?: {
    time?: string[];
    us_aqi?: number[];
    pm2_5?: number[];
  } | null;
  weather?: {
    current?: {
      time?: string;
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      surface_pressure?: number;
      wind_speed_10m?: number;
      wind_direction_10m?: number;
      weather_code?: number;
    };
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      wind_speed_10m?: number[];
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      wind_speed_10m_max?: number[];
    };
  } | null;
  officialWeather?: OfficialWeatherData | null;
}

export interface AirApiStationSummary {
  uid: number;
  name: string;
  aqi: number;
  level: string;
  lat: number;
  lon: number;
  updatedAt: string;
  dominentpol?: string;
  iaqi?: {
    pm25?: number;
    pm10?: number;
    no2?: number;
    so2?: number;
    co?: number;
    o3?: number;
  } | null;
}

export type WaqiStatus = 'ok' | 'token_missing' | 'token_invalid' | 'error';

export interface CityAirSummary {
  stations: AirApiStationSummary[];
  avgAqi: number;
  level: string;
  cityFeed?: AirApiStationSummary | null;
  cleanest3: AirApiStationSummary[];
  dirtiest3: AirApiStationSummary[];
  stationCount: number;
  updatedAt: string;
  cached: boolean;
  waqiStatus?: WaqiStatus;
}

interface AirApiResponse {
  stations?: AirApiStationSummary[];
  avgAqi?: number;
  level?: string;
  cityFeed?: AirApiStationSummary | null;
  cleanest3?: AirApiStationSummary[];
  dirtiest3?: AirApiStationSummary[];
  stationCount?: number;
  updatedAt?: string;
  cached?: boolean;
  waqiStatus?: WaqiStatus;
  code?: string;
  error?: string;
}

function mapStationToNamemCity(stationId: string): string {
  if (stationId === 'baganuur_duureg') return 'Багануур';
  if (stationId === 'gachuurt') return 'Тэрэлж';
  if (stationId === 'nisekh' || stationId === 'tavan_shar') return 'Буянт-Ухаа';
  if (
    stationId === 'khan_uul_duureg' ||
    stationId === 'zaisan_hill' ||
    stationId === 'misheel_expo' ||
    stationId === 'hunnu_mall'
  ) {
    return 'Хан-Уул';
  }
  return 'Улаанбаатар';
}

function formatUbTimeFromIso(isoStr?: string | null): string | null {
  return formatUlaanbaatarFromIso(isoStr);
}

/**
 * Fetches live official AQI from /api/air (Firestore cache + WAQI server route) and official
 * Ulaanbaatar weather (NAMEM weather.gov.mn, WMO #229, METAR ZMUB/ZMCK + Open-Meteo).
 */
export async function fetchAndMergeOfficialLiveStations(
  baseStations: Station[],
  force = false
): Promise<{
  stations: Station[];
  sourceLabel: string | null;
  citySummary: CityAirSummary | null;
  officialWeather: OfficialWeatherData | null;
  waqiStatus: WaqiStatus;
  waqiError: string | null;
}> {
  let payload: LiveApiResponse | null = null;
  let airApiData: AirApiResponse | null = null;
  let waqiStatus: WaqiStatus = 'error';
  let waqiError: string | null = null;

  const [airResult, liveResult] = await Promise.allSettled([
    fetch(`/api/air${force ? '?force=1' : ''}`),
    fetch(`/api/live-aqi${force ? '?force=1' : ''}`),
  ]);

  if (airResult.status === 'fulfilled') {
    const parsedAir = await safeParseJson<AirApiResponse>(airResult.value);
    if (parsedAir.ok && parsedAir.data) {
      if (airResult.value.ok) {
        airApiData = parsedAir.data;
        waqiStatus = parsedAir.data.waqiStatus ?? 'ok';
      } else {
        if (parsedAir.data.code === 'WAQI_TOKEN_MISSING') {
          waqiStatus = 'token_missing';
        } else if (parsedAir.data.code === 'WAQI_TOKEN_INVALID') {
          waqiStatus = 'token_invalid';
        } else {
          waqiStatus = 'error';
        }
        waqiError = parsedAir.data.error ?? null;
      }
    }
  }

  if (liveResult.status === 'fulfilled' && liveResult.value.ok) {
    const parsedLive = await safeParseJson<LiveApiResponse>(liveResult.value);
    if (parsedLive.ok && parsedLive.data) {
      payload = parsedLive.data;
    }
  }

  // Fallback directly to Open-Meteo (CORS-enabled) if /api/live-aqi wasn't reachable (e.g., static preview)
  if (!payload) {
    try {
      const [aqRes, wRes] = await Promise.all([
        fetch(
          'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=47.9188,47.9598,47.9167,47.8842,47.7681,47.7819,47.3490&longitude=106.9176,106.8050,106.9700,106.9154,107.2606,108.3522,107.4840&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone&hourly=us_aqi,pm2_5&timezone=Asia%2FUlaanbaatar&forecast_days=1'
        ),
        fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=47.9188&longitude=106.9176&current=temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&timezone=Asia%2FUlaanbaatar&forecast_days=7'
        ),
      ]);
      const aqParsed = await safeParseJson<
        Array<{
          latitude: number;
          longitude: number;
          current?: {
            time?: string;
            us_aqi?: number;
            pm2_5?: number;
            pm10?: number;
            nitrogen_dioxide?: number;
            sulphur_dioxide?: number;
            carbon_monoxide?: number;
            ozone?: number;
          };
          hourly?: { time?: string[]; us_aqi?: number[]; pm2_5?: number[] };
        }>
      >(aqRes);
      const wParsed = await safeParseJson<LiveApiResponse['weather']>(wRes);
      if (aqParsed.ok && Array.isArray(aqParsed.data)) {
        payload = {
          sourceLabel: 'Open-Meteo бодит цагийн мэдээлэл',
          officialStations: [],
          openMeteoAq: aqParsed.data.map((entry) => ({
            lat: entry.latitude,
            lon: entry.longitude,
            aqi: Math.round(entry.current?.us_aqi ?? 0),
            pm25: Math.round(entry.current?.pm2_5 ?? 0),
            pm10: Math.round(entry.current?.pm10 ?? 0),
            no2: Math.round(entry.current?.nitrogen_dioxide ?? 0),
            so2: Math.round(entry.current?.sulphur_dioxide ?? 0),
            co: Number((entry.current?.carbon_monoxide ?? 0).toFixed(1)),
            o3: Math.round(entry.current?.ozone ?? 0),
            time: entry.current?.time ?? '',
          })),
          hourlyAir: aqParsed.data[0]?.hourly ?? null,
          weather: wParsed.ok ? wParsed.data : null,
        };
      }
    } catch {
      if (!airApiData?.stations?.length) {
        return {
          stations: baseStations,
          sourceLabel: null,
          citySummary: null,
          officialWeather: null,
          waqiStatus,
          waqiError,
        };
      }
    }
  }

  const officialWeather = payload?.officialWeather ?? null;

  const officialFromAir: Array<
    NonNullable<LiveApiResponse['officialStations']>[number] & {
      uid: number;
      dominentpol?: string;
      iaqi?: AirApiStationSummary['iaqi'];
      epochMs: number;
    }
  > = (airApiData?.stations ?? [])
    .filter((s) => Number.isFinite(s.aqi) && Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s) => {
      const tsStr = s.updatedAt || airApiData?.updatedAt || '';
      const parsed = Date.parse(tsStr);
      const safeEpochMs = Number.isFinite(parsed) ? normalizeStationEpochMs(parsed) : 0;
      return {
        uid: s.uid,
        name: s.name,
        aqi: s.aqi,
        lat: s.lat,
        lon: s.lon,
        updatedAt: safeEpochMs > 0 ? new Date(safeEpochMs).toISOString() : tsStr,
        dominentpol: s.dominentpol,
        iaqi: s.iaqi ?? null,
        epochMs: safeEpochMs,
      };
    });

  // Keep all valid live WAQI stations so every district matches its exact real monitor reading
  const activeOfficialFromAir = officialFromAir;

  const citySummary: CityAirSummary | null =
    airApiData && typeof airApiData.avgAqi === 'number' && Array.isArray(airApiData.stations)
      ? {
          stations: airApiData.stations,
          avgAqi: airApiData.avgAqi,
          level: airApiData.level ?? getAqiTier(airApiData.avgAqi).shortLabel,
          cityFeed: airApiData.cityFeed ?? null,
          cleanest3: airApiData.cleanest3 ?? [],
          dirtiest3: airApiData.dirtiest3 ?? [],
          stationCount: airApiData.stationCount ?? airApiData.stations.length,
          updatedAt: airApiData.updatedAt ?? new Date().toISOString(),
          cached: Boolean(airApiData.cached),
          waqiStatus,
        }
      : null;

  const official =
    activeOfficialFromAir.length > 0 ? activeOfficialFromAir : (payload?.officialStations ?? []);
  const omPoints = (payload?.openMeteoAq ?? []).filter((p) => p.aqi > 0);
  if (
    official.length === 0 &&
    omPoints.length === 0 &&
    !payload?.weather?.current &&
    !officialWeather?.current
  ) {
    return {
      stations: baseStations,
      sourceLabel: null,
      citySummary,
      officialWeather,
      waqiStatus,
      waqiError,
    };
  }

  const hasNamem = Boolean(officialWeather && officialWeather.namemStations.length > 0);
  const hasMetar = Boolean(officialWeather?.current);
  const weatherTag = [
    hasNamem ? 'ЦУОШГ' : null,
    hasMetar ? officialWeather?.current?.stationCode : null,
    'Open-Meteo',
  ]
    .filter(Boolean)
    .join(' · ');

  const effectiveSourceLabel =
    officialFromAir.length > 0
      ? `WAQI (/api/air${airApiData?.cached ? ' · Кэш' : ''}) & ${weatherTag}`
      : (payload?.sourceLabel ?? 'Open-Meteo бодит цагийн мэдээлэл');

  const metarCurrent = officialWeather?.current ?? null;
  const wCurrent = payload?.weather?.current;

  const liveTemp = isFiniteNum(metarCurrent?.temp)
    ? Math.round(metarCurrent.temp)
    : isFiniteNum(wCurrent?.temperature_2m)
    ? Math.round(wCurrent.temperature_2m)
    : undefined;
  const liveFeelsLike = isFiniteNum(metarCurrent?.feelsLike)
    ? Math.round(metarCurrent.feelsLike)
    : isFiniteNum(wCurrent?.apparent_temperature)
    ? Math.round(wCurrent.apparent_temperature)
    : undefined;
  const liveHumidity = isFiniteNum(metarCurrent?.humidity)
    ? Math.round(metarCurrent.humidity)
    : isFiniteNum(wCurrent?.relative_humidity_2m)
    ? Math.round(wCurrent.relative_humidity_2m)
    : undefined;
  const livePressure = isFiniteNum(metarCurrent?.pressureHpa)
    ? Math.round(metarCurrent.pressureHpa)
    : isFiniteNum(wCurrent?.surface_pressure)
    ? Math.round(wCurrent.surface_pressure)
    : undefined;
  const liveWindMs = isFiniteNum(metarCurrent?.windMs)
    ? Math.max(0, Math.round(metarCurrent.windMs))
    : isFiniteNum(wCurrent?.wind_speed_10m)
    ? Math.max(1, Math.round(wCurrent.wind_speed_10m / 3.6))
    : undefined;
  const liveWindDir = metarCurrent?.windDir
    ? metarCurrent.windDir
    : windDegToMongolian(wCurrent?.wind_direction_10m);
  const liveCondition = metarCurrent?.condition
    ? metarCurrent.condition
    : wmoCodeToMongolian(wCurrent?.weather_code);
  const liveVisibilityKm = isFiniteNum(metarCurrent?.visibilityKm)
    ? metarCurrent.visibilityKm
    : undefined;

  // Build live 24h hourly template (every 2 hours)
  let baseHourlyTemplate: HourlyPoint[] | undefined;
  if (payload?.hourlyAir?.time && payload.hourlyAir.us_aqi) {
    const times = payload.hourlyAir.time;
    const aqis = payload.hourlyAir.us_aqi;
    const pms = payload.hourlyAir.pm2_5 ?? [];
    const wTemps = payload.weather?.hourly?.temperature_2m ?? [];
    const wWinds = payload.weather?.hourly?.wind_speed_10m ?? [];

    const points: HourlyPoint[] = [];
    for (let i = 0; i < times.length && points.length < 12; i += 2) {
      const timeIso = times[i] ?? '';
      const hourStr = timeIso.slice(11, 16) || `${String(i).padStart(2, '0')}:00`;
      const rawAqi = aqis[i];
      const ptAqi = isFiniteNum(rawAqi) ? Math.max(10, Math.round(rawAqi)) : 50;
      const rawPm = pms[i];
      const ptPm = isFiniteNum(rawPm) ? Math.max(2, Math.round(rawPm)) : aqiToPm25(ptAqi);
      const rawTemp = wTemps[i];
      const ptTemp = isFiniteNum(rawTemp) ? Math.round(rawTemp) : (liveTemp ?? -15);
      const rawWind = wWinds[i];
      const ptWind = isFiniteNum(rawWind)
        ? Math.max(1, Math.round(rawWind / 3.6))
        : (liveWindMs ?? 2);
      points.push({ hour: hourStr, aqi: ptAqi, pm25: ptPm, temp: ptTemp, wind: ptWind });
    }
    if (points.length >= 6) {
      baseHourlyTemplate = points;
    }
  }

  // Build live 7-day forecast template (Open-Meteo base with ISO date keys for official NAMEM override)
  const dayNames = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  let baseWeeklyDates: string[] = [];
  let baseWeeklyTemplate: DailyForecast[] | undefined;
  if (payload?.weather?.daily?.time && payload.weather.daily.temperature_2m_max) {
    const dTimes = payload.weather.daily.time;
    const highs = payload.weather.daily.temperature_2m_max;
    const lows = payload.weather.daily.temperature_2m_min ?? highs;
    const winds = payload.weather.daily.wind_speed_10m_max ?? [];
    const codes = payload.weather.daily.weather_code ?? [];

    baseWeeklyDates = dTimes.slice(0, 7);
    baseWeeklyTemplate = baseWeeklyDates.map((isoDate, idx) => {
      const dt = new Date(`${isoDate}T12:00:00+08:00`);
      const dayName = dayNames[getUlaanbaatarWeekday(dt)] ?? 'Өдөр';
      const label = idx === 0 ? 'Өнөөдөр' : idx === 1 ? 'Маргааш' : dayName;
      const rawWind = winds[idx];
      const wMs = isFiniteNum(rawWind) ? Math.max(1, Math.round(rawWind / 3.6)) : (liveWindMs ?? 2);
      const rawHigh = highs[idx];
      const rawLow = lows[idx];
      const high = isFiniteNum(rawHigh) ? Math.round(rawHigh) : (liveTemp ?? -10);
      const low = isFiniteNum(rawLow) ? Math.round(rawLow) : high - 8;
      return {
        day: label,
        condition: wmoCodeToMongolian(codes[idx]),
        high,
        low,
        wind: wMs,
        expectedAqi: 50,
        source: 'Open-Meteo',
      };
    });
  } else if (officialWeather && officialWeather.forecastDays.length > 0) {
    baseWeeklyDates = officialWeather.forecastDays.slice(0, 7).map((d) => d.date);
    baseWeeklyTemplate = officialWeather.forecastDays.slice(0, 7).map((d, idx) => {
      const dt = new Date(`${d.date}T12:00:00+08:00`);
      const dayName = dayNames[getUlaanbaatarWeekday(dt)] ?? d.date;
      const label = idx === 0 ? 'Өнөөдөр' : idx === 1 ? 'Маргааш' : dayName;
      const high = isFiniteNum(d.high) ? Math.round(d.high) : (liveTemp ?? -15);
      const low = isFiniteNum(d.low) ? Math.round(d.low) : high - 8;
      return {
        day: label,
        condition: d.condition || 'Цэлмэг',
        high,
        low,
        wind: isFiniteNum(d.windMs) ? Math.max(1, Math.round(d.windMs)) : (liveWindMs ?? 3),
        expectedAqi: 50,
        precipProb: d.precipProbDay,
        source: d.source,
      };
    });
  }

  const centerOmAqi = omPoints[0]?.aqi || 60;
  const fallbackObsTime =
    (activeOfficialFromAir[0]?.updatedAt
      ? formatUbTimeFromIso(activeOfficialFromAir[0].updatedAt)
      : null) ??
    formatUbTimeFromIso(airApiData?.updatedAt) ??
    `${getLocalDateKey().replace(/-/g, '.')} · ${formatTimeStamp()}`;

  const merged = baseStations.map((st) => {
    const coord = STATION_COORDS[st.id];
    let computedAqi = st.aqi;
    let nearestWaqiUid: number | undefined;
    let matchedWaqiStation: (typeof activeOfficialFromAir)[number] | undefined;
    let matchedDistKm = Infinity;

    if (coord && activeOfficialFromAir.length > 0) {
      const ranked = activeOfficialFromAir
        .map((o) => ({ o, d: haversineKm(coord.lat, coord.lon, o.lat, o.lon) }))
        .sort((a, b) => a.d - b.d);
      const closestOfficial = ranked[0];
      if (closestOfficial) {
        matchedWaqiStation = closestOfficial.o;
        matchedDistKm = closestOfficial.d;
        if (Number.isFinite(closestOfficial.o.uid)) {
          nearestWaqiUid = closestOfficial.o.uid;
        }
      }
    }

    let isExactWaqi = false;

    if (coord) {
      if (matchedWaqiStation) {
        // Exact 1:1 match to the nearest live WAQI monitoring station (no IDW averaging, no Open-Meteo skew)
        computedAqi = matchedWaqiStation.aqi;
        isExactWaqi = true;
      } else if (official.length > 0) {
        const withDist = official
          .map((o) => ({ o, d: haversineKm(coord.lat, coord.lon, o.lat, o.lon) }))
          .sort((a, b) => a.d - b.d);
        if (withDist[0]) {
          computedAqi = withDist[0].o.aqi;
        }
      } else if (omPoints.length > 0) {
        const nearestOm = [...omPoints].sort(
          (a, b) =>
            haversineKm(coord.lat, coord.lon, a.lat, a.lon) -
            haversineKm(coord.lat, coord.lon, b.lat, b.lon)
        )[0];
        if (nearestOm) {
          computedAqi = Math.max(0, Math.round(nearestOm.aqi));
        }
      }
    }

    const finalAqi = Math.max(0, Math.min(1000, Math.round(computedAqi)));
    const ratio = centerOmAqi > 0 ? finalAqi / centerOmAqi : 1;

    // Nearest Open-Meteo point only when live WAQI is unavailable
    const nearestOmEntry =
      coord && omPoints.length > 0
        ? [...omPoints].sort(
            (a, b) =>
              haversineKm(coord.lat, coord.lon, a.lat, a.lon) -
              haversineKm(coord.lat, coord.lon, b.lat, b.lon)
          )[0]
        : omPoints[0];

    const iaqi = matchedWaqiStation?.iaqi ?? null;

    const pm25SubIndex =
      isExactWaqi && isFiniteNum(iaqi?.pm25) ? iaqi.pm25 : finalAqi;
    const finalPm25 = Math.round(aqiToPm25(pm25SubIndex));

    const pollutants: StationPollutants = isExactWaqi
      ? {
          pm25: isFiniteNum(iaqi?.pm25) ? Math.round(iaqi.pm25) : finalAqi,
          pm10: isFiniteNum(iaqi?.pm10) ? Math.round(iaqi.pm10) : 0,
          no2: isFiniteNum(iaqi?.no2) ? Math.round(iaqi.no2) : 0,
          so2: isFiniteNum(iaqi?.so2) ? Math.round(iaqi.so2) : 0,
          co: isFiniteNum(iaqi?.co) ? Number(iaqi.co.toFixed(1)) : 0,
          o3: isFiniteNum(iaqi?.o3) ? Math.round(iaqi.o3) : 0,
        }
      : {
          pm25: finalPm25,
          pm10: isFiniteNum(nearestOmEntry?.pm10)
            ? Math.round(nearestOmEntry.pm10)
            : Math.round(finalPm25 * 1.3),
          no2: isFiniteNum(nearestOmEntry?.no2)
            ? Math.round(nearestOmEntry.no2 / 1.88)
            : 0,
          so2: isFiniteNum(nearestOmEntry?.so2)
            ? Math.round(nearestOmEntry.so2 / 2.62)
            : 0,
          co: isFiniteNum(nearestOmEntry?.co)
            ? Number((nearestOmEntry.co / 1145).toFixed(1))
            : 0,
          o3: isFiniteNum(nearestOmEntry?.o3)
            ? Math.round(nearestOmEntry.o3 / 1.96)
            : 0,
        };

    const stationObsTime =
      (matchedWaqiStation?.updatedAt
        ? formatUbTimeFromIso(matchedWaqiStation.updatedAt)
        : null) ?? fallbackObsTime;
    const stationSourceNote = matchedWaqiStation
      ? `WAQI · ${matchedWaqiStation.name} (#${matchedWaqiStation.uid}${matchedDistKm > 0.2 ? `, ${matchedDistKm.toFixed(1)} км` : ''})`
      : effectiveSourceLabel;

    const stHourly = baseHourlyTemplate?.map((pt) => ({
      ...pt,
      aqi: Math.max(10, Math.round(pt.aqi * Math.min(2.2, Math.max(0.35, ratio)))),
      pm25: aqiToPm25(Math.max(10, Math.round(pt.aqi * Math.min(2.2, Math.max(0.35, ratio))))),
      temp: liveTemp !== undefined ? pt.temp + (st.temp - (-14)) : pt.temp,
    }));

    // Match official NAMEM forecast for this station's zone (e.g. Багануур, Хан-Уул, Буянт-Ухаа, Тэрэлж, Улаанбаатар)
    const targetNamemCity = mapStationToNamemCity(st.id);
    const matchedNamemStation = officialWeather?.namemStations.find(
      (ns) => ns.city === targetNamemCity
    );

    const stWeekly = baseWeeklyTemplate?.map((d, idx) => {
      const isoDate = baseWeeklyDates[idx];
      const namemDay = isoDate
        ? matchedNamemStation?.days.find((nd) => nd.date === isoDate)
        : undefined;
      const fallbackOfficialDay = isoDate
        ? officialWeather?.forecastDays.find((fd) => fd.date === isoDate)
        : undefined;

      const resolvedHigh = isFiniteNum(namemDay?.tempDay)
        ? Math.round(namemDay.tempDay)
        : isFiniteNum(fallbackOfficialDay?.high)
        ? Math.round(fallbackOfficialDay.high)
        : d.high;
      const resolvedLow = isFiniteNum(namemDay?.tempNight)
        ? Math.round(namemDay.tempNight)
        : isFiniteNum(fallbackOfficialDay?.low)
        ? Math.round(fallbackOfficialDay.low)
        : d.low;
      const resolvedCondition =
        namemDay?.phenoDay || namemDay?.phenoNight || fallbackOfficialDay?.condition || d.condition;
      const resolvedWind = isFiniteNum(namemDay?.windDay)
        ? Math.max(1, Math.round(namemDay.windDay))
        : isFiniteNum(fallbackOfficialDay?.windMs)
        ? Math.max(1, Math.round(fallbackOfficialDay.windMs))
        : d.wind;
      const resolvedPrecipProb =
        namemDay?.precipProbDay ?? fallbackOfficialDay?.precipProbDay ?? d.precipProb ?? null;
      const resolvedSource = namemDay
        ? `ЦУОШГ (${matchedNamemStation?.city ?? 'Улаанбаатар'})`
        : fallbackOfficialDay
        ? fallbackOfficialDay.source
        : d.source;

      return {
        ...d,
        high: resolvedHigh,
        low: resolvedLow,
        condition: resolvedCondition,
        wind: resolvedWind,
        precipProb: resolvedPrecipProb,
        source: resolvedSource,
        expectedAqi:
          idx === 0
            ? finalAqi
            : Math.max(
                12,
                Math.round(finalAqi * (resolvedWind >= 4 ? 0.72 : resolvedWind <= 1 ? 1.15 : 0.92))
              ),
      };
    });

    const computedVisKm =
      liveVisibilityKm !== undefined
        ? liveVisibilityKm
        : Number(Math.max(1.5, Math.min(18, 280 / Math.max(15, finalAqi))).toFixed(1));

    return {
      ...st,
      aqi: finalAqi,
      pm25: finalPm25,
      pollutants,
      temp: liveTemp !== undefined ? liveTemp + (st.isOuterDistrict ? -1 : 0) : st.temp,
      feelsLike:
        liveFeelsLike !== undefined ? liveFeelsLike + (st.isOuterDistrict ? -1 : 0) : st.feelsLike,
      humidity: liveHumidity ?? st.humidity,
      pressure: livePressure ?? st.pressure,
      wind: liveWindMs ?? st.wind,
      windDir: liveWindMs !== undefined ? liveWindDir : st.windDir,
      weatherCondition: liveTemp !== undefined ? liveCondition : st.weatherCondition,
      visibilityKm: computedVisKm,
      updatedAt: stationObsTime,
      sourceNote: stationSourceNote,
      liveHourly: stHourly,
      liveWeekly: stWeekly,
      waqiUid: nearestWaqiUid,
      isExactWaqi,
      waqiStationName: matchedWaqiStation?.name,
      dominentpol: matchedWaqiStation?.dominentpol,
      waqiIaqi: iaqi,
      lat: coord?.lat,
      lon: coord?.lon,
    };
  });

  return {
    stations: merged,
    sourceLabel: effectiveSourceLabel,
    citySummary,
    officialWeather,
    waqiStatus,
    waqiError,
  };
}

// === ANGLI GALIG (LATIN <-> MONGOLIAN CYRILLIC) TRANSLITERATION ===
const CYRILLIC_TO_LATIN_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'ye',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ө: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ү: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function normalizeGalig(input: string): string {
  const lower = input.toLowerCase().trim();
  let out = '';
  for (const ch of lower) {
    if (CYRILLIC_TO_LATIN_MAP[ch] !== undefined) {
      out += CYRILLIC_TO_LATIN_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out
    .replace(/kh/g, 'h')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/q/g, 'k')
    .replace(/y(?![aeiou])/g, 'i')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreStationMatch(station: Station, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const lowerName = station.name.toLowerCase();
  if (lowerName === q) return 100;
  if (lowerName.startsWith(q)) return 90;
  if (lowerName.includes(q)) return 75;

  const normQuery = normalizeGalig(q);
  if (!normQuery) return 0;

  const normName = normalizeGalig(station.name);
  if (normName === normQuery) return 95;
  if (normName.startsWith(normQuery)) return 85;

  const normAliases = station.aliases.map(normalizeGalig);
  if (normAliases.some((a) => a === normQuery)) return 92;
  if (normAliases.some((a) => a.startsWith(normQuery))) return 80;

  const searchableCorpus = [
    station.name,
    station.fullDistrict,
    ...station.aliases,
  ]
    .map(normalizeGalig)
    .join(' ');

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return 0;

  const allMatch = tokens.every((tok) => searchableCorpus.includes(tok));
  return allMatch ? 60 : 0;
}

export function matchesQueryWithGalig(station: Station, rawQuery: string): boolean {
  return scoreStationMatch(station, rawQuery) > 0;
}

// === UNRECORDED PLACE HINTS & NEAREST-NEIGHBOR SPATIAL PREDICTION ===
interface KnownUnrecordedLandmark {
  name: string;
  aliases: string[];
  districtHint: string;
  desktopPos: { top: number; left: number };
  mobilePos: { top: number; left: number };
}

const UNRECORDED_LANDMARKS: KnownUnrecordedLandmark[] = [
  {
    name: 'Саппоро · 10-р хороолол',
    aliases: ['sapporo', '10 horoolol', '10-r horoolol', 'саппоро'],
    districtHint: 'Баянгол дүүрэг',
    desktopPos: { top: 47, left: 26 },
    mobilePos: { top: 46, left: 20 },
  },
  {
    name: 'Драгон төв',
    aliases: ['dragon', 'dragon center', 'драгон'],
    districtHint: 'Сонгинохайрхан дүүрэг',
    desktopPos: { top: 46, left: 22 },
    mobilePos: { top: 44, left: 18 },
  },
  {
    name: 'Сансар · Баянцээл',
    aliases: ['sansar', 'сансар'],
    districtHint: 'Баянзүрх · Сүхбаатарын зааг',
    desktopPos: { top: 42, left: 59 },
    mobilePos: { top: 38, left: 65 },
  },
  {
    name: 'Офицеруудын ордон',
    aliases: ['officer', 'ofitser', 'офицер'],
    districtHint: 'Баянзүрх дүүрэг',
    desktopPos: { top: 49, left: 73 },
    mobilePos: { top: 47, left: 78 },
  },
  {
    name: 'Төв цэнгэлдэх хүрээлэн',
    aliases: ['tsengeldeh', 'stadium', 'naadam', 'наадам', 'цэнгэлдэх'],
    districtHint: 'Хан-Уул дүүрэг',
    desktopPos: { top: 61, left: 48 },
    mobilePos: { top: 65, left: 48 },
  },
  {
    name: 'Цирк · Нарны гүүр',
    aliases: ['circus', 'tsirk', 'narnii guur', 'цирк', 'нарны гүүр'],
    districtHint: 'Сүхбаатар дүүрэг',
    desktopPos: { top: 53, left: 46 },
    mobilePos: { top: 52, left: 42 },
  },
  {
    name: 'Шар хад',
    aliases: ['shar had', 'shar khad', 'шар хад'],
    districtHint: 'Баянзүрх · Зүүн хойд',
    desktopPos: { top: 34, left: 74 },
    mobilePos: { top: 30, left: 80 },
  },
  {
    name: 'Дарь-Эх · Долоон буудал',
    aliases: ['dari eh', 'darii eh', '7 buudal', 'doloon buudal', 'дарь эх', 'долоон буудал'],
    districtHint: 'Чингэлтэй · Сүхбаатарын хойд бүс',
    desktopPos: { top: 20, left: 56 },
    mobilePos: { top: 14, left: 58 },
  },
  {
    name: 'Ривер Гарден · Маршал',
    aliases: ['river garden', 'marshal', 'marshal town', 'ривер гарден', 'маршал'],
    districtHint: 'Хан-Уул · Туул голын эрэг',
    desktopPos: { top: 66, left: 55 },
    mobilePos: { top: 74, left: 58 },
  },
  {
    name: 'Баянмонгол · Кристал Таун',
    aliases: ['bayanmongol', 'crystal town', 'баянмонгол'],
    districtHint: 'Баянзүрх · Үндэсний цэцэрлэг орчим',
    desktopPos: { top: 57, left: 59 },
    mobilePos: { top: 60, left: 63 },
  },
  {
    name: 'Улиастай',
    aliases: ['uliastai', 'улиастай'],
    districtHint: 'Баянзүрх · Зүүн зах',
    desktopPos: { top: 45, left: 84 },
    mobilePos: { top: 41, left: 86 },
  },
  {
    name: 'Бэлх · Сэлбэ',
    aliases: ['belkh', 'belh', 'selbe', 'бэлх', 'сэлбэ'],
    districtHint: 'Сүхбаатар · Хойд зуслан',
    desktopPos: { top: 15, left: 55 },
    mobilePos: { top: 11, left: 55 },
  },
  {
    name: 'Арцат · Шинэ Яармаг',
    aliases: ['artsat', 'shine yarmag', 'арцат', 'шинэ яармаг'],
    districtHint: 'Хан-Уул · Яармаг',
    desktopPos: { top: 74, left: 30 },
    mobilePos: { top: 76, left: 22 },
  },
];

export function predictPollutionAtMapPoint(
  desktopPos: { top: number; left: number },
  mobilePos: { top: number; left: number },
  placeName: string,
  districtHint = 'Ойролцоох станцуудын интерполяц',
  sourceStations: Station[] = STATIONS
): Station {
  const pool = sourceStations.length > 0 ? sourceStations : STATIONS;
  const innerStations = pool.filter((s) => !s.isOuterDistrict);
  const candidates = innerStations.length > 0 ? innerStations : pool;
  const ranked = candidates
    .map((st) => {
      const dx = st.desktopPos.left - desktopPos.left;
      const dy = st.desktopPos.top - desktopPos.top;
      const dist = Math.max(0.8, Math.hypot(dx, dy));
      return { station: st, dist };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);

  const lead = ranked[0]?.station ?? pool[0] ?? STATIONS[0]!;
  const weights = ranked.map((r) => 1 / (r.dist * r.dist));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  const aqi =
    ranked.length > 0
      ? Math.round(
          ranked.reduce((acc, r, i) => acc + r.station.aqi * ((weights[i] ?? 0) / totalWeight), 0)
        )
      : lead.aqi;
  const pm25 =
    ranked.length > 0
      ? Math.round(
          ranked.reduce((acc, r, i) => acc + r.station.pm25 * ((weights[i] ?? 0) / totalWeight), 0)
        )
      : lead.pm25;
  const temp =
    ranked.length > 0
      ? Math.round(
          ranked.reduce((acc, r, i) => acc + r.station.temp * ((weights[i] ?? 0) / totalWeight), 0)
        )
      : lead.temp;
  const wind =
    ranked.length > 0
      ? Math.max(
          1,
          Math.round(
            ranked.reduce(
              (acc, r, i) => acc + r.station.wind * ((weights[i] ?? 0) / totalWeight),
              0
            )
          )
        )
      : lead.wind;

  const predictedSources = ranked.map((r, i) => ({
    name: r.station.name,
    aqi: r.station.aqi,
    weightPct: Math.round(((weights[i] ?? 0) / totalWeight) * 100),
  }));

  const slug = normalizeGalig(placeName).replace(/\s+/g, '_') || 'custom';

  const geoWeights = ranked
    .map((r, i) => {
      const c =
        r.station.lat !== undefined && r.station.lon !== undefined
          ? { lat: r.station.lat, lon: r.station.lon }
          : STATION_COORDS[r.station.id];
      return c ? { c, w: weights[i] ?? 0 } : null;
    })
    .filter((item): item is { c: { lat: number; lon: number }; w: number } => Boolean(item));

  const geoWeightSum = geoWeights.reduce((acc, g) => acc + g.w, 0);
  const predictedLat =
    geoWeightSum > 0
      ? Number(
          geoWeights.reduce((acc, g) => acc + g.c.lat * (g.w / geoWeightSum), 0).toFixed(4)
        )
      : undefined;
  const predictedLon =
    geoWeightSum > 0
      ? Number(
          geoWeights.reduce((acc, g) => acc + g.c.lon * (g.w / geoWeightSum), 0).toFixed(4)
        )
      : undefined;

  return {
    id: `predicted_${slug}_${Math.round(desktopPos.left)}_${Math.round(desktopPos.top)}`,
    name: placeName,
    fullDistrict: `${districtHint} (Таамагласан)`,
    category: 'area',
    crowdLevel: 'Дунд',
    crowdScore: 4.0,
    placeSummary: `Шууд хэмжилт байхгүй тул хамгийн ойрын ${ranked
      .map((r) => r.station.name)
      .join(', ')} станцуудын өгөгдлөөс зайгаар жигнэж таамаглав.`,
    aqi,
    pm25,
    temp,
    feelsLike: temp - 5,
    wind,
    windDir: lead.windDir,
    humidity: lead.humidity,
    pressure: lead.pressure,
    visibilityKm: Number(Math.max(1.8, Math.min(13, 180 / Math.max(15, aqi))).toFixed(1)),
    weatherCondition: lead.weatherCondition,
    updatedAt: lead.updatedAt,
    desktopPos,
    mobilePos,
    hourlyOffset: 0,
    aliases: [],
    isPredicted: true,
    predictedSources,
    waqiUid: lead.waqiUid,
    lat: predictedLat,
    lon: predictedLon,
  };
}

export function predictUnrecordedPlace(
  rawQuery: string,
  sourceStations: Station[] = STATIONS
): Station | null {
  const q = rawQuery.trim();
  if (q.length < 2) return null;

  const normQ = normalizeGalig(q);
  if (!normQ) return null;

  const matchedLandmark = UNRECORDED_LANDMARKS.find((lm) => {
    const corpus = normalizeGalig([lm.name, ...lm.aliases].join(' '));
    return normQ
      .split(' ')
      .filter(Boolean)
      .every((tok) => corpus.includes(tok));
  });

  if (matchedLandmark) {
    return predictPollutionAtMapPoint(
      matchedLandmark.desktopPos,
      matchedLandmark.mobilePos,
      matchedLandmark.name,
      matchedLandmark.districtHint,
      sourceStations
    );
  }

  let desktopPos = { top: 49, left: 48 };
  let mobilePos = { top: 47, left: 47 };
  let hint = 'Улаанбаатар хот';

  if (/hoid|khoid|хойд|zuslan|зуслан|sanzai|санзай/.test(normQ)) {
    desktopPos = { top: 22, left: 48 };
    mobilePos = { top: 18, left: 48 };
    hint = 'Хойд бүсийн таамаг';
  } else if (/omno|urd|урд|өмнө|bogd|богд|uul|уул/.test(normQ)) {
    desktopPos = { top: 74, left: 48 };
    mobilePos = { top: 76, left: 48 };
    hint = 'Урд бүсийн таамаг';
  } else if (/baruun|баруун|22|tovchoo/.test(normQ)) {
    desktopPos = { top: 48, left: 22 };
    mobilePos = { top: 48, left: 18 };
    hint = 'Баруун бүсийн таамаг';
  } else if (/zuun|зүүн|tsetsen/.test(normQ)) {
    desktopPos = { top: 49, left: 74 };
    mobilePos = { top: 49, left: 78 };
    hint = 'Зүүн бүсийн таамаг';
  } else {
    let hash = 0;
    for (let i = 0; i < normQ.length; i++) {
      hash = (hash * 31 + normQ.charCodeAt(i)) % 1000;
    }
    const offsetX = (hash % 24) - 12;
    const offsetY = ((hash >> 3) % 20) - 10;
    desktopPos = {
      top: Math.max(24, Math.min(76, 49 + offsetY)),
      left: Math.max(22, Math.min(78, 49 + offsetX)),
    };
    mobilePos = { ...desktopPos };
  }

  const displayTitle = q.charAt(0).toUpperCase() + q.slice(1);
  return predictPollutionAtMapPoint(desktopPos, mobilePos, displayTitle, hint, sourceStations);
}

export const AQI_SCALE_SEGMENTS: Array<{
  id: AqiTierId;
  label: string;
  range: string;
  barClass: string;
}> = [
  { id: 'good', label: 'Сайн', range: '0–50', barClass: 'bg-aqi-good' },
  { id: 'moderate', label: 'Дунд', range: '51–100', barClass: 'bg-aqi-moderate' },
  { id: 'sensitive', label: 'Мэдрэг', range: '101–150', barClass: 'bg-aqi-sensitive' },
  { id: 'unhealthy', label: 'Сөрөг', range: '151–200', barClass: 'bg-aqi-unhealthy' },
  { id: 'very_unhealthy', label: 'Маш муу', range: '201–300', barClass: 'bg-neon-magenta' },
  { id: 'hazardous', label: 'Аюултай', range: '300+', barClass: 'bg-aqi-hazardous' },
];

export function getAqiTier(aqi: number): AqiTierInfo {
  if (aqi <= 50) {
    return {
      id: 'good',
      shortLabel: 'Сайн',
      fullLabel: 'Агаар цэвэр · Сайн',
      pinBgClass: 'bg-aqi-good',
      pinTextClass: 'text-[#052814]',
      neonPinClass: 'aqi-pin-good',
      dotColorHex: '#00FF9D',
      neonTextClass: 'text-vivid-lime-text',
      neonCardBorderClass: 'border-vivid-lime/55 neon-glow-lime',
      badgeClass:
        'bg-vivid-lime/15 text-vivid-lime-text border-vivid-lime/50 dark:shadow-[0_0_12px_rgba(0,255,157,0.2)]',
      canvasGradientClass: 'from-surface-container-lowest via-surface to-surface-dim',
      headerTextClass: 'text-on-surface',
      subHeaderTextClass: 'text-on-surface-variant',
    };
  }
  if (aqi <= 100) {
    return {
      id: 'moderate',
      shortLabel: 'Дунд',
      fullLabel: 'Дунд зэрэг',
      pinBgClass: 'bg-glowing-amber',
      pinTextClass: 'text-[#291800]',
      neonPinClass: 'aqi-pin-moderate',
      dotColorHex: '#FFB800',
      neonTextClass: 'text-glowing-amber-text',
      neonCardBorderClass: 'border-glowing-amber/55 neon-glow-amber',
      badgeClass:
        'bg-glowing-amber/15 text-glowing-amber-text border-glowing-amber/50 dark:shadow-[0_0_12px_rgba(255,184,0,0.2)]',
      canvasGradientClass: 'from-surface-container-lowest via-surface to-surface-dim',
      headerTextClass: 'text-on-surface',
      subHeaderTextClass: 'text-on-surface-variant',
    };
  }
  if (aqi <= 150) {
    return {
      id: 'sensitive',
      shortLabel: 'Мэдрэг',
      fullLabel: 'Мэдрэг бүлэгт сөрөг',
      pinBgClass: 'bg-aqi-sensitive',
      pinTextClass: 'text-white',
      neonPinClass: 'aqi-pin-sensitive',
      dotColorHex: '#FF6B00',
      neonTextClass: 'text-glowing-amber-text',
      neonCardBorderClass: 'border-aqi-sensitive/55 neon-glow-amber',
      badgeClass:
        'bg-aqi-sensitive/15 text-[#c2410c] dark:text-[#ff9a42] border-aqi-sensitive/55 dark:shadow-[0_0_12px_rgba(255,107,0,0.22)]',
      canvasGradientClass: 'from-surface-container-lowest via-surface to-surface-dim',
      headerTextClass: 'text-on-surface',
      subHeaderTextClass: 'text-on-surface-variant',
    };
  }
  if (aqi <= 200) {
    return {
      id: 'unhealthy',
      shortLabel: 'Сөрөг',
      fullLabel: 'Эрүүл мэндэд сөрөг',
      pinBgClass: 'bg-aqi-unhealthy',
      pinTextClass: 'text-white',
      neonPinClass: 'aqi-pin-unhealthy',
      dotColorHex: '#FF007F',
      neonTextClass: 'text-neon-magenta-text',
      neonCardBorderClass: 'border-neon-magenta/55 neon-glow-magenta',
      badgeClass:
        'bg-aqi-unhealthy/15 text-neon-magenta-text border-aqi-unhealthy/55 dark:shadow-[0_0_14px_rgba(255,0,60,0.25)]',
      canvasGradientClass: 'from-surface-container-lowest via-surface to-surface-dim',
      headerTextClass: 'text-on-surface',
      subHeaderTextClass: 'text-on-surface-variant',
    };
  }
  return {
    id: 'very_unhealthy',
    shortLabel: 'Маш муу',
    fullLabel: 'Эрүүл мэндэд маш сөрөг',
    pinBgClass: 'bg-aqi-hazardous',
    pinTextClass: 'text-white',
    neonPinClass: 'aqi-pin-hazardous',
    dotColorHex: '#9D00FF',
    neonTextClass: 'text-deep-violet-text',
    neonCardBorderClass: 'border-deep-violet/60 neon-glow-violet',
    badgeClass:
      'bg-deep-violet/15 text-deep-violet-text border-deep-violet/55 dark:shadow-[0_0_14px_rgba(157,0,255,0.28)]',
    canvasGradientClass: 'from-surface-container-lowest via-surface to-surface-dim',
    headerTextClass: 'text-on-surface',
    subHeaderTextClass: 'text-on-surface-variant',
  };
}

export interface SmokeLevelInfo {
  label: string;
  unitLabel: string;
  plainSummary: string;
}

export function describeSmokeLevel(pm25: number): SmokeLevelInfo {
  if (pm25 <= 12) {
    return { label: 'Маш бага', unitLabel: 'бага утаа', plainSummary: 'Агаар маш цэвэр' };
  }
  if (pm25 <= 35) {
    return { label: 'Дунд зэрэг', unitLabel: 'дунд утаа', plainSummary: 'Бага зэрэг утаатай' };
  }
  if (pm25 <= 55) {
    return { label: 'Их утаатай', unitLabel: 'их утаа', plainSummary: 'Утаа мэдэгдэхүйц ихэссэн' };
  }
  if (pm25 <= 150) {
    return { label: 'Маш их утаа', unitLabel: 'маш их утаа', plainSummary: 'Өтгөн утаатай' };
  }
  return { label: 'Аюултай утаа', unitLabel: 'аюултай утаа', plainSummary: 'Амьсгалахад хүнд утаатай' };
}

export type AqiBand = 'clean' | 'moderate' | 'elevated' | 'high' | 'severe';

export function getAqiBand(aqi: number): AqiBand {
  if (aqi <= 50) return 'clean';
  if (aqi <= 100) return 'moderate';
  if (aqi <= 150) return 'elevated';
  if (aqi <= 200) return 'high';
  return 'severe';
}

export interface PersonalizedAssessment {
  verdict: 'safe' | 'caution' | 'avoid';
  verdictLabel: string;
  verdictBadgeClass: string;
  alertLevel: 'low' | 'moderate' | 'high';
  actionHeadline: string;
  actionDetail: string;
  aqiBand: AqiBand;
  safeLimit: number;
  dangerLimit: number;
  summaryAdvice: string;
  adviceItems: [string, string, string];
  warningText: string;
  stayLimitText: string;
  activeConditionLabels: string[];
}

interface ConditionAdvicePlan {
  headline: string;
  detail: string;
  summary: string;
  items: [string, string, string];
  warning: string;
  stayLimit: string;
}

function getPlanForConditionAndBand(
  condition: MedicalConditionId,
  band: AqiBand,
  station: Station
): ConditionAdvicePlan {
  const coldHint =
    station.temp <= -15
      ? `Гадаа ${station.temp}°C хүйтэн байгаа тул амьсгалаа хамраараа зөөлөн авч хоолой, цээжээ дулаан байлгаарай.`
      : 'Өдрийн дулаан, агаар сийрэг цагаар (12:00–15:00) гарахыг илүүд үзээрэй.';

  switch (condition) {
    case 'asthma':
      switch (band) {
        case 'clean':
          return {
            headline: 'Астмад аюулгүй — тайван алхаж болно',
            detail: `Өнөөдөр ${station.name} орчимд бохирдлын оноо ${station.aqi} буюу цэвэр байна. Эмээ биедээ авч яваад хөнгөн алхахад тохиромжтой.`,
            summary: 'Агаар цэвэр тул астматай хүнд гадаа зөөлөн алхахад таатай.',
            items: [
              `${station.name} орчимд тайван хэмнэлээр 30–45 минут алхаж болно.`,
              coldHint,
              'Амьсгалын яаралтай цацлагаа хэвийн журмаар биедээ авч яваарай.',
            ],
            warning: 'Одоогоор утааны эрсдэл бага ч хүйтэн агаарт огцом гүйхээс зайлсхий.',
            stayLimit: 'Тайван алхах 30–60 мин',
          };
        case 'moderate':
          return {
            headline: 'Астматай хүн амьсгалын ачааллаа хянана уу',
            detail: `Бохирдлын оноо ${station.aqi} (дунд зэрэг). Хурдан алхах, гүйх нь гуурсан хоолойг цочроож мэднэ.`,
            summary: 'Астматай хүнд бохирдол бага зэрэг мэдрэгдэж эхэлж байна.',
            items: [
              'Гадаа гүйх, өгсүүр газар яаран алхахаас зайлсхийж удаан, тайван хэмнэлээр зорч.',
              'Амьсгалын цацлага (ингалятор)-аа гарт ойр бэлэн байлга.',
              'Өглөө 08:00–10:00, орой 18:00–22:00 цагийн утаа ихтэй үед гадаа саатахгүй бай.',
            ],
            warning: 'Анхаар: Амьсгал хүндрэх, цээж бачуурах шинж илэрвэл шууд дулаан орчинд орж амраарай.',
            stayLimit: 'Гадаа 25–40 мин',
          };
        case 'elevated':
          return {
            headline: 'Астма сэдрэх эрсдэлтэй — гадаа гарахыг багасга',
            detail: `Өнөөдрийн бохирдол ${station.aqi} хүрсэн нь багтраатай хүнд сөрөг түвшин юм. Зайлшгүй бус ажлаа хойшлуул.`,
            summary: 'Утаа ихэссэн тул астматай хүн дотор байх нь хамгийн аюулгүй.',
            items: [
              'Гадаах бүх дасгал, алхалтыг цуцалж дотор орчинд тайван өнгөрүүл.',
              'Эмчийн заасан өдөр тутмын болон яаралтай эмээ цагт нь бэлэн байлга.',
              'Цээж шуугих, хуурай ханиалга нэмэгдвэл эмчийн төлөвлөгөөний дагуу арга хэмжээ ав.',
            ],
            warning: 'Эрсдэл: Нарийн утаа гуурсан хоолойг агшааж багтраа сэдрээх магадлал өндөр.',
            stayLimit: 'Дээд тал нь 15–20 мин',
          };
        case 'high':
          return {
            headline: 'Астмад ӨНДӨР ЭРСДЭЛТЭЙ — дотор бай!',
            detail: `${station.name} орчимд бохирдол ${station.aqi} буюу аюултай байна. Гадаа гарахгүй байхыг хатуу зөвлөнө.`,
            summary: 'Астматай хүнд аюултай агаар. Гадаа гарахгүй байж, эмээ бэлэн байлга.',
            items: [
              'Өнөөдөр гадаа гарахгүй байж, утаа ихтэй цагаар цонхоо бүрэн хаалттай байлга.',
              'Бүлээн ус бага багаар ууж хоолой, амьсгалын замаа хуурайшихаас хамгаал.',
              'Хэрэв амьсгал давчдах эсвэл цацлага үйлчлэхгүй бол яаралтай эмчид ханд.',
            ],
            warning: 'Аюултай: Амьсгалын замын хурц агшилт, багтрааны довтолгоо үүсэх өндөр эрсдэлтэй.',
            stayLimit: 'Гадаа гарахгүй байх',
          };
        case 'severe':
          return {
            headline: 'Астмад МАШ АЮУЛТАЙ — бүрэн дотор амар!',
            detail: `Бохирдол ${station.aqi} хүрч онц ноцтой түвшинд орлоо. Ямар ч тохиолдолд утаатай агаарт бүү гар.`,
            summary: 'Онц аюултай бохирдол — астматай хүн бүрэн дотор байх шаардлагатай.',
            items: [
              'Гадаа огт гарахгүй, хаалга цонхны завсраар утаа орохоос сэргийлж битүүмжил.',
              'Гэр дотор хоол шарах, лаа болон хүж асаах зэрэг нэмэлт утаанаас бүрэн зайлсхий.',
              'Амьсгал бага зэрэг хүндэрсэн ч цаг алдалгүй эмнэлгийн тусламж дуудаарай.',
            ],
            warning: 'Онц аюултай: Хүнд хэлбэрийн амьсгал боогдох эрсдэлтэй тул биеэ маш сайн ажигла.',
            stayLimit: 'Гадаа гарахыг хориглоно',
          };
      }

    case 'heart':
      switch (band) {
        case 'clean':
          return {
            headline: 'Зүрх судасанд таатай — тайван хөдөлгөөн сайн',
            detail: `Бохирдлын оноо ${station.aqi} буюу цэвэр. Тэгш замаар аажуу алхахад зүрхэнд ачаалал багатай.`,
            summary: 'Агаар цэвэр тул зүрх судасны асуудалтай хүнд хөнгөн алхалт аюулгүй.',
            items: [
              'Өдрийн цагаар тэгш замаар 20–30 минут тайван алхаж болно.',
              'Хүйтэн агаарт огцом гарахаасаа өмнө дулаан хувцаслаж судсаа агшихаас сэргийл.',
              'Даралт, зүрхний тогтмол эмээ цагийн хуваарийн дагуу уугаарай.',
            ],
            warning: 'Агаарын эрсдэл бага ч хүйтэнд хэт яарах, хүнд зүйл өргөхөөс зайлсхий.',
            stayLimit: 'Тайван алхах 30–60 мин',
          };
        case 'moderate':
          return {
            headline: 'Зүрхний ачааллыг хэмнэж яв',
            detail: `Бохирдлын оноо ${station.aqi} (дунд зэрэг). Утаа ба хүйтэн хавсрахаар цусны даралт амархан хэлбэлздэг.`,
            summary: 'Зүрх судасны эмгэгтэй хүн хүнд ачаалал, өгсүүр алхалтаас зайлсхий.',
            items: [
              'Өгсүүр зам, шатаар яаран өгсөх болон хүнд тор, ачаа өргөхөөс татгалз.',
              'Аль болох авто замын түгжрэл, утаа ихтэй уулзвараас хол замаар зорч.',
              'Өглөө, оройдоо цусны даралтаа хэмжиж өөрийгөө хянаарай.',
            ],
            warning: 'Анхаар: Толгой эргэх, зүрх дэлсэх шинж мэдрэгдвэл сууж амраарай.',
            stayLimit: 'Гадаа 30–45 мин',
          };
        case 'elevated':
          return {
            headline: 'Зүрх судасны эрсдэл нэмэгдлээ — гадаах ажлаа цөөл',
            detail: `Бохирдол ${station.aqi} хүрсэн нь зүрх судасны өвчтэй хүний даралт, судасны ачааллыг нэмэгдүүлдэг.`,
            summary: 'Утаа өтгөрсөн тул зүрх судасны өвчтэй хүн гадаа удаан бүү бай.',
            items: [
              'Гадаа удаан алхах болон биеийн хүчний ажлаа бүрэн зогсоож дотор амар.',
              'Дулаан өрөөнөөс хүйтэн, утаатай гудамж руу огцом олон дахин бүү гар.',
              'Зүрхний эмээ биедээ ойр байлгаж, давстай хоол багасган бүлээн ус сайн уу.',
            ],
            warning: 'Эрсдэл: Цусны даралт огцом ихсэх, зүрхний хэм алдагдах эрсдэлтэй.',
            stayLimit: 'Дээд тал нь 15–20 мин',
          };
        case 'high':
          return {
            headline: 'Зүрх судасанд АЮУЛТАЙ — дулаан дотор амар!',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Нарийн утаа цусанд нэвтэрч судас агшаах аюултай.`,
            summary: 'Зүрх судасны эрсдэл өндөр тул өнөөдөр гэрээс гарахгүй байхыг зөвлөнө.',
            items: [
              'Өнөөдөр гадуур явах ажлаа хойшлуулж дулаан, тайван өрөөндөө өнгөрүүл.',
              'Цусны даралт, судасны цохилтоо өдөрт 2–3 удаа шалга.',
              'Цээжээр дарах, зүүн гар руу дамжин өвдөх эсвэл амьсгаадах шинж гарвал эмчид яаралтай ханд.',
            ],
            warning: 'Аюултай: Даралт хэт өсөх болон зүрхний ачаалал огцом нэмэгдэх эрсдэлтэй.',
            stayLimit: 'Гадаа гарахгүй байх',
          };
        case 'severe':
          return {
            headline: 'Зүрх судасанд ОНЦ АЮУЛТАЙ — бүрэн тайван бай!',
            detail: `Бохирдлын оноо ${station.aqi} буюу маш аюултай. Гадаа гарах нь зүрхэнд ноцтой ачаалал өгнө.`,
            summary: 'Онц аюултай бохирдол — зүрх судасны өвчтэй хүн бүрэн дотор амарна.',
            items: [
              'Гадаа огт гарахгүй, сэтгэл санаа болон биеэ тайван байлгаж амраарай.',
              'Цонх, хаалгаа сайтар хааж, эм тариагаа ойр тавин гэр бүлийнхэнтэйгээ холбоотой бай.',
              'Цээжний зовиур, амьсгал давчдах шинж илэрвэл яаралтай тусламж дууд.',
            ],
            warning: 'Онц аюултай: Зүрхний хэм алдагдал болон даралтын хямрал үүсэх эрсдэл маш өндөр.',
            stayLimit: 'Гадаа гарахыг хориглоно',
          };
      }

    case 'respiratory':
      switch (band) {
        case 'clean':
          return {
            headline: 'Амьсгалын замд цэвэр — өдрийн цагаар алхаж болно',
            detail: `Бохирдлын оноо ${station.aqi}. Гуурсан хоолой цочрох эрсдэл бага байна.`,
            summary: 'Агаар цэвэр тул архаг бронхит, амьсгалын өвчтэй хүнд таатай өдөр.',
            items: [
              'Өдрийн цагаар 20–40 минут зөөлөн алхаж уушгиа амрааж болно.',
              coldHint,
              'Бүлээн шингэн сайн ууж амьсгалын замын салстаа чийглэг байлга.',
            ],
            warning: 'Агаар цэвэр ч хүйтэн салхинд хоолойгоо дааруулахаас сэргийлээрэй.',
            stayLimit: 'Гадаа 30–60 мин',
          };
        case 'moderate':
          return {
            headline: 'Утаа бага зэрэг ихэслээ — хоолой, уушгиа гамна',
            detail: `Бохирдлын оноо ${station.aqi}. Төв зам дагуу алхахад хоолой аргах, ханиалгах магадлалтай.`,
            summary: 'Амьсгалын архаг өвчтэй хүн төв замын утаанаас хол байх хэрэгтэй.',
            items: [
              'Гадуур явах ажлаа агаар харьцангуй сийрэг 12:00–15:00 цагт амжуул.',
              'Гаднаас орж ирээд бүлээн ус эсвэл давсны уусмалаар хоолойгоо зайл.',
              'Хүчтэй амьсгаадах хөдөлгөөнөөс зайлсхийж тайван алхаарай.',
            ],
            warning: 'Анхаар: Цэр нэмэгдэх эсвэл хоолой сэрвэгнэж ханиалгах шинж илэрч магадгүй.',
            stayLimit: 'Гадаа 25–35 мин',
          };
        case 'elevated':
          return {
            headline: 'Гуурсан хоолой цочрох түвшин — дотор байхыг илүүд үз',
            detail: `Бохирдол ${station.aqi} хүрсэн тул бронхит, уушгины архаг өвчин сэдрэх эрсдэлтэй.`,
            summary: 'Амьсгалын замын архаг өвчтэй хүн өглөө, оройн утаанаас зайлсхий.',
            items: [
              'Өглөө болон оройн галлагааны цагаар гадаа гарахгүй, цонхоо хаалттай байлга.',
              'Өрөөндөө чийгтэй цэвэрлэгээ хийж, хэт хуурай агаараас сэргийл.',
              'Бүлээн цай, ус ойр ойрхон ууж эмчийн бичсэн эмчилгээгээ таслахгүй үргэлжлүүл.',
            ],
            warning: 'Эрсдэл: Удаан үргэлжлэх ханиалга, амьсгал давчдах шинж сэдэрч болзошгүй.',
            stayLimit: 'Дээд тал нь 15–20 мин',
          };
        case 'high':
          return {
            headline: 'Уушгинд АЮУЛТАЙ — гадаа бүү гар!',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Архаг бронхит, уушгины өвчин хүндрэх магадлал өндөр.`,
            summary: 'Уушгины архаг өвчтэй хүнд аюултай агаар. Дотор тайван амар.',
            items: [
              'Өнөөдөр гадаа гарахгүй байж, утаа орох цонх хаалгыг хаалттай байлга.',
              'Дотор орчинд тоос босгохгүй чийгтэй алчуураар арчиж, өрөөний чийгшлийг хадгал.',
              'Амьсгал хүндрэх, халуун нэмэгдэх эсвэл цэр өнгө өөрчлөгдвөл эмчид үзүүл.',
            ],
            warning: 'Аюултай: Уушгины үрэвсэл болон архаг бронхитын хурц сэдрэлт үүсч болзошгүй.',
            stayLimit: 'Гадаа гарахгүй байх',
          };
        case 'severe':
          return {
            headline: 'Уушгинд ОНЦ АЮУЛТАЙ — бүрэн дотор хамгаалалт!',
            detail: `Бохирдол ${station.aqi} буюу маш өтгөн утаатай. Амьсгалын замын архаг өвчтэй хүнд онц ноцтой.`,
            summary: 'Онц аюултай утаа — дотор орчинд бүрэн амарч амьсгалаа хяна.',
            items: [
              'Гадаа огт бүү гар; гэр дотор ч утаа, тоос үүсгэх үйлдлээс зайлсхий.',
              'Бүлээн шингэн тогтмол ууж, амьсгалын дасгалаа тайван хийн биеэ ажигла.',
              'Амьсгал давчдах, уруул хөхрөх эсвэл хүчтэй ханиах шинж илэрвэл яаралтай эмчид ханд.',
            ],
            warning: 'Онц аюултай: Амьсгалын дутагдал сэдрэх эрсдэлтэй тул яаралтай анхаар.',
            stayLimit: 'Гадаа гарахыг хориглоно',
          };
      }

    case 'allergy':
      switch (band) {
        case 'clean':
          return {
            headline: 'Харшилд тайван өдөр — гадаа чөлөөтэй зорч',
            detail: `Бохирдлын оноо ${station.aqi}. Утаа, тоосноос үүдэх харшил сэдрэх магадлал бага.`,
            summary: 'Агаар цэвэр тул тоос, утааны харшилтай хүнд таатай байна.',
            items: [
              'Гадаа алхаж агаар салхинд гарахад тохиромжтой өдөр.',
              'Салхитай газраас орж ирсний дараа нүүр, гараа угааж хэвшээрэй.',
              'Гэр орноо өдрийн цэвэр цагаар богино хугацаанд салхилуулж болно.',
            ],
            warning: 'Одоогоор харшил сэдрээх утааны түвшин бага байна.',
            stayLimit: 'Хугацааны хязгаарлалтгүй',
          };
        case 'moderate':
          return {
            headline: 'Харшил сэдэрч магадгүй — орж ирээд нүүр, хамраа угаа',
            detail: `Бохирдлын оноо ${station.aqi}. Агаарт тоос, утааны хольц нэмэгдэж байна.`,
            summary: 'Харшилтай хүн гаднаас орж ирмэгц тоос, утаагаа цэвэрлэж хэвш.',
            items: [
              'Гаднаас орж ирмэгц нүүр, гараа угааж, хамраа энгийн давсны уусмалаар зайл.',
              'Гадуур өмссөн хувцсаа унтлагын өрөөнд оруулахгүй үүдэндээ тайлж хэвш.',
              'Зам дагуух тоостой, утаатай гудамжаар удаан алхахаас зайлсхий.',
            ],
            warning: 'Анхаар: Хамар загатнах, найтаах, нүд хуурайших шинж илэрч болзошгүй.',
            stayLimit: 'Гадаа 45–60 мин',
          };
        case 'elevated':
          return {
            headline: 'Харшил хүчтэй сэдрэх агаар — цонх хааж, салстаа хамгаал',
            detail: `Бохирдол ${station.aqi}. Тоос, утаа хамар, нүдний салстыг хурдан цочрооно.`,
            summary: 'Харшилтай хүнд сөрөг түвшин — гадаа удаан байхаас зайлсхий.',
            items: [
              'Салхи, утаатай үед цонхоо хаалттай байлгаж гадаах хугацаагаа багасга.',
              'Нүд аргах, хамар битүүрэхээс сэргийлж чийгшүүлэх дусаалга эсвэл давсны уусмал хэрэглэ.',
              'Унтахынхаа өмнө усанд орж үс, арьсанд наалдсан утаа тоосыг угаагаарай.',
            ],
            warning: 'Эрсдэл: Нүд улайх, хамар битүүрэх, харшлын урвал эрчимжих магадлал өндөр.',
            stayLimit: 'Гадаа 20–30 мин',
          };
        case 'high':
          return {
            headline: 'Харшилд АЮУЛТАЙ — дотор байж, нойтон цэвэрлэгээ хий',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Утааны тоосонцор харшлыг хурцаар сэдрээнэ.`,
            summary: 'Харшилтай хүн өнөөдөр аль болох дотор байж эмчийн зөвлөсөн эмээ хэрэглэ.',
            items: [
              'Гадаа удаан гарахгүй, цонх хаалгаа хаалттай байлгаж өрөөгөө чийгтэй арч.',
              'Эмчийн заасан харшлын эм, хамрын цацлагаа тогтмол хэрэглээрэй.',
              'Нүдээ нухахаас зайлсхийж, гаднаас орсон бол хувцсаа шууд соль.',
            ],
            warning: 'Аюултай: Харшлын хүчтэй үрэвсэл, амьсгал боогдох шинж илэрч болзошгүй.',
            stayLimit: 'Дээд тал нь 10–15 мин',
          };
        case 'severe':
          return {
            headline: 'Харшилд ОНЦ АЮУЛТАЙ — гадаа бүү гар!',
            detail: `Бохирдол ${station.aqi}. Агаарын утаа маш өтгөн тул харшил, амьсгалын урвал хүндэрнэ.`,
            summary: 'Онц аюултай агаар — дотор бүрэн хамгаалалттай байх шаардлагатай.',
            items: [
              'Гадаа огт гарахгүй, гэртээ үнэртүүлэгч, утаа үүсгэх зүйл хэрэглэхгүй бай.',
              'Давсны уусмалаар хамар, хоолойгоо зөөлөн чийглэж, ус сайн уу.',
              'Нүд, нүүр хавагнах эсвэл амьсгал давчдах шинж гарвал эмчид яаралтай ханд.',
            ],
            warning: 'Онц аюултай: Харшлын хурц сэдрэлт болон гуурсан хоолойн цочрол үүсэх эрсдэлтэй.',
            stayLimit: 'Гадаа гарахыг хориглоно',
          };
      }

    case 'pregnancy':
      switch (band) {
        case 'clean':
          return {
            headline: 'Жирэмсэн эхэд цэвэр — өдрийн цагаар тайван алх',
            detail: `Бохирдлын оноо ${station.aqi} буюу цэвэр. Эх болон урагт агаар салхинд гарах таатай өдөр.`,
            summary: 'Агаар цэвэр тул жирэмсэн эх тайван алхахад аюулгүй.',
            items: [
              'Өдрийн нартай цагаар авто замаас хол тайван орчинд 20–30 минут алх.',
              'Дулаан хувцаслаж, бүлээн шингэн хангалттай уугаарай.',
              'Оройн 18:00 цагаас хойш агаар өтгөрч болох тул гэртээ амрахыг илүүд үз.',
            ],
            warning: 'Одоогоор агаарын бохирдлын эрсдэл бага байна.',
            stayLimit: 'Өдрийн цагаар 30–60 мин',
          };
        case 'moderate':
          return {
            headline: 'Жирэмсэн эх — зам дагуух утаанаас хол, богино алх',
            detail: `Бохирдлын оноо ${station.aqi}. Утаа бага зэрэг байгаа тул төв зам, түгжрэлээс зайлсхий.`,
            summary: 'Дунд зэргийн бохирдолтой тул жирэмсэн эх цэвэр цагаар богино алх.',
            items: [
              'Зөвхөн 12:00–15:00 цагийн хооронд, авто замаас зайдуу газарт богино алхаарай.',
              'Хэрэв Зайсан, Гачуурт зэрэг цэвэр бүс рүү гарах боломжтой бол түүнийг сонго.',
              'Гэртээ шинэ жимс, хүнсний ногоо, бүлээн ус сайн хэрэглээрэй.',
            ],
            warning: 'Анхаар: Замын утаанд удаан байх нь толгой эргэх, ядрах шалтгаан болдог.',
            stayLimit: 'Гадаа 25–35 мин',
          };
        case 'elevated':
          return {
            headline: 'Жирэмсэн эхэд сөрөг — алхалтаа дотор хий',
            detail: `Бохирдол ${station.aqi} хүрлээ. Нарийн утаа эх, ургийн хүчилтөрөгчийн хангамжид сөргөөр нөлөөлдөг.`,
            summary: 'Утаа ихэссэн тул жирэмсэн эх өнөөдөр гадаа алхахаас татгалз.',
            items: [
              'Өнөөдрийн алхалт, хөнгөн сунгалтаа гэр дотроо хийж өнгөрүүл.',
              'Өглөө, оройн утаа ихтэй үед цонхоо хаалттай байлгаж өрөөгөө чийгтэй цэвэрлэ.',
              'Ус, бүлээн цай сайн ууж сайн амарч, биеийн байдлаа ажиглаарай.',
            ],
            warning: 'Эрсдэл: Нарийн утаа удаан амьсгалах нь урагт болон даралтад сөрөг нөлөөтэй.',
            stayLimit: 'Зайлшгүй үед ≤ 15 мин',
          };
        case 'high':
          return {
            headline: 'Жирэмсэн эхэд АЮУЛТАЙ — гэртээ амар!',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Өнөөдөр гадуур явах ажлаа аль болох хойшлуул.`,
            summary: 'Жирэмсэн эхэд аюултай түвшин — өнөөдөр дотор амарч, цэвэр орчинд бай.',
            items: [
              'Зайлшгүй шаардлагагүй бол гэрээс гарахгүй байж, гадуурх ажлаа бусдад даатга.',
              'Боломжтой бол агаар харьцангуй цэвэр бүс рүү түр шилжих эсвэл гэртээ амар.',
              'Толгой хүчтэй өвдөх, дотор муухайрах, амьсгал давчдах бол эмчтэйгээ холбогд.',
            ],
            warning: 'Аюултай: Өтгөн утаа жирэмсэн эхийн амьсгал, даралт болон урагт эрсдэлтэй.',
            stayLimit: 'Гадаа гарахгүй байх',
          };
        case 'severe':
          return {
            headline: 'Жирэмсэн эхэд ОНЦ АЮУЛТАЙ — бүрэн дотор бай!',
            detail: `Бохирдол ${station.aqi} буюу онц аюултай. Гадаа гарахгүй байж, гэр доторх агаараа цэвэр байлга.`,
            summary: 'Онц аюултай бохирдол — жирэмсэн эх бүрэн дотор амрах шаардлагатай.',
            items: [
              'Өнөөдөр гадаа огт гарахгүй, цонх хаалгаа сайтар хааж утаа оруулахгүй бай.',
              'Ус сайн ууж, хөнгөн тэжээллэг хоол идэн тайван амраарай.',
              'Ямар нэгэн таагүй шинж тэмдэг (толгой эргэх, амьсгал давчдах) гарвал эмчид ханд.',
            ],
            warning: 'Онц аюултай: Утааны өндөр агууламж эх болон урагт ноцтой эрсдэл учруулна.',
            stayLimit: 'Гадаа гарахыг хориглоно',
          };
      }

    case 'sensitive_family':
      switch (band) {
        case 'clean':
          return {
            headline: 'Хүүхэд ба ахмадад таатай — гадаа салхилж болно',
            detail: `Бохирдлын оноо ${station.aqi} буюу цэвэр. Хүүхэд тоглох, ахмадууд алхахад тохиромжтой.`,
            summary: 'Агаар цэвэр тул хүүхэд, ахмад настантайгаа гадаа салхилахад сайхан өдөр.',
            items: [
              'Хүүхдээ тоглоомын талбайд тоглуулж, ахмадууд тайван алхаж болно.',
              'Хүйтэн цаг агаарт давхарлан дулаан хувцаслаж, хацар хоолойг нь дааруулахгүй бай.',
              'Орой 18:00 цагаас өмнө агаар өтгөрөхөөс урьтаж гэртээ ороорой.',
            ],
            warning: 'Агаарын эрсдэл бага байна. Сайхан салхилаарай.',
            stayLimit: 'Гадаа 45–90 мин',
          };
        case 'moderate':
          return {
            headline: 'Хүүхэд, ахмадыг өдрийн цагаар богино салхилуул',
            detail: `Бохирдлын оноо ${station.aqi}. Хүүхдийн уушги эмзэг тул өдрийн хамгийн сийрэг цагийг сонго.`,
            summary: 'Дунд зэргийн бохирдолтой тул хүүхэд, ахмадын гадаа байх хугацааг богиносго.',
            items: [
              '12:00–15:00 цагийн хооронд, авто замаас хол цэвэр талбайд 30–40 минут салхилуул.',
              'Хүүхдийг хэт их гүйлгэж амьсгаадуулахаас зайлсхийж тайван тоглуул.',
              'Гаднаас орж ирээд бүлээн ус, чацаргана зэрэг шингэн уулгаарай.',
            ],
            warning: 'Анхаар: Орой, өглөөний утаанд хүүхэд амархан ханиалгаж, хамар нь битүүрдэг.',
            stayLimit: 'Өдрийн цагаар 30–40 мин',
          };
        case 'elevated':
          return {
            headline: 'Хүүхэд, ахмадад сөрөг — дотор тоглоомыг сонго',
            detail: `Бохирдол ${station.aqi} хүрлээ. Бага насны хүүхэд ба ахмад настныг гадаа удаан байлгаж болохгүй.`,
            summary: 'Утаа өтгөрсөн тул хүүхдийн тоглоомыг дотор орчинд шилжүүл.',
            items: [
              'Хүүхдийг гадаа тоглуулахгүйгээр гэртээ эсвэл дотор тоглоомын орчинд тоглуул.',
              'Ахмад настны гадуурх ажлыг цөөлж, зайлшгүй бол богино хугацаанд амжуул.',
              '17:00 цагаас өмнө бүх цонхоо хааж, шалаа чийгтэй алчуураар арч.',
            ],
            warning: 'Эрсдэл: Хүүхдийн гуурсан хоолой цочрох, ахмадын даралт хэлбэлзэх магадлалтай.',
            stayLimit: 'Зайлшгүй үед ≤ 15 мин',
          };
        case 'high':
          return {
            headline: 'Хүүхэд ба ахмадад АЮУЛТАЙ — гэртээ байлга!',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Хүүхэд, ахмадыг гадаа гаргахгүй байхыг зөвлөнө.`,
            summary: 'Аюултай бохирдол тул хүүхэд, ахмад настныг дулаан гэрт нь байлга.',
            items: [
              'Бага насны хүүхэд болон ахмад настныг гадаа гаргахгүй байхыг хатуу анхаар.',
              'Гэр доторх тоосыг чийгтэй цэвэрлэгээгээр бууруулж, бүлээн шингэн ойр ойрхон өг.',
              'Хүүхэд ханиалгах, нүд нь улайх эсвэл амьсгал нь шуугих шинж илэрвэл эмчид үзүүл.',
            ],
            warning: 'Аюултай: Хүүхдийн уушги болон ахмадын зүрх судасанд ноцтой ачаалал өгнө.',
            stayLimit: 'Гадаа гаргахгүй байх',
          };
        case 'severe':
          return {
            headline: 'Хүүхэд, ахмадад ОНЦ АЮУЛТАЙ — гадаа огт гаргахгүй!',
            detail: `Бохирдол ${station.aqi} буюу маш аюултай. Гэр бүлийн эмзэг гишүүдээ бүрэн дотор байлга.`,
            summary: 'Онц аюултай агаар — хүүхэд, ахмадыг гадаа огт гаргахгүй бай.',
            items: [
              'Хүүхэд болон ахмад настныг гадаа огт гаргахгүй, цонх хаалгаа бүрэн хаа.',
              'Гэртээ хангалттай шингэн уулгаж, амьсгалыг нь ажиглаж тайван байлга.',
              'Хүүхэд амьсгаадах эсвэл ахмадын даралт, зүрх зовиурлавал эмнэлгийн тусламж ав.',
            ],
            warning: 'Онц аюултай: Амьсгалын замын хурц цочрол үүсэх эрсдэл маш өндөр.',
            stayLimit: 'Гадаа гаргахыг хориглоно',
          };
      }

    case 'none':
    default:
      switch (band) {
        case 'clean':
          return {
            headline: 'Агаар цэвэр — гадаа чөлөөтэй зорч',
            detail: `${station.name} орчимд бохирдлын оноо ${station.aqi} буюу сайн байна. Алхах, гүйх, цонхоо нээж агаар оруулахад тохиромжтой.`,
            summary: 'Агаарын чанар сайн байна. Гадаа чөлөөтэй ажиллаж, спортоор хичээллэж болно.',
            items: [
              `${station.name} орчимд гадаа алхах, гүйх болон дасгал хийхэд маш тохиромжтой.`,
              'Өрөөний цонхоо 10–15 минут нээж гэртээ цэвэр агаар оруулаарай.',
              'Оройн оргил цагаар (19:00–22:00) утаа нэмэгдэж болох тул дахин шалгаарай.',
            ],
            warning: 'Одоогоор эрүүл мэндэд сөрөг нөлөө илрэхгүй цэвэр агаартай байна.',
            stayLimit: 'Хугацааны хязгаарлалтгүй',
          };
        case 'moderate':
          return {
            headline: 'Дунд зэргийн агаар — энгийн хөдөлгөөнд зүгээр',
            detail: `Бохирдлын оноо ${station.aqi}. Эрүүл хүнд хэвийн зорчиход асуудалгүй ч замын утаанд удаан гүйхээс зайлсхий.`,
            summary: 'Агаар дунд зэрэг байна. Өдөр тутмын ажил, алхалт хэвийн үргэлжилнэ.',
            items: [
              'Энгийн алхалт, өдөр тутмын ажилдаа чөлөөтэй зорчиж болно.',
              'Авто замын түгжрэл ихтэй гудамжинд хүнд кардио дасгал, удаан гүйлт хийхээс зайлсхий.',
              'Гэрээ салхилуулах бол өдрийн хамгийн сийрэг 12:00–15:00 цагийг сонго.',
            ],
            warning: 'Удаан хугацаагаар замын утаанд байвал хоолой бага зэрэг аргаж магадгүй.',
            stayLimit: 'Энгийн зорчилт хэвийн',
          };
        case 'elevated':
          return {
            headline: 'Бохирдол нэмэгдлээ — гадаах хүнд дасгалаа багасга',
            detail: `Бохирдол ${station.aqi} хүрсэн тул эрүүл хүнд ч удаан хугацаагаар гадаа ачаалал авахад хоолой, толгойд мэдрэгдэнэ.`,
            summary: 'Утаа мэдэгдэхүйц ихэссэн тул хүнд дасгалаа дотор хийж, гадаа удаан саатахгүй бай.',
            items: [
              'Гадаа гүйх, хүнд дасгал хийхээ дотор заал эсвэл гэр рүүгээ шилжүүл.',
              'Өглөө болон оройн утаа өтгөрөх цагаар гадаа удаан зогсохгүй бай.',
              'Цонхоо хаалттай байлгаж, шингэн сайн уугаарай.',
            ],
            warning: 'Анхаар: Гадаа удаан байвал толгой өвдөх, хоолой аргах, ядрах шинж илэрч болно.',
            stayLimit: 'Гадаа 45–60 мин',
          };
        case 'high':
          return {
            headline: 'Бохирдол АЮУЛТАЙ — гадаа удаан бүү бай!',
            detail: `${station.name} орчимд бохирдол ${station.aqi}. Хэн ч байсан гадаах хугацаагаа багасгах шаардлагатай.`,
            summary: 'Агаарын бохирдол аюултай түвшинд хүрсэн тул гадаа гарах хугацаагаа хязгаарла.',
            items: [
              'Гадаа дасгал хийх болон шаардлагагүй удаан алхахаас бүрэн зайлсхий.',
              'Утаа ихтэй цагаар цонх, хаалгаа хаалттай байлгаж, ус шингэн сайн уу.',
              'Зайлшгүй гарах бол бохирдол багатай өдрийн цаг эсвэл цэвэр бүсийг сонго.',
            ],
            warning: 'Эрсдэл: Эрүүл хүнд ч амьсгалын зам цочрох, толгой өвдөх, нүд аргах эрсдэлтэй.',
            stayLimit: 'Дээд тал нь 20–30 мин',
          };
        case 'severe':
          return {
            headline: 'МАШ АЮУЛТАЙ бохирдол — дотор бай!',
            detail: `Бохирдол ${station.aqi} буюу хүн бүрийн эрүүл мэндэд ноцтой аюултай түвшин.`,
            summary: 'Онц аюултай бохирдол — гадуурх төлөвлөгөөгөө хойшлуулж дотор бай.',
            items: [
              'Зайлшгүй бус бүх гадуурх ажлаа хойшлуулж, дотор орчинд үлдээрэй.',
              'Цонх, салхивчаа сайтар хааж, гэр дотор нэмэлт утаа, тоос гаргахгүй бай.',
              'Хэрэв толгой эргэх, амьсгал давчдах, хүчтэй ханиах шинж илэрвэл эмчид ханд.',
            ],
            warning: 'Онц аюултай: Бүх насны хүнд амьсгалын зам болон зүрх судасны ачаалал огцом өснө.',
            stayLimit: 'Дээд тал нь 10–15 мин',
          };
      }
  }
}

export function evaluateForMedicalProfile(
  station: Station,
  conditions: MedicalConditionId[]
): PersonalizedAssessment {
  const defaultMedical = MEDICAL_CONDITIONS[0]!;
  const active: MedicalConditionId[] = conditions.filter((c) => c !== 'none');
  const matchedOptions =
    active.length > 0 ? MEDICAL_CONDITIONS.filter((m) => active.includes(m.id)) : [];
  const selectedOptions = matchedOptions.length > 0 ? matchedOptions : [defaultMedical];

  const safeLimit = Math.min(...selectedOptions.map((m) => m.safeLimit));
  const dangerLimit = Math.min(...selectedOptions.map((m) => m.dangerLimit));
  const hasAnyMedical = active.length > 0;
  const aqiBand = getAqiBand(station.aqi);

  let verdict: 'safe' | 'caution' | 'avoid';
  let verdictLabel: string;
  let verdictBadgeClass: string;
  let alertLevel: 'low' | 'moderate' | 'high';

  if (station.aqi <= safeLimit) {
    verdict = 'safe';
    alertLevel = 'low';
    verdictLabel = hasAnyMedical ? 'Таны биед тохиромжтой' : 'Тохиромжтой';
    verdictBadgeClass = 'bg-vivid-lime/15 text-vivid-lime-text border-vivid-lime/50';
  } else if (station.aqi <= dangerLimit) {
    verdict = 'caution';
    alertLevel = 'moderate';
    verdictLabel = hasAnyMedical ? 'Болгоомжтой зорчих' : 'Анхаарах';
    verdictBadgeClass = 'bg-glowing-amber/15 text-glowing-amber-text border-glowing-amber/50';
  } else {
    verdict = 'avoid';
    alertLevel = 'high';
    verdictLabel = hasAnyMedical ? 'Эрүүл мэндэд эрсдэлтэй' : 'Татгалзах';
    verdictBadgeClass = 'bg-aqi-unhealthy/15 text-neon-magenta-text border-aqi-unhealthy/50';
  }

  // Pick strictest primary condition (lowest dangerLimit) and merge secondary condition if multiple are chosen
  const sortedByStrictness = [...selectedOptions].sort((a, b) => a.dangerLimit - b.dangerLimit);
  const primaryOpt = sortedByStrictness[0] ?? defaultMedical;
  const primaryPlan = getPlanForConditionAndBand(primaryOpt.id, aqiBand, station);

  let adviceItems: [string, string, string] = [...primaryPlan.items];
  const secondaryOpt = sortedByStrictness[1];
  if (secondaryOpt) {
    const secondaryPlan = getPlanForConditionAndBand(secondaryOpt.id, aqiBand, station);
    adviceItems = [primaryPlan.items[0], secondaryPlan.items[0], primaryPlan.items[2]];
  }

  return {
    verdict,
    verdictLabel,
    verdictBadgeClass,
    alertLevel,
    actionHeadline: primaryPlan.headline,
    actionDetail: primaryPlan.detail,
    aqiBand,
    safeLimit,
    dangerLimit,
    summaryAdvice: primaryPlan.summary,
    adviceItems,
    warningText: primaryPlan.warning,
    stayLimitText: primaryPlan.stayLimit,
    activeConditionLabels: active.length > 0 ? selectedOptions.map((o) => o.label) : [],
  };
}

export function getHourlySeriesForStation(station: Station): HourlyPoint[] {
  if (station.liveHourly && station.liveHourly.length > 0) {
    return station.liveHourly;
  }
  const pattern = [
    { hour: '00:00', mult: 1.22, tempDelta: -5, windDelta: -1 },
    { hour: '02:00', mult: 1.18, tempDelta: -6, windDelta: -1 },
    { hour: '04:00', mult: 1.05, tempDelta: -7, windDelta: -1 },
    { hour: '06:00', mult: 0.96, tempDelta: -6, windDelta: 0 },
    { hour: '08:00', mult: 1.14, tempDelta: -4, windDelta: 0 },
    { hour: '10:00', mult: 1.06, tempDelta: -2, windDelta: 1 },
    { hour: '12:00', mult: 0.95, tempDelta: 0, windDelta: 1 },
    { hour: '14:00', mult: 1.0, tempDelta: 1, windDelta: 0 },
    { hour: '16:00', mult: 1.08, tempDelta: -1, windDelta: 0 },
    { hour: '18:00', mult: 1.24, tempDelta: -3, windDelta: -1 },
    { hour: '20:00', mult: 1.32, tempDelta: -4, windDelta: -1 },
    { hour: '22:00', mult: 1.28, tempDelta: -5, windDelta: -1 },
  ];

  return pattern.map((p) => {
    const aqi = Math.max(12, Math.round(station.aqi * p.mult + station.hourlyOffset * 0.3));
    const pm25 = Math.max(4, Math.round(station.pm25 * p.mult));
    const temp = station.temp + p.tempDelta;
    const wind = Math.max(1, station.wind + p.windDelta);
    return { hour: p.hour, aqi, pm25, temp, wind };
  });
}

export function getWeeklyForecastForStation(station: Station): DailyForecast[] {
  if (station.liveWeekly && station.liveWeekly.length > 0) {
    return station.liveWeekly;
  }
  const dayNames = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  const todayIdx = getUlaanbaatarWeekday();
  const basePattern = [
    { cond: station.weatherCondition, dHigh: 0, dLow: -9, wDelta: 0, aqiMult: 1.0 },
    { cond: 'Цэлмэг, хүйтэн', dHigh: 1, dLow: -10, wDelta: 1, aqiMult: 0.88 },
    { cond: 'Ялимгүй цас', dHigh: -2, dLow: -11, wDelta: 2, aqiMult: 0.72 },
    { cond: 'Цэлмэг', dHigh: -3, dLow: -12, wDelta: 1, aqiMult: 0.82 },
    { cond: 'Үүлэрхэг', dHigh: 0, dLow: -9, wDelta: 0, aqiMult: 1.06 },
    { cond: 'Тогтуун', dHigh: 2, dLow: -8, wDelta: -1, aqiMult: 1.14 },
    { cond: 'Салхитай, цэлмэг', dHigh: 1, dLow: -9, wDelta: 3, aqiMult: 0.65 },
  ];

  return basePattern.map((d, offset) => {
    const dayName = dayNames[(todayIdx + offset) % 7] ?? 'Өдөр';
    const dayLabel = offset === 0 ? 'Өнөөдөр' : offset === 1 ? 'Маргааш' : dayName;
    return {
      day: dayLabel,
      condition: d.cond,
      high: station.temp + d.dHigh + 2,
      low: station.temp + d.dLow,
      wind: Math.max(1, station.wind + d.wDelta),
      expectedAqi: Math.max(15, Math.round(station.aqi * d.aqiMult)),
    };
  });
}

export function getScaleMarkerPercent(aqi: number): number {
  const clamped = Math.max(0, Math.min(500, aqi));
  if (clamped <= 200) {
    return (clamped / 50) * (100 / 6);
  }
  if (clamped <= 300) {
    return (4 + (clamped - 200) / 100) * (100 / 6);
  }
  return (5 + (clamped - 300) / 200) * (100 / 6);
}

export const VULNERABLE_GROUPS = [
  {
    id: 'children',
    label: 'Хүүхэд',
    note: 'Уушгины хөгжил эмзэг тул гадаа тоглох хугацааг хязгаарлах',
    dotClass: 'bg-electric-cyan',
    borderClass: 'border-electric-cyan/45 neon-glow-cyan',
  },
  {
    id: 'elderly',
    label: 'Ахмад настан',
    note: 'Зүрх судасны ачааллаас сэргийлж дулаан дотор байх',
    dotClass: 'bg-glowing-amber',
    borderClass: 'border-glowing-amber/45 neon-glow-amber',
  },
  {
    id: 'pregnant',
    label: 'Жирэмсэн эх',
    note: 'Утаа өтгөрөх цагаар гадуур явахаас зайлсхийж, тайван цэвэр орчинд амрах',
    dotClass: 'bg-neon-magenta',
    borderClass: 'border-neon-magenta/45 neon-glow-magenta',
  },
  {
    id: 'respiratory',
    label: 'Амьсгалын өвчтэй',
    note: 'Эмчийн заасан эм, цацлагаа биедээ тогтмол авч явах',
    dotClass: 'bg-deep-violet',
    borderClass: 'border-deep-violet/55 neon-glow-violet',
  },
];

export function formatPressureMmHg(hpa: number): string {
  return `${Math.round(hpa * 0.750062)} мм.муб`;
}

export function getWindStrengthLabel(windMs: number): string {
  if (windMs <= 1) return 'Тогтуун';
  if (windMs <= 3) return 'Зөөлөн';
  if (windMs <= 6) return 'Дунд';
  if (windMs <= 10) return 'Хүчтэй';
  return 'Шуурга';
}

export interface PollutantCardItem {
  id: 'pm25' | 'pm10' | 'no2' | 'so2' | 'co' | 'o3';
  code: string;
  plainName: string;
  value: string;
  unit: string;
  unitHint: string;
  safeLimitNote: string;
  statusLabel: string;
  pct: number;
  borderClass: string;
  badgeClass: string;
  textClass: string;
  barClass: string;
  dotColor: string;
}

export function getStationPollutants(station: Station): PollutantCardItem[] {
  if (station.isExactWaqi) {
    const iaqi = station.waqiIaqi ?? null;
    const formatIndexCard = (
      id: PollutantCardItem['id'],
      code: string,
      plainName: string,
      val: number | undefined,
      borderClass: string,
      badgeClass: string,
      textClass: string,
      barClass: string,
      dotColor: string
    ): PollutantCardItem => {
      const hasVal = typeof val === 'number' && Number.isFinite(val);
      const displayVal = hasVal ? String(val) : '—';
      const numVal = hasVal ? val : 0;
      const tier = getAqiTier(numVal);
      return {
        id,
        code,
        plainName,
        value: displayVal,
        unit: hasVal ? 'AQI' : '',
        unitHint: hasVal
          ? `WAQI станцын яг өөрийн ${code} индекс (aqicn.org-той ижил)`
          : `Энэ WAQI станц ${code} хэмжилт илгээгээгүй байна`,
        safeLimitNote: hasVal ? 'WAQI бодит индекс' : 'Мэдээгүй',
        statusLabel: hasVal ? tier.shortLabel : '—',
        pct: hasVal ? Math.min(98, Math.max(8, Math.round((numVal / 300) * 100))) : 0,
        borderClass,
        badgeClass,
        textClass,
        barClass,
        dotColor,
      };
    };

    return [
      formatIndexCard(
        'pm25',
        'PM2.5',
        'Нарийн тоос',
        iaqi?.pm25,
        'border-electric-cyan/45 neon-glow-cyan',
        'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40',
        'text-electric-cyan-text',
        'bg-electric-cyan',
        '#00F0FF'
      ),
      formatIndexCard(
        'pm10',
        'PM10',
        'Том тоос',
        iaqi?.pm10,
        'border-vivid-lime/45 neon-glow-lime',
        'bg-vivid-lime/15 text-vivid-lime-text border-vivid-lime/40',
        'text-vivid-lime-text',
        'bg-vivid-lime',
        '#A6FF00'
      ),
      formatIndexCard(
        'no2',
        'NO2',
        'Авто утааны хий',
        iaqi?.no2,
        'border-aqi-sensitive/45 neon-glow-amber',
        'bg-aqi-sensitive/15 text-[#c2410c] dark:text-[#ff9a42] border-aqi-sensitive/45',
        'text-[#c2410c] dark:text-[#ff9a42]',
        'bg-aqi-sensitive',
        '#FF6B00'
      ),
      formatIndexCard(
        'so2',
        'SO2',
        'Нүүрсний хий',
        iaqi?.so2,
        'border-glowing-amber/45 neon-glow-amber',
        'bg-glowing-amber/15 text-glowing-amber-text border-glowing-amber/40',
        'text-glowing-amber-text',
        'bg-glowing-amber',
        '#FFB800'
      ),
      formatIndexCard(
        'co',
        'CO',
        'Угаарын хий',
        iaqi?.co,
        'border-neon-magenta/45 neon-glow-magenta',
        'bg-neon-magenta/15 text-neon-magenta-text border-neon-magenta/40',
        'text-neon-magenta-text',
        'bg-neon-magenta',
        '#FF007F'
      ),
      formatIndexCard(
        'o3',
        'O3',
        'Озон',
        iaqi?.o3,
        'border-deep-violet/50 neon-glow-violet',
        'bg-deep-violet/15 text-deep-violet-text border-deep-violet/45',
        'text-deep-violet-text',
        'bg-deep-violet',
        '#9D00FF'
      ),
    ];
  }

  const pm25 = station.pollutants?.pm25 ?? station.pm25;
  const pm10 = station.pollutants?.pm10 ?? Math.round(pm25 * 1.55);
  const no2 = station.pollutants?.no2 ?? Math.max(12, Math.round(station.aqi * 0.36));
  const so2 = station.pollutants?.so2 ?? Math.max(8, Math.round(station.aqi * 0.27));
  const co = station.pollutants?.co ?? Number(Math.max(0.4, station.aqi / 70).toFixed(1));
  const o3 = station.pollutants?.o3 ?? Math.max(18, Math.round(36 - station.aqi * 0.04));

  return [
    {
      id: 'pm25',
      code: 'PM2.5',
      plainName: 'Нарийн тоос',
      value: String(pm25),
      unit: 'мкг/м³',
      unitHint: '1 куб метр агаар дахь нарийн тоосонцрын жин (микрограмм)',
      safeLimitNote:
        pm25 > 15 ? `Хэвийнээс ${(pm25 / 15).toFixed(1)}× их` : 'Аюулгүй (≤ 15)',
      statusLabel: pm25 > 75 ? 'Маш өндөр' : pm25 > 35 ? 'Өндөр' : pm25 > 15 ? 'Дунд' : 'Хэвийн',
      pct: Math.min(96, Math.max(12, Math.round((pm25 / 110) * 100))),
      borderClass: 'border-electric-cyan/45 neon-glow-cyan',
      badgeClass: 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40',
      textClass: 'text-electric-cyan-text',
      barClass: 'bg-electric-cyan',
      dotColor: '#00F0FF',
    },
    {
      id: 'pm10',
      code: 'PM10',
      plainName: 'Том тоос',
      value: String(pm10),
      unit: 'мкг/м³',
      unitHint: '1 куб метр агаар дахь том тоосонцрын жин (микрограмм)',
      safeLimitNote:
        pm10 > 45 ? `Хэвийнээс ${(pm10 / 45).toFixed(1)}× их` : 'Аюулгүй (≤ 45)',
      statusLabel: pm10 > 130 ? 'Өндөр' : pm10 > 60 ? 'Дунд' : 'Сайн',
      pct: Math.min(95, Math.max(12, Math.round((pm10 / 200) * 100))),
      borderClass: 'border-vivid-lime/45 neon-glow-lime',
      badgeClass: 'bg-vivid-lime/15 text-vivid-lime-text border-vivid-lime/40',
      textClass: 'text-vivid-lime-text',
      barClass: 'bg-vivid-lime',
      dotColor: '#A6FF00',
    },
    {
      id: 'no2',
      code: 'NO2',
      plainName: 'Авто утааны хий',
      value: String(no2),
      unit: 'тэрбумд',
      unitHint: '1 тэрбум агаарын хэсэгт ногдох хийн хэмжээ (ppb)',
      safeLimitNote: no2 > 53 ? `Хэвийнээс ${(no2 / 53).toFixed(1)}× их` : 'Хэвийн (≤ 53)',
      statusLabel: no2 > 75 ? 'Өндөр' : no2 > 45 ? 'Дунд зэрэг' : 'Хэвийн',
      pct: Math.min(92, Math.max(14, Math.round((no2 / 110) * 100))),
      borderClass: 'border-aqi-sensitive/45 neon-glow-amber',
      badgeClass: 'bg-aqi-sensitive/15 text-[#c2410c] dark:text-[#ff9a42] border-aqi-sensitive/45',
      textClass: 'text-[#c2410c] dark:text-[#ff9a42]',
      barClass: 'bg-aqi-sensitive',
      dotColor: '#FF6B00',
    },
    {
      id: 'so2',
      code: 'SO2',
      plainName: 'Нүүрсний хий',
      value: String(so2),
      unit: 'тэрбумд',
      unitHint: '1 тэрбум агаарын хэсэгт ногдох хүхрийн хий (ppb)',
      safeLimitNote: so2 > 35 ? `Хэвийнээс ${(so2 / 35).toFixed(1)}× их` : 'Хэвийн (≤ 35)',
      statusLabel: so2 > 55 ? 'Өндөр' : so2 > 30 ? 'Анхаарах' : 'Хэвийн',
      pct: Math.min(92, Math.max(12, Math.round((so2 / 90) * 100))),
      borderClass: 'border-glowing-amber/45 neon-glow-amber',
      badgeClass: 'bg-glowing-amber/15 text-glowing-amber-text border-glowing-amber/40',
      textClass: 'text-glowing-amber-text',
      barClass: 'bg-glowing-amber',
      dotColor: '#FFB800',
    },
    {
      id: 'co',
      code: 'CO',
      plainName: 'Угаарын хий',
      value: String(co),
      unit: 'саяд',
      unitHint: '1 сая агаарын хэсэгт ногдох угаарын хий (ppm)',
      safeLimitNote: co > 4 ? `Хэвийнээс ${(co / 4).toFixed(1)}× их` : 'Хэвийн (≤ 4)',
      statusLabel: co > 3.5 ? 'Сөрөг' : co > 1.8 ? 'Анхаарах' : 'Хэвийн',
      pct: Math.min(94, Math.max(12, Math.round((co / 4.5) * 100))),
      borderClass: 'border-neon-magenta/45 neon-glow-magenta',
      badgeClass: 'bg-neon-magenta/15 text-neon-magenta-text border-neon-magenta/40',
      textClass: 'text-neon-magenta-text',
      barClass: 'bg-neon-magenta',
      dotColor: '#FF007F',
    },
    {
      id: 'o3',
      code: 'O3',
      plainName: 'Озон',
      value: String(o3),
      unit: 'тэрбумд',
      unitHint: '1 тэрбум агаарын хэсэгт ногдох озоны хэмжээ (ppb)',
      safeLimitNote: o3 > 50 ? `Хэвийнээс ${(o3 / 50).toFixed(1)}× их` : 'Хэвийн (≤ 50)',
      statusLabel: o3 > 65 ? 'Өндөр' : 'Хэвийн',
      pct: Math.min(90, Math.max(15, Math.round((o3 / 90) * 100))),
      borderClass: 'border-deep-violet/50 neon-glow-violet',
      badgeClass: 'bg-deep-violet/15 text-deep-violet-text border-deep-violet/45',
      textClass: 'text-deep-violet-text',
      barClass: 'bg-deep-violet',
      dotColor: '#9D00FF',
    },
  ];
}

export type StatsRange = '7d' | '1m' | '1y';

export interface HistoryStatsBundle {
  subtitle: string;
  avgAqi: number;
  avgPm25: number;
  cleanHoursPct: number;
  cleanestLabel: string;
  dirtiestLabel: string;
  points: Array<{ label: string; aqi: number; highlight?: 'min' | 'max' }>;
}

function buildHistoryStatsBundle(
  subtitle: string,
  raw: Array<{ label: string; aqi: number; highlight?: 'min' | 'max' }>,
  cleanScale: number,
  cleanBaseFloor: number
): HistoryStatsBundle {
  const fallbackPt = raw[0] ?? { label: 'Одоо', aqi: 50 };
  const avg = Math.round(raw.reduce((s, p) => s + p.aqi, 0) / Math.max(1, raw.length));
  const maxPt = [...raw].sort((a, b) => b.aqi - a.aqi)[0] ?? fallbackPt;
  const minPt = [...raw].sort((a, b) => a.aqi - b.aqi)[0] ?? fallbackPt;
  return {
    subtitle,
    avgAqi: avg,
    avgPm25: aqiToPm25(avg),
    cleanHoursPct: Math.max(cleanBaseFloor, Math.min(94, Math.round(100 - avg * cleanScale))),
    cleanestLabel: `${minPt.label} • AQI ${minPt.aqi}`,
    dirtiestLabel: `${maxPt.label} • AQI ${maxPt.aqi}`,
    points: raw,
  };
}

export function getHistoryStatsSeries(station: Station, range: StatsRange): HistoryStatsBundle {
  const base = station.aqi;
  const scale = Math.max(0.35, base / 145);

  if (range === '1m') {
    const raw = [
      { label: '1-р 7х', aqi: Math.round(132 * scale) },
      { label: '2-р 7х', aqi: Math.round(158 * scale) },
      { label: '3-р 7х', aqi: Math.round(112 * scale) },
      { label: '4-р 7х', aqi: Math.round(168 * scale), highlight: 'max' as const },
      { label: '5-р 7х', aqi: Math.round(88 * scale), highlight: 'min' as const },
      { label: 'Өнгөрсөн', aqi: Math.round(124 * scale) },
      { label: 'Одоо', aqi: base },
    ];
    return buildHistoryStatsBundle('Сүүлийн 30 хоногийн агаарын чанарын дундаж', raw, 0.42, 18);
  }

  if (range === '1y') {
    const raw = [
      { label: 'Хавар', aqi: Math.round(86 * scale) },
      { label: 'Зун', aqi: Math.round(36 * scale), highlight: 'min' as const },
      { label: 'Намар', aqi: Math.round(74 * scale) },
      { label: '11 сар', aqi: Math.round(144 * scale) },
      { label: '12 сар', aqi: Math.round(188 * scale), highlight: 'max' as const },
      { label: '1 сар', aqi: Math.round(176 * scale) },
      { label: 'Одоо', aqi: base },
    ];
    return buildHistoryStatsBundle('Жилийн улирлын агаарын чанарын хэлбэлзэл', raw, 0.38, 28);
  }

  // 7 хоног (7 days)
  const raw = [
    { label: 'Дав', aqi: Math.max(16, Math.round(95 * scale)) },
    { label: 'Мяг', aqi: Math.max(18, Math.round(132 * scale)) },
    { label: 'Лха', aqi: Math.max(18, Math.round(114 * scale)) },
    { label: 'Пүр', aqi: Math.max(22, Math.round(196 * scale)), highlight: 'max' as const },
    { label: 'Баа', aqi: Math.max(20, Math.round(140 * scale)) },
    { label: 'Бям', aqi: Math.max(14, Math.round(42 * scale)), highlight: 'min' as const },
    { label: 'Ням', aqi: base },
  ];
  return buildHistoryStatsBundle('Сүүлийн 7 хоногийн агаарын чанарын индекс', raw, 0.44, 18);
}
