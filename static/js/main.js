// main.js: handles UI interactions, fetches /api/weather, geolocation, favorites, dark mode, chart

const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const locBtn = document.getElementById("locBtn");
const currentCard = document.getElementById("currentCard");
const locName = document.getElementById("locName");
const weatherIcon = document.getElementById("weatherIcon");
const tempEl = document.getElementById("temp");
const descEl = document.getElementById("desc");
const humidityEl = document.getElementById("humidity");
const windEl = document.getElementById("wind");
const tzEl = document.getElementById("tz");
const localTimeEl = document.getElementById("localTime");
const forecastList = document.getElementById("forecastList");
const saveFavBtn = document.getElementById("saveFav");
const favoritesEl = document.getElementById("favorites");
const darkToggle = document.getElementById("darkToggle");
let currentLocationName = null;
let currentCoords = null;

let chart = null;

function setDarkMode(enabled) {
  if (enabled) document.documentElement.classList.add("dark");
  else document.documentElement.classList.remove("dark");
  localStorage.setItem("dark", enabled ? "1" : "0");
}
darkToggle.addEventListener("change", (e) => setDarkMode(e.target.checked));
setDarkMode(localStorage.getItem("dark") === "1");
darkToggle.checked = localStorage.getItem("dark") === "1";

function formatLocalTime(str){
  return `Local: ${str}`;
}

function iconUrl(iconCode){
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
}

async function fetchWeather(params) {
  const url = new URL("/api/weather", window.location.origin);
  Object.entries(params).forEach(([k,v]) => url.searchParams.set(k,v));
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(()=>({message: res.statusText}));
    throw new Error(err.detail?.message || err.message || res.statusText);
  }
  return res.json();
}

function showForecast(forecastListData) {
  // We'll reduce the forecast to one entry per day near 12:00 if possible.
  const byDay = {};
  forecastListData.forEach(item => {
    const day = item.dt_txt.split(" ")[0];
    if (!byDay[day]) byDay[day] = [];
    byDay[day].push(item);
  });

  const daily = Object.keys(byDay).slice(0,5).map(day => {
    // pick the item nearest to 12:00
    const candidates = byDay[day];
    let pick = candidates.reduce((best, cur) => {
      const bestHour = parseInt(best.dt_txt.split(" ")[1].split(":")[0]);
      const curHour = parseInt(cur.dt_txt.split(" ")[1].split(":")[0]);
      return Math.abs(curHour - 12) < Math.abs(bestHour - 12) ? cur : best;
    }, candidates[0]);
    return pick;
  });

  forecastList.innerHTML = "";
  const temps = [];
  const labels = [];
  daily.forEach(item => {
    const el = document.createElement("div");
    el.className = "forecast-item";
    el.innerHTML = `
      <img src="${iconUrl(item.icon)}" width="48" height="48" />
      <div>
        <div class="font-medium">${item.dt_txt.split(" ")[0]}</div>
        <div class="text-sm">${item.description}</div>
      </div>
      <div class="ml-auto text-right">
        <div class="font-semibold">${item.temp_c}°C</div>
        <div class="text-xs">Wind ${item.wind_m_s} m/s</div>
      </div>
    `;
    forecastList.appendChild(el);
    temps.push(item.temp_c);
    labels.push(item.dt_txt.split(" ")[0]);
  });

  // Chart update
  const ctx = document.getElementById("trendChart").getContext("2d");
  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Temp (°C)",
        data: temps,
        fill: false,
        tension: 0.3,
      }]
    },
    options: {
      maintainAspectRatio: false
    }
  });
}

function renderCurrent(weather, location, local_time, timezone_offset) {
  currentLocationName = location.name;
  currentCoords = { lat: location.lat, lon: location.lon };

  locName.textContent = location.name;
  tempEl.textContent = `${weather.temp_c}°C`;
  descEl.textContent = `${weather.description}`;
  weatherIcon.src = iconUrl(weather.icon);
  humidityEl.textContent = `${weather.humidity}%`;
  windEl.textContent = `${weather.wind_m_s} m/s`;
  tzEl.textContent = `UTC ${timezone_offset >=0 ? '+' : ''}${timezone_offset/3600}h`;
  localTimeEl.textContent = formatLocalTime(local_time);
}

searchForm.addEventListener("submit", async (e)=>{
  e.preventDefault();
  const city = cityInput.value.trim();
  if (!city) return;
  try {
    const data = await fetchWeather({city});
    renderCurrent(data.current, data.location, data.local_time, data.timezone_offset);
    showForecast(data.forecast);
  } catch (err) {
    alert("Error fetching weather: " + err.message);
    console.error(err);
  }
});

locBtn.addEventListener("click", ()=>{
  if (!navigator.geolocation) {
    alert("Geolocation not supported by your browser.");
    return;
  }
  locBtn.disabled = true;
  locBtn.textContent = "Locating...";
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = pos.coords.latitude;
    const lon = pos.coords.longitude;
    try {
      const data = await fetchWeather({lat, lon});
      renderCurrent(data.current, data.location, data.local_time, data.timezone_offset);
      showForecast(data.forecast);
    } catch (err) {
      alert("Error fetching weather: " + err.message);
      console.error(err);
    } finally {
      locBtn.disabled = false;
      locBtn.textContent = "Use my location";
    }
  }, (err) => {
    alert("Geolocation error: " + err.message);
    locBtn.disabled = false;
    locBtn.textContent = "Use my location";
  }, { timeout: 10000 });
});

saveFavBtn.addEventListener("click", ()=>{
  if (!currentLocationName) return alert("No location to save yet.");
  let favs = JSON.parse(localStorage.getItem("favs") || "[]");
  if (!favs.includes(currentLocationName)) {
    favs.push(currentLocationName);
    localStorage.setItem("favs", JSON.stringify(favs));
    renderFavorites();
  }
});

function renderFavorites(){
  const favs = JSON.parse(localStorage.getItem("favs") || "[]");
  favoritesEl.innerHTML = "";
  favs.forEach(name => {
    const btn = document.createElement("button");
    btn.className = "px-3 py-1 bg-slate-200 dark:bg-slate-600 rounded";
    btn.textContent = name;
    btn.addEventListener("click", async () => {
      cityInput.value = name;
      searchForm.dispatchEvent(new Event('submit'));
    });
    favoritesEl.appendChild(btn);
  })
}
renderFavorites();

// Optionally: load a default city
(async function initDefault() {
  const defaultCity = "Douala";
  cityInput.value = defaultCity;
  try {
    const data = await fetchWeather({city: defaultCity});
    renderCurrent(data.current, data.location, data.local_time, data.timezone_offset);
    showForecast(data.forecast);
  } catch (e) {
    // ignore
  }
})();
