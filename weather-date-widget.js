// Weather and date widget for Scriptable (medium size).
// Weather data by Open-Meteo.com, which needs no API key.

const COLORS = {
  top: new Color("#1f1f1f"),
  bottom: new Color("#0c0c0c"),
  white: new Color("#ffffff"),
  red: new Color("#ff453a"),
  grey: new Color("#98989d"),
};
const SIZES = { label: 20, date: 76, temperature: 40, range: 14, icon: 24 };
const SAVED_WEATHER_OPACITY = 0.55;
const REFRESH_MINUTES = 30;
const LOCATION_TIMEOUT_MS = 8000;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// ---- Saved location and weather (kept only on this phone) ----

const files = FileManager.local();
const savedPath = files.joinPath(
  files.documentsDirectory(),
  "weather-date-widget.json",
);

function readSaved() {
  try {
    if (!files.fileExists(savedPath)) return {};
    const saved = JSON.parse(files.readString(savedPath)) ?? {};
    return {
      location: isLocation(saved.location) ? saved.location : undefined,
      weather: isWeather(saved.weather) ? saved.weather : undefined,
    };
  } catch (error) {
    console.warn(`Ignoring saved data: ${error}`);
    return {};
  }
}

function writeSaved(data) {
  try {
    files.writeString(savedPath, JSON.stringify(data));
  } catch (error) {
    console.warn(`Couldn't save: ${error}`);
  }
}

function isLocation(l) {
  return [l?.latitude, l?.longitude].every(Number.isFinite);
}

function isWeather(w) {
  return [w?.temperature, w?.high, w?.low, w?.code].every(Number.isFinite);
}

// ---- Location and weather ----

async function getLocation() {
  Location.setAccuracyToThreeKilometers();
  const current = Location.current();
  // In the app, leave time to answer the location permission prompt.
  const { latitude, longitude } = config.runsInWidget
    ? await withTimeout(current, LOCATION_TIMEOUT_MS)
    : await current;
  return { latitude: roundTo2(latitude), longitude: roundTo2(longitude) };
}

function roundTo2(number) {
  return Math.round(number * 100) / 100;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = Timer.schedule(ms, false, () => reject(new Error("Timed out")));
  });
  return Promise.race([promise, timeout]).finally(() => timer.invalidate());
}

async function fetchWeather({ latitude, longitude }) {
  const request = new Request(
    "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${latitude}&longitude=${longitude}` +
      "&current=temperature_2m,weather_code,is_day" +
      "&daily=temperature_2m_max,temperature_2m_min" +
      "&temperature_unit=fahrenheit&timezone=auto&forecast_days=1",
  );
  request.timeoutInterval = 10;
  const data = await request.loadJSON();
  const weather = {
    temperature: data.current?.temperature_2m,
    high: data.daily?.temperature_2m_max?.[0],
    low: data.daily?.temperature_2m_min?.[0],
    code: data.current?.weather_code,
    isDay: data.current?.is_day === 1,
  };
  if (!isWeather(weather)) {
    throw new Error(`Unexpected response: ${data.reason ?? "missing values"}`);
  }
  return weather;
}

// Returns the weather to show, and whether it's fresh or a saved copy.
async function getWeather() {
  const saved = readSaved();
  let location = saved.location;
  try {
    location = await getLocation();
  } catch (error) {
    console.warn(`Using the saved location: ${error}`);
  }
  if (location) {
    try {
      const weather = await fetchWeather(location);
      writeSaved({ location, weather });
      return { weather, fresh: true };
    } catch (error) {
      console.warn(`Using the saved weather: ${error}`);
      writeSaved({ location, weather: saved.weather });
    }
  }
  return { weather: saved.weather, fresh: false };
}

