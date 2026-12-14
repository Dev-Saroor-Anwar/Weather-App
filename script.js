// ---------------------------------------------------------------
// Sample data
// All temperatures are stored in Celsius. We only convert to
// Fahrenheit when rendering, so the stored values never drift.
// ---------------------------------------------------------------
const sampleWeather = {
  current: {
    city: "Seattle, WA",
    date: "2026-01-02T10:15:00",
    temp: 16,
    feelsLike: 14,
    condition: "storm",
    description: "Passing Storm",
    humidity: 72,
    windSpeed: 14,
    windDirection: "NW",
  },
  hourly: [
    { time: "Now", temp: 16, condition: "storm" },
    { time: "11 AM", temp: 16, condition: "rain" },
    { time: "12 PM", temp: 17, condition: "showers" },
    { time: "1 PM", temp: 18, condition: "partly-cloudy" },
    { time: "2 PM", temp: 18, condition: "partly-cloudy" },
    { time: "3 PM", temp: 17, condition: "mostly-sunny" },
    { time: "4 PM", temp: 16, condition: "mostly-sunny" },
    { time: "5 PM", temp: 14, condition: "cloudy" },
    { time: "6 PM", temp: 13, condition: "cloudy" },
  ],
  daily: [
    { date: "2026-01-02", min: 11, max: 18, condition: "storm" },
    { date: "2026-01-03", min: 14, max: 24, condition: "sunny" },
    { date: "2026-01-04", min: 13, max: 22, condition: "partly-cloudy" },
    { date: "2026-01-05", min: 10, max: 17, condition: "rain" },
    { date: "2026-01-06", min: 9, max: 15, condition: "cloudy" },
    { date: "2026-01-07", min: 11, max: 19, condition: "windy" },
    { date: "2026-01-08", min: 13, max: 23, condition: "mostly-sunny" },
  ],
};

// "C" or "F" — changed by the toggle button in the header.
let unit = "C";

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

function getWeatherEmoji(condition) {
  const emojis = {
    sunny: "☀️",
    "mostly-sunny": "🌤️",
    "partly-cloudy": "⛅",
    cloudy: "☁️",
    rain: "🌧️",
    showers: "🌦️",
    storm: "⛈️",
    snow: "❄️",
    windy: "🌬️",
  };
  return emojis[condition] || "🌡️";
}

// Readable label for a condition, e.g. "partly-cloudy" -> "Partly cloudy".
function formatCondition(condition) {
  const text = condition.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Groups conditions into the few page themes used by the stretch goal.
function getConditionTheme(condition) {
  if (condition === "sunny" || condition === "mostly-sunny") return "sunny";
  if (condition === "rain" || condition === "showers" || condition === "storm") return "rainy";
  return "cloudy";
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

function renderCurrent(data) {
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
  iconText.textContent = getWeatherEmoji(data.condition);
  feelsText.textContent = `${displayTemp(data.feelsLike)}°`;
  humidityText.textContent = `${data.humidity}%`;
  windText.textContent = `${data.windSpeed} km/h ${data.windDirection}`;

  document.body.dataset.theme = getConditionTheme(data.condition);
}

function renderHourly(hours) {
  hourlyRow.innerHTML = hours
    .map(
      (hour, index) => `
        <article class="hour-card ${index === 0 ? "is-now" : ""}">
          <h3 class="hour-time">${hour.time}</h3>
          <span class="hour-icon" role="img" aria-label="${formatCondition(hour.condition)}">${getWeatherEmoji(hour.condition)}</span>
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
          <span class="daily-icon" role="img" aria-label="${formatCondition(day.condition)}">${getWeatherEmoji(day.condition)}</span>
          <span class="daily-min">${displayTemp(day.min)}°</span>
          <span class="daily-bar"><i style="left: ${left}%; right: ${right}%"></i></span>
          <span class="daily-max">${displayTemp(day.max)}°</span>
        </li>`;
    })
    .join("");
}

function renderAll() {
  renderCurrent(sampleWeather.current);
  renderHourly(sampleWeather.hourly);
  renderForecast(sampleWeather.daily);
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
// Search form
// ---------------------------------------------------------------
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchButton = document.getElementById("search-submit");
const statusMessage = document.getElementById("status-message");
const currentCard = document.querySelector(".current-card");

// "new york" -> "New York"
function formatCityName(text) {
  return text
    .toLowerCase()
    .split(" ")
    .filter((word) => word !== "")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Removes and re-adds a class so its CSS animation plays again.
function replayAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth; // forces the browser to notice the removal
  element.classList.add(className);
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const city = formatCityName(cityInput.value.trim());

  if (!city) {
    statusMessage.textContent = "Please enter a city name to search.";
    statusMessage.classList.add("is-error");
    replayAnimation(searchForm, "is-error");
    cityInput.focus();
    return;
  }

  searchForm.classList.remove("is-error");
  searchForm.classList.add("is-loading");
  searchButton.disabled = true;
  statusMessage.classList.remove("is-error");
  statusMessage.textContent = `Searching for ${city}…`;

  // No API yet: wait a moment so the search feels real,
  // then show the typed city on the card.
  setTimeout(() => {
    sampleWeather.current.city = city;
    renderCurrent(sampleWeather.current);

    searchForm.classList.remove("is-loading");
    searchButton.disabled = false;
    statusMessage.textContent = `Showing sample weather for ${city}.`;
    cityInput.value = "";
    replayAnimation(currentCard, "is-updated");
  }, 700);
});

// Clear the red outline as soon as the user starts typing.
cityInput.addEventListener("input", () => {
  searchForm.classList.remove("is-error");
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

// First render
updateToggle();
renderAll();
