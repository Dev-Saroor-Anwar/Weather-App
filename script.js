// ---------------------------------------------------------------
// Sample data
// Not shown on the page any more: it documents the shape that
// toAppData() turns live API data into, and is handy for testing
// (set weatherData = sampleWeather to work without internet).
// All temperatures are stored in Celsius. We only convert to
// Fahrenheit when rendering, so the stored values never drift.
// "condition" values are Open-Meteo weather codes (see getWeatherEmoji).
// ---------------------------------------------------------------
const sampleWeather = {
  current: {
    city: "Seattle, United States",
    date: "2026-01-02T10:15",
    temp: 16,
    feelsLike: 14,
    condition: 95,
    description: "Thunderstorm",
    humidity: 72,
    windSpeed: 14,
    windDirection: "NW",
    uvIndex: 3,
    sunrise: "2026-01-02T07:57",
    sunset: "2026-01-02T16:29",
  },
  hourly: [
    { time: "Now", temp: 16, condition: 95 },
    { time: "11 am", temp: 16, condition: 61 },
    { time: "12 pm", temp: 17, condition: 80 },
    { time: "1 pm", temp: 18, condition: 2 },
    { time: "2 pm", temp: 18, condition: 2 },
    { time: "3 pm", temp: 17, condition: 1 },
    { time: "4 pm", temp: 16, condition: 1 },
    { time: "5 pm", temp: 14, condition: 3 },
    { time: "6 pm", temp: 13, condition: 3 },
  ],
  daily: [
    { date: "2026-01-02", min: 11, max: 18, condition: 95 },
    { date: "2026-01-03", min: 14, max: 24, condition: 0 },
    { date: "2026-01-04", min: 13, max: 22, condition: 2 },
    { date: "2026-01-05", min: 10, max: 17, condition: 61 },
    { date: "2026-01-06", min: 9, max: 15, condition: 3 },
    { date: "2026-01-07", min: 11, max: 19, condition: 3 },
    { date: "2026-01-08", min: 13, max: 23, condition: 1 },
  ],
};

// The data currently on screen. Empty until the first live request finishes.
let weatherData = null;

// The place currently on screen: { name, latitude, longitude }.
let currentPlace = null;

// Cities the user has saved, each { name, latitude, longitude }.
// Loaded from localStorage when the page opens (see loadSavedCities).
let savedCities = [];

// The keys things are stored under in localStorage.
const SAVED_CITIES_KEY = "weather-app:saved-cities";
const LAST_PLACE_KEY = "weather-app:last-place";
const UNIT_KEY = "weather-app:unit";

// Small helpers so every localStorage read/write is safe.
// Storage can be blocked (some private windows) or hold broken data.
function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    console.error(`Stored "${key}" was unreadable:`, error);
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Couldn't store "${key}":`, error);
  }
}

// A stored place is only usable if it has a name and real coordinates.
function isValidPlace(place) {
  return (
    Boolean(place) &&
    typeof place.name === "string" &&
    Number.isFinite(place.latitude) &&
    Number.isFinite(place.longitude)
  );
}

// "C" or "F" — changed by the toggle button in the header.
let unit = "C";

// The city shown when the page first opens.
const DEFAULT_CITY = "Pune";

// ---------------------------------------------------------------
// API calls (Open-Meteo, no API key needed)
// ---------------------------------------------------------------

// City name -> { name, country, latitude, longitude }, or null if not found.
async function getCoordinates(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Geocoding request failed: ${response.status}`);
  }

  const data = await response.json();

  // No "results" field at all, or an empty list, means the city wasn't found.
  if (!data.results || data.results.length === 0) {
    return null;
  }
  return data.results[0];
}

// Partly typed name -> up to 6 matching places, for the search dropdown.
// Open-Meteo returns nothing for 1 letter, exact names only for 2,
// and fuzzy matches from 3 letters on.
async function searchCities(query, signal) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en`;
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(`Suggestion request failed: ${response.status}`);
  }

  const data = await response.json();
  return data.results || [];
}

// Coordinates -> raw forecast JSON from Open-Meteo.
async function getWeather(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,relative_humidity_2m,is_day",
    hourly: "temperature_2m,weather_code,is_day",
    forecast_hours: 26, // a little extra, because the list can start an hour or two early
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max",
    timezone: "auto",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);

  if (!response.ok) {
    throw new Error(`Forecast request failed: ${response.status}`);
  }
  return response.json();
}

// Turns Open-Meteo's response into the same shape as sampleWeather,
// so the render functions work the same for sample and live data.
function toAppData(place, weather) {
  const current = weather.current;
  const daily = weather.daily;

  return {
    current: {
      city: place.country ? `${place.name}, ${place.country}` : place.name,
      date: current.time,
      temp: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      condition: current.weather_code,
      isDay: current.is_day === 1, // the API sends 1 for day, 0 for night
      description: getWeatherDescription(current.weather_code),
      humidity: current.relative_humidity_2m,
      windSpeed: Math.round(current.wind_speed_10m),
      windDirection: getWindDirection(current.wind_direction_10m),
      uvIndex: daily.uv_index_max[0],
      sunrise: daily.sunrise[0],
      sunset: daily.sunset[0],
    },
    hourly: getNext24Hours(weather.hourly, current.time),
    // The API gives separate lists (time[], max[], min[]...);
    // this joins them into one object per day.
    daily: daily.time.map((date, i) => ({
      date: date,
      min: daily.temperature_2m_min[i],
      max: daily.temperature_2m_max[i],
      condition: daily.weather_code[i],
    })),
  };
}

