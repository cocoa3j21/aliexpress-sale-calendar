/* アリエク セールカレンダー - メインスクリプト */
// 設定
const SALES_JSON_URL = "./sales.json";
let salesData = [];
let currentViewDate = new Date();

// DOM要素
const els = {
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

// 初期化
async function init() {
  initTheme();
  try {
    const res = await fetch(SALES_JSON_URL);
    if (!res.ok) throw new Error("sales.json の読み込みに失敗しました");
    const data = await res.json();
    salesData = data.sales || [];

    salesData.forEach((sale) => {
      sale.startDate = new Date(sale.start);
      sale.endDate = new Date(sale.end);
    });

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
    if (els.nextSaleName) els.nextSaleName.textContent = "エラー: セールデータを読み込めませんでした。";
  }
}

function formatDateJP(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}/${m}/${d}`;
}

function formatMonthJP(date) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  return `${y}年${m}月`;
}

/* ---------- カウントダウン ---------- */

function renderCountdown() {
  const now = new Date();
  const upcoming = salesData
    .filter((s) => s.endDate > now)
    .sort((a, b) => a.startDate - b.startDate);

  if (upcoming.length === 0) {
    if (els.days) els.days.textContent = "00";
    if (els.hours) els.hours.textContent = "00";
    if (els.minutes) els.minutes.textContent = "00";
    if (els.seconds) els.seconds.textContent = "00";
    if (els.nextSaleName) els.nextSaleName.textContent = "現在、予定されているセールはありません。";
    return;
  }

  const next = upcoming[0];
  const diffMs = next.startDate - now;

  if (diffMs <= 0) {
    const diffEnd = next.endDate - now;
    if (diffEnd <= 0) {
      renderCountdown();
      return;
    }
    showDiff(diffEnd, next.name + "（開催中）");
  } else {
    showDiff(diffMs, next.name);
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
  if (els.nextSaleName) els.nextSaleName.textContent = "次: " + label;
}
/* ---------- カレンダー ---------- */

function renderCalendar() {
  if (!els.calendarGrid || !els.currentMonth) return;

  els.currentMonth.textContent = formatMonthJP(currentViewDate);

  const year = currentViewDate.getFullYear();
  const month = currentViewDate.getMonth();

  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  els.calendarGrid.innerHTML = "";
  weekdays.forEach((w) => {
    const div = document.createElement("div");
    div.className = "calendar-weekday";
    div.textContent = w;
    els.calendarGrid.appendChild(div);
  });

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = firstDay.getDay();
  const totalDays = lastDay.getDate();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < startOffset; i++) {
    const div = document.createElement("div");
    div.className = "calendar-day empty";
    els.calendarGrid.appendChild(div);
  }

  for (let d = 1; d <= totalDays; d++) {
    const cellDate = new Date(year, month, d);
    cellDate.setHours(0, 0, 0, 0);

    const div = document.createElement("div");
    div.className = "calendar-day";
    div.textContent = d;

    if (cellDate.getTime() === today.getTime()) div.classList.add("today");
    if (cellDate < today) div.classList.add("past");

    const salesOnDay = salesData.filter((s) => {
      const sStart = new Date(s.startDate);
      sStart.setHours(0, 0, 0, 0);
      const sEnd = new Date(s.endDate);
      sEnd.setHours(0, 0, 0, 0);
      return cellDate >= sStart && cellDate <= sEnd;
    });

    if (salesOnDay.length > 0) {
      const scaleOrder = { 大型: 3, 中規模: 2, 小型: 1 };
      salesOnDay.sort((a, b) => (scaleOrder[b.scale] || 0) - (scaleOrder[a.scale] || 0));
      const top = salesOnDay[0];

      const dot = document.createElement("span");
      const scaleClassMap = { 大型: "large", 中規模: "medium", 小型: "small" };
      dot.className = "sale-dot " + (scaleClassMap[top.scale] || "") + " predicted";
      div.appendChild(dot);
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
  const sorted = [...salesData].sort((a, b) => a.startDate - b.startDate);

  els.salesList.innerHTML = "";

  sorted.forEach((sale) => {
    const item = document.createElement("div");
    item.className = "sale-item " + (sale.endDate <= now ? "past" : "");

    const scaleClass = "scale-" + sale.scale;
    const startStr = formatDateJP(sale.startDate);
    const endStr = formatDateJP(sale.endDate);

    item.innerHTML =
      '<div class="sale-header">' +
      '<span class="sale-name">' + escapeHtml(sale.name) + "</span>" +
      '<span class="scale-badge ' + scaleClass + '">' + escapeHtml(sale.scale) + "</span>" +
      '<span class="status-badge status-predicted">予想</span>' +
      "</div>" +
      '<div class="sale-date">' + startStr + " 〜 " + endStr + "（日本時間）</div>" +
      '<div class="sale-note">' + escapeHtml(sale.note) + "</div>" +
      '<button class="ics-button" data-id="' + sale.id + '">Googleカレンダーに追加（ICSダウンロード）</button>';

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
  const desc = escapeHtml(sale.name) + "\\n" + escapeHtml(sale.scale) + "セール\\n" + escapeHtml(sale.note);

  const icsContent =
    "BEGIN:VCALENDAR\r\n" +
    "VERSION:2.0\r\n" +
    "PRODID:-//AliExpress Sale Calendar//JP\r\n" +
    "CALSCALE:GREGORIAN\r\n" +
    "METHOD:PUBLISH\r\n" +
    "BEGIN:VEVENT\r\n" +
    "UID:" + uid + "\r\n" +
    "DTSTAMP:" + now + "\r\n" +
    "DTSTART;TZID=Asia/Tokyo:" + start + "\r\n" +
    "DTEND;TZID=Asia/Tokyo:" + end + "\r\n" +
    "SUMMARY:" + escapeHtml(sale.name) + "（AliExpress）\r\n" +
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
  const d = new Date(date);
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const h = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  const s = pad2(d.getSeconds());
  return y + m + day + "T" + h + min + s;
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

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.textContent = theme === "dark" ? "☀️" : "🌙";
    btn.setAttribute("aria-label", theme === "dark" ? "ライトモードに切り替え" : "ダークモードに切り替え");
    btn.setAttribute("title", theme === "dark" ? "ライトモードに切り替え" : "ダークモードに切り替え");
  }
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