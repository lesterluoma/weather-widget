# Weather and Date Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A medium Scriptable widget showing the date and current weather.

**Architecture:** One script gets the location, fetches Open-Meteo, saves the result, and draws a `ListWidget`. Tests run the whole script in Node with fake Scriptable globals and check what was drawn.

**Tech Stack:** Scriptable (JavaScript), Open-Meteo, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-22-weather-date-widget-design.md`

## Global Constraints

- One self-contained script; no libraries.
- Fahrenheit, whole degrees; coordinates sent with two decimals.
- Colours and font sizes as in the spec's Look section.

## Review Focus

- Location hangs inside a widget: stop waiting after 8 seconds and use the saved location.
- Open-Meteo returns an error body: treat it as a failed request.
- The saved file is corrupt: ignore it and carry on.
- Unknown weather code: show a plain cloud.
- Negative or three-digit temperatures: shown in full, shrinking if needed.

---

### Task 1: The widget script

**Files:** Create `weather-date-widget.js`, `test/widget.test.js`

**Interfaces:** Produces a script that reads Scriptable globals, calls `Script.setWidget(widget)`, and always calls `Script.complete()`.

- [x] Write tests for: normal drawing, request URL, night icon, every spec fallback, the Review Focus lines, refresh time, tap URL, and in-app preview.
- [x] Run `node --test`; expect failures because the script is missing.
- [x] Write the script. Run `node --test`; expect all to pass.
- [x] Run the script in the same harness against live Open-Meteo; expect a real temperature.

### Task 2: Setup steps

**Files:** Create `README.md`

- [x] Cover copying the script, first run and location permission, adding the widget, and running tests.