// The API's hourly list can start before the current hour (e.g. 17:00 when it
// is 18:15). Skip those so "Now" is really now, then keep 24 hours.
function getNext24Hours(hourly, currentTime) {
  const thisHour = currentTime.slice(0, 13); // "2026-12-17T18:15" -> "2026-12-17T18"
  const hours = [];

  hourly.time.forEach((time, i) => {
    if (time.slice(0, 13) < thisHour || hours.length === 24) return;
    hours.push({
      time: hours.length === 0 ? "Now" : new Date(time).toLocaleTimeString("en-IN", { hour: "numeric" }),
      temp: hourly.temperature_2m[i],
      condition: hourly.weather_code[i],
      isDay: hourly.is_day[i] === 1,
    });
  });
  return hours;
}

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------
function toFahrenheit(c) {
  return (c * 9) / 5 + 32;
}

// Takes a Celsius value and returns the number to show in the current unit.
function displayTemp(celsius) {
  const value = unit === "F" ? toFahrenheit(celsius) : celsius;
  return Math.round(value);
}

// Open-Meteo weather codes: https://open-meteo.com/en/docs (WMO codes)
// isDay is false after sunset, so icons with a sun get a moon or no sun.
// It defaults to true, so the 7-day list (which has no time of day) shows day icons.
function getWeatherEmoji(code, isDay = true) {
  if (!isDay) {
    if (code === 0 || code === 1) return "🌙";
    if (code === 2) return "☁️";
    if (code >= 51 && code <= 57) return "🌧️";
    if (code >= 80 && code <= 82) return "🌧️";
  }
  if (code === 0) return "☀️";
  if (code === 1) return "🌤️";
  if (code === 2) return "⛅";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 57) return "🌦️";
  if (code >= 61 && code <= 67) return "🌧️";
  if (code >= 71 && code <= 77) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code === 85 || code === 86) return "🌨️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}

function getWeatherDescription(code) {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Unknown";
}

// Groups weather codes into the card glow themes.
function getConditionTheme(code, isDay = true) {
  if (code <= 1) return isDay ? "sunny" : "night";
  if (code >= 51) return "rainy";
  return "cloudy";
}

// 315 -> "NW"
function getWindDirection(degrees) {
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(degrees / 45) % 8];
}

function getUvLabel(uv) {
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very high";
  return "Extreme";
}

// "2026-01-02T07:57" -> "07:57"
function formatClock(dateString) {
  return new Date(dateString).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

// ---------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------
const cityHeading = document.getElementById("current-city-heading");
const cardCity = document.getElementById("current-location");
const dateText = document.getElementById("current-date");
const timeText = document.getElementById("current-time");
const tempText = document.getElementById("current-temp");
const conditionText = document.getElementById("current-condition");
const iconText = document.getElementById("current-icon");
const feelsText = document.getElementById("current-feels");
const humidityText = document.getElementById("current-humidity");
const windText = document.getElementById("current-wind");
const rangeText = document.getElementById("current-range");
const hourlyRow = document.getElementById("hourly-row");
const forecastList = document.getElementById("forecast-list");
const uvFill = document.getElementById("uv-fill");
const uvValue = document.getElementById("uv-value");
const uvLabel = document.getElementById("uv-label");
const sunFill = document.getElementById("sun-fill");
const sunDot = document.getElementById("sun-dot");
const sunriseText = document.getElementById("sunrise-time");
const sunsetText = document.getElementById("sunset-time");

function renderCurrent(data) {
  // The API gives the city's local time, so this shows that city's clock.
  const date = new Date(data.date);

  cityHeading.textContent = data.city;
  cardCity.textContent = data.city;
  dateText.textContent = date.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  timeText.textContent = date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });

  tempText.innerHTML = `${displayTemp(data.temp)}°<span class="temp-unit">${unit}</span>`;
  conditionText.textContent = data.description;
  iconText.textContent = getWeatherEmoji(data.condition, data.isDay);
  feelsText.textContent = `${displayTemp(data.feelsLike)}°`;
  humidityText.textContent = `${data.humidity}%`;
  windText.textContent = `${data.windSpeed} km/h ${data.windDirection}`;

  document.body.dataset.theme = getConditionTheme(data.condition, data.isDay);
}

// Today's high and low under the condition, e.g. "H 32°  ·  L 18°".
function renderRange(today) {
  rangeText.textContent = today
    ? `H ${displayTemp(today.max)}°  ·  L ${displayTemp(today.min)}°`
    : "";
}

function renderUv(uv) {
  // Some places have no UV data: show a dash instead of a wrong number.
  if (uv === null || uv === undefined) {
    uvFill.style.opacity = 0;
    uvValue.textContent = "–";
    uvLabel.textContent = "No data";
    return;
  }

  // The gauge is full at UV 11 ("Extreme").
  const percent = Math.min(uv / 11, 1) * 100;
  uvFill.style.strokeDasharray = `${percent} 100`;
  uvFill.style.opacity = percent > 0 ? 1 : 0;
  // Use the rounded number for both, so "6" always says "High".
  uvValue.textContent = Math.round(uv);
  uvLabel.textContent = getUvLabel(Math.round(uv));
}

