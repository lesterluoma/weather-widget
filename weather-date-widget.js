// Weather and date widget for Scriptable (medium size).
// Weather data by Open-Meteo.com, which needs no API key.

const COLORS = {
  weatherTop: new Color("#7a8490"),
  weatherBottom: new Color("#59626d"),
  calendarTop: new Color("#1f1f1f"),
  calendarBottom: new Color("#0c0c0c"),
  white: new Color("#ffffff"),
  red: new Color("#ff453a"),
  grey: new Color("#98989d"),
};
// Sizes suit a medium widget on an iPhone 15 (338 x 158 points).
// The calendar's proportions are measured from Apple's Calendar widget.
const CALENDAR = {
  inset: 8, width: 142, corner: 18, label: 22.5, date: 90, top: 18, gap: 7,
};
const DIGITS_HEIGHT = 0.76; // as a share of the font size
const WEATHER_MARGIN = 22; // space on both sides of the weather details
const TEXT = { city: 15, temperature: 34, range: 12, detail: 13 };
const SECONDARY_OPACITY = 0.7;
const SAVED_WEATHER_OPACITY = 0.55;

const REFRESH_MINUTES = 30;
const LOCATION_TIMEOUT_MS = 8000;
const CITY_TIMEOUT_MS = 4000;
const LIKELY_PRECIPITATION = 50; // percent
const FORECAST_DAYS = 7;
const HOUR_MS = 60 * 60 * 1000;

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
  return [w?.temperature, w?.feelsLike, w?.high, w?.low, w?.code].every(
    Number.isFinite,
  );
}

// ---- Location and weather ----

async function getLocation() {
  Location.setAccuracyToThreeKilometers();
  const { latitude, longitude } = await withTimeout(
    Location.current(),
    LOCATION_TIMEOUT_MS,
  );
  return { latitude: roundTo2(latitude), longitude: roundTo2(longitude) };
}

// Apple's geocoder turns the rounded location into a city name.
async function getCity({ latitude, longitude }) {
  try {
    const places = await withTimeout(
      Location.reverseGeocode(latitude, longitude),
      CITY_TIMEOUT_MS,
    );
    return places[0]?.locality ?? undefined;
  } catch (error) {
    console.warn(`Couldn't find the city: ${error}`);
    return undefined;
  }
}

function roundTo2(number) {
  return Math.round(number * 100) / 100;
}

function withTimeout(promise, ms) {
  // In the app, leave time to answer the location permission prompt.
  if (!config.runsInWidget) return promise;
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
      "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
      "&hourly=precipitation_probability,weather_code" +
      "&daily=temperature_2m_max,temperature_2m_min" +
      "&temperature_unit=fahrenheit&timezone=auto&timeformat=unixtime" +
      `&forecast_days=${FORECAST_DAYS}`,
  );
  request.timeoutInterval = 10;
  const data = await request.loadJSON();
  const weather = {
    temperature: data.current?.temperature_2m,
    feelsLike: data.current?.apparent_temperature,
    high: data.daily?.temperature_2m_max?.[0],
    low: data.daily?.temperature_2m_min?.[0],
    code: data.current?.weather_code,
    isDay: data.current?.is_day === 1,
    precipitation: findPrecipitation(data.hourly),
  };
  if (!isWeather(weather)) {
    throw new Error(`Unexpected response: ${data.reason ?? "missing values"}`);
  }
  return weather;
}

// Finds the next run of hours when rain or snow is likely. Returns null if
// there isn't one, or undefined if the forecast is missing.
function findPrecipitation(hourly) {
  if (!hourly?.time || !hourly.precipitation_probability) return undefined;
  const hours = hourly.time
    .map((time, i) => ({
      startsAt: time * 1000,
      chance: hourly.precipitation_probability[i],
      code: hourly.weather_code?.[i],
    }))
    .filter((hour) => hour.startsAt + HOUR_MS > Date.now());
  const isLikely = (hour) => hour.chance >= LIKELY_PRECIPITATION;

  const first = hours.findIndex(isLikely);
  if (first === -1) return null;
  const length = hours.slice(first).findIndex((hour) => !isLikely(hour));
  const spell = hours.slice(first, length === -1 ? undefined : first + length);
  const peak = spell.reduce((a, b) => (b.chance > a.chance ? b : a));
  return {
    chance: peak.chance,
    code: peak.code,
    startsAt: spell[0].startsAt,
    endsAt: spell.at(-1).startsAt + HOUR_MS,
  };
}

