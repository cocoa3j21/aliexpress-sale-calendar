/* アリエク セールカレンダー - メインスクリプト */
// 設定
const SALES_JSON_URL = "./sales.json";
let salesData = [];
let currentViewDate = new Date();
let listFilter = "all";

// DOM要素
const els = {
  countdownWrap: document.getElementById("countdown"),
  countdownHeading: document.getElementById("countdown-heading"),
  days: document.getElementById("days"),
  hours: document.getElementById("hours"),
  minutes: document.getElementById("minutes"),
  seconds: document.getElementById("seconds"),
  nextSaleName: document.getElementById("next-sale-name"),
  calendarGrid: document.getElementById("calendar-grid"),
  currentMonth: document.getElementById("current-month"),
  prevMonth: document.getElementById("prev-month"),
  nextMonth: document.getElementById("next-month"),
  salesList: document.getElementById("sales-list"),
};

/* ---------- 多言語（i18n） ---------- */
const LANG_KEY = "aliexpress-sale-lang";
const SUPPORTED_LANGS = ["ja", "en", "pt", "ko", "es", "fr"];
let currentLang = "ja";

const I18N = {
  ja: {
    title: "アリエク セールカレンダー",
    subtitle: "AliExpress（アリエク）のセール日程を{tz}で表示します",
    countdownHeading: "次のセールまでのカウントダウン",
    days: "日",
    hours: "時",
    minutes: "分",
    seconds: "秒",
    loading: "セールを読み込んでいます...",
    noUpcoming: "現在、予定されているセールはありません。",
    nextSalePrefix: "次: ",
    countdownHeadingOngoing: "開催中セールの終了までのカウントダウン",
    endsInPrefix: "終了まで: ",
    endsToday: "本日終了",
    lastDay: "最終日",
    startDay: "開始日",
    startEndDay: "開始・終了",
    languageLabel: "表示言語",
    timezoneLabel: "タイムゾーン",
    calendarHeading: "月別カレンダー",
    prevMonth: "< 前月",
    nextMonth: "次月 >",
    legendLarge: "大型セール（予想）",
    legendMedium: "中規模セール",
    legendSmall: "小型セール",
    legendPast: "過去のセール",
    salesListHeading: "セール一覧",
    filterAll: "すべて",
    filterPast: "過去",
    supportHeading: "投げ銭",
    supportText: "このツールが役に立った、あるいは記事が面白かったという方がいれば、投げ銭で応援していただけるとうれしいです。",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 アリエク セールカレンダー | 日程・割引・対象商品は変動する可能性があります。購入前にAliExpress公式サイトでご確認ください。",
    footerDisclaimer: "本サイトは非公式のファン作成ツールであり、AliExpressおよびAliExpress関連会社とは関係ありません。",
    statusPredicted: "予想",
    dateRangeSeparator: " 〜 ",
    icsButton: "Googleカレンダーに追加（ICSダウンロード）",
    venueLink: "セール会場を見る",
    searchLink: "AliExpressで探す",
    scaleLarge: "大型",
    scaleMedium: "中規模",
    scaleSmall: "小型",
    saleSuffix: "セール",
    error: "エラー: セールデータを読み込めませんでした。",
    saleNote: "日程・割引率・対象商品は変動する可能性があります。購入前にAliExpress公式サイトでご確認ください。",
    themeLight: "ライトモードに切り替え",
    themeDark: "ダークモードに切り替え",
    icsSummarySuffix: "（AliExpress）",
  },
  en: {
    title: "AliExpress Sale Calendar",
    subtitle: "AliExpress sale schedule displayed in {tz}",
    countdownHeading: "Countdown to the Next Sale",
    days: "Days",
    hours: "Hours",
    minutes: "Min",
    seconds: "Sec",
    loading: "Loading sales...",
    noUpcoming: "There are currently no upcoming sales.",
    nextSalePrefix: "Next: ",
    countdownHeadingOngoing: "Countdown to the End of the Ongoing Sale",
    endsInPrefix: "Ends in: ",
    endsToday: "ends today",
    lastDay: "Last day",
    startDay: "First day",
    startEndDay: "First / last day",
    languageLabel: "Language",
    timezoneLabel: "Time zone",
    calendarHeading: "Monthly Calendar",
    prevMonth: "< Prev",
    nextMonth: "Next >",
    legendLarge: "Large Sale (Predicted)",
    legendMedium: "Medium Sale",
    legendSmall: "Small Sale",
    legendPast: "Past Sale",
    salesListHeading: "Sale List",
    filterAll: "All",
    filterPast: "Past",
    supportHeading: "Support",
    supportText: "If this tool was helpful or the article was interesting, please consider supporting me with a coffee.",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 AliExpress Sale Calendar | Dates, discounts, and eligible products are subject to change. Please check the official AliExpress site before purchasing.",
    footerDisclaimer: "This site is an unofficial fan-made tool and is not affiliated with AliExpress or its related companies.",
    statusPredicted: "Predicted",
    dateRangeSeparator: " - ",
    icsButton: "Add to Google Calendar (Download ICS)",
    venueLink: "View sale venue",
    searchLink: "Search on AliExpress",
    scaleLarge: "Large",
    scaleMedium: "Medium",
    scaleSmall: "Small",
    saleSuffix: " Sale",
    error: "Error: Could not load sale data.",
    saleNote: "Dates, discounts, and eligible products are subject to change. Please check the official AliExpress site before purchasing.",
    themeLight: "Switch to light mode",
    themeDark: "Switch to dark mode",
    icsSummarySuffix: " (AliExpress)",
  },
  pt: {
    title: "Calendário de Promoções AliExpress",
    subtitle: "Cronograma de promoções da AliExpress exibido no fuso {tz}",
    countdownHeading: "Contagem regressiva para a próxima promoção",
    days: "Dias",
    hours: "Horas",
    minutes: "Min",
    seconds: "Seg",
    loading: "Carregando promoções...",
    noUpcoming: "No momento, não há promoções programadas.",
    nextSalePrefix: "Próxima: ",
    countdownHeadingOngoing: "Contagem regressiva até o fim da promoção em andamento",
    endsInPrefix: "Termina em: ",
    endsToday: "termina hoje",
    lastDay: "Último dia",
    startDay: "Primeiro dia",
    startEndDay: "Primeiro / último dia",
    languageLabel: "Idioma",
    timezoneLabel: "Fuso horário",
    calendarHeading: "Calendário mensal",
    prevMonth: "< Anterior",
    nextMonth: "Próximo >",
    legendLarge: "Promoção grande (prevista)",
    legendMedium: "Promoção média",
    legendSmall: "Promoção pequena",
    legendPast: "Promoção passada",
    salesListHeading: "Lista de promoções",
    filterAll: "Todas",
    filterPast: "Passadas",
    supportHeading: "Apoie o projeto",
    supportText: "Se esta ferramenta foi útil ou o artigo foi interessante, considere me apoiar com um café.",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 Calendário de Promoções AliExpress | Datas, descontos e produtos podem mudar. Verifique o site oficial da AliExpress antes de comprar.",
    footerDisclaimer: "Este site é uma ferramenta não oficial feita por fãs e não tem afiliação com a AliExpress ou suas empresas relacionadas.",
    statusPredicted: "Prevista",
    dateRangeSeparator: " - ",
    icsButton: "Adicionar ao Google Agenda (baixar ICS)",
    venueLink: "Ver a promoção",
    searchLink: "Buscar na AliExpress",
    scaleLarge: "Grande",
    scaleMedium: "Média",
    scaleSmall: "Pequena",
    saleSuffix: " Promoção",
    error: "Erro: não foi possível carregar os dados das promoções.",
    saleNote: "Datas, descontos e produtos podem mudar. Verifique o site oficial da AliExpress antes de comprar.",
    themeLight: "Mudar para modo claro",
    themeDark: "Mudar para modo escuro",
    icsSummarySuffix: " (AliExpress)",
  },
  ko: {
    title: "알리익스프레스 세일 캘린더",
    subtitle: "알리익스프레스 세일 일정을 {tz}(으)로 표시합니다",
    countdownHeading: "다음 세일까지의 카운트다운",
    days: "일",
    hours: "시간",
    minutes: "분",
    seconds: "초",
    loading: "세일을 불러오는 중...",
    noUpcoming: "현재 예정된 세일이 없습니다.",
    nextSalePrefix: "다음: ",
    countdownHeadingOngoing: "진행 중인 세일 종료까지의 카운트다운",
    endsInPrefix: "종료까지: ",
    endsToday: "오늘 종료",
    lastDay: "마지막 날",
    startDay: "시작일",
    startEndDay: "시작·종료",
    languageLabel: "표기 언어",
    timezoneLabel: "시간대",
    calendarHeading: "월별 캘린더",
    prevMonth: "< 이전",
    nextMonth: "다음 >",
    legendLarge: "대형 세일 (예상)",
    legendMedium: "중형 세일",
    legendSmall: "소형 세일",
    legendPast: "지난 세일",
    salesListHeading: "세일 목록",
    filterAll: "전체",
    filterPast: "지난",
    supportHeading: "후원",
    supportText: "이 도구가 도움이 되었거나 글이 흥미로웠다면 커피 한 잔으로 응원해 주시면 감사하겠습니다.",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 알리익스프레스 세일 캘린더 | 일정, 할인율, 대상 상품은 변경될 수 있습니다. 구매 전 알리익스프레스 공식 사이트에서 확인하세요.",
    footerDisclaimer: "본 사이트는 비공식 팬 제작 도구이며 알리익스프레스 및 관련 회사와 관계가 없습니다.",
    statusPredicted: "예상",
    dateRangeSeparator: " - ",
    icsButton: "Google 캘린더에 추가 (ICS 다운로드)",
    venueLink: "세일 페이지 보기",
    searchLink: "알리에서 검색",
    scaleLarge: "대형",
    scaleMedium: "중형",
    scaleSmall: "소형",
    saleSuffix: " 세일",
    error: "오류: 세일 데이터를 불러올 수 없습니다.",
    saleNote: "일정, 할인율, 대상 상품은 변경될 수 있습니다. 구매 전 알리익스프레스 공식 사이트에서 확인하세요.",
    themeLight: "라이트 모드로 전환",
    themeDark: "다크 모드로 전환",
    icsSummarySuffix: " (AliExpress)",
  },
  es: {
    title: "Calendario de Ofertas de AliExpress",
    subtitle: "Calendario de ofertas de AliExpress mostrado en {tz}",
    countdownHeading: "Cuenta regresiva para la próxima oferta",
    days: "Días",
    hours: "Horas",
    minutes: "Min",
    seconds: "Seg",
    loading: "Cargando ofertas...",
    noUpcoming: "Actualmente no hay ofertas programadas.",
    nextSalePrefix: "Próxima: ",
    countdownHeadingOngoing: "Cuenta regresiva hasta el fin de la oferta en curso",
    endsInPrefix: "Termina en: ",
    endsToday: "termina hoy",
    lastDay: "Último día",
    startDay: "Primer día",
    startEndDay: "Primero / último día",
    languageLabel: "Idioma",
    timezoneLabel: "Zona horaria",
    calendarHeading: "Calendario mensual",
    prevMonth: "< Anterior",
    nextMonth: "Siguiente >",
    legendLarge: "Oferta grande (prevista)",
    legendMedium: "Oferta mediana",
    legendSmall: "Oferta pequeña",
    legendPast: "Oferta pasada",
    salesListHeading: "Lista de ofertas",
    filterAll: "Todas",
    filterPast: "Pasadas",
    supportHeading: "Apoyo",
    supportText: "Si esta herramienta te resultó útil o el artículo te pareció interesante, considera apoyarme con un café.",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 Calendario de Ofertas de AliExpress | Las fechas, descuentos y productos pueden cambiar. Verifica el sitio oficial de AliExpress antes de comprar.",
    footerDisclaimer: "Este sitio es una herramienta no oficial creada por fans y no está afiliado a AliExpress ni a sus empresas relacionadas.",
    statusPredicted: "Prevista",
    dateRangeSeparator: " - ",
    icsButton: "Añadir a Google Calendar (descargar ICS)",
    venueLink: "Ver la oferta",
    searchLink: "Buscar en AliExpress",
    scaleLarge: "Grande",
    scaleMedium: "Mediana",
    scaleSmall: "Pequeña",
    saleSuffix: " Oferta",
    error: "Error: no se pudieron cargar los datos de las ofertas.",
    saleNote: "Las fechas, descuentos y productos pueden cambiar. Verifica el sitio oficial de AliExpress antes de comprar.",
    themeLight: "Cambiar a modo claro",
    themeDark: "Cambiar a modo oscuro",
    icsSummarySuffix: " (AliExpress)",
  },
  fr: {
    title: "Calendrier des Soldes AliExpress",
    subtitle: "Le calendrier des soldes AliExpress est affiché en {tz}",
    countdownHeading: "Compte à rebours avant la prochaine vente",
    days: "Jours",
    hours: "Heures",
    minutes: "Min",
    seconds: "Sec",
    loading: "Chargement des soldes...",
    noUpcoming: "Aucune vente n'est actuellement prévue.",
    nextSalePrefix: "Prochaine : ",
    countdownHeadingOngoing: "Compte à rebours jusqu'à la fin de la vente en cours",
    endsInPrefix: "Se termine dans : ",
    endsToday: "se termine aujourd'hui",
    lastDay: "Dernier jour",
    startDay: "Premier jour",
    startEndDay: "Premier / dernier jour",
    languageLabel: "Langue affichée",
    timezoneLabel: "Fuseau horaire",
    calendarHeading: "Calendrier mensuel",
    prevMonth: "< Préc.",
    nextMonth: "Suivant >",
    legendLarge: "Grande vente (prévue)",
    legendMedium: "Vente moyenne",
    legendSmall: "Petite vente",
    legendPast: "Vente passée",
    salesListHeading: "Liste des ventes",
    filterAll: "Toutes",
    filterPast: "Passées",
    supportHeading: "Soutien",
    supportText: "Si cet outil vous a été utile ou si l'article vous a intéressé, vous pouvez me soutenir avec un café.",
    coffeeButton: "☕ Buy Me a Coffee",
    footerCopy: "© 2026 Calendrier des Soldes AliExpress | Les dates, réductions et produits peuvent changer. Veuillez vérifier le site officiel d'AliExpress avant d'acheter.",
    footerDisclaimer: "Ce site est un outil non officiel créé par des fans et n'est pas affilié à AliExpress ni à ses sociétés liées.",
    statusPredicted: "Prévue",
    dateRangeSeparator: " - ",
    icsButton: "Ajouter à Google Agenda (télécharger ICS)",
    venueLink: "Voir la vente",
    searchLink: "Rechercher sur AliExpress",
    scaleLarge: "Grande",
    scaleMedium: "Moyenne",
    scaleSmall: "Petite",
    saleSuffix: " Vente",
    error: "Erreur : impossible de charger les données des ventes.",
    saleNote: "Les dates, réductions et produits peuvent changer. Veuillez vérifier le site officiel d'AliExpress avant d'acheter.",
    themeLight: "Passer en mode clair",
    themeDark: "Passer en mode sombre",
    icsSummarySuffix: " (AliExpress)",
  },
};