function renderSun(data) {
  const now = new Date(data.date).getTime();
  const rise = new Date(data.sunrise).getTime();
  const set = new Date(data.sunset).getTime();

  // How far through the day the sun is: 0 at sunrise, 1 at sunset.
  const progress = Math.min(Math.max((now - rise) / (set - rise), 0), 1);

  // Move the dot along the half circle (centre 50,50, radius 40).
  const angle = Math.PI * (1 - progress);
  sunDot.setAttribute("cx", (50 + 40 * Math.cos(angle)).toFixed(1));
  sunDot.setAttribute("cy", (50 - 40 * Math.sin(angle)).toFixed(1));
  sunFill.style.strokeDasharray = `${progress * 100} 100`;
  sunDot.style.opacity = 1;
  sunFill.style.opacity = progress > 0 ? 1 : 0;

  sunriseText.textContent = formatClock(data.sunrise);
  sunsetText.textContent = formatClock(data.sunset);
}

function renderHourly(hours) {
  // The bars compare each hour with the coldest and warmest of the 24 hours.
  const temps = hours.map((hour) => hour.temp);
  const low = Math.min(...temps);
  const range = Math.max(...temps) - low || 1; // avoid dividing by 0 when all are equal

  hourlyRow.innerHTML = hours
    .map(
      (hour, index) => `
        <article class="hour-card ${index === 0 ? "is-now" : ""}">
          <h3 class="hour-time">${hour.time}</h3>
          <span class="hour-icon" role="img" aria-label="${getWeatherDescription(hour.condition)}">${getWeatherEmoji(hour.condition, hour.isDay)}</span>
          <p class="hour-temp">${displayTemp(hour.temp)}°</p>
          <span class="hour-bar" aria-hidden="true"><i style="height: ${20 + ((hour.temp - low) / range) * 80}%"></i></span>
        </article>`
    )
    .join("");
}

// "2026-01-03" -> "Sat" (the first day is "Today").
function getDayName(dateString, index) {
  if (index === 0) return "Today";
  // Adding T00:00:00 makes the date local time, so the day name doesn't shift.
  return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" });
}

function renderForecast(days) {
  // The coldest and warmest values of the week set the ends of every bar.
  const weekMin = Math.min(...days.map((day) => day.min));
  const weekMax = Math.max(...days.map((day) => day.max));
  const range = weekMax - weekMin || 1;

  forecastList.innerHTML = days
    .map((day, index) => {
      const dayName = getDayName(day.date, index);
      const left = ((day.min - weekMin) / range) * 100;
      const right = ((weekMax - day.max) / range) * 100;

      return `
        <li class="daily-row ${index === 0 ? "is-today" : ""}">
          <span class="daily-day">${dayName}</span>
          <span class="daily-icon" role="img" aria-label="${getWeatherDescription(day.condition)}">${getWeatherEmoji(day.condition)}</span>
          <span class="daily-min">${displayTemp(day.min)}°</span>
          <span class="daily-bar"><i style="left: ${left}%; right: ${right}%"></i></span>
          <span class="daily-max">${displayTemp(day.max)}°</span>
        </li>`;
    })
    .join("");
}

// ---------------------------------------------------------------
// Weather alerts (worked out from the forecast, shown by the bell)
// ---------------------------------------------------------------
const alertList = document.getElementById("alert-list");
const alertDots = document.querySelectorAll(".alert-dot");
const alertButtons = document.querySelectorAll('[data-panel="alerts-panel"]');

// Lists day names that match a test, e.g. "Thu, Fri".
function daysWhere(days, test) {
  return days
    .map((day, index) => (test(day) ? getDayName(day.date, index) : null))
    .filter((name) => name !== null)
    .join(", ");
}

function getAlerts(data) {
  const alerts = [];
  const days = data.daily;
  const isStorm = (code) => code >= 95;
  const isRain = (code) => (code >= 61 && code <= 67) || (code >= 80 && code <= 82);
  const isSnow = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;

  const stormDays = daysWhere(days, (day) => isStorm(day.condition));
  const rainDays = daysWhere(days, (day) => isRain(day.condition));
  const snowDays = daysWhere(days, (day) => isSnow(day.condition));
  const hotDays = daysWhere(days, (day) => day.max >= 35);
  const freezingDays = daysWhere(days, (day) => day.min <= 0);

  if (stormDays) alerts.push({ icon: "⛈️", title: "Thunderstorms", text: stormDays });
  if (rainDays) alerts.push({ icon: "🌧️", title: "Rain expected", text: rainDays });
  if (snowDays) alerts.push({ icon: "❄️", title: "Snow expected", text: snowDays });
  if (hotDays) alerts.push({ icon: "🥵", title: `Very hot (${displayTemp(35)}°${unit} or more)`, text: hotDays });
  if (freezingDays) alerts.push({ icon: "🧊", title: "Freezing temperatures", text: freezingDays });
  if (Math.round(data.current.uvIndex) >= 8) {
    alerts.push({ icon: "🕶️", title: `Very high UV today (${Math.round(data.current.uvIndex)})`, text: "Use sun protection" });
  }
  if (data.current.windSpeed >= 40) {
    alerts.push({ icon: "💨", title: "Strong wind now", text: `${data.current.windSpeed} km/h` });
  }
  return alerts;
}