// Open-Meteo uses WMO weather codes: https://open-meteo.com/en/docs
function symbolName(code, isDay) {
  if (code === 0 || code === 1) return isDay ? "sun.max.fill" : "moon.stars.fill";
  if (code === 2) return isDay ? "cloud.sun.fill" : "cloud.moon.fill";
  if ([45, 48].includes(code)) return "cloud.fog.fill";
  if ([51, 53, 55].includes(code)) return "cloud.drizzle.fill";
  if ([56, 57, 66, 67].includes(code)) return "cloud.sleet.fill";
  if ([61, 63, 80, 81].includes(code)) return "cloud.rain.fill";
  if ([65, 82].includes(code)) return "cloud.heavyrain.fill";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "cloud.snow.fill";
  if ([95, 96, 99].includes(code)) return "cloud.bolt.rain.fill";
  return "cloud.fill";
}

// ---- Drawing ----

function addText(stack, text, font, color, opacity = 1) {
  const element = stack.addText(text);
  element.font = font;
  element.textColor = color;
  element.textOpacity = opacity;
  element.lineLimit = 1;
  element.minimumScaleFactor = 0.6;
}

function drawDate(parent, now) {
  const column = parent.addStack();
  column.layoutVertically();

  const label = column.addStack();
  const labelFont = Font.mediumRoundedSystemFont(SIZES.label);
  addText(label, DAYS[now.getDay()], labelFont, COLORS.red);
  label.addSpacer(5);
  addText(label, MONTHS[now.getMonth()], labelFont, COLORS.grey);

  addText(
    column,
    String(now.getDate()),
    Font.mediumRoundedSystemFont(SIZES.date),
    COLORS.white,
  );
}

function drawWeather(parent, weather, fresh) {
  const opacity = fresh ? 1 : SAVED_WEATHER_OPACITY;
  const column = parent.addStack();
  column.layoutVertically();

  // A flexible spacer at the start of each row aligns it to the right.
  const addRow = () => {
    const row = column.addStack();
    row.addSpacer();
    return row;
  };
  const degrees = (value) => `${Math.round(value)}°`;
  const temperatureFont = Font.regularRoundedSystemFont(SIZES.temperature);

  if (!weather) {
    addText(addRow(), "--°", temperatureFont, COLORS.white, opacity);
    return;
  }

  const symbol = SFSymbol.named(symbolName(weather.code, weather.isDay));
  symbol.applyFont(Font.regularRoundedSystemFont(SIZES.icon));
  const icon = addRow().addImage(symbol.image);
  icon.imageSize = new Size(SIZES.icon + 4, SIZES.icon);
  icon.tintColor = COLORS.grey;
  icon.imageOpacity = opacity;

  addText(
    addRow(),
    degrees(weather.temperature),
    temperatureFont,
    COLORS.white,
    opacity,
  );

  const range = addRow();
  const rangeFont = Font.mediumRoundedSystemFont(SIZES.range);
  addText(range, `↑${degrees(weather.high)}`, rangeFont, COLORS.white, opacity);
  range.addSpacer(6);
  addText(range, `↓${degrees(weather.low)}`, rangeFont, COLORS.grey, opacity);
}

function nextRefresh(now) {
  const soon = new Date(now.getTime() + REFRESH_MINUTES * 60 * 1000);
  const midnight = new Date(
    now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1,
  );
  return soon < midnight ? soon : midnight;
}

function createWidget({ weather, fresh }) {
  const now = new Date();
  const widget = new ListWidget();
  const gradient = new LinearGradient();
  gradient.colors = [COLORS.top, COLORS.bottom];
  gradient.locations = [0, 1];
  widget.backgroundGradient = gradient;
  widget.setPadding(16, 24, 16, 24);
  widget.url = "weather://";
  widget.refreshAfterDate = nextRefresh(now);

  const row = widget.addStack();
  row.centerAlignContent();
  drawDate(row, now);
  row.addSpacer();
  drawWeather(row, weather, fresh);
  return widget;
}

const widget = createWidget(await getWeather());
Script.setWidget(widget);
if (!config.runsInWidget) await widget.presentMedium();
Script.complete();