function t(key) {
  const dict = I18N[currentLang] || I18N.ja;
  return dict[key] !== undefined ? dict[key] : I18N.ja[key] || key;
}

function detectLang() {
  const params = new URLSearchParams(location.search);
  const urlLang = params.get("lang");
  if (SUPPORTED_LANGS.includes(urlLang)) return urlLang;
  const saved = localStorage.getItem(LANG_KEY);
  if (SUPPORTED_LANGS.includes(saved)) return saved;
  return mapNavigatorLang(navigator.language);
}

function mapNavigatorLang(lang) {
  const l = (lang || "").toLowerCase();
  if (l.startsWith("ja")) return "ja";
  if (l.startsWith("pt")) return "pt";
  if (l.startsWith("ko")) return "ko";
  if (l.startsWith("es")) return "es";
  if (l.startsWith("fr")) return "fr";
  return "en";
}

function applyI18n() {
  document.documentElement.lang = currentLang;
  document.title = t("title");
  const zone = zoneLongLabel(currentTimeZone);
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    el.textContent = t(key).replace(/\{tz\}/g, zone);
  });
}

const LANG_NAMES = {
  ja: "日本語",
  en: "English",
  pt: "Português",
  ko: "한국어",
  es: "Español",
  fr: "Français",
};

function initLang() {
  currentLang = detectLang();
  applyI18n();
  buildLangPicker();
}