function renderAlerts(data) {
  const alerts = getAlerts(data);

  alertList.innerHTML = alerts.length
    ? alerts
        .map(
          (alert) => `
            <li class="alert-item">
              <span class="alert-item-icon" aria-hidden="true">${alert.icon}</span>
              <div><strong>${alert.title}</strong><span>${alert.text}</span></div>
            </li>`
        )
        .join("")
    : `<li class="alert-empty">No weather alerts for ${data.current.city} in the next 7 days.</li>`;

  // Red dot on the bell buttons when there is something to see.
  alertDots.forEach((dot) => (dot.hidden = alerts.length === 0));
  const label = alerts.length ? `Weather alerts (${alerts.length})` : "Weather alerts";
  alertButtons.forEach((button) => button.setAttribute("aria-label", label));
}

function renderAll() {
  if (!weatherData) return; // nothing loaded yet

  renderCurrent(weatherData.current);
  renderRange(weatherData.daily[0]);
  renderUv(weatherData.current.uvIndex);
  renderSun(weatherData.current);
  renderHourly(weatherData.hourly);
  renderForecast(weatherData.daily);
  renderAlerts(weatherData);
}

// ---------------------------------------------------------------
// °C / °F toggle
// ---------------------------------------------------------------
const unitToggle = document.getElementById("unit-toggle");

const unitSegments = document.querySelectorAll("[data-set-unit]");

// Updates both unit controls: the header toggle and the settings panel.
function updateToggle() {
  unitToggle.querySelectorAll(".unit-option").forEach((option) => {
    option.classList.toggle("is-active", option.dataset.unit === unit);
  });
  unitToggle.setAttribute("aria-label", `Temperatures in °${unit}. Switch unit`);
  unitSegments.forEach((segment) => {
    segment.setAttribute("aria-pressed", segment.dataset.setUnit === unit);
  });
}

function setUnit(newUnit) {
  unit = newUnit;
  writeStored(UNIT_KEY, unit); // remember the choice
  updateToggle();
  renderAll();
}

unitToggle.addEventListener("click", () => {
  setUnit(unit === "C" ? "F" : "C");
});

unitSegments.forEach((segment) => {
  segment.addEventListener("click", () => setUnit(segment.dataset.setUnit));
});

// ---------------------------------------------------------------
// Loading live weather
// ---------------------------------------------------------------
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchButton = document.getElementById("search-submit");
const locateButton = document.getElementById("locate-button");
const statusMessage = document.getElementById("status-message");
const currentCard = document.querySelector(".current-card");

const NETWORK_ERROR = "Couldn't load the weather. Check your internet connection and try again.";

function showMessage(text, isError = false) {
  statusMessage.textContent = text;
  statusMessage.classList.toggle("is-error", isError);
}

// Shows the spinner and disables the buttons so only one request runs at a time.
function setLoading(isLoading) {
  searchForm.classList.toggle("is-loading", isLoading);
  searchButton.disabled = isLoading;
  locateButton.disabled = isLoading;
  chipList.querySelectorAll(".chip-load").forEach((button) => (button.disabled = isLoading));
}

// Removes and re-adds a class so its CSS animation plays again.
function replayAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth; // forces the browser to notice the removal
  element.classList.add(className);
}

// Puts new live data on screen.
function showWeather(place, weather) {
  console.log("Open-Meteo response:", weather); // look at the raw data in DevTools (F12)
  weatherData = toAppData(place, weather);
  currentPlace = {
    name: weatherData.current.city,
    latitude: place.latitude,
    longitude: place.longitude,
  };
  renderAll();
  updateSaveButton();
  updateMap(currentPlace);
  writeStored(LAST_PLACE_KEY, currentPlace); // open here next time
  showMessage(`Showing live weather for ${weatherData.current.city}.`);
  replayAnimation(currentCard, "is-updated");
}

// City name -> coordinates -> weather -> screen.
async function loadCity(cityName) {
  setLoading(true);
  showMessage(`Loading weather for ${cityName}…`);

  try {
    const place = await getCoordinates(cityName);

    if (!place) {
      showMessage(`City not found: "${cityName}". Check the spelling and try again.`, true);
      return;
    }

    const weather = await getWeather(place.latitude, place.longitude);
    showWeather(place, weather);
    cityInput.value = "";
  } catch (error) {
    handleLoadError(error);
  } finally {
    // Runs whether the request worked or failed.
    setLoading(false);
  }
}

// A place we already have coordinates for -> weather -> screen.
// Used by the search suggestions (and saved cities), so no geocoding step.
async function loadPlace(place) {
  const label = place.country ? `${place.name}, ${place.country}` : place.name;
  setLoading(true);
  showMessage(`Loading weather for ${label}…`);

  try {
    const weather = await getWeather(place.latitude, place.longitude);
    showWeather(place, weather);
    cityInput.value = "";
  } catch (error) {
    handleLoadError(error);
  } finally {
    setLoading(false);
  }
}

