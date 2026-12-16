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

// Coordinates -> raw forecast JSON from Open-Meteo.
async function getWeather(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,relative_humidity_2m",
    hourly: "temperature_2m,weather_code",
    forecast_hours: 9,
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
      description: getWeatherDescription(current.weather_code),
      humidity: current.relative_humidity_2m,
      windSpeed: Math.round(current.wind_speed_10m),
      windDirection: getWindDirection(current.wind_direction_10m),
      uvIndex: daily.uv_index_max[0],
      sunrise: daily.sunrise[0],
      sunset: daily.sunset[0],
    },
    hourly: weather.hourly.time.map((time, i) => ({
      time: i === 0 ? "Now" : new Date(time).toLocaleTimeString("en-IN", { hour: "numeric" }),
      temp: weather.hourly.temperature_2m[i],
      condition: weather.hourly.weather_code[i],
    })),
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
function getWeatherEmoji(code) {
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

// Groups weather codes into the page background themes.
function getConditionTheme(code) {
  if (code <= 1) return "sunny";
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
const hourlyRow = document.getElementById("hourly-row");
const forecastList = document.getElementById("forecast-list");
const mapCity = document.getElementById("map-city");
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
  mapCity.textContent = data.city.split(",")[0]; // "Pune, India" -> "Pune"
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
  iconText.textContent = getWeatherEmoji(data.condition);
  feelsText.textContent = `${displayTemp(data.feelsLike)}°`;
  humidityText.textContent = `${data.humidity}%`;
  windText.textContent = `${data.windSpeed} km/h ${data.windDirection}`;

  document.body.dataset.theme = getConditionTheme(data.condition);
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
  uvValue.textContent = Math.round(uv);
  uvLabel.textContent = getUvLabel(uv);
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
  hourlyRow.innerHTML = hours
    .map(
      (hour, index) => `
        <article class="hour-card ${index === 0 ? "is-now" : ""}">
          <h3 class="hour-time">${hour.time}</h3>
          <span class="hour-icon" role="img" aria-label="${getWeatherDescription(hour.condition)}">${getWeatherEmoji(hour.condition)}</span>
          <p class="hour-temp">${displayTemp(hour.temp)}°</p>
        </article>`
    )
    .join("");
}

function renderForecast(days) {
  // The coldest and warmest values of the week set the ends of every bar.
  const weekMin = Math.min(...days.map((day) => day.min));
  const weekMax = Math.max(...days.map((day) => day.max));
  const range = weekMax - weekMin || 1;

  forecastList.innerHTML = days
    .map((day, index) => {
      // Adding T00:00:00 makes the date local time, so the day name doesn't shift.
      const dayName =
        index === 0
          ? "Today"
          : new Date(`${day.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" });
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

function renderAll() {
  if (!weatherData) return; // nothing loaded yet

  renderCurrent(weatherData.current);
  renderUv(weatherData.current.uvIndex);
  renderSun(weatherData.current);
  renderHourly(weatherData.hourly);
  renderForecast(weatherData.daily);
}

// ---------------------------------------------------------------
// °C / °F toggle
// ---------------------------------------------------------------
const unitToggle = document.getElementById("unit-toggle");

function updateToggle() {
  unitToggle.querySelectorAll(".unit-option").forEach((option) => {
    option.classList.toggle("is-active", option.dataset.unit === unit);
  });
  unitToggle.setAttribute("aria-label", `Temperatures in °${unit}. Switch unit`);
}

unitToggle.addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  updateToggle();
  renderAll();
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
  renderAll();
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
    console.error(error);
    showMessage(NETWORK_ERROR, true);
    // If nothing has loaded yet, don't leave the card saying "Loading…".
    if (!weatherData) conditionText.textContent = "Weather unavailable";
  } finally {
    // Runs whether the request worked or failed.
    setLoading(false);
  }
}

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
        showWeather({ name: "Your location" }, weather);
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
// Hourly forecast arrows
// ---------------------------------------------------------------
document.querySelectorAll("[data-scroll]").forEach((button) => {
  button.addEventListener("click", () => {
    const direction = Number(button.dataset.scroll);
    hourlyRow.scrollBy({ left: direction * hourlyRow.clientWidth * 0.6 });
  });
});

// ---------------------------------------------------------------
// Start: load a real city straight away.
// ---------------------------------------------------------------
updateToggle();
loadCity(DEFAULT_CITY);
