using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;

namespace PortalClienchi.Web;

/// <summary>
/// Datos para los mensajes que rotan en el globo del blobatar: próximo feriado (Argentina y Chile)
/// clima actual (Buenos Aires o Mar del Plata) y dólar oficial/blue. Se consultan desde el servidor con cache, así los
/// navegadores no salen a internet y las fuentes reciben pocas consultas.
/// Fuentes (gratis, sin clave): ArgentinaDatos (feriados AR con puentes), Nager.Date (feriados CL)
/// Open-Meteo (clima) y DolarApi (dólar).
/// </summary>
public static class St2InfoEndpoints
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(6) };
    private static readonly TimeZoneInfo ArTz = ResolveArTz();
    private static readonly TimeSpan HolidaysTtl = TimeSpan.FromHours(12);
    private static readonly TimeSpan WeatherTtl = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan DollarTtl = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan FailTtl = TimeSpan.FromMinutes(5);

    private static readonly Dictionary<string, (double Lat, double Lon, string Name)> Cities = new()
    {
        ["caba"] = (-34.6037, -58.3816, "Buenos Aires"),
        ["mdp"] = (-38.0055, -57.5426, "Mar del Plata"),
    };

    private sealed record Holiday(string Fecha, string Nombre, string Tipo);
    private sealed record CacheEntry(object? Value, DateTimeOffset Expires);

    private static readonly ConcurrentDictionary<string, CacheEntry> Cache = new();
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new();

    public static void MapSt2InfoEndpoints(this WebApplication app)
    {
        app.MapGet("/api/info/feriado", async (HttpContext ctx, string? pais, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            var country = string.Equals(pais, "CL", StringComparison.OrdinalIgnoreCase) ? "CL" : "AR";
            var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, ArTz).DateTime);
            var next = await NextHolidayAsync(app.Logger, country, today, ct);
            if (next is null) return Results.Ok(new { pais = country, fecha = (string?)null });
            var date = DateOnly.ParseExact(next.Fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            return Results.Ok(new
            {
                pais = country,
                fecha = next.Fecha,
                nombre = next.Nombre,
                tipo = next.Tipo,
                dias = date.DayNumber - today.DayNumber,
            });
        });

        app.MapGet("/api/info/dolar", async (HttpContext ctx, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            var dolar = await GetCachedAsync("dolar", DollarTtl, () => FetchDollarAsync(ct), app.Logger, ct);
            return Results.Ok(dolar ?? new { oficial = (object?)null, blue = (object?)null });
        });

        app.MapGet("/api/info/clima", async (HttpContext ctx, string? ciudad, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            var key = ciudad is not null && Cities.ContainsKey(ciudad.ToLowerInvariant()) ? ciudad.ToLowerInvariant() : "caba";
            var weather = await GetCachedAsync($"clima:{key}", WeatherTtl, () => FetchWeatherAsync(key, ct), app.Logger, ct);
            return Results.Ok(weather ?? new { ciudad = Cities[key].Name, tempC = (double?)null });
        });
    }

    private static async Task<Holiday?> NextHolidayAsync(ILogger logger, string country, DateOnly today, CancellationToken ct)
    {
        // Este año y el que viene: en diciembre el próximo feriado puede ser 1/1.
        foreach (var year in new[] { today.Year, today.Year + 1 })
        {
            var list = await GetCachedAsync(
                $"feriados:{country}:{year}", HolidaysTtl, () => FetchHolidaysAsync(country, year, ct), logger, ct) as List<Holiday>;
            var next = list?
                .Where(h => string.CompareOrdinal(h.Fecha, today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) >= 0)
                .OrderBy(h => h.Fecha, StringComparer.Ordinal)
                .FirstOrDefault();
            if (next is not null) return next;
        }
        return null;
    }

    private static async Task<object?> FetchHolidaysAsync(string country, int year, CancellationToken ct)
    {
        var list = new List<Holiday>();
        if (country == "AR")
        {
            using var doc = await GetJsonAsync($"https://api.argentinadatos.com/v1/feriados/{year}", ct);
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                list.Add(new Holiday(
                    item.GetProperty("fecha").GetString() ?? "",
                    item.GetProperty("nombre").GetString() ?? "Feriado",
                    item.TryGetProperty("tipo", out var tipo) ? tipo.GetString() ?? "" : ""));
            }
        }
        else
        {
            using var doc = await GetJsonAsync($"https://date.nager.at/api/v3/PublicHolidays/{year}/CL", ct);
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                // Solo los nacionales (los regionales traen "global": false).
                if (item.TryGetProperty("global", out var global) && global.ValueKind == JsonValueKind.False) continue;
                list.Add(new Holiday(
                    item.GetProperty("date").GetString() ?? "",
                    item.GetProperty("localName").GetString() ?? "Feriado",
                    ""));
            }
        }
        return list.Where(h => h.Fecha.Length == 10).ToList();
    }

    private static async Task<object?> FetchWeatherAsync(string key, CancellationToken ct)
    {
        var (lat, lon, name) = Cities[key];
        var url = "https://api.open-meteo.com/v1/forecast"
            + $"?latitude={lat.ToString(CultureInfo.InvariantCulture)}&longitude={lon.ToString(CultureInfo.InvariantCulture)}"
            + "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min"
            + "&forecast_days=1&timezone=America%2FArgentina%2FBuenos_Aires";
        using var doc = await GetJsonAsync(url, ct);
        var current = doc.RootElement.GetProperty("current");
        var daily = doc.RootElement.GetProperty("daily");
        return new
        {
            ciudad = name,
            tempC = current.GetProperty("temperature_2m").GetDouble(),
            codigo = current.GetProperty("weather_code").GetInt32(),
            dia = current.GetProperty("is_day").GetInt32() == 1,
            maxC = daily.GetProperty("temperature_2m_max")[0].GetDouble(),
            minC = daily.GetProperty("temperature_2m_min")[0].GetDouble(),
        };
    }

    private static async Task<object?> FetchDollarAsync(CancellationToken ct)
    {
        async Task<object> Quote(string casa)
        {
            using var doc = await GetJsonAsync($"https://dolarapi.com/v1/dolares/{casa}", ct);
            var root = doc.RootElement;
            return new
            {
                compra = root.GetProperty("compra").GetDouble(),
                venta = root.GetProperty("venta").GetDouble(),
            };
        }

        var oficial = Quote("oficial");
        var blue = Quote("blue");
        return new { oficial = await oficial, blue = await blue };
    }

    private static async Task<JsonDocument> GetJsonAsync(string url, CancellationToken ct)
    {
        using var response = await Http.GetAsync(url, ct);
        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
    }

    /// <summary>Cache en memoria por clave; un solo pedido a la vez por clave; si falla, reintenta en 5 min.</summary>
    private static async Task<object?> GetCachedAsync(
        string key, TimeSpan ttl, Func<Task<object?>> fetch, ILogger logger, CancellationToken ct)
    {
        if (Cache.TryGetValue(key, out var hit) && hit.Expires > DateTimeOffset.UtcNow) return hit.Value;
        var gate = Gates.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
            if (Cache.TryGetValue(key, out hit) && hit.Expires > DateTimeOffset.UtcNow) return hit.Value;
            try
            {
                var value = await fetch();
                Cache[key] = new CacheEntry(value, DateTimeOffset.UtcNow + ttl);
                return value;
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning(ex, "No se pudo actualizar {Key} para el globo del blobatar", key);
                // Si había un dato viejo, se sigue usando hasta el próximo intento.
                var stale = hit?.Value;
                Cache[key] = new CacheEntry(stale, DateTimeOffset.UtcNow + FailTtl);
                return stale;
            }
        }
        finally
        {
            gate.Release();
        }
    }

    private static TimeZoneInfo ResolveArTz()
    {
        foreach (var id in new[] { "America/Argentina/Buenos_Aires", "Argentina Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
        }
        return TimeZoneInfo.CreateCustomTimeZone("ART", TimeSpan.FromHours(-3), "ART", "ART");
    }
}