function handleLoadError(error) {
  console.error(error);
  showMessage(NETWORK_ERROR, true);
  // If nothing has loaded yet, don't leave the card saying "Loading…".
  if (!weatherData) conditionText.textContent = "Weather unavailable";
}

// ---------------------------------------------------------------
// Saved cities
// ---------------------------------------------------------------
const saveButton = document.getElementById("save-button");

// Writes the list to localStorage. Called after every change.
function storeSavedCities() {
  writeStored(SAVED_CITIES_KEY, savedCities);
}

// Reads the list back when the page opens. Anything that isn't a list,
// and any entry without a name and real coordinates, is ignored,
// so old or broken data can't crash the app.
function loadSavedCities() {
  const stored = readStored(SAVED_CITIES_KEY);
  return Array.isArray(stored) ? stored.filter(isValidPlace) : [];
}

// Two places are the same city if their coordinates match
// (rounded, so tiny differences don't count).
function isSamePlace(a, b) {
  return (
    a.latitude.toFixed(2) === b.latitude.toFixed(2) &&
    a.longitude.toFixed(2) === b.longitude.toFixed(2)
  );
}

function isSaved(place) {
  return savedCities.some((city) => isSamePlace(city, place));
}

const savedCount = document.getElementById("saved-count");
const clearSavedButton = document.getElementById("clear-saved-button");

const chipList = document.getElementById("chip-list");
const chipEmpty = document.getElementById("chip-empty");
const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// Draws one chip per saved city: [ Pune  × ].
// Built with DOM methods because the names come from the API.
function renderSavedCities() {
  chipList.innerHTML = "";
  chipEmpty.hidden = savedCities.length > 0;

  savedCities.forEach((city, index) => {
    const shortName = city.name.split(",")[0]; // "Pune, India" -> "Pune"
    const isCurrent = currentPlace && isSamePlace(city, currentPlace);

    const chip = document.createElement("li");
    chip.className = isCurrent ? "chip is-current" : "chip";

    // Real <button>s, so Tab and Enter work without extra code.
    const loadButton = document.createElement("button");
    loadButton.type = "button";
    loadButton.className = "chip-load";
    loadButton.textContent = shortName;
    loadButton.title = city.name;
    if (isCurrent) loadButton.setAttribute("aria-current", "true");
    loadButton.addEventListener("click", () => loadPlace(city));

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "chip-remove";
    removeButton.setAttribute("aria-label", `Remove ${city.name}`);
    removeButton.title = "Remove";
    removeButton.innerHTML = X_ICON;
    removeButton.addEventListener("click", () => removeSavedCity(index));

    chip.append(loadButton, removeButton);
    chipList.append(chip);
  });
}

function removeSavedCity(index) {
  const [removed] = savedCities.splice(index, 1);
  storeSavedCities();
  updateSaveButton();
  showMessage(`Removed ${removed.name} from saved cities.`);

  // Keep the keyboard somewhere sensible: the next chip, or the star.
  const nextChip = chipList.querySelectorAll(".chip-load")[Math.min(index, savedCities.length - 1)];
  (nextChip || saveButton).focus();
}

// Fills the star when the city on screen is already saved.
// Also redraws the chips and the settings count, so every change goes through here.
function updateSaveButton() {
  renderSavedCities();
  savedCount.textContent = `${savedCities.length} saved`;
  clearSavedButton.disabled = savedCities.length === 0;

  saveButton.disabled = !currentPlace;
  if (!currentPlace) return;

  const saved = isSaved(currentPlace);
  saveButton.setAttribute("aria-pressed", saved);
  saveButton.setAttribute("aria-label", saved ? `Remove ${currentPlace.name} from saved cities` : `Save ${currentPlace.name}`);
  saveButton.title = saved ? "Remove from saved cities" : "Save city";
}

// Clicking the star saves the city, or removes it if it's already saved.
saveButton.addEventListener("click", () => {
  if (!currentPlace) return;

  if (isSaved(currentPlace)) {
    savedCities = savedCities.filter((city) => !isSamePlace(city, currentPlace));
    showMessage(`Removed ${currentPlace.name} from saved cities.`);
  } else {
    savedCities.push({ ...currentPlace });
    showMessage(`Saved ${currentPlace.name}.`);
  }

  storeSavedCities();
  console.log("Saved cities:", savedCities);
  updateSaveButton();
});

clearSavedButton.addEventListener("click", () => {
  const count = savedCities.length;
  if (!window.confirm(`Remove all ${count} saved cities?`)) return;

  savedCities = [];
  storeSavedCities();
  updateSaveButton();
  showMessage(`Removed ${count} saved ${count === 1 ? "city" : "cities"}.`);
});

// ---------------------------------------------------------------
// Search form
// ---------------------------------------------------------------

// "new york" -> "New York"
function formatCityName(text) {
  return text
    .toLowerCase()
    .split(" ")
    .filter((word) => word !== "")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  // Enter on a highlighted suggestion loads that exact place.
  if (activeIndex >= 0 && suggestions[activeIndex]) {
    chooseSuggestion(activeIndex);
    return;
  }
  hideSuggestions();

  const city = formatCityName(cityInput.value.trim());

  if (!city) {
    showMessage("Please enter a city name to search.", true);
    replayAnimation(searchForm, "is-error");
    cityInput.focus();
    return;
  }

  searchForm.classList.remove("is-error");
  loadCity(city);
});