// 言語ピッカー（現在選択中を目で分かるよう pill で並べる）
function buildLangPicker() {
  const box = document.getElementById("lang-options");
  if (!box) return;
  box.innerHTML = "";
  SUPPORTED_LANGS.forEach((code) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-option";
    btn.dataset.lang = code;
    const mark = document.createElement("span");
    mark.className = "lang-check";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "✓";
    const label = document.createElement("span");
    label.className = "lang-name";
    label.textContent = LANG_NAMES[code] || code;
    btn.appendChild(mark);
    btn.appendChild(label);
    btn.addEventListener("click", () => setLang(code));
    box.appendChild(btn);
  });
  updateLangPicker();
}

function updateLangPicker() {
  const box = document.getElementById("lang-options");
  if (box) box.setAttribute("aria-label", t("languageLabel"));
  document.querySelectorAll(".lang-option").forEach((btn) => {
    const active = btn.dataset.lang === currentLang;
    btn.setAttribute("aria-pressed", String(active));
    if (active) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  });
}

function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) lang = "ja";
  currentLang = lang;
  localStorage.setItem(LANG_KEY, lang);
  try {
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url.toString());
  } catch (err) {
    /* URL 更新に非対応の環境ではスキップ */
  }
  applyI18n();
  updateLangPicker();
  updateTzPicker();
  updateThemeButton();
  renderCountdown();
  renderCalendar();
  renderSalesList();
}

