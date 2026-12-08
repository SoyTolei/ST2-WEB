using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace PortalClienchi.Web.Planillas;

/// <summary>
/// Ranking del juego ST² Title Hero (wwwroot/TitleHero). Los usuarios de ST² se reconocen por
/// su sesión (correo); quien entra sin cuenta juega como invitado con el nombre que elige
/// (cookie propia st2_titlehero_guest). La partida vive en el navegador: acá solo se guarda el
/// mejor progreso de cada jugador. Se ordena por stage más lejano superado, después nivel máximo
/// de héroe y después enemigos vencidos.
/// </summary>
public sealed class TitleHeroRankingRepository
{
    public const string GuestCookieName = "st2_titlehero_guest";
    /// <summary>Stage global máximo del juego (4 dificultades × 40).</summary>
    public const int MaxStage = 160;
    public const int MaxHeroLevel = 100;
    public const int MaxNameLength = 24;

    private static readonly string[] Difficulties = ["Normal", "Pesadilla", "Infierno", "Tormento"];
    private static readonly Regex GuestIdPattern = new("^[0-9a-f]{32}$", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex NameJunk = new(@"[\p{C}<>]", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly TimeSpan GuestCookieLifetime = TimeSpan.FromDays(730);

    private readonly string _dbPath;
    private readonly ILogger<TitleHeroRankingRepository> _logger;

    public TitleHeroRankingRepository(ILogger<TitleHeroRankingRepository> logger)
    {
        _logger = logger;
        var dataDir = St2Paths.GetDataDirectory();
        Directory.CreateDirectory(dataDir);
        _dbPath = Path.Combine(dataDir, "title_hero.db");
        EnsureSchema();
        _logger.LogInformation("Ranking de Title Hero SQLite en {DbPath}", _dbPath);
    }

    /// <summary>"Normal 2-3" a partir del stage global superado (0 = todavía ninguno).</summary>
    public static string StageLabel(int cleared)
    {
        if (cleared <= 0)
            return "Sin stages";
        var g = Math.Min(cleared, MaxStage) - 1;
        var d = g / 40;
        var rest = g % 40;
        return $"{Difficulties[d]} {rest / 10 + 1}-{rest % 10 + 1}";
    }

    /// <summary>Nombre de invitado prolijo: sin controles ni HTML, espacios simples, hasta 24 caracteres.</summary>
    public static string? CleanName(string? raw)
    {
        var name = NameJunk.Replace(raw ?? "", "");
        name = Regex.Replace(name, @"\s+", " ").Trim();
        if (name.Length > MaxNameLength)
            name = name[..MaxNameLength].Trim();
        return name.Length >= 2 ? name : null;
    }

    public static string? ReadGuestId(HttpContext ctx) =>
        ctx.Request.Cookies.TryGetValue(GuestCookieName, out var raw) && GuestIdPattern.IsMatch(raw) ? raw : null;

    public static string EnsureGuestId(HttpContext ctx)
    {
        var existing = ReadGuestId(ctx);
        if (existing is not null)
            return existing;

        var id = Guid.NewGuid().ToString("N");
        var secure = ctx.Request.IsHttps
            || string.Equals(ctx.Request.Headers["X-Forwarded-Proto"], "https", StringComparison.OrdinalIgnoreCase);
        ctx.Response.Cookies.Append(GuestCookieName, id, new CookieOptions
        {
            HttpOnly = true,
            Secure = secure,
            SameSite = SameSiteMode.Lax,
            Path = "/",
            MaxAge = GuestCookieLifetime,
            IsEssential = true,
        });
        return id;
    }

    /// <summary>Guarda el progreso si mejora lo que ya había (nunca baja: borrar la partida no borra el récord).</summary>
    public void Submit(string playerKey, bool isSt2, string displayName, int cleared, int maxLevel, long kills)
    {
        cleared = Math.Clamp(cleared, 0, MaxStage);
        maxLevel = Math.Clamp(maxLevel, 0, MaxHeroLevel);
        kills = Math.Clamp(kills, 0, 1_000_000_000);
        var now = DateTimeOffset.UtcNow.ToString("O", CultureInfo.InvariantCulture);

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO title_hero_scores (player_key, is_st2, display_name, cleared, max_level, kills, first_at, updated_at)
            VALUES ($key, $st2, $name, $cleared, $level, $kills, $now, $now)
            ON CONFLICT(player_key) DO UPDATE SET
                is_st2 = excluded.is_st2,
                display_name = excluded.display_name,
                cleared = MAX(title_hero_scores.cleared, excluded.cleared),
                max_level = MAX(title_hero_scores.max_level, excluded.max_level),
                kills = MAX(title_hero_scores.kills, excluded.kills),
                updated_at = excluded.updated_at
            """;
        cmd.Parameters.AddWithValue("$key", playerKey);
        cmd.Parameters.AddWithValue("$st2", isSt2 ? 1 : 0);
        cmd.Parameters.AddWithValue("$name", displayName);
        cmd.Parameters.AddWithValue("$cleared", cleared);
        cmd.Parameters.AddWithValue("$level", maxLevel);
        cmd.Parameters.AddWithValue("$kills", kills);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
    }

    public IReadOnlyList<TitleHeroRankRow> Ranking(int limit, string? meKey)
    {
        var rows = new List<TitleHeroRankRow>();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT player_key, is_st2, display_name, cleared, max_level, kills, updated_at
            FROM title_hero_scores
            ORDER BY cleared DESC, max_level DESC, kills DESC, first_at ASC
            """;
        using var r = cmd.ExecuteReader();
        var pos = 0;
        while (r.Read())
        {
            pos++;
            var key = r.GetString(0);
            var isMe = meKey is not null && key == meKey;
            if (pos > limit && !isMe)
                continue;
            rows.Add(new TitleHeroRankRow(
                pos,
                r.GetString(2),
                r.GetInt32(1) == 1,
                r.GetInt32(3),
                StageLabel(r.GetInt32(3)),
                r.GetInt32(4),
                r.GetInt64(5),
                isMe));
        }
        return rows;
    }

    private SqliteConnection Open()
    {
        var conn = new SqliteConnection($"Data Source={_dbPath}");
        conn.Open();
        return conn;
    }

    private void EnsureSchema()
    {
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS title_hero_scores (
                player_key TEXT PRIMARY KEY,
                is_st2 INTEGER NOT NULL DEFAULT 0,
                display_name TEXT NOT NULL,
                cleared INTEGER NOT NULL DEFAULT 0,
                max_level INTEGER NOT NULL DEFAULT 0,
                kills INTEGER NOT NULL DEFAULT 0,
                first_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_title_hero_rank
            ON title_hero_scores (cleared DESC, max_level DESC, kills DESC);
            """;
        cmd.ExecuteNonQuery();
    }
}

public sealed record TitleHeroRankRow(
    int Position,
    string Name,
    bool IsSt2,
    int Cleared,
    string Stage,
    int MaxLevel,
    long Kills,
    bool IsMe);

public sealed class TitleHeroScoreRequest
{
    public string? Name { get; set; }
    public int Cleared { get; set; }
    public int MaxLevel { get; set; }
    public long Kills { get; set; }
}

public static class TitleHeroEndpoints
{
    /// <summary>Usuario de ST² con sesión válida y habilitado, o null (entonces juega como invitado).</summary>
    private static (string Email, string Name)? St2Player(HttpContext ctx, AppAccessRepository accessRepo)
    {
        var email = PlanUserIdentity.GetFromRequest(ctx);
        if (email is null || !accessRepo.IsApprovedForApp(email))
            return null;
        var rec = accessRepo.Find(email);
        var name = string.IsNullOrWhiteSpace(rec?.DisplayName) ? NameFromEmail(email) : rec!.DisplayName!.Trim();
        return (email, name);
    }

    /// <summary>nombre.apellido@… → "Nombre Apellido".</summary>
    private static string NameFromEmail(string email)
    {
        var local = email.Split('@')[0];
        var parts = local.Split(['.', '_', '-'], StringSplitOptions.RemoveEmptyEntries)
            .Select(p => char.ToUpperInvariant(p[0]) + p[1..].ToLowerInvariant());
        return string.Join(' ', parts);
    }

    public static void MapTitleHeroEndpoints(this WebApplication app)
    {
        // Quién juega: usuario de ST² (nombre de su cuenta) o invitado (nombre elegido, si ya lo dio).
        app.MapGet("/api/titlehero/me", (HttpContext ctx, AppAccessRepository accessRepo) =>
        {
            St2HttpCache.NoStore(ctx);
            var st2 = St2Player(ctx, accessRepo);
            if (st2 is not null)
                return Results.Ok(new { st2 = true, name = st2.Value.Name });
            return Results.Ok(new { st2 = false, name = (string?)null });
        });

        app.MapGet("/api/titlehero/ranking", (
            HttpContext ctx,
            AppAccessRepository accessRepo,
            TitleHeroRankingRepository repo) =>
        {
            St2HttpCache.NoStore(ctx);
            var st2 = St2Player(ctx, accessRepo);
            var meKey = st2 is not null
                ? "st2:" + st2.Value.Email
                : TitleHeroRankingRepository.ReadGuestId(ctx) is { } gid ? "guest:" + gid : null;
            return Results.Ok(new { rows = repo.Ranking(50, meKey) });
        });

        app.MapPost("/api/titlehero/score", (
            HttpContext ctx,
            TitleHeroScoreRequest body,
            AppAccessRepository accessRepo,
            TitleHeroRankingRepository repo) =>
        {
            St2HttpCache.NoStore(ctx);
            var st2 = St2Player(ctx, accessRepo);
            if (st2 is not null)
            {
                repo.Submit("st2:" + st2.Value.Email, true, st2.Value.Name, body.Cleared, body.MaxLevel, body.Kills);
                return Results.Ok(new { ok = true, name = st2.Value.Name, st2 = true });
            }

            var name = TitleHeroRankingRepository.CleanName(body.Name);
            if (name is null)
                return Results.BadRequest(new { error = "Poné un nombre de 2 a 24 letras para el ranking." });

            var guestId = TitleHeroRankingRepository.EnsureGuestId(ctx);
            repo.Submit("guest:" + guestId, false, name, body.Cleared, body.MaxLevel, body.Kills);
            return Results.Ok(new { ok = true, name, st2 = false });
        });
    }
}