// Clear the red outline as soon as the user starts typing.
cityInput.addEventListener("input", () => {
  searchForm.classList.remove("is-error");
});

// ---------------------------------------------------------------
// Search suggestions dropdown
// ---------------------------------------------------------------
const suggestionList = document.getElementById("suggestion-list");
let suggestions = []; // places shown in the dropdown
let activeIndex = -1; // the highlighted one (arrow keys), or -1
let suggestTimer = null; // waits until the user pauses typing
let suggestController = null; // cancels an old request when a new one starts

const PIN_ICON = '<svg class="suggestion-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const STAR_ICON = '<svg class="suggestion-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>';

function hideSuggestions() {
  suggestionList.hidden = true;
  suggestionList.innerHTML = "";
  suggestions = [];
  activeIndex = -1;
  cityInput.setAttribute("aria-expanded", "false");
  cityInput.removeAttribute("aria-activedescendant");
}

// Saved cities whose name starts with what was typed.
function savedMatches(query) {
  const q = query.toLowerCase();
  return savedCities
    .filter((city) => city.name.toLowerCase().startsWith(q))
    .map((city) => ({ ...city, isSaved: true }));
}

// Builds one dropdown row with DOM methods (city names come from the API,
// so we never put them into innerHTML).
function buildSuggestion(place, index, query) {
  const item = document.createElement("li");
  item.className = "suggestion";
  item.id = `suggestion-${index}`;
  item.setAttribute("role", "option");
  item.setAttribute("aria-selected", "false");
  item.insertAdjacentHTML("beforeend", place.isSaved ? STAR_ICON : PIN_ICON);

  // Highlight the letters the user typed: "Mum" + "bai".
  const name = place.isSaved ? place.name.split(",")[0] : place.name;
  const nameEl = document.createElement("span");
  nameEl.className = "suggestion-name";
  if (name.toLowerCase().startsWith(query.toLowerCase())) {
    const mark = document.createElement("mark");
    mark.textContent = name.slice(0, query.length);
    nameEl.append(mark, name.slice(query.length));
  } else {
    nameEl.textContent = name;
  }

  const placeEl = document.createElement("span");
  placeEl.className = "suggestion-place";
  placeEl.textContent = place.isSaved
    ? "Saved"
    : [place.admin1, place.country].filter(Boolean).join(", ");

  item.append(nameEl, placeEl);

  // mousedown + preventDefault keeps focus in the search box.
  item.addEventListener("mousedown", (event) => event.preventDefault());
  item.addEventListener("click", () => chooseSuggestion(index));
  return item;
}

function addNote(text) {
  const note = document.createElement("li");
  note.className = "suggestion-note";
  note.setAttribute("role", "presentation");
  note.textContent = text;
  suggestionList.append(note);
}

function renderSuggestions(places, query, note) {
  suggestions = places;
  activeIndex = -1;
  suggestionList.innerHTML = "";
  cityInput.removeAttribute("aria-activedescendant");

  places.forEach((place, index) => suggestionList.append(buildSuggestion(place, index, query)));
  if (note) addNote(note);

  const hasContent = places.length > 0 || Boolean(note);
  suggestionList.hidden = !hasContent;
  cityInput.setAttribute("aria-expanded", hasContent);
}

function highlight(index) {
  const items = suggestionList.querySelectorAll(".suggestion");
  items.forEach((item, i) => {
    item.classList.toggle("is-active", i === index);
    item.setAttribute("aria-selected", i === index);
  });
  activeIndex = index;
  if (index >= 0) {
    cityInput.setAttribute("aria-activedescendant", `suggestion-${index}`);
    items[index].scrollIntoView({ block: "nearest" });
  } else {
    cityInput.removeAttribute("aria-activedescendant");
  }
}

function chooseSuggestion(index) {
  const place = suggestions[index];
  hideSuggestions();
  loadPlace(place);
}

async function updateSuggestions(query) {
  if (suggestController) suggestController.abort();
  suggestController = new AbortController();

  const saved = savedMatches(query);

  try {
    const results = await searchCities(query, suggestController.signal);
    // The user kept typing while we waited: these results are old.
    if (cityInput.value.trim() !== query) return;

    // Saved cities first, then API results that aren't already saved.
    const fresh = results.filter((place) => !saved.some((city) => isSamePlace(city, place)));
    const places = [...saved, ...fresh].slice(0, 7);
    renderSuggestions(places, query, places.length ? "" : `No cities match "${query}"`);
  } catch (error) {
    if (error.name === "AbortError") return; // replaced by a newer request
    renderSuggestions(saved, query, "Couldn't load suggestions");
  }
}