/* ---------- タイムゾーン ---------- */
const TZ_KEY = "aliexpress-sale-tz";
const DEFAULT_TZ = "Asia/Tokyo";
const TZ_PRESETS = [
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Jakarta",
  "Europe/Paris",
  "America/Sao_Paulo",
  "America/Los_Angeles",
  "UTC",
];
let currentTimeZone = DEFAULT_TZ;
let detectedTimeZone = DEFAULT_TZ;
let zoneDayFormatter = null;

function isSupportedTimeZone(tz) {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch (err) {
    return false;
  }
}

function detectTimeZone() {
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isSupportedTimeZone(local)) return local;
  } catch (err) {
    /* resolvedOptions 非対応の環境は JST にフォールバック */
  }
  return DEFAULT_TZ;
}

function initTimeZone() {
  detectedTimeZone = detectTimeZone();
  const urlTz = new URLSearchParams(location.search).get("tz");
  const saved = localStorage.getItem(TZ_KEY);
  if (isSupportedTimeZone(urlTz)) currentTimeZone = urlTz;
  else if (isSupportedTimeZone(saved)) currentTimeZone = saved;
  else currentTimeZone = detectedTimeZone;
  zoneDayFormatter = null;
}

function timeZoneList() {
  const list = TZ_PRESETS.slice();
  [currentTimeZone, detectedTimeZone].forEach((tz) => {
    if (isSupportedTimeZone(tz) && list.indexOf(tz) === -1) list.unshift(tz);
  });
  return list;
}

