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
    public const int StagesPerDifficulty = 60;   // 6 actos x 10 fases (antes 5 actos = 50, y 4 = 40)
    public const int MaxStage = StagesPerDifficulty * 4;
    public const int MaxHeroLevel = 100;
    /// <summary>Temporada del ranking. Al subirla se borra el ranking una vez y se ignoran puntajes de clientes viejos.
    /// 2 (12/12/2026): reinicio total pedido por el dueño del juego tras el rebalanceo.
    /// 3 (14/12/2026): otro reinicio total, con los héroes iniciales nivelados y menos oro y botín.</summary>
    /// 4 (21/12/2026): reinicio total (partidas y ranking) con los enemigos nuevos, la fogata con clave y el rebalanceo.
    public const int Season = 4;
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
        var d = g / StagesPerDifficulty;
        var rest = g % StagesPerDifficulty;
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

    private static readonly string[] KnownHeroes = ["knight", "ranger", "sorcerer", "priest", "hunter", "chef", "fisher", "dad"];

    /// <summary>Héroes con los que juega (ids de clase separados por coma). Solo ids conocidos, máximo 3.</summary>
    public static string CleanHeroes(string? raw) =>
        string.Join(',', (raw ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Where(h => KnownHeroes.Contains(h)).Distinct().Take(3));

    /// <summary>Guarda el progreso si mejora lo que ya había (nunca baja: borrar la partida no borra el récord).</summary>
    public void Submit(string playerKey, bool isSt2, string displayName, int cleared, int maxLevel, long kills, int wipes = 0, string? heroes = null)
    {
        cleared = Math.Clamp(cleared, 0, MaxStage);
        maxLevel = Math.Clamp(maxLevel, 0, MaxHeroLevel);
        kills = Math.Clamp(kills, 0, 1_000_000_000);
        wipes = Math.Clamp(wipes, 0, 10_000_000);
        heroes = CleanHeroes(heroes);
        var now = DateTimeOffset.UtcNow.ToString("O", CultureInfo.InvariantCulture);

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO title_hero_scores (player_key, is_st2, display_name, cleared, max_level, kills, wipes, heroes, first_at, updated_at)
            VALUES ($key, $st2, $name, $cleared, $level, $kills, $wipes, $heroes, $now, $now)
            ON CONFLICT(player_key) DO UPDATE SET
                is_st2 = excluded.is_st2,
                display_name = excluded.display_name,
                cleared = MAX(title_hero_scores.cleared, excluded.cleared),
                max_level = MAX(title_hero_scores.max_level, excluded.max_level),
                kills = MAX(title_hero_scores.kills, excluded.kills),
                wipes = MAX(title_hero_scores.wipes, excluded.wipes),
                heroes = excluded.heroes,
                updated_at = excluded.updated_at
            WHERE title_hero_scores.blocked = 0
            """;
        cmd.Parameters.AddWithValue("$key", playerKey);
        cmd.Parameters.AddWithValue("$st2", isSt2 ? 1 : 0);
        cmd.Parameters.AddWithValue("$name", displayName);
        cmd.Parameters.AddWithValue("$cleared", cleared);
        cmd.Parameters.AddWithValue("$level", maxLevel);
        cmd.Parameters.AddWithValue("$kills", kills);
        cmd.Parameters.AddWithValue("$wipes", wipes);
        cmd.Parameters.AddWithValue("$heroes", heroes);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
    }

    /// <summary>
    /// Ranking ordenado. Los bloqueados no aparecen (ni ocupan puesto); el admin los ve al final, aparte,
    /// junto con la clave de cada jugador para poder editarlo.
    /// </summary>
    public IReadOnlyList<TitleHeroRankRow> Ranking(int limit, string? meKey, bool admin = false)
    {
        var rows = new List<TitleHeroRankRow>();
        var blockedRows = new List<TitleHeroRankRow>();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT player_key, is_st2, display_name, admin_name, cleared, max_level, kills, blocked, wipes, heroes
            FROM title_hero_scores
            ORDER BY cleared DESC, max_level DESC, kills DESC, first_at ASC
            """;
        using var r = cmd.ExecuteReader();
        var pos = 0;
        while (r.Read())
        {
            var key = r.GetString(0);
            var ownName = r.GetString(2);
            var adminName = r.IsDBNull(3) ? null : r.GetString(3);
            var blocked = r.GetInt32(7) == 1;
            if (blocked && !admin)
                continue;
            var isMe = meKey is not null && key == meKey;
            var row = new TitleHeroRankRow(
                blocked ? 0 : ++pos,
                adminName ?? ownName,
                r.GetInt32(1) == 1,
                r.GetInt32(4),
                StageLabel(r.GetInt32(4)),
                r.GetInt32(5),
                r.GetInt64(6),
                isMe,
                admin ? key : null,
                admin && adminName is not null ? ownName : null,
                blocked,
                r.GetInt32(8),
                r.IsDBNull(9) ? "" : r.GetString(9));
            if (blocked)
                blockedRows.Add(row);
            else if (row.Position <= limit || isMe || admin)
                rows.Add(row);
        }
        rows.AddRange(blockedRows);
        return rows;
    }

    // ---------- Admin (solo el dueño de ST²) ----------

    /// <summary>Nombre fijado por el admin (gana sobre el que manda el jugador); null lo vuelve al original.</summary>
    public bool Rename(string key, string? name) =>
        Exec("UPDATE title_hero_scores SET admin_name = $v WHERE player_key = $k", key, (object?)name ?? DBNull.Value) > 0;

    /// <summary>Saca el registro. Si el jugador sigue jugando, vuelve a aparecer.</summary>
    public bool Delete(string key) =>
        Exec("DELETE FROM title_hero_scores WHERE player_key = $k", key, null) > 0;

    /// <summary>Bloqueado: no aparece en el ranking y su progreso deja de actualizarse.</summary>
    public bool SetBlocked(string key, bool blocked) =>
        Exec("UPDATE title_hero_scores SET blocked = $v WHERE player_key = $k", key, blocked ? 1 : 0) > 0;

    private int Exec(string sql, string key, object? value)
    {
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = sql;
        cmd.Parameters.AddWithValue("$k", key);
        if (value is not null)
            cmd.Parameters.AddWithValue("$v", value);
        return cmd.ExecuteNonQuery();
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

        EnsureColumn(conn, "admin_name", "TEXT NULL");
        EnsureColumn(conn, "blocked", "INTEGER NOT NULL DEFAULT 0");
        EnsureColumn(conn, "heroes", "TEXT NOT NULL DEFAULT ''");   // con qué héroes juega (se ve en el ranking completo)
        EnsureColumn(conn, "wipes", "INTEGER NOT NULL DEFAULT 0");   // veces que cayó el grupo (para comparar con justicia)
        MigrateToFiveActs(conn);
        MigrateToSixActs(conn);
        RepairInflatedProgress(conn);
        ResetForSeason(conn);
    }

    // Las migraciones de 4 a 5 y de 5 a 6 actos se repetían en cada reinicio del servidor y multiplicaban el progreso (llegaba a miles
    // de fases y, como el ranking nunca baja, todos quedaban en Tormento). Una sola vez se pone el progreso en cero: cada jugador lo
    // vuelve a subir con su valor real la próxima vez que juegue.
    private static void RepairInflatedProgress(SqliteConnection conn)
    {
        using var tx = conn.BeginTransaction();
        using var cmd = conn.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "SELECT value FROM title_hero_meta WHERE key = 'cleared_repair'";
        if (cmd.ExecuteScalar() is string v && v == "1")
            return;
        cmd.CommandText = """
            UPDATE title_hero_scores SET cleared = 0;
            INSERT OR REPLACE INTO title_hero_meta (key, value) VALUES ('cleared_repair', '1');
            """;
        cmd.ExecuteNonQuery();
        tx.Commit();
    }

    // Temporada nueva: el ranking arranca de cero (una sola vez). Los bloqueados y los nombres puestos por el admin
    // se conservan, con el progreso en cero.
    private static void ResetForSeason(SqliteConnection conn)
    {
        using var tx = conn.BeginTransaction();
        using var cmd = conn.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "SELECT value FROM title_hero_meta WHERE key = 'season'";
        if (cmd.ExecuteScalar() is string v && int.TryParse(v, out var cur) && cur >= Season)
            return;
        cmd.CommandText = """
            DELETE FROM title_hero_scores WHERE blocked = 0 AND admin_name IS NULL;
            UPDATE title_hero_scores SET cleared = 0, max_level = 0, kills = 0;
            INSERT OR REPLACE INTO title_hero_meta (key, value) VALUES ('season', $s);
            """;
        cmd.Parameters.AddWithValue("$s", Season.ToString(CultureInfo.InvariantCulture));
        cmd.ExecuteNonQuery();
        tx.Commit();
    }

    // El juego pasó de 5 a 6 actos por dificultad (entra La Ciudad de los Datos como acto 5; El Vacío pasa a ser el 6):
    // Pesadilla 1-1 pasó de 51 a 61. Se convierte una sola vez, después de la migración a 5 actos.
    private static void MigrateToSixActs(SqliteConnection conn)
    {
        using var tx = conn.BeginTransaction();
        using (var meta = conn.CreateCommand())
        {
            meta.Transaction = tx;
            meta.CommandText = "SELECT value FROM title_hero_meta WHERE key = 'stages_per_difficulty'";
            if (meta.ExecuteScalar() is not string v || v != "50")   // solo si recién pasó por la migración a 5 actos (50); con 60 ya está hecha
                return;
        }
        using (var up = conn.CreateCommand())
        {
            up.Transaction = tx;
            up.CommandText = """
                UPDATE title_hero_scores SET cleared = ((cleared - 1) / 50) * 60 + CASE WHEN (cleared - 1) % 50 < 40 THEN (cleared - 1) % 50 ELSE (cleared - 1) % 50 + 10 END + 1 WHERE cleared > 0;
                INSERT OR REPLACE INTO title_hero_meta (key, value) VALUES ('stages_per_difficulty', '60');
                """;
            up.ExecuteNonQuery();
        }
        tx.Commit();
    }

    // El juego pasó de 4 a 5 actos por dificultad (Mar del Silver es el 4 y El Vacío, antes 4, ahora es el 5): Pesadilla 1-1 pasó de 41 a 51. Se convierte una sola vez.
    private static void MigrateToFiveActs(SqliteConnection conn)
    {
        using var tx = conn.BeginTransaction();
        using (var meta = conn.CreateCommand())
        {
            meta.Transaction = tx;
            meta.CommandText = "CREATE TABLE IF NOT EXISTS title_hero_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)";
            meta.ExecuteNonQuery();
            meta.CommandText = "SELECT value FROM title_hero_meta WHERE key = 'stages_per_difficulty'";
            if (meta.ExecuteScalar() is string v && (v == "50" || v == "60"))   // ya migrado (50 o, después, 60): sin esto se repetía en cada reinicio y el progreso se inflaba
                return;
        }
        using (var up = conn.CreateCommand())
        {
            up.Transaction = tx;
            up.CommandText = """
                UPDATE title_hero_scores SET cleared = ((cleared - 1) / 40) * 50 + CASE WHEN (cleared - 1) % 40 < 30 THEN (cleared - 1) % 40 ELSE (cleared - 1) % 40 + 10 END + 1 WHERE cleared > 0;
                INSERT OR REPLACE INTO title_hero_meta (key, value) VALUES ('stages_per_difficulty', '50');
                """;
            up.ExecuteNonQuery();
        }
        tx.Commit();
    }

    private static void EnsureColumn(SqliteConnection conn, string column, string typeSql)
    {
        using (var check = conn.CreateCommand())
        {
            check.CommandText = "SELECT 1 FROM pragma_table_info('title_hero_scores') WHERE name = $c";
            check.Parameters.AddWithValue("$c", column);
            if (check.ExecuteScalar() is not null)
                return;
        }
        using var alter = conn.CreateCommand();
        alter.CommandText = $"ALTER TABLE title_hero_scores ADD COLUMN {column} {typeSql}";
        alter.ExecuteNonQuery();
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
    bool IsMe,
    string? Key = null,
    string? OwnName = null,
    bool Blocked = false,
    int Wipes = 0,
    string Heroes = "");

public sealed class TitleHeroScoreRequest
{
    public string? Name { get; set; }
    public int Cleared { get; set; }
    public int MaxLevel { get; set; }
    public long Kills { get; set; }
    /// <summary>Veces que cayó el grupo entero.</summary>
    public int Wipes { get; set; }
    /// <summary>Héroes del grupo (ids de clase separados por coma).</summary>
    public string? Heroes { get; set; }
    /// <summary>Temporada del cliente: los juegos viejos (sin temporada o anterior) no suben puntaje.</summary>
    public int Season { get; set; }
}

public sealed class TitleHeroAdminRequest
{
    public string? Key { get; set; }
    public string? Name { get; set; }
    public bool Blocked { get; set; }
}

public static class TitleHeroEndpoints
{
    /// <summary>Admin del ranking: el dueño de ST² (en Development, también el usuario local de prueba).</summary>
    private static bool IsAdmin(HttpContext ctx)
    {
        var email = PlanUserIdentity.GetFromRequest(ctx);
        if (St2SuperAdmin.Is(email))
            return true;
        var env = ctx.RequestServices.GetService<IWebHostEnvironment>();
        return env?.IsDevelopment() == true
            && St2LocalDevAccess.IsLocalHost(ctx)
            && string.Equals(email, St2LocalDevAccess.DevEmail, StringComparison.OrdinalIgnoreCase);
    }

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
                return Results.Ok(new { st2 = true, name = st2.Value.Name, admin = IsAdmin(ctx) });
            return Results.Ok(new { st2 = false, name = (string?)null, admin = false });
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
            return Results.Ok(new { rows = repo.Ranking(50, meKey, IsAdmin(ctx)) });
        });

        // ---------- Admin del ranking ----------
        app.MapPost("/api/titlehero/admin/{action}", (
            HttpContext ctx,
            string action,
            TitleHeroAdminRequest body,
            TitleHeroRankingRepository repo) =>
        {
            St2HttpCache.NoStore(ctx);
            if (!IsAdmin(ctx))
                return Results.Json(new { error = "Solo el administrador puede editar el ranking." }, statusCode: StatusCodes.Status403Forbidden);
            var key = (body.Key ?? "").Trim();
            if (key.Length == 0)
                return Results.BadRequest(new { error = "Falta el jugador." });

            bool ok;
            switch (action)
            {
                case "rename":
                    var raw = (body.Name ?? "").Trim();
                    string? name = null;
                    if (raw.Length > 0)
                    {
                        name = TitleHeroRankingRepository.CleanName(raw);
                        if (name is null)
                            return Results.BadRequest(new { error = "El nombre tiene que tener de 2 a 24 letras." });
                    }
                    ok = repo.Rename(key, name);
                    break;
                case "delete":
                    ok = repo.Delete(key);
                    break;
                case "block":
                    ok = repo.SetBlocked(key, body.Blocked);
                    break;
                default:
                    return Results.NotFound(new { error = "Acción desconocida." });
            }
            return ok ? Results.Ok(new { ok = true }) : Results.NotFound(new { error = "No encontré a ese jugador." });
        });

        app.MapPost("/api/titlehero/score", (
            HttpContext ctx,
            TitleHeroScoreRequest body,
            AppAccessRepository accessRepo,
            TitleHeroRankingRepository repo) =>
        {
            St2HttpCache.NoStore(ctx);
            if (body.Season < TitleHeroRankingRepository.Season)
                return Results.Ok(new { ok = false, stale = true });   // juego viejo en caché: no pisa el ranking nuevo
            var st2 = St2Player(ctx, accessRepo);
            if (st2 is not null)
            {
                repo.Submit("st2:" + st2.Value.Email, true, st2.Value.Name, body.Cleared, body.MaxLevel, body.Kills, body.Wipes, body.Heroes);
                return Results.Ok(new { ok = true, name = st2.Value.Name, st2 = true });
            }

            var name = TitleHeroRankingRepository.CleanName(body.Name);
            if (name is null)
                return Results.BadRequest(new { error = "Poné un nombre de 2 a 24 letras para el ranking." });

            var guestId = TitleHeroRankingRepository.EnsureGuestId(ctx);
            repo.Submit("guest:" + guestId, false, name, body.Cleared, body.MaxLevel, body.Kills, body.Wipes, body.Heroes);
            return Results.Ok(new { ok = true, name, st2 = false });
        });
    }
}
