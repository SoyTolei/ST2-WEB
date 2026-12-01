using System.Text.Json;

namespace PortalClienchi.Web;

/// <summary>
/// Temperatura actual de Buenos Aires (Open-Meteo, sin clave) para la bola de nieve de diciembre:
/// con más de 30 °C se muestra la bola que se derrite. Se consulta desde el servidor y se guarda
/// 20 minutos, así los navegadores no salen a internet y el servicio recibe una consulta cada tanto.
/// </summary>
public static class St2WeatherEndpoints
{
    public const double HotThresholdC = 30;

    private const string OpenMeteoUrl =
        "https://api.open-meteo.com/v1/forecast?latitude=-34.6037&longitude=-58.3816"
        + "&current=temperature_2m&timezone=America%2FArgentina%2FBuenos_Aires";

    private static readonly TimeSpan CacheOk = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan CacheFail = TimeSpan.FromMinutes(5);
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(5) };
    private static readonly SemaphoreSlim Gate = new(1, 1);

    private static double? _tempC;
    private static DateTimeOffset _expires = DateTimeOffset.MinValue;

    public static void MapSt2WeatherEndpoints(this WebApplication app)
    {
        app.MapGet("/api/clima/buenos-aires", async (HttpContext ctx, CancellationToken ct) =>
        {
            St2HttpCache.NoStore(ctx);
            var temp = await GetTemperatureAsync(app.Logger, ct);
            return Results.Ok(new
            {
                tempC = temp,
                hot = temp is > HotThresholdC,
            });
        });
    }

    private static async Task<double?> GetTemperatureAsync(ILogger logger, CancellationToken ct)
    {
        if (DateTimeOffset.UtcNow < _expires) return _tempC;
        await Gate.WaitAsync(ct);
        try
        {
            if (DateTimeOffset.UtcNow < _expires) return _tempC;
            try
            {
                using var response = await Http.GetAsync(OpenMeteoUrl, ct);
                response.EnsureSuccessStatusCode();
                await using var stream = await response.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                _tempC = doc.RootElement.GetProperty("current").GetProperty("temperature_2m").GetDouble();
                _expires = DateTimeOffset.UtcNow + CacheOk;
            }
            catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
            {
                // Sin dato: bola de siempre. Se reintenta en unos minutos.
                logger.LogWarning(ex, "No se pudo leer la temperatura de Buenos Aires");
                _tempC = null;
                _expires = DateTimeOffset.UtcNow + CacheFail;
            }
            return _tempC;
        }
        finally
        {
            Gate.Release();
        }
    }
}
