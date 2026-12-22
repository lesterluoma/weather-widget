# weather-widget

A minimal date and weather widget for iPhone, made with
[Scriptable](https://scriptable.app). It's one medium widget with no API key.

```
╭──────────────────────────────╮
│  Tue Dec               ☁     │
│  22                   52°    │
│                    ↑53° ↓34° │
╰──────────────────────────────╯
```

## Set it up

1. On your iPhone, open [weather-date-widget.js](weather-date-widget.js) and copy the whole file.
2. In Scriptable, tap **+**, paste, and name the script "Weather and date".
3. Run it once and allow location access. You should see a preview.
4. On the Home Screen, add a **medium** Scriptable widget.
5. Touch and hold the widget, tap **Edit Widget**, and choose "Weather and date" as the script.

## Good to know

- iOS decides when widgets refresh. This one asks for every 30 minutes and just
  after midnight, but either can run late.
- Offline, it shows the last saved weather, dimmed.
- Your location is rounded to about 1 km and sent only to Open-Meteo. The last
  location and weather are saved on your phone.
- Tapping the widget opens Apple's Weather app.
- Colours and text sizes are at the top of the script.

## Tests

With Node 22 or later:

```bash
node --test test/widget.test.js
```

Weather data by [Open-Meteo.com](https://open-meteo.com/)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
