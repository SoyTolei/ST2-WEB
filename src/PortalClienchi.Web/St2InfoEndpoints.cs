using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using PortalClienchi.Web.Planillas;

namespace PortalClienchi.Web;

/// <summary>
/// Datos para los mensajes que rotan en el globo del blobatar: próximo feriado (Argentina y Chile)
/// y clima actual (Buenos Aires o Mar del Plata). Se consultan desde el servidor con cache, así los
/// navegadores no salen a internet y las fuentes reciben pocas consultas.
/// Fuentes (gratis, sin clave): ArgentinaDatos (feriados AR con puentes), Nager.Date (feriados CL),
/// Open-Meteo (clima) y, para el horóscopo, horoscope-app-api (inglés) traducido con MyMemory.
/// </summary>
public static class St2InfoEndpoints
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(6) };
    private static readonly TimeZoneInfo ArTz = ResolveArTz();
    private static readonly TimeSpan HolidaysTtl = TimeSpan.FromHours(12);
    private static readonly TimeSpan WeatherTtl = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan FailTtl = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan HoroscopeTtl = TimeSpan.FromHours(6);

    /// <summary>Signos que acepta la fuente (en inglés).</summary>
    private static readonly HashSet<string> Signs = new(StringComparer.OrdinalIgnoreCase)
    {
        "aries", "taurus", "gemini", "cancer", "leo", "virgo",
        "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
    };

    /// <summary>Largo máximo del horóscopo en el globo: se cortan oraciones enteras.</summary>
    public const int HoroscopeMaxChars = 170;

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
            var holidays = await HolidaysFromAsync(app.Logger, country, today, ct);
            var todayIso = today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var next = holidays.FirstOrDefault(h => string.CompareOrdinal(h.Fecha, todayIso) >= 0);
            if (next is null) return Results.Ok(new { pais = country, fecha = (string?)null });
            var date = DateOnly.ParseExact(next.Fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            return Results.Ok(new
            {
                pais = country,
                fecha = next.Fecha,
                nombre = next.Nombre,
                tipo = next.Tipo,
                dias = date.DayNumber - today.DayNumber,
                // Un puente turístico va pegado a un feriado: se dice cuál (p. ej. el 8/12).
                motivo = IsBridge(next) ? BridgeReason(next, holidays) : null,
                // Días seguidos sin trabajar desde el próximo (puente + feriado, Carnaval…).
                seguidos = ConsecutiveFrom(next, holidays)
                    .Select(h => new { fecha = h.Fecha, nombre = h.Nombre, puente = IsBridge(h) })
                    .ToList(),
            });
        });

        // Cumpleaños para el globo: hoy; los viernes, los del finde que viene; los lunes, los del
        // finde que pasó. Solo se devuelven esos (la lista completa no sale del servidor).
        app.MapGet("/api/info/cumples", (HttpContext ctx, AppAccessRepository access) =>
        {
            St2HttpCache.NoStore(ctx);
            var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, ArTz).DateTime);
            var wanted = new List<(DateOnly Day, string Cuando)> { (today, "hoy") };
            if (today.DayOfWeek == DayOfWeek.Friday)
            {
                wanted.Add((today.AddDays(1), "sabado"));
                wanted.Add((today.AddDays(2), "domingo"));
            }
            else if (today.DayOfWeek == DayOfWeek.Monday)
            {
                wanted.Add((today.AddDays(-2), "fue-sabado"));
                wanted.Add((today.AddDays(-1), "fue-domingo"));
            }

            // Lista base + lo cargado en ADMIN (que ya trae la lista como respaldo).
            var people = St2Birthdays.All.ToDictionary(
                e => e.Email, e => (Name: e.Name, MmDd: e.MmDd), StringComparer.OrdinalIgnoreCase);
            try
            {
                foreach (var rec in access.ListAll())
                {
                    if (string.IsNullOrWhiteSpace(rec.BirthdayMmDd)) continue;
                    var email = rec.Email.Trim().ToLowerInvariant();
                    var name = St2Birthdays.NameFor(email)
                        ?? (string.IsNullOrWhiteSpace(rec.DisplayName) ? NameFromEmail(email) : rec.DisplayName!.Trim());
                    people[email] = (name, rec.BirthdayMmDd!);
                }
            }
            catch (Exception ex)
            {
                app.Logger.LogWarning(ex, "No se pudieron leer los cumpleaños cargados en ADMIN");
            }

            var result = new List<object>();
            foreach (var (day, cuando) in wanted)
            {
                var mmdd = day.ToString("MM-dd", CultureInfo.InvariantCulture);
                foreach (var (email, person) in people.Where(p => p.Value.MmDd == mmdd).OrderBy(p => p.Value.Name))
                    result.Add(new { nombre = person.Name, email, cuando });
            }
            return Results.Ok(result);
        });

        // Horóscopo del día: se pide uno por signo y por día (Argentina) y se traduce una sola vez.
        app.MapGet("/api/info/horoscopo", async (HttpContext ctx, string? signo, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            if (signo is null || !Signs.Contains(signo)) return Results.BadRequest();
            var sign = signo.ToLowerInvariant();
            var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, ArTz).DateTime);
            var texto = await GetCachedAsync(
                $"horoscopo:{today:yyyy-MM-dd}:{sign}", HoroscopeTtl, () => FetchHoroscopeAsync(sign, ct), app.Logger, ct);
            return Results.Ok(new { texto });
        });

        app.MapGet("/api/info/clima", async (HttpContext ctx, string? ciudad, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            var key = ciudad is not null && Cities.ContainsKey(ciudad.ToLowerInvariant()) ? ciudad.ToLowerInvariant() : "caba";
            var weather = await GetCachedAsync($"clima:{key}", WeatherTtl, () => FetchWeatherAsync(key, ct), app.Logger, ct);
            return Results.Ok(weather ?? new { ciudad = Cities[key].Name, tempC = (double?)null });
        });
    }

    /// <summary>Feriados desde hace 3 días en adelante (este año y el que viene), ordenados.
    /// Los de hace unos días sirven para explicar un puente que viene después de un feriado.</summary>
    private static async Task<List<Holiday>> HolidaysFromAsync(ILogger logger, string country, DateOnly today, CancellationToken ct)
    {
        var all = new List<Holiday>();
        // Este año y el que viene: en diciembre el próximo feriado puede ser 1/1.
        foreach (var year in new[] { today.Year, today.Year + 1 })
        {
            if (await GetCachedAsync(
                    $"feriados:{country}:{year}", HolidaysTtl, () => FetchHolidaysAsync(country, year, ct), logger, ct)
                is List<Holiday> list)
            {
                all.AddRange(list);
            }
        }
        var from = today.AddDays(-3).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return all
            .Where(h => string.CompareOrdinal(h.Fecha, from) >= 0)
            .OrderBy(h => h.Fecha, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>El feriado dado y los que le siguen día tras día (sin huecos).</summary>
    private static List<Holiday> ConsecutiveFrom(Holiday first, List<Holiday> holidays)
    {
        var run = new List<Holiday> { first };
        var day = DateOnly.ParseExact(first.Fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        while (true)
        {
            var nextDay = day.AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var following = holidays.FirstOrDefault(h => h.Fecha == nextDay);
            if (following is null) break;
            run.Add(following);
            day = day.AddDays(1);
        }
        return run;
    }

    private static bool IsBridge(Holiday h) =>
        h.Tipo.Equals("puente", StringComparison.OrdinalIgnoreCase)
        || h.Nombre.Contains("puente", StringComparison.OrdinalIgnoreCase);

    /// <summary>El feriado de verdad que está a 1–3 días del puente (normalmente el día siguiente).</summary>
    private static string? BridgeReason(Holiday bridge, List<Holiday> holidays)
    {
        var day = DateOnly.ParseExact(bridge.Fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        return holidays
            .Where(h => !IsBridge(h))
            .Select(h => (h, gap: Math.Abs(DateOnly.ParseExact(h.Fecha, "yyyy-MM-dd", CultureInfo.InvariantCulture).DayNumber - day.DayNumber)))
            .Where(x => x.gap is >= 1 and <= 3)
            .OrderBy(x => x.gap)
            .Select(x => x.h.Nombre)
            .FirstOrDefault();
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
            + "&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min"
            + "&forecast_days=1&timezone=America%2FArgentina%2FBuenos_Aires";
        using var doc = await GetJsonAsync(url, ct);
        var current = doc.RootElement.GetProperty("current");
        var daily = doc.RootElement.GetProperty("daily");
        return new
        {
            ciudad = name,
            tempC = current.GetProperty("temperature_2m").GetDouble(),
            stC = current.GetProperty("apparent_temperature").GetDouble(),
            codigo = current.GetProperty("weather_code").GetInt32(),
            dia = current.GetProperty("is_day").GetInt32() == 1,
            maxC = daily.GetProperty("temperature_2m_max")[0].GetDouble(),
            minC = daily.GetProperty("temperature_2m_min")[0].GetDouble(),
        };
    }

    private static async Task<object?> FetchHoroscopeAsync(string sign, CancellationToken ct)
    {
        string english;
        using (var doc = await GetJsonAsync(
                   $"https://horoscope-app-api.vercel.app/api/v1/get-horoscope/daily?sign={Uri.EscapeDataString(sign)}&day=TODAY", ct))
        {
            english = doc.RootElement.GetProperty("data").GetProperty("horoscope").GetString() ?? "";
        }
        english = FirstSentences(english, HoroscopeMaxChars);
        if (english.Length == 0) throw new InvalidOperationException("Horóscopo vacío");

        using var tr = await GetJsonAsync(
            $"https://api.mymemory.translated.net/get?q={Uri.EscapeDataString(english)}&langpair=en|es-AR", ct);
        var root = tr.RootElement;
        if (root.TryGetProperty("responseStatus", out var status) && status.ValueKind == JsonValueKind.Number && status.GetInt32() != 200)
            throw new InvalidOperationException($"Traductor: {status.GetInt32()}");
        if (root.TryGetProperty("quotaFinished", out var quota) && quota.ValueKind == JsonValueKind.True)
            throw new InvalidOperationException("Traductor sin cuota");
        var spanish = root.GetProperty("responseData").GetProperty("translatedText").GetString()?.Trim() ?? "";
        // Si el traductor devuelve un aviso en mayúsculas (cuota, error) o nada, no sirve.
        if (spanish.Length == 0 || spanish.Contains("MYMEMORY", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Traducción inválida");
        return spanish;
    }

    /// <summary>Las primeras oraciones enteras que entran en <paramref name="max"/> caracteres (al menos una).</summary>
    public static string FirstSentences(string text, int max)
    {
        var sentences = Regex.Split(text.Trim(), @"(?<=[.!?])\s+").Where(s => s.Length > 0).ToList();
        if (sentences.Count == 0) return "";
        var result = sentences[0];
        foreach (var s in sentences.Skip(1))
        {
            if (result.Length + 1 + s.Length > max) break;
            result += " " + s;
        }
        return result;
    }

    /// <summary>"leonel.gallo@…" → "Leonel Gallo".</summary>
    private static string NameFromEmail(string email)
    {
        var local = email.Split('@')[0];
        return string.Join(' ', local.Split(['.', '_', '-'], StringSplitOptions.RemoveEmptyEntries)
            .Select(p => char.ToUpperInvariant(p[0]) + p[1..]));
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
