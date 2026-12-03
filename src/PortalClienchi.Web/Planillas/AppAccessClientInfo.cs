using System.Net;
using System.Net.Sockets;
using System.Text.RegularExpressions;

namespace PortalClienchi.Web.Planillas;

public static class AppAccessClientInfo
{
    public const int MaxHintLength = 160;
    public const int MaxUserAgentLength = 512;
    public const int MaxHostLength = 200;
    public const int MaxDeviceIdLength = 32;

    public static string? GetClientIp(HttpContext ctx)
    {
        var forwarded = ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault();
        if (!string.IsNullOrWhiteSpace(forwarded))
        {
            var first = forwarded.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault();
            if (IsUsableIp(first))
                return first;
        }

        var realIp = ctx.Request.Headers["X-Real-IP"].FirstOrDefault();
        if (IsUsableIp(realIp))
            return realIp;

        var remote = ctx.Connection.RemoteIpAddress;
        if (remote is null)
            return null;

        if (remote.IsIPv4MappedToIPv6)
            remote = remote.MapToIPv4();

        return remote.ToString();
    }

    /// <summary>Cookie propia del servidor con el id del navegador (sobrevive a que se borre el localStorage).</summary>
    public const string DeviceCookieName = "st2_device";
    private static readonly TimeSpan DeviceCookieLifetime = TimeSpan.FromDays(730);

    /// <summary>
    /// Id estable del navegador: manda la cookie del servidor; si no hay, se adopta el id que trae
    /// el navegador y se guarda en la cookie. Así un mismo Edge o Chrome no aparece
    /// como equipo nuevo cada vez que se limpia el almacenamiento local.
    /// </summary>
    public static string? ResolveStableDeviceId(HttpContext? ctx, string? clientDeviceId, string? hint)
    {
        var fromClient = ResolveDeviceId(clientDeviceId, hint);
        if (ctx is null)
            return fromClient;

        if (ctx.Request.Cookies.TryGetValue(DeviceCookieName, out var raw))
        {
            var fromCookie = NormalizeDeviceId(raw);
            if (fromCookie is not null)
                return fromCookie;
        }

        // Sin cookie ni id del navegador (p. ej. la consulta de sesión al cargar): no inventar uno,
        // así el primer heartbeat adopta el id que ya tenía y el historial sigue siendo el mismo.
        if (fromClient is null)
            return null;

        var id = fromClient;
        if (!ctx.Response.HasStarted)
        {
            var secure = ctx.Request.IsHttps
                || string.Equals(ctx.Request.Headers["X-Forwarded-Proto"], "https", StringComparison.OrdinalIgnoreCase);
            ctx.Response.Cookies.Append(DeviceCookieName, id, new CookieOptions
            {
                HttpOnly = true,
                Secure = secure,
                SameSite = SameSiteMode.Lax,
                Path = "/",
                MaxAge = DeviceCookieLifetime,
                IsEssential = true,
            });
        }
        return id;
    }

    public static string? GetUserAgent(HttpContext ctx)
    {
        var ua = ctx.Request.Headers.UserAgent.ToString().Trim();
        if (ua.Length == 0)
            return null;
        return ua.Length <= MaxUserAgentLength ? ua : ua[..MaxUserAgentLength];
    }

    public static string? NormalizeClientHint(string? hint)
    {
        var value = (hint ?? "").Trim();
        if (value.Length == 0)
            return null;
        return value.Length <= MaxHintLength ? value : value[..MaxHintLength];
    }

    public static string? NormalizeDeviceId(string? deviceId)
    {
        var value = (deviceId ?? "").Trim().ToLowerInvariant();
        if (value.Length == 0)
            return null;

        // Solo id alfanumérico corto (evita basura del cliente).
        if (!Regex.IsMatch(value, "^[a-z0-9-]{6,32}$"))
            return null;

        return value.Length <= MaxDeviceIdLength ? value : value[..MaxDeviceIdLength];
    }