function zoneNamePart(tz, style) {
  try {
    const parts = new Intl.DateTimeFormat(currentLocale(), { timeZone: tz, timeZoneName: style }).formatToParts(new Date());
    const found = parts.find((p) => p.type === "timeZoneName");
    return found ? found.value : "";
  } catch (err) {
    return "";
  }
}

function zoneCity(tz) {
  if (tz === "UTC" || tz.indexOf("/") === -1) return tz;
  const city = tz.split("/").pop().replace(/_/g, " ");
  try {
    return decodeURIComponent(city);
  } catch (err) {
    return city;
  }
}

// ピッカー用の短いラベル（例: "GMT+9 Tokyo"）
function zonePillLabel(tz) {
  const offset = zoneNamePart(tz, "shortOffset") || tz;
  const city = zoneCity(tz);
  return city === offset ? offset : offset + " " + city;
}

// 見出し・注記用のラベル（例: ja "JST"、en "Japan Time"、fr "UTC+9"）
function zoneShortLabel(tz) {
  const generic = zoneNamePart(tz, "shortGeneric");
  if (generic && generic.length <= 10) return generic;
  return zoneNamePart(tz, "shortOffset") || tz;
}

// 説明文用の正式名称（例: ja "日本標準時"）
function zoneLongLabel(tz) {
  return zoneNamePart(tz, "longGeneric") || zoneShortLabel(tz);
}

// 表示TZ上の年月日を YYYYMMDD の数値キーにする（日境界の比較用）
function dayKey(date) {
  if (!zoneDayFormatter) {
    zoneDayFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: currentTimeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  const parts = zoneDayFormatter.formatToParts(date);
  const value = (type) => {
    const found = parts.find((p) => p.type === type);
    return found ? found.value : "";
  };
  return parseInt(value("year"), 10) * 10000 + parseInt(value("month"), 10) * 100 + parseInt(value("day"), 10);
}

function zoneParts(date) {
  const key = dayKey(date);
  return { y: Math.floor(key / 10000), m: Math.floor(key / 100) % 100, d: key % 100 };
}

function cacheSaleDays() {
  salesData.forEach((sale) => {
    sale.startKey = dayKey(sale.startDate);
    sale.endKey = dayKey(sale.endDate);
  });
}

function buildTzPicker() {
  const box = document.getElementById("tz-options");
  if (!box) return;
  box.innerHTML = "";
  timeZoneList().forEach((tz) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-option tz-option";
    btn.dataset.tz = tz;
    btn.title = tz;
    const mark = document.createElement("span");
    mark.className = "lang-check";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "✓";
    const label = document.createElement("span");
    label.className = "lang-name";
    label.textContent = zonePillLabel(tz);
    btn.appendChild(mark);
    btn.appendChild(label);
    btn.addEventListener("click", () => setTimeZone(tz));
    box.appendChild(btn);
  });
  updateTzPicker();
}

function updateTzPicker() {
  const box = document.getElementById("tz-options");
  if (box) {
    box.setAttribute("aria-label", t("timezoneLabel"));
    const hint = document.getElementById("tz-current");
    if (hint) hint.textContent = wrapParen(zoneLongLabel(currentTimeZone)).trim();
  }
  document.querySelectorAll(".tz-option").forEach((btn) => {
    const active = btn.dataset.tz === currentTimeZone;
    btn.setAttribute("aria-pressed", String(active));
    if (active) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  });
}

function setTimeZone(tz) {
  if (!isSupportedTimeZone(tz)) return;
  currentTimeZone = tz;
  zoneDayFormatter = null;
  localStorage.setItem(TZ_KEY, tz);
  try {
    const url = new URL(location.href);
    url.searchParams.set("tz", tz);
    history.replaceState(null, "", url.toString());
  } catch (err) {
    /* URL 更新に非対応の環境ではスキップ */
  }
  cacheSaleDays();
  applyI18n();
  updateLangPicker();
  updateTzPicker();
  renderCountdown();
  renderCalendar();
  renderSalesList();
}

function saleName(sale) {
  const key = "name_" + currentLang;
  if (currentLang !== "ja" && sale[key]) return sale[key];
  return sale.name;
}

function saleNote(sale) {
  const key = "note_" + currentLang;
  if (currentLang !== "ja" && sale[key]) return sale[key];
  return sale.note || t("saleNote");
}

function scaleLabel(scale) {
  const map = {
    "大型": { ja: "大型", en: "Large", pt: "Grande", ko: "대형", es: "Grande", fr: "Grande" },
    "中規模": { ja: "中規模", en: "Medium", pt: "Média", ko: "중형", es: "Mediana", fr: "Moyenne" },
    "小型": { ja: "小型", en: "Small", pt: "Pequena", ko: "소형", es: "Pequeña", fr: "Petite" },
  };
  const entry = map[scale];
  return entry ? entry[currentLang] || entry.ja : scale;
}

function scaleKey(scale) {
  const map = { "大型": "large", "中規模": "medium", "小型": "small" };
  return map[scale] || "small";
}

