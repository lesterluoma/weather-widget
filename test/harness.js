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
  layoutVertically() {}
  layoutHorizontally() {}
  centerAlignContent() {}
  all(kind) {
    return this.children.flatMap((c) => [
      ...(c.kind === kind ? [c] : []),
      ...c.all(kind),
    ]);
  }
  text(value) {
    return this.all("text").find((t) => t.text === value);
  }
}

const FORECAST = {
  current: { temperature_2m: 52.4, weather_code: 3, is_day: 1 },
  daily: { temperature_2m_max: [53.1], temperature_2m_min: [33.6] },
};

async function run({
  now = new Date(2026, 11, 22, 14, 4),
  location = async () => ({ latitude: 41.87811, longitude: -87.62980 }),
  load = async () => FORECAST,
  saved = null,
  inWidget = true,
} = {}) {
  const result = { urls: [], saved, completed: 0, previews: 0, timers: [] };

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
      mediumRoundedSystemFont: (size) => ({ size }),
      regularRoundedSystemFont: (size) => ({ size }),
    },
    LinearGradient: class {},
    Size: class {
      constructor(width, height) {
        Object.assign(this, { width, height });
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
    Location: { setAccuracyToThreeKilometers() {}, current: location },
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

module.exports = { run, FORECAST };
