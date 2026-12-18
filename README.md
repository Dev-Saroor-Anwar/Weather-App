# Weather App

A weather dashboard that shows live weather for any city in the world. It is built with plain HTML, CSS and JavaScript, with no frameworks.

**Live demo:** https://dev-saroor-anwar.github.io/Weather-App/

![Weather App dashboard](assets/screenshot.png)

## Features

- **Live weather** for any city from the free [Open-Meteo](https://open-meteo.com) API (no API key needed)
- **City search with suggestions** that appear as you type, plus keyboard support (↑ ↓ Enter Esc)
- **Use my location** button (browser geolocation)
- **Current conditions:** temperature, feels like, humidity, wind, and today's high and low
- **24-hour forecast** with temperature bars and day and night icons
- **7-day forecast** with a temperature range bar for each day
- **UV index and sunrise/sunset** gauges
- **Live rain radar map** ([Leaflet](https://leafletjs.com) + [RainViewer](https://www.rainviewer.com)) that opens full screen
- **Weather alerts** for storms, heavy rain, snow, heat, frost, strong UV and strong wind
- **°C / °F switch**
- **Saved cities:** save with ☆, load with one tap, remove with ✕ (no duplicates)
- **Remembers** your saved cities, your last city and your unit (localStorage)
- **Responsive:** works on phones from 320px wide up to large desktop screens
- **Accessible:** usable with the keyboard only, with visible focus, a skip link and screen reader labels

## How to run it

No install or build step is needed.

1. Clone the repository:
   ```bash
   git clone https://github.com/Dev-Saroor-Anwar/Weather-App.git
   cd Weather-App
   ```
2. Open `index.html` in a browser, or use the VS Code **Live Server** extension.

## Built with

- HTML, CSS (Grid, Flexbox, media queries) and JavaScript (`fetch`, `async/await`, `localStorage`)
- [Open-Meteo](https://open-meteo.com) for the weather and city search data
- [Leaflet](https://leafletjs.com) for the map, with [Esri](https://www.esri.com) map tiles and [RainViewer](https://www.rainviewer.com) radar

## Project structure

```
index.html   page layout
style.css    styles and responsive layout
script.js    API calls, rendering, saved cities, map
assets/      README screenshot
```