// Returns the location and weather to show. "fresh" is false for saved
// weather, and "isCurrent" is false for a saved location.
async function getWeather() {
  const saved = readSaved();
  let location = saved.location;
  let isCurrent = false;
  try {
    location = await getLocation();
    isCurrent = true;
  } catch (error) {
    console.warn(`Using the saved location: ${error}`);
  }
  if (!location) return { weather: saved.weather, fresh: false };

  if (!location.city) {
    const isSamePlace =
      saved.location?.latitude === location.latitude &&
      saved.location?.longitude === location.longitude;
    location.city =
      (isSamePlace && saved.location.city) || (await getCity(location));
  }

  let weather = saved.weather;
  let fresh = false;
  try {
    weather = await fetchWeather(location);
    fresh = true;
  } catch (error) {
    console.warn(`Using the saved weather: ${error}`);
  }
  writeSaved({ location, weather });
  return { city: location.city, isCurrent, weather, fresh };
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

function precipitationSymbol(code) {
  const isPrecipitation = code >= 51 && code <= 99;
  return isPrecipitation ? symbolName(code, true) : "cloud.rain.fill";
}

function describePrecipitation(precipitation, now) {
  if (precipitation === null) return `None in ${FORECAST_DAYS}d`;
  if (!precipitation || precipitation.endsAt <= now) return "--";
  const { chance, startsAt } = precipitation;
  const hours = Math.ceil((startsAt - now) / HOUR_MS);
  if (hours <= 0) return `${chance}% now`;
  if (hours < 24) return `${chance}% in ${hours}h`;
  return `${chance}% in ${Math.floor(hours / 24)}d`;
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

function addSymbol(stack, name, width, height, opacity) {
  const symbol = SFSymbol.named(name);
  symbol.applyFont(Font.mediumSystemFont(height));
  const image = stack.addImage(symbol.image);
  image.imageSize = new Size(width, height);
  image.tintColor = COLORS.white;
  image.imageOpacity = opacity;
}

function verticalGradient(top, bottom) {
  const gradient = new LinearGradient();
  gradient.colors = [top, bottom];
  gradient.locations = [0, 1];
  return gradient;
}

function drawCalendar(parent, now) {
  const square = parent.addStack();
  square.layoutVertically();
  square.size = new Size(CALENDAR.width, 0); // 0 fits the height automatically
  square.cornerRadius = CALENDAR.corner;
  square.backgroundGradient = verticalGradient(
    COLORS.calendarTop,
    COLORS.calendarBottom,
  );
  square.addSpacer(CALENDAR.top);

  const addRow = () => {
    const row = square.addStack();
    row.addSpacer();
    return row;
  };
  const label = addRow();
  const labelFont = Font.semiboldSystemFont(CALENDAR.label);
  addText(label, DAYS[now.getDay()], labelFont, COLORS.red);
  label.addSpacer(5);
  addText(label, MONTHS[now.getMonth()], labelFont, COLORS.grey);
  label.addSpacer();

  square.addSpacer(CALENDAR.gap);
  const digits = drawDigits(String(now.getDate()));
  square.addImage(digits).imageSize = new Size(
    CALENDAR.width, CALENDAR.date * DIGITS_HEIGHT,
  );
  square.addSpacer();
}

// Text has empty space built in above and below it, which would leave no room
// for digits this big. Drawing them as an image trims that space off.
function drawDigits(text) {
  const { width, date: size } = CALENDAR;
  const context = new DrawContext();
  context.size = new Size(width, size * DIGITS_HEIGHT);
  context.opaque = false;
  context.respectScreenScale = true;
  context.setFont(Font.semiboldSystemFont(size));
  context.setTextColor(COLORS.white);
  context.setTextAlignedCenter();
  context.drawTextInRect(text, new Rect(0, size * -0.22, width, size * 1.3));
  return context.getImage();
}

function drawWeather(parent, { city, isCurrent, weather, fresh }, now) {
  const primary = fresh ? 1 : SAVED_WEATHER_OPACITY;
  const secondary = primary * SECONDARY_OPACITY;
  const column = parent.addStack();
  column.layoutVertically();
  // The widget's own inset already provides part of the right margin.
  column.setPadding(6, WEATHER_MARGIN, 6, WEATHER_MARGIN - CALENDAR.inset);

  const header = column.addStack();
  header.centerAlignContent();
  if (city) {
    addText(header, city, Font.mediumSystemFont(TEXT.city), COLORS.white, primary);
    if (isCurrent) {
      header.addSpacer(4);
      addSymbol(header, "location.fill", 10, 10, primary);
    }
  }
  header.addSpacer();
  if (weather) {
    addSymbol(header, symbolName(weather.code, weather.isDay), 18, 15, primary);
  }

  const degrees = (value) => `${Math.round(value)}°`;
  const temperatures = column.addStack();
  temperatures.centerAlignContent();
  addText(
    temperatures,
    weather ? degrees(weather.temperature) : "--°",
    Font.regularSystemFont(TEXT.temperature),
    COLORS.white,
    primary,
  );
  temperatures.addSpacer();
  if (!weather) {
    column.addSpacer();
    return;
  }

  const range = temperatures.addStack();
  range.layoutVertically();
  const rangeFont = Font.mediumSystemFont(TEXT.range);
  addText(range, `↑${degrees(weather.high)}`, rangeFont, COLORS.white, primary);
  addText(range, `↓${degrees(weather.low)}`, rangeFont, COLORS.white, secondary);

  column.addSpacer();

  const detailFont = Font.mediumSystemFont(TEXT.detail);
  addText(column, "Precipitation", detailFont, COLORS.white, primary);
  const rain = column.addStack();
  rain.centerAlignContent();
  addSymbol(
    rain, precipitationSymbol(weather.precipitation?.code), 15, 13, secondary,
  );
  rain.addSpacer(5);
  addText(
    rain,
    describePrecipitation(weather.precipitation, now),
    detailFont,
    COLORS.white,
    secondary,
  );
  addText(column, "Feels Like", detailFont, COLORS.white, primary);
  addText(
    column, degrees(weather.feelsLike), detailFont, COLORS.white, secondary,
  );
}

function nextRefresh(now) {
  const soon = new Date(now.getTime() + REFRESH_MINUTES * 60 * 1000);
  const midnight = new Date(
    now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1,
  );
  return soon < midnight ? soon : midnight;
}

function createWidget(data) {
  const now = new Date();
  const widget = new ListWidget();
  const { inset } = CALENDAR;
  widget.setPadding(inset, inset, inset, inset);
  widget.backgroundGradient = verticalGradient(
    COLORS.weatherTop,
    COLORS.weatherBottom,
  );
  widget.url = "weather://";
  widget.refreshAfterDate = nextRefresh(now);

  const row = widget.addStack();
  drawCalendar(row, now);
  drawWeather(row, data, now);
  return widget;
}

const widget = createWidget(await getWeather());
Script.setWidget(widget);
if (!config.runsInWidget) await widget.presentMedium();
Script.complete();
