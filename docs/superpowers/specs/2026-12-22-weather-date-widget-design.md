# Weather and date widget: design

Status: approved 2026-12-22

## Intent

One minimal Scriptable widget for an iPhone 15 home screen that shows the date
and the weather. It replaces the separate Calendar and Weather widgets and
should look like it belongs with the current wallpaper and icons.

## Goals

- Medium widget, filling the space the two current widgets use.
- Readable at a glance, with the date as the largest element.
- Still useful offline.

## Not included

- City name, precipitation, "feels like", hourly forecast, calendar events.
- Small or large sizes, a light theme, settings screens.
- A copy of Apple's live glass effect, which Scriptable can't produce.

## Approaches

**Size**
- **A. Medium (chosen):** keeps the current layout and gives both halves room.
- B. Small: frees a square, but shrinks the date and drops the high and low.

**Weather source**
- **Open-Meteo (chosen):** free for personal use, no key.
- The service used by an existing weather app: matches that app, but stores a key on the phone.

## Look

```
╭──────────────────────────────╮
│  Tue Dec               ☁     │
│  22                   52°    │
│                    ↑53° ↓34° │
╰──────────────────────────────╯
```

- Background: vertical gradient, `#1f1f1f` to `#0c0c0c`.
- Type: the iOS rounded system font. Starting sizes: day and month 20, date 76,
  temperature 40, high and low 14.
- Colour: weekday red `#ff453a`; month, icon and low grey `#98989d`; the rest white.
- Icon: Apple's SF Symbols, chosen from the weather code, with day and night versions.

## Behaviour

- **Date:** from the phone's clock, with short English names ("Tue Dec").
- **Location:** current location at roughly 3 km accuracy. If unavailable, the
  last saved location.
- **Units:** Fahrenheit, rounded to whole degrees.
- **Refresh:** asks iOS for an update in 30 minutes, or just after midnight if
  that is sooner. iOS makes the final decision, so the weather, and the date
  just after midnight, can lag.
- **Weather request fails:** show the last saved weather, slightly dimmed.
- **Nothing saved yet:** show the date and `--°`.
- **Tap:** opens Apple's Weather app.
- **Run inside Scriptable:** shows a medium preview.

## Constraints and privacy

- One self-contained script to paste into Scriptable; no libraries.
- Coordinates go only to Open-Meteo, rounded to two decimals (about 1 km).
- The last location and weather are saved only on the phone.

## Left to the builder

- Final spacing and font sizes, checked on the phone.
- The mapping from weather codes to icons.

## Done when

- The widget shows the correct date and weather on the home screen.
- With Airplane Mode on, it shows the date and dimmed saved weather.
- Nothing is clipped with a two-digit date and a three-digit or negative temperature.
