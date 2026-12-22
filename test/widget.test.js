const test = require("node:test");
const assert = require("node:assert/strict");
const { run, hourly, FORECAST, NOW } = require("./harness");

const fail = async () => {
  throw new Error("offline");
};
const hang = () => new Promise(() => {});
const hoursLater = (h) => new Date(+NOW + h * 3600 * 1000);
const texts = (r) => r.widget.words();
const icons = (r) =>
  r.widget.all("image").map((i) => i.image).filter((i) => !i.drawn);
const forecast = (current, high = 53, low = 34) => async () => ({
  ...FORECAST,
  current: { ...FORECAST.current, ...current },
  daily: { temperature_2m_max: [high], temperature_2m_min: [low] },
});
const DATE = ["Tue", "Dec", "22"];
const FULL = [
  ...DATE, "Springfield", "52°", "↑53°", "↓34°",
  "Precipitation", "100% in 1d", "Feels Like", "42°",
];
// "Precipitation" comes before its value, so the value is at index 8.
const RAIN = 8;

test("draws the date and all the weather details", async () => {
  const r = await run();
  assert.deepEqual(texts(r), FULL);
  assert.deepEqual(icons(r), ["location.fill", "cloud.fill", "cloud.rain.fill"]);
  assert.equal(r.completed, 1);
});

test("puts a black calendar square inside the grey weather widget", async () => {
  const r = await run();
  const hexes = (g) => g.colors.map((c) => c.hex);
  assert.deepEqual(hexes(r.widget.backgroundGradient), ["#7a8490", "#59626d"]);
  const calendar = r.widget.all("stack").find((s) => s.backgroundGradient);
  assert.deepEqual(hexes(calendar.backgroundGradient), ["#1f1f1f", "#0c0c0c"]);
  assert.ok(calendar.cornerRadius > 0);
  assert.deepEqual(calendar.words(), DATE);
  const { drawn } = calendar.all("image")[0].image;
  assert.equal(drawn.color.hex, "#ffffff");
  assert.equal(drawn.font.weight, "semibold"); // matches Apple's Calendar widget
  assert.equal(calendar.text("Tue").textColor.hex, "#ff453a");
  assert.equal(calendar.text("Dec").textColor.hex, "#98989d");
});

test("leaves equal space on both sides of the weather details", async () => {
  const { widget } = await run();
  const [, , , widgetRight] = widget.padding;
  const [, weather] = widget.children[0].children;
  const [, left, , right] = weather.padding;
  assert.equal(left, right + widgetRight);
});

test("asks for the right data with rounded coordinates", async () => {
  const { urls } = await run();
  const url = new URL(urls[0]);
  assert.equal(url.host, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), "41.88");
  assert.equal(url.searchParams.get("longitude"), "-87.63");
  assert.equal(url.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(url.searchParams.get("timezone"), "auto");
  assert.equal(url.searchParams.get("timeformat"), "unixtime");
  assert.match(url.searchParams.get("current"), /apparent_temperature/);
  assert.match(url.searchParams.get("hourly"), /precipitation_probability/);
});

test("picks day and night icons, and a cloud for unknown codes", async () => {
  const cases = [
    [0, 1, "sun.max.fill"],
    [0, 0, "moon.stars.fill"],
    [2, 1, "cloud.sun.fill"],
    [2, 0, "cloud.moon.fill"],
    [45, 1, "cloud.fog.fill"],
    [53, 1, "cloud.drizzle.fill"],
    [63, 1, "cloud.rain.fill"],
    [66, 1, "cloud.sleet.fill"],
    [75, 1, "cloud.snow.fill"],
    [82, 1, "cloud.heavyrain.fill"],
    [95, 1, "cloud.bolt.rain.fill"],
    [1234, 1, "cloud.fill"],
  ];
  for (const [weather_code, is_day, expected] of cases) {
    const r = await run({ load: forecast({ weather_code, is_day }) });
    assert.equal(icons(r)[1], expected, `code ${weather_code}, day ${is_day}`);
  }
});

test("shows negative and three-digit temperatures in full", async () => {
  const cold = await run({ load: forecast({ temperature_2m: -12.3 }, -4, -18) });
  assert.deepEqual(texts(cold).slice(4, 7), ["-12°", "↑-4°", "↓-18°"]);
  const hot = await run({ load: forecast({ temperature_2m: 104 }, 110, 100) });
  assert.deepEqual(texts(hot).slice(4, 7), ["104°", "↑110°", "↓100°"]);
  const zero = await run({ load: forecast({ temperature_2m: -0.4 }) });
  assert.equal(texts(zero)[4], "0°");
});

test("describes the next likely spell of rain or snow", async () => {
  const value = async (chances, codes) => {
    const load = async () => ({ ...FORECAST, hourly: hourly(chances, codes) });
    const r = await run({ load });
    return [texts(r)[RAIN], icons(r)[2]];
  };
  const rainIcon = "cloud.rain.fill";
  assert.deepEqual(await value([80, 90, 10]), ["90% now", rainIcon]);
  assert.deepEqual(await value([0, 50, 10]), ["50% in 1h", rainIcon]);
  assert.deepEqual(
    await value([...Array(23).fill(0), 70]),
    ["70% in 23h", rainIcon],
  );
  assert.deepEqual(await value([0, 0, 49]), ["None in 7d", rainIcon]);
  // Uses the icon for the hour with the highest chance.
  assert.deepEqual(
    await value([0, 60, 90], [3, 61, 73]),
    ["90% in 1h", "cloud.snow.fill"],
  );
  // A cloudy code at that hour still gets a rain icon.
  assert.deepEqual(await value([0, 60], [3, 3]), ["60% in 1h", rainIcon]);
});