/* ---------- AliExpress へのリンク ---------- */
const ALIEXPRESS_SEARCH_URL = "https://www.aliexpress.com/wholesale";

function safeHttpUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

// url が未設定の予測セールは、英語名（無ければ原名）での検索ページにフォールバックする
function saleLink(sale) {
  const venue = safeHttpUrl(sale.url);
  if (venue) return { href: venue, label: t("venueLink") };
  const keyword = (sale.name_en || sale.name || "").trim();
  const href = keyword
    ? ALIEXPRESS_SEARCH_URL + "?SearchText=" + encodeURIComponent(keyword)
    : "https://www.aliexpress.com/";
  return { href, label: t("searchLink") };
}

// 初期化
function syncListTabActive() {
  document.querySelectorAll(".sales-tab").forEach((btn) => {
    const active = btn.getAttribute("data-filter") === listFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
}

function initListTabs() {
  document.querySelectorAll(".sales-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-filter");
      if (!next || next === listFilter) return;
      listFilter = next;
      syncListTabActive();
      renderSalesList();
    });
  });
  syncListTabActive();
}

function matchesListFilter(sale, now) {
  if (listFilter === "all") return true;
  if (listFilter === "past") return sale.endDate <= now;
  return scaleKey(sale.scale) === listFilter;
}

async function init() {
  initTimeZone();
  initLang();
  initTheme();
  initListTabs();
  try {
    const res = await fetch(SALES_JSON_URL);
    if (!res.ok) throw new Error("sales.json の読み込みに失敗しました");
    const data = await res.json();
    salesData = data.sales || [];

    salesData.forEach((sale) => {
      sale.startDate = new Date(sale.start);
      sale.endDate = new Date(sale.end);
    });
    cacheSaleDays();

    const view = zoneParts(new Date());
    currentViewDate = new Date(view.y, view.m - 1, 1);
    buildTzPicker();

    renderCountdown();
    renderCalendar();
    renderSalesList();

    setInterval(renderCountdown, 1000);

    els.prevMonth.addEventListener("click", () => {
      currentViewDate = new Date(currentViewDate.getFullYear(), currentViewDate.getMonth() - 1, 1);
      renderCalendar();
    });
    els.nextMonth.addEventListener("click", () => {
      currentViewDate = new Date(currentViewDate.getFullYear(), currentViewDate.getMonth() + 1, 1);
      renderCalendar();
    });
  } catch (err) {
    console.error(err);
    if (els.nextSaleName) els.nextSaleName.textContent = t("error");
  }
}

const LOCALE_MAP = { ja: "ja-JP", en: "en-US", pt: "pt-BR", ko: "ko-KR", es: "es-ES", fr: "fr-FR" };

function currentLocale() {
  return LOCALE_MAP[currentLang] || "en-US";
}

