// Runs weather-date-widget.js in Node with stand-ins for Scriptable's globals.
const fs = require("node:fs");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "..", "weather-date-widget.js");
const AsyncFunction = (async () => {}).constructor;

class Element {
  constructor(kind, props = {}) {
    Object.assign(this, { kind, children: [] }, props);
  }
  add(child) {
    this.children.push(child);
    return child;
  }
  addText(text) {
    if (typeof text !== "string") throw new Error("addText needs a string");
    return this.add(new Element("text", { text }));
  }
  addImage(image) {
    return this.add(new Element("image", { image }));
  }
  addStack() {
    return this.add(new Element("stack"));
  }
  addSpacer(length) {
    return this.add(new Element("spacer", { length }));
  }
  setPadding(...padding) {
    this.padding = padding;
  }
  layoutVertically() {
    this.vertical = true;
  }
  layoutHorizontally() {}
  centerAlignContent() {
    this.centered = true;
  }
  all(kind) {
    return this.children.flatMap((c) => [
      ...(c.kind === kind ? [c] : []),
      ...c.all(kind),
    ]);
  }
  // Every word shown, in order, including text drawn into an image.
  words() {
    return this.children.flatMap((c) =>
      c.kind === "text" ? c.text : (c.image?.drawn?.text ?? c.words()),
    );
  }
  text(value) {
    return this.all("text").find((t) => t.text === value);
  }
}

const NOW = new Date(2026, 11, 22, 14, 4);
const HOUR = 3600 * 1000;

// Hourly chances of rain, starting with the hour that contains NOW.
function hourly(chances, codes = []) {
  const start = Math.floor(+NOW / HOUR) * 3600;
  return {
    time: chances.map((_, i) => start + i * 3600),
    precipitation_probability: chances,
    weather_code: chances.map((_, i) => codes[i] ?? 61),
  };
}

const FORECAST = {
  current: {
    temperature_2m: 52.4,
    apparent_temperature: 42.2,
    weather_code: 3,
    is_day: 1,
  },
  daily: { temperature_2m_max: [53.1], temperature_2m_min: [33.6] },
  hourly: hourly([...Array(30).fill(10), 60, 100, 70, 20, 90]),
};

async function run({
  now = NOW,
  location = async () => ({ latitude: 41.87811, longitude: -87.62980 }),
  load = async () => FORECAST,
  geocode = async () => [{ locality: "Springfield" }],
  saved = null,
  inWidget = true,
} = {}) {
  const result = { urls: [], saved, completed: 0, previews: 0, timers: [], geocodes: 0 };

  class FakeDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now.getTime()]));
    }
    static now() {
      return now.getTime();
    }
  }

  const globals = {
    Date: FakeDate,
    config: { runsInWidget: inWidget },
    console: { log() {}, warn() {}, error() {} },
    Color: class {
      constructor(hex) {
        this.hex = hex;
      }
      static white() {
        return new this("#ffffff");
      }
    },
    Font: {
      semiboldSystemFont: (size) => ({ size, weight: "semibold" }),
      regularSystemFont: (size) => ({ size, weight: "regular" }),
      mediumSystemFont: (size) => ({ size, weight: "medium" }),
    },
    LinearGradient: class {},
    Size: class {
      constructor(width, height) {
        Object.assign(this, { width, height });
      }
    },
    Rect: class {
      constructor(x, y, width, height) {
        Object.assign(this, { x, y, width, height });
      }
    },
    DrawContext: class {
      setFont(font) {
        this.font = font;
      }
      setTextColor(color) {
        this.color = color;
      }
      setTextAlignedCenter() {}
      drawTextInRect(text, rect) {
        if (typeof text !== "string") throw new Error("needs a string");
        this.drawn = { text, rect, font: this.font, color: this.color };
      }
      getImage() {
        return { drawn: this.drawn, size: this.size };
      }
    },
    SFSymbol: { named: (name) => ({ image: name, applyFont() {} }) },
    ListWidget: class extends Element {
      constructor() {
        super("widget");
      }
      async presentMedium() {
        result.previews++;
      }
    },
    Location: {
      setAccuracyToThreeKilometers() {},
      current: location,
      reverseGeocode: (...args) => {
        result.geocodes++;
        return geocode(...args);
      },
    },
    Request: class {
      constructor(url) {
        result.urls.push(url);
      }
      loadJSON() {
        return load();
      }
    },
    FileManager: {
      local: () => ({
        documentsDirectory: () => "/docs",
        joinPath: (a, b) => `${a}/${b}`,
        fileExists: () => result.saved !== null,
        readString: () => result.saved,
        writeString: (_, content) => {
          result.saved = content;
        },
      }),
    },
    // Fires at once, so a test of a hung location doesn't wait 8 real seconds.
    Timer: {
      schedule(ms, repeats, callback) {
        result.timers.push(ms);
        const id = setTimeout(callback, 20);
        return { invalidate: () => clearTimeout(id) };
      },
    },
    Script: {
      setWidget: (widget) => {
        result.widget = widget;
      },
      complete: () => {
        result.completed++;
      },
    },
  };

  const source = fs.readFileSync(SCRIPT, "utf8");
  await new AsyncFunction(...Object.keys(globals), source)(
    ...Object.values(globals),
  );
  return result;
}

module.exports = { run, hourly, FORECAST, NOW };
