const test = require("node:test");
const assert = require("node:assert/strict");
const { run, FORECAST } = require("./harness");

const fail = async () => {
  throw new Error("offline");
};
const texts = (r) => r.widget.all("text").map((t) => t.text);
const icon = (r) => r.widget.all("image")[0]?.image;
const forecast = (current, high = 53, low = 34) => async () => ({
  current: { ...FORECAST.current, ...current },
  daily: { temperature_2m_max: [high], temperature_2m_min: [low] },
});

test("draws the date and weather in the agreed style", async () => {
  const r = await run();
  assert.deepEqual(texts(r), ["Tue", "Dec", "22", "52°", "↑53°", "↓34°"]);
  assert.equal(icon(r), "cloud.fill");
  assert.equal(r.widget.text("Tue").textColor.hex, "#ff453a");
  assert.equal(r.widget.text("Dec").textColor.hex, "#98989d");
  assert.equal(r.widget.text("↓34°").textColor.hex, "#98989d");
  assert.deepEqual(
    r.widget.backgroundGradient.colors.map((c) => c.hex),
    ["#1f1f1f", "#0c0c0c"],
  );
  assert.equal(r.widget.text("22").font.size, 76);
  assert.equal(r.widget.text("52°").textOpacity, 1);
  assert.equal(r.completed, 1);
});

test("asks for Fahrenheit with rounded coordinates", async () => {
  const { urls } = await run();
  const url = new URL(urls[0]);
  assert.equal(url.host, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), "41.88");
  assert.equal(url.searchParams.get("longitude"), "-87.63");
  assert.equal(url.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(url.searchParams.get("timezone"), "auto");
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
    assert.equal(icon(r), expected, `code ${weather_code}, day ${is_day}`);
  }
});

test("shows negative and three-digit temperatures in full", async () => {
  const cold = await run({ load: forecast({ temperature_2m: -12.3 }, -4, -18) });
  assert.deepEqual(texts(cold).slice(3), ["-12°", "↑-4°", "↓-18°"]);
  const hot = await run({ load: forecast({ temperature_2m: 104 }, 110, 100) });
  assert.deepEqual(texts(hot).slice(3), ["104°", "↑110°", "↓100°"]);
  assert.ok(hot.widget.text("104°").minimumScaleFactor < 1);
  const zero = await run({ load: forecast({ temperature_2m: -0.4 }) });
  assert.equal(texts(zero)[3], "0°");
});

test("shows dimmed saved weather when the request fails", async () => {
  const { saved } = await run();
  const r = await run({ load: fail, saved });
  assert.equal(texts(r)[3], "52°");
  assert.ok(r.widget.text("52°").textOpacity < 1);
  assert.ok(r.widget.all("image")[0].imageOpacity < 1);
  assert.equal(r.widget.text("22").textOpacity ?? 1, 1);
});

test("treats an error response as a failed request", async () => {
  const { saved } = await run();
  const r = await run({
    load: async () => ({ error: true, reason: "limit exceeded" }),
    saved,
  });
  assert.equal(texts(r)[3], "52°");
  assert.ok(r.widget.text("52°").textOpacity < 1);
});

test("shows the date and --° when nothing is saved", async () => {
  const r = await run({ load: fail });
  assert.deepEqual(texts(r), ["Tue", "Dec", "22", "--°"]);
  assert.equal(r.completed, 1);
});

test("uses the saved location when location fails", async () => {
  const { saved } = await run();
  const r = await run({ location: fail, saved });
  assert.equal(new URL(r.urls[0]).searchParams.get("latitude"), "41.88");
  assert.equal(r.widget.text("52°").textOpacity, 1);
});

test("stops waiting for a hung location after 8 seconds", async () => {
  const { saved } = await run();
  const r = await run({ location: () => new Promise(() => {}), saved });
  assert.deepEqual(r.timers, [8000]);
  assert.equal(texts(r)[3], "52°");
  assert.equal(r.completed, 1);
});

test("makes no request when there is no location at all", async () => {
  const r = await run({ location: fail });
  assert.deepEqual(r.urls, []);
  assert.equal(texts(r)[3], "--°");
});

test("remembers the location even if the weather request fails", async () => {
  const { saved } = await run({ load: fail });
  const r = await run({ location: fail, saved });
  assert.equal(r.urls.length, 1);
});

test("ignores a corrupt saved file", async () => {
  for (const saved of ["{oops", "null", "[]", '{"weather":{}}']) {
    const r = await run({ load: fail, saved });
    assert.equal(texts(r)[3], "--°", saved);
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