cityInput.addEventListener("input", () => {
  const query = cityInput.value.trim();
  clearTimeout(suggestTimer);

  if (query.length === 0) {
    hideSuggestions();
    return;
  }

  // One letter: the API returns nothing, so show saved matches and a hint.
  if (query.length === 1) {
    if (suggestController) suggestController.abort();
    renderSuggestions(savedMatches(query), query, "Keep typing to search all cities…");
    return;
  }

  // Wait until the user pauses for 250 ms, so we don't send a request per key.
  suggestTimer = setTimeout(() => updateSuggestions(query), 250);
});

// Arrow keys move through the list, Escape closes it.
cityInput.addEventListener("keydown", (event) => {
  if (suggestionList.hidden || suggestions.length === 0) {
    if (event.key === "Escape") hideSuggestions();
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    highlight((activeIndex + 1) % suggestions.length);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    highlight(activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1);
  } else if (event.key === "Escape") {
    event.stopPropagation();
    hideSuggestions();
  }
});

// Clicking anywhere outside the search box closes the dropdown.
document.addEventListener("click", (event) => {
  if (!searchForm.contains(event.target)) hideSuggestions();
});

// ---------------------------------------------------------------
// Use my location (skips the geocoding step)
// ---------------------------------------------------------------
locateButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showMessage("Your browser can't share your location. Search for a city instead.", true);
    return;
  }

  setLoading(true);
  showMessage("Finding your location…");

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        const weather = await getWeather(latitude, longitude);
        showWeather({ name: "Your location", latitude, longitude }, weather);
      } catch (error) {
        console.error(error);
        showMessage(NETWORK_ERROR, true);
      } finally {
        setLoading(false);
      }
    },
    () => {
      setLoading(false);
      showMessage("Location access was blocked. Search for a city instead.", true);
    },
    { timeout: 10000 }
  );
});

// ---------------------------------------------------------------
// Rain radar map (Leaflet + Esri dark map + RainViewer radar, no keys)
// Layers, bottom to top: dark map -> rain radar -> city names.
// ---------------------------------------------------------------
const MAP_ZOOM = 7;
const RADAR_MAX_ZOOM = 7; // RainViewer's free radar stops at zoom 7
const radarTime = document.getElementById("radar-time");
let map = null;
let cityMarker = null;
let radarLayer = null;

function initMap() {
  // Leaflet comes from a CDN: if it didn't load (offline), show a message.
  if (typeof L === "undefined") {
    document.getElementById("map-fallback").hidden = false;
    return;
  }

  map = L.map("map", {
    zoomControl: true,
    scrollWheelZoom: false, // so scrolling the page doesn't zoom the map
    attributionControl: true,
  }).setView([20, 78], 4);
  map.attributionControl.setPrefix(false); // shorter credit line

  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas";

  // Dark map without names.
  L.tileLayer(`${ESRI}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 12,
    zIndex: 1,
    attribution:
      'Map &copy; <a href="https://www.esri.com">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors | Radar <a href="https://www.rainviewer.com">RainViewer</a>',
  }).addTo(map);

  // City and country names, drawn above the radar so they stay readable.
  L.tileLayer(`${ESRI}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 12,
    zIndex: 3,
  }).addTo(map);

  loadRadar();
  setInterval(loadRadar, 10 * 60 * 1000); // radar updates every 10 minutes
}

// Gets the newest radar picture and lays it over the map.
async function loadRadar() {
  if (!map) return;
  try {
    const response = await fetch("https://api.rainviewer.com/public/weather-maps.json");
    if (!response.ok) throw new Error(`Radar request failed: ${response.status}`);
    const data = await response.json();
    const latest = data.radar.past[data.radar.past.length - 1];

    const layer = L.tileLayer(`${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`, {
      opacity: 0.75,
      zIndex: 2, // between the map and the names
      maxNativeZoom: RADAR_MAX_ZOOM, // stretch the zoom-7 picture when zoomed in
      maxZoom: 12,
    });
    layer.addTo(map);
    if (radarLayer) map.removeLayer(radarLayer);
    radarLayer = layer;

    const time = new Date(latest.time * 1000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    radarTime.textContent = `Live · ${time}`;
  } catch (error) {
    console.error(error);
    radarTime.textContent = "Radar unavailable";
  }
}

// Moves the map to the city on screen and puts a labelled pin on it.
function updateMap(place) {
  if (!map || !place) return;
  const position = [place.latitude, place.longitude];
  const label = place.name.split(",")[0]; // "Pune, India" -> "Pune"

  if (!cityMarker) {
    cityMarker = L.circleMarker(position, {
      radius: 6,
      color: "#ffffff",
      weight: 2,
      fillColor: "#f5b041",
      fillOpacity: 1,
    }).addTo(map);
  }
  cityMarker.setLatLng(position);
  cityMarker.unbindTooltip();
  // A text node (not a string) so the city name is never read as HTML.
  cityMarker.bindTooltip(document.createTextNode(label), { permanent: true, direction: "top", offset: [0, -8], className: "city-label" });
  // Jump straight there: animating across the world shows stretched,
  // blurry labels for a moment.
  map.setView(position, MAP_ZOOM, { animate: false });
}

// ---------------------------------------------------------------
// Full-screen map (sidebar Map button and the ⤢ button on the map)
// ---------------------------------------------------------------
const mapCard = document.getElementById("map-card");
const mapBackdrop = document.getElementById("map-backdrop");
const mapCloseButton = document.getElementById("map-close");
const mapTitle = document.getElementById("map-expanded-title");
let mapOpener = null; // the button that opened it, so focus can go back

function isMapExpanded() {
  return mapCard.classList.contains("is-expanded");
}

function openFullMap(opener) {
  closePanel();
  mapOpener = opener;
  mapTitle.textContent = currentPlace ? `Rain Radar · ${currentPlace.name}` : "Rain Radar";

  mapCard.classList.add("is-expanded");
  mapCard.setAttribute("role", "dialog");
  mapCard.setAttribute("aria-modal", "true");
  mapCard.setAttribute("aria-labelledby", "map-expanded-title");
  mapBackdrop.hidden = false;
  document.body.style.overflow = "hidden"; // stop the page scrolling behind it

  if (map) {
    map.scrollWheelZoom.enable(); // the wheel can zoom here: nothing to scroll
    map.invalidateSize(); // tell Leaflet its box got bigger
    if (currentPlace) map.setView([currentPlace.latitude, currentPlace.longitude], map.getZoom(), { animate: false });
  }
  mapCloseButton.focus();
}

function closeFullMap() {
  if (!isMapExpanded()) return;
  mapCard.classList.remove("is-expanded");
  mapCard.removeAttribute("role");
  mapCard.removeAttribute("aria-modal");
  mapCard.removeAttribute("aria-labelledby");
  mapBackdrop.hidden = true;
  document.body.style.overflow = "";

  if (map) {
    map.scrollWheelZoom.disable();
    map.invalidateSize();
    if (currentPlace) map.setView([currentPlace.latitude, currentPlace.longitude], map.getZoom(), { animate: false });
  }
  if (mapOpener) mapOpener.focus();
  mapOpener = null;
}

document.querySelectorAll("[data-open-map]").forEach((button) => {
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openFullMap(button);
  });
});
mapCloseButton.addEventListener("click", closeFullMap);
mapBackdrop.addEventListener("click", closeFullMap);