test("ignores hours that have already passed", async () => {
  const chances = [90, 10, 10, 60];
  const load = async () => ({ ...FORECAST, hourly: hourly(chances) });
  const r = await run({ load, now: hoursLater(1) });
  assert.equal(texts(r)[RAIN], "60% in 2h");
});

test("shows dimmed saved weather when the request fails", async () => {
  const { saved } = await run();
  const r = await run({ load: fail, saved });
  assert.deepEqual(texts(r), FULL);
  assert.ok(r.widget.text("52°").textOpacity < 1);
  const [date, , cloud] = r.widget.all("image");
  assert.ok(cloud.imageOpacity < 1);
  assert.equal(date.imageOpacity ?? 1, 1);
});

test("counts down saved rain, then drops it once it has passed", async () => {
  const { saved } = await run();
  const at = async (h) =>
    texts(await run({ load: fail, saved, now: hoursLater(h) }))[RAIN];
  assert.equal(await at(20), "100% in 10h");
  assert.equal(await at(31), "100% now");
  assert.equal(await at(40), "--");
});

test("treats an error response as a failed request", async () => {
  const { saved } = await run();
  const load = async () => ({ error: true, reason: "limit exceeded" });
  const r = await run({ load, saved });
  assert.ok(r.widget.text("52°").textOpacity < 1);
});

test("still shows the weather if the rain forecast is missing", async () => {
  const r = await run({ load: async () => ({ ...FORECAST, hourly: undefined }) });
  assert.equal(texts(r)[4], "52°");
  assert.equal(texts(r)[RAIN], "--");
});

test("shows the date and --° when nothing is saved", async () => {
  const r = await run({ load: fail });
  assert.deepEqual(texts(r), [...DATE, "Springfield", "--°"]);
  assert.equal(r.completed, 1);
});

test("replaces data saved by the first version", async () => {
  const saved = JSON.stringify({
    location: { latitude: 41.88, longitude: -87.63 },
    weather: { temperature: 50, high: 53, low: 34, code: 3, isDay: true },
  });
  assert.deepEqual(texts(await run({ saved })), FULL);
  assert.equal(texts(await run({ saved, load: fail })).at(-1), "--°");
});

test("uses the saved location, without the arrow, when location fails", async () => {
  const { saved } = await run();
  const r = await run({ location: fail, saved });
  assert.equal(new URL(r.urls[0]).searchParams.get("latitude"), "41.88");
  assert.deepEqual(texts(r), FULL);
  assert.ok(!icons(r).includes("location.fill"));
  assert.equal(r.widget.text("52°").textOpacity, 1);
});

test("stops waiting for a hung location or city lookup", async () => {
  const { saved } = await run();
  const noLocation = await run({ location: hang, saved });
  assert.deepEqual(noLocation.timers, [8000]);
  assert.deepEqual(texts(noLocation), FULL);
  const noCity = await run({ geocode: hang });
  assert.deepEqual(noCity.timers, [8000, 4000]);
  assert.equal(texts(noCity)[3], "52°");
  assert.equal(noCity.completed, 1);
});

test("looks up the city only when the location changes", async () => {
  const { saved } = await run();
  assert.equal((await run({ saved })).geocodes, 0);
  const moved = await run({
    saved,
    location: async () => ({ latitude: 40, longitude: -80 }),
    geocode: fail,
  });
  assert.equal(moved.geocodes, 1);
  assert.ok(!texts(moved).includes("Springfield")); // never a wrong city
});

test("makes no request when there is no location at all", async () => {
  const r = await run({ location: fail });
  assert.deepEqual(r.urls, []);
  assert.deepEqual(texts(r), [...DATE, "--°"]);
});

test("remembers the location even if the weather request fails", async () => {
  const { saved } = await run({ load: fail });
  const r = await run({ location: fail, saved });
  assert.equal(r.urls.length, 1);
});

test("ignores a corrupt saved file", async () => {
  for (const saved of ["{oops", "null", "[]", '{"weather":{}}']) {
    const r = await run({ load: fail, saved });
    assert.equal(texts(r).at(-1), "--°", saved);
  }
});

test("refreshes in 30 minutes, or just after midnight if sooner", async () => {
  const day = await run();
  assert.equal(+day.widget.refreshAfterDate, +new Date(2026, 11, 22, 14, 34));
  const late = await run({ now: new Date(2026, 11, 31, 23, 50) });
  assert.equal(+late.widget.refreshAfterDate, +new Date(2027, 0, 1, 0, 1));
});

test("opens Weather when tapped, and previews only inside the app", async () => {
  const widget = await run();
  assert.equal(widget.widget.url, "weather://");
  assert.equal(widget.previews, 0);
  const app = await run({ inWidget: false });
  assert.equal(app.previews, 1);
  assert.deepEqual(app.timers, []); // leaves time to answer the permission prompt
});
