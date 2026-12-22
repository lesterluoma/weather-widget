# Weather and date widget: design

Status: approved 2026-12-22. Revised the same day at the owner's request: added
the city, precipitation and "feels like", and set a black calendar square inside
a grey weather background.

## Intent

One minimal Scriptable widget for an iPhone 15 home screen that shows the date
and the weather. It replaces the separate Calendar and Weather widgets and
should look like it belongs with the current wallpaper and icons.

## Goals

- Medium widget, filling the space the two current widgets use.
- Readable at a glance, with the date as the largest element.
- Still useful offline.

## Not included

- Hourly forecast, calendar events, backgrounds that change with the weather.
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
╭──────────────────────────────────╮
│ ╭────────────╮ City ➤         ☁  │
│ │  Tue Dec   │ 52°          ↑53° │
│ │            │              ↓34° │
│ │   22       │ Precipitation     │
│ │            │ 100% in 1d        │
│ ╰────────────╯ Feels Like  42°   │
╰──────────────────────────────────╯
```

- Weather background: vertical gradient, `#7a8490` to `#59626d`.
- Calendar: a rounded square inset 8 points, `#1f1f1f` to `#0c0c0c`.
- Weather details: an even 22-point margin on the left and right.
- Type: the standard system font. Calendar in semibold, with proportions measured
  from Apple's Calendar widget (day and month 22.5, date 90). Weather: city 15,
  temperature 34, high and low 12, details 13.
- The date is drawn as an image, because text has built-in space above and below
  that leaves no room for digits this big.
- Colour: weekday red `#ff453a`; month grey `#98989d`; weather text white, with
  secondary values at 70% opacity.
- Icon: Apple's SF Symbols, chosen from the weather code, with day and night versions.

## Behaviour

- **Date:** from the phone's clock, with short English names ("Tue Dec").
- **Location:** current location at roughly 3 km accuracy. If unavailable, the
  last saved location.
- **Units:** Fahrenheit, rounded to whole degrees.
- **Precipitation:** the next run of hours at 50% or more within 7 days, shown as
  its highest chance and when it starts. "None in 7d" if there isn't one.
- **City:** looked up only when the rounded location changes; hidden if unknown.
- **Refresh:** asks iOS for an update in 30 minutes, or just after midnight if
  that is sooner. iOS makes the final decision, so the weather, and the date
  just after midnight, can lag.
- **Weather request fails:** show the last saved weather, slightly dimmed.
- **Nothing saved yet:** show the date and `--°`.
- **Tap:** opens Apple's Weather app.
- **Run inside Scriptable:** shows a medium preview.

## Constraints and privacy

- One self-contained script to paste into Scriptable; no libraries.
- Coordinates are rounded to two decimals (about 1 km) and go to Open-Meteo for
  the weather and Apple for the city name.
- The last location and weather are saved only on the phone.

## Left to the builder

- Final spacing and font sizes, checked on the phone.
- The mapping from weather codes to icons.

## Done when

- The widget shows the correct date and weather on the home screen.
- With Airplane Mode on, it shows the date and dimmed saved weather.
- Nothing is clipped with a two-digit date and a three-digit or negative temperature.
