// Starter script for the Weather App.
// Real API fetching and dynamic card updates will be plugged in here later.

const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const statusMessage = document.getElementById("status-message");

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const city = cityInput.value.trim();

  if (!city) {
    statusMessage.textContent = "Please enter a city name to search.";
    cityInput.focus();
    return;
  }

  // Placeholder feedback until the live weather API is connected.
  statusMessage.textContent = `Search ready for "${city}" — connect a weather API in script.js to load live data.`;
});

// Hourly forecast arrows
const hourlyRow = document.getElementById("hourly-row");

document.querySelectorAll("[data-scroll]").forEach((button) => {
  button.addEventListener("click", () => {
    const direction = Number(button.dataset.scroll);
    hourlyRow.scrollBy({ left: direction * hourlyRow.clientWidth * 0.6 });
  });
});