    /// <summary>Extrae id:xxxxxxxx del hint del cliente si vino embebido.</summary>
    public static string? ExtractDeviceFromHint(string? hint)
    {
        if (string.IsNullOrWhiteSpace(hint))
            return null;

        var m = Regex.Match(hint, @"\bid:([a-z0-9-]{6,32})\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        return m.Success ? NormalizeDeviceId(m.Groups[1].Value) : null;
    }

    public static string? ResolveDeviceId(string? deviceId, string? hint) =>
        NormalizeDeviceId(deviceId) ?? ExtractDeviceFromHint(hint);

    /// <summary>Nombre del navegador para la columna Equipo (sin versión).</summary>
    public static string? SummarizeBrowser(string? userAgent)
    {
        if (string.IsNullOrWhiteSpace(userAgent))
            return null;

        var ua = userAgent.Trim();

        // Orden importa: Edge/Opera/Chrome comparten "Chrome/" en el UA.
        if (Regex.IsMatch(ua, "Edg(?:e|A|iOS)?/", RegexOptions.IgnoreCase))
            return "Edge";
        if (Regex.IsMatch(ua, "OPR/", RegexOptions.IgnoreCase))
            return "Opera";
        if (Regex.IsMatch(ua, "Firefox/", RegexOptions.IgnoreCase))
            return "Firefox";
        if (Regex.IsMatch(ua, "CriOS/", RegexOptions.IgnoreCase))
            return "Chrome";
        if (ua.Contains("Chrome/", StringComparison.Ordinal) && !ua.Contains("Chromium", StringComparison.Ordinal))
            return "Chrome";
        if (ua.Contains("Safari/", StringComparison.Ordinal) && Regex.IsMatch(ua, "Version/", RegexOptions.IgnoreCase))
            return "Safari";

        return null;
    }

    public static string? TryResolveHost(string? ip)
    {
        if (!IsUsableIp(ip) || IsPrivateLoopback(ip!))
            return null;

        try
        {
            var entry = Dns.GetHostEntry(ip!);
            var host = entry.HostName?.Trim();
            if (string.IsNullOrWhiteSpace(host) || string.Equals(host, ip, StringComparison.OrdinalIgnoreCase))
                return null;

            return host.Length <= MaxHostLength ? host : host[..MaxHostLength];
        }
        catch
        {
            return null;
        }
    }

    public static string BuildDisplayLabel(
        string? host,
        string? hint,
        string? ip,
        string? deviceId = null,
        string? browser = null)
    {
        var deviceShort = ShortDevice(deviceId);
        var browserLabel = (browser ?? "").Trim();

        if (!string.IsNullOrWhiteSpace(browserLabel) && !string.IsNullOrWhiteSpace(deviceShort))
            return $"{browserLabel} · {deviceShort}";

        if (!string.IsNullOrWhiteSpace(browserLabel))
            return browserLabel;

        if (!string.IsNullOrWhiteSpace(deviceShort))
            return $"id {deviceShort}";

        // Hint del cliente (SO · TZ · …) suele ser más útil que la IP de Zscaler.
        if (!string.IsNullOrWhiteSpace(hint))
            return hint.Trim();

        if (!string.IsNullOrWhiteSpace(host))
            return host.Trim();

        if (!string.IsNullOrWhiteSpace(ip))
            return ip.Trim();

        return "—";
    }

    public static string? ShortDevice(string? deviceId)
    {
        var id = NormalizeDeviceId(deviceId);
        if (id is null)
            return null;
        return id.Length <= 8 ? id : id[..8];
    }

    private static bool IsUsableIp(string? ip)
    {
        if (string.IsNullOrWhiteSpace(ip))
            return false;

        return IPAddress.TryParse(ip.Trim(), out var parsed)
            && parsed.AddressFamily is AddressFamily.InterNetwork or AddressFamily.InterNetworkV6;
    }

    private static bool IsPrivateLoopback(string ip)
    {
        if (!IPAddress.TryParse(ip, out var parsed))
            return true;

        if (IPAddress.IsLoopback(parsed))
            return true;

        if (parsed.IsIPv4MappedToIPv6)
            parsed = parsed.MapToIPv4();

        if (parsed.AddressFamily != AddressFamily.InterNetwork)
            return false;

        var bytes = parsed.GetAddressBytes();
        return bytes[0] switch
        {
            10 => true,
            127 => true,
            192 when bytes[1] == 168 => true,
            172 when bytes[1] is >= 16 and <= 31 => true,
            _ => false,
        };
    }
}