// While the full map is open, Escape closes it and Tab stays inside it.
document.addEventListener("keydown", (event) => {
  if (!isMapExpanded()) return;

  if (event.key === "Escape") {
    event.stopImmediatePropagation();
    closeFullMap();
  } else if (event.key === "Tab") {
    const focusable = [...mapCard.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter(
      (el) => el.offsetParent !== null
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

// ---------------------------------------------------------------
// Pop-up panels (alerts and settings)
// ---------------------------------------------------------------
const panelButtons = document.querySelectorAll("[data-panel]");
let openPanel = null; // the panel that is open, or null
let panelOpener = null; // the button that opened it, so focus can go back

// returnFocus: send the keyboard back to the button that opened the panel
// (wanted for Escape and the close button, not for a click elsewhere).
function closePanel(returnFocus = false) {
  if (!openPanel) return;
  openPanel.hidden = true;
  panelButtons.forEach((button) => button.setAttribute("aria-expanded", "false"));
  if (returnFocus && panelOpener) panelOpener.focus();
  openPanel = null;
  panelOpener = null;
}

function togglePanel(panelId, button) {
  const panel = document.getElementById(panelId);
  const wasOpen = openPanel === panel;
  closePanel();
  if (wasOpen) return; // clicking the same button again just closes it

  panel.hidden = false;
  document.querySelectorAll(`[data-panel="${panelId}"]`).forEach((b) => b.setAttribute("aria-expanded", "true"));
  openPanel = panel;
  panelOpener = button;
  panel.focus(); // so screen readers and the keyboard land inside it
}

panelButtons.forEach((button) => {
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    togglePanel(button.dataset.panel, button);
  });
});

document.querySelectorAll("[data-close-panel]").forEach((button) => {
  button.addEventListener("click", () => closePanel(true));
});

// Escape or a click outside the panel closes it.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closePanel(true);
});
document.addEventListener("click", (event) => {
  if (openPanel && !openPanel.contains(event.target)) closePanel();
});

// ---------------------------------------------------------------
// Sidebar: Home and Map jump to their part of the page
// ---------------------------------------------------------------
document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll("[data-nav]").forEach((other) => {
      other.classList.toggle("is-active", other === link);
      if (other === link) other.setAttribute("aria-current", "true");
      else other.removeAttribute("aria-current");
    });
  });
});

// ---------------------------------------------------------------
// Hourly forecast arrows
// ---------------------------------------------------------------
document.querySelectorAll("[data-scroll]").forEach((button) => {
  button.addEventListener("click", () => {
    const direction = Number(button.dataset.scroll);
    hourlyRow.scrollBy({ left: direction * hourlyRow.clientWidth * 0.6 });
  });
});

// ---------------------------------------------------------------
// Start: open where the user left off.
// ---------------------------------------------------------------
initMap();
savedCities = loadSavedCities();
updateSaveButton();

// Open with the unit the user picked last time (°C if none).
const storedUnit = readStored(UNIT_KEY);
unit = storedUnit === "F" ? "F" : "C";
updateToggle();

// Open on the last city viewed, or the default city the first time.
const lastPlace = readStored(LAST_PLACE_KEY);
if (isValidPlace(lastPlace)) {
  loadPlace(lastPlace);
} else {
  loadCity(DEFAULT_CITY);
}