function formatDate(date) {
  const q = zoneParts(date);
  if (currentLang === "ja") {
    return `${q.y}/${pad2(q.m)}/${pad2(q.d)}`;
  }
  return new Intl.DateTimeFormat(currentLocale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: currentTimeZone,
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat(currentLocale(), {
    timeZone: currentTimeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function formatDateTime(date) {
  return formatDate(date) + " " + formatTime(date);
}

function formatMonthKey(year, month) {
  if (currentLang === "ja") return `${year}年${month + 1}月`;
  // 月名だけを見る。UTC 基準の日付を使って表示TZでのズレを避ける
  const ref = new Date(Date.UTC(year, month, 15, 12, 0, 0));
  return new Intl.DateTimeFormat(currentLocale(), { year: "numeric", month: "long", timeZone: "UTC" }).format(ref);
}

// カレンダーセルの境界日バッジ（kind: "start" = 開始日 / "" = 最終日）
function makeDayTag(text, scaleClass, kind) {
  const tag = document.createElement("span");
  tag.className = "sale-day-tag " + scaleClass + (kind ? " " + kind : "");
  tag.textContent = text;
  return tag;
}

function formatShortDate(date) {
  const q = zoneParts(date);
  if (currentLang === "ja") return `${pad2(q.m)}/${pad2(q.d)}`;
  return new Intl.DateTimeFormat(currentLocale(), {
    month: "short",
    day: "numeric",
    timeZone: currentTimeZone,
  }).format(date);
}

function saleRangeLabel(sale) {
  return formatShortDate(sale.startDate) + t("dateRangeSeparator") + formatShortDate(sale.endDate);
}

function wrapParen(text) {
  return currentLang === "ja" ? "（" + text + "）" : " (" + text + ")";
}

// カウントダウン行では「12.12／」のような日付由来の通し番号を省く（直後の期間と重複するため）
function shortSaleName(sale) {
  const name = saleName(sale);
  const stripped = name
    .replace(/\d{1,2}\.\d{1,2}\s*[／/]\s*/g, "")
    .replace(/^\s*\d{1,2}\.\d{1,2}\s+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return stripped || name;
}

/* ---------- カウントダウン ---------- */

function renderCountdown() {
  const now = new Date();
  const upcoming = salesData
    .filter((s) => s.endDate > now)
    .sort((a, b) => a.startDate - b.startDate);

  if (upcoming.length === 0) {
    if (els.countdownWrap) els.countdownWrap.classList.add("is-hidden");
    if (els.countdownHeading) els.countdownHeading.textContent = t("countdownHeading");
    if (els.nextSaleName) els.nextSaleName.textContent = t("noUpcoming");
    return;
  }

  if (els.countdownWrap) els.countdownWrap.classList.remove("is-hidden");

  const next = upcoming[0];
  const diffMs = next.startDate - now;

  if (diffMs <= 0) {
    const diffEnd = next.endDate - now;
    if (diffEnd <= 0) {
      renderCountdown();
      return;
    }
    if (els.countdownHeading) els.countdownHeading.textContent = t("countdownHeadingOngoing");
    const isLastDay = dayKey(next.endDate) === dayKey(now);
    const endsToday = isLastDay ? wrapParen(t("endsToday")) : "";
    showDiff(diffEnd, t("endsInPrefix") + shortSaleName(next) + " " + saleRangeLabel(next) + endsToday);
  } else {
    if (els.countdownHeading) els.countdownHeading.textContent = t("countdownHeading");
    showDiff(diffMs, t("nextSalePrefix") + shortSaleName(next) + " " + saleRangeLabel(next));
  }
}

function showDiff(diffMs, label) {
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (els.days) els.days.textContent = pad2(days);
  if (els.hours) els.hours.textContent = pad2(hours);
  if (els.minutes) els.minutes.textContent = pad2(minutes);
  if (els.seconds) els.seconds.textContent = pad2(seconds);
  if (els.nextSaleName) els.nextSaleName.textContent = label;
}
/* ---------- カレンダー ---------- */

function renderCalendar() {
  if (!els.calendarGrid || !els.currentMonth) return;

  const year = currentViewDate.getFullYear();
  const month = currentViewDate.getMonth();
  els.currentMonth.textContent = formatMonthKey(year, month);

  const WEEKDAYS = {
    ja: ["日", "月", "火", "水", "木", "金", "土"],
    en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    pt: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"],
    ko: ["일", "월", "화", "수", "목", "금", "토"],
    es: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"],
    fr: ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"],
  };
  const weekdays = WEEKDAYS[currentLang] || WEEKDAYS.en;
  els.calendarGrid.innerHTML = "";
  weekdays.forEach((w) => {
    const div = document.createElement("div");
    div.className = "calendar-weekday";
    div.textContent = w;
    els.calendarGrid.appendChild(div);
  });

  // 表示TZで日付を割り直すため、セルは YYYYMMDD キーで扱う（曜日はTZに依存しないので UTC 基準で算出）
  const startOffset = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const totalDays = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const todayKey = dayKey(new Date());

  for (let i = 0; i < startOffset; i++) {
    const div = document.createElement("div");
    div.className = "calendar-day empty";
    els.calendarGrid.appendChild(div);
  }

  for (let d = 1; d <= totalDays; d++) {
    const cellKey = year * 10000 + (month + 1) * 100 + d;

    const div = document.createElement("div");
    div.className = "calendar-day";

    const num = document.createElement("span");
    num.className = "calendar-day-num";
    num.textContent = d;
    div.appendChild(num);

    if (cellKey === todayKey) div.classList.add("today");
    if (cellKey < todayKey) div.classList.add("past");

    const salesOnDay = salesData.filter((s) => cellKey >= s.startKey && cellKey <= s.endKey);

    if (salesOnDay.length > 0) {
      const scaleOrder = { 大型: 3, 中規模: 2, 小型: 1 };
      salesOnDay.sort((a, b) => (scaleOrder[b.scale] || 0) - (scaleOrder[a.scale] || 0));
      const top = salesOnDay[0];
      const topKey = scaleKey(top.scale);

      div.classList.add("in-sale", topKey);
      if (salesOnDay.every((s) => s.endDate.getTime() < Date.now())) div.classList.add("ended");
      div.title = salesOnDay
        .map((s) => saleName(s) + " " + formatDateTime(s.startDate) + t("dateRangeSeparator").trim() + formatDateTime(s.endDate))
        .join("\n");

      const markers = document.createElement("span");
      markers.className = "day-markers";

      const ending = salesOnDay.find((s) => s.endKey === cellKey);
      const starting = salesOnDay.find((s) => s.startKey === cellKey);
      if (ending || starting) {
        const tags = document.createElement("span");
        tags.className = "day-tags";

        if (starting && starting === ending) {
          tags.appendChild(makeDayTag(t("startEndDay"), scaleKey(starting.scale), "both"));
        } else {
          if (starting) tags.appendChild(makeDayTag(t("startDay"), scaleKey(starting.scale), "start"));
          if (ending) tags.appendChild(makeDayTag(t("lastDay"), scaleKey(ending.scale), ""));
        }

        div.appendChild(tags);
      }

      const dot = document.createElement("span");
      dot.className = "sale-dot " + topKey + " predicted";
      markers.appendChild(dot);

      div.appendChild(markers);
    }

    els.calendarGrid.appendChild(div);
  }

  const totalCells = startOffset + totalDays;
  const remainder = totalCells % 7;
  if (remainder !== 0) {
    for (let i = 0; i < 7 - remainder; i++) {
      const div = document.createElement("div");
      div.className = "calendar-day empty";
      els.calendarGrid.appendChild(div);
    }
  }
}
/* ---------- セール一覧 ---------- */

function renderSalesList() {
  if (!els.salesList) return;

  const now = new Date();
  const sorted = [...salesData].sort((a, b) => {
    const aFuture = a.endDate > now;
    const bFuture = b.endDate > now;
    if (aFuture !== bFuture) return aFuture ? -1 : 1;
    if (aFuture) return a.startDate - b.startDate;
    return b.endDate - a.endDate;
  });

  syncListTabActive();

  const filtered = sorted.filter((sale) => matchesListFilter(sale, now));

  els.salesList.innerHTML = "";

  filtered.forEach((sale) => {
    const item = document.createElement("div");
    item.className = "sale-item " + (sale.endDate <= now ? "past" : "");

    const scaleClass = "scale-" + scaleKey(sale.scale);
    const startStr = formatDateTime(sale.startDate);
    const endStr = formatDateTime(sale.endDate);
    const link = saleLink(sale);

    item.innerHTML =
      '<div class="sale-header">' +
      '<span class="sale-name">' + escapeHtml(saleName(sale)) + "</span>" +
      '<span class="scale-badge ' + scaleClass + '">' + escapeHtml(scaleLabel(sale.scale)) + "</span>" +
      '<span class="status-badge status-predicted">' + escapeHtml(t("statusPredicted")) + "</span>" +
      "</div>" +
      '<div class="sale-date">' + startStr + t("dateRangeSeparator") + endStr + escapeHtml(wrapParen(zoneShortLabel(currentTimeZone))) + "</div>" +
      '<div class="sale-note">' + escapeHtml(saleNote(sale)) + "</div>" +
      '<div class="sale-actions">' +
      '<a class="sale-link" href="' + escapeHtml(link.href) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="sale-link-icon" aria-hidden="true">↗</span>' +
      "<span>" + escapeHtml(link.label) + "</span>" +
      "</a>" +
      '<button class="ics-button" data-id="' + escapeHtml(sale.id) + '">' + escapeHtml(t("icsButton")) + "</button>" +
      "</div>";

    els.salesList.appendChild(item);
  });

  els.salesList.querySelectorAll(".ics-button").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = e.currentTarget.getAttribute("data-id");
      const sale = salesData.find((s) => s.id === id);
      if (sale) downloadICS(sale);
    });
  });
}

/* ---------- ICS生成・ダウンロード ---------- */

function downloadICS(sale) {
  const start = formatICS(sale.startDate);
  const end = formatICS(sale.endDate);
  const now = formatICS(new Date());
  const uid = "aliexpress-sale-" + sale.id + "-" + sale.startDate.getTime() + "@example.com";
  const desc = escapeHtml(saleName(sale)) + "\\n" + escapeHtml(scaleLabel(sale.scale) + t("saleSuffix")) + "\\n" + escapeHtml(saleNote(sale));

  const icsContent =
    "BEGIN:VCALENDAR\r\n" +
    "VERSION:2.0\r\n" +
    "PRODID:-//AliExpress Sale Calendar//JP\r\n" +
    "CALSCALE:GREGORIAN\r\n" +
    "METHOD:PUBLISH\r\n" +
    "BEGIN:VEVENT\r\n" +
    "UID:" + uid + "\r\n" +
    "DTSTAMP:" + now + "\r\n" +
    "DTSTART:" + start + "\r\n" +
    "DTEND:" + end + "\r\n" +
    "SUMMARY:" + escapeHtml(saleName(sale)) + escapeHtml(t("icsSummarySuffix")) + "\r\n" +
    "DESCRIPTION:" + desc + "\r\n" +
    "END:VEVENT\r\n" +
    "END:VCALENDAR\r\n";

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = sale.id + ".ics";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatICS(date) {
  // 絶対時刻（UTC）で書く。ローカル成分 + TZID 固定だと閲覧環境のTZ分ズレる
  return new Date(date).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeHtml(text) {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ---------- テーマ切り替え ---------- */
const THEME_KEY = "aliexpress-sale-theme";

function getPreferredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function updateThemeButton() {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
  const theme = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  btn.textContent = theme === "dark" ? "☀️" : "🌙";
  btn.setAttribute("aria-label", theme === "dark" ? t("themeLight") : t("themeDark"));
  btn.setAttribute("title", theme === "dark" ? t("themeLight") : t("themeDark"));
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  updateThemeButton();
}

function initTheme() {
  applyTheme(getPreferredTheme());
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      const next = current === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });
  }
}

init();
function pad2(n) {
  return String(n).padStart(2, "0");
}