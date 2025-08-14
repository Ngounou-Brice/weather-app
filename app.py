import requests
from datetime import datetime, timedelta
from flask import Flask, render_template, request, jsonify, abort

# ---- Directly set your API key here ----
API_KEY = "231397297c1da7f2c02feddbd955848a"

app = Flask(__name__, static_folder="static", template_folder="templates")


def kelvin_to_celsius(k):
    return round(k - 273.15, 1)


def build_local_time(timezone_offset_seconds):
    # timezone_offset_seconds is seconds offset from UTC for location.
    dt = datetime.utcnow() + timedelta(seconds=timezone_offset_seconds)
    return dt.strftime("%Y-%m-%d %H:%M:%S")


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/weather")
def api_weather():
    """
    Query parameters:
      - city=<city name> OR
      - lat=<latitude>&lon=<longitude>
    Returns combined current weather + 5-day forecast (sample points).
    """
    city = request.args.get("city")
    lat = request.args.get("lat")
    lon = request.args.get("lon")

    session = requests.Session()
    base_current = "https://api.openweathermap.org/data/2.5/weather"
    base_forecast = "https://api.openweathermap.org/data/2.5/forecast"

    params_current = {"appid": API_KEY}
    params_forecast = {"appid": API_KEY}

    if city:
        params_current["q"] = city
        params_forecast["q"] = city
    elif lat and lon:
        params_current["lat"] = lat
        params_current["lon"] = lon
        params_forecast["lat"] = lat
        params_forecast["lon"] = lon
    else:
        return abort(400, description="Provide ?city=... or ?lat=...&lon=...")

    # Current weather
    r1 = session.get(base_current, params=params_current, timeout=10)
    if r1.status_code != 200:
        return jsonify({"ok": False, "error": "current_weather_fetch_failed", "detail": r1.json()}), r1.status_code
    current = r1.json()

    # Forecast
    r2 = session.get(base_forecast, params=params_forecast, timeout=10)
    if r2.status_code != 200:
        # still return current but indicate forecast failure
        return jsonify({"ok": False, "error": "forecast_fetch_failed", "detail": r2.json()}), r2.status_code
    forecast = r2.json()

    # Build response
    timezone_offset = current.get("timezone", 0)  # seconds
    local_time = build_local_time(timezone_offset)
    weather_obj = {
        "ok": True,
        "location": {
            "name": f"{current.get('name')}, {current.get('sys', {}).get('country')}",
            "lat": current.get("coord", {}).get("lat"),
            "lon": current.get("coord", {}).get("lon"),
        },
        "current": {
            "temp_c": kelvin_to_celsius(current["main"]["temp"]),
            "humidity": current["main"]["humidity"],
            "wind_m_s": current["wind"]["speed"],
            "condition": current["weather"][0]["main"],
            "description": current["weather"][0]["description"],
            "icon": current["weather"][0]["icon"],
        },
        "local_time": local_time,
        "timezone_offset": timezone_offset,
        "forecast": [],
    }

    # Forecast: take all entries (3-hour intervals)
    for item in forecast.get("list", []):
        weather_point = {
            "dt": item.get("dt"),
            "dt_txt": item.get("dt_txt"),
            "temp_c": kelvin_to_celsius(item["main"]["temp"]),
            "condition": item["weather"][0]["main"],
            "description": item["weather"][0]["description"],
            "icon": item["weather"][0]["icon"],
            "wind_m_s": item["wind"]["speed"],
            "humidity": item["main"]["humidity"],
        }
        weather_obj["forecast"].append(weather_point)

    return jsonify(weather_obj)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
