using System.Globalization;
using System.Linq;
using Microsoft.Data.Sqlite;

namespace PortalClienchi.Web.Planillas;

public sealed class AppAccessRepository
{
    private readonly string _dbPath;
    private readonly ILogger<AppAccessRepository> _logger;

    public AppAccessRepository(ILogger<AppAccessRepository> logger)
    {
        _logger = logger;
        var st2Dir = St2Paths.GetDataDirectory();
        Directory.CreateDirectory(st2Dir);
        _dbPath = Path.Combine(st2Dir, "app_access.db");
        EnsureWritable(st2Dir);
        EnsureSchema();
        PurgeInvalidEmails();
        MergeCaseDuplicateEmails();
        PurgeOwnerUsage();
        _logger.LogInformation("Accesos ST2 SQLite en {DbPath}", _dbPath);
    }

    public string DatabasePath => _dbPath;

    public bool StorageReady { get; private set; }

    /// <summary>
    /// Elimina registros cuyo correo ya no pasa la validación corporativa
    /// (p. ej. test.upload@thomsonreuters.com).
    /// </summary>
    public int PurgeInvalidEmails()
    {
        if (!StorageReady)
            return 0;

        var removed = 0;
        using var conn = Open();
        using (var list = conn.CreateCommand())
        {
            list.CommandText = "SELECT email FROM app_access";
            using var reader = list.ExecuteReader();
            var toDelete = new List<string>();
            while (reader.Read())
            {
                var email = reader.GetString(0);
                if (PlanUserIdentity.ValidateAndNormalize(email) is null)
                    toDelete.Add(email);
            }

            reader.Close();
            foreach (var email in toDelete)
            {
                using var del = conn.CreateCommand();
                del.CommandText = "DELETE FROM app_access WHERE email = $email";
                del.Parameters.AddWithValue("$email", email);
                removed += del.ExecuteNonQuery();
            }
        }

        if (removed > 0)
            _logger.LogInformation("Purga de accesos inválidos: {Count} eliminado(s)", removed);

        return removed;
    }

    /// <summary>
    /// SQLite trata el PRIMARY KEY de email como case-sensitive: pueden coexistir
    /// "Yohana.Orellana@…" y "yohana.orellana@…". Mergea dejando el perfil más fuerte.
    /// </summary>
    public int MergeCaseDuplicateEmails()
    {
        if (!StorageReady)
            return 0;

        var removed = 0;
        using var conn = Open();
        var rows = new List<(string Email, string Status, int LoginCount, string LastSeenAt)>();
        using (var list = conn.CreateCommand())
        {
            list.CommandText = """
                SELECT email, IFNULL(status, 'approved'), IFNULL(login_count, 0), IFNULL(last_seen_at, '')
                FROM app_access
                """;
            using var reader = list.ExecuteReader();
            while (reader.Read())
            {
                rows.Add((
                    reader.GetString(0),
                    reader.GetString(1).Trim().ToLowerInvariant(),
                    reader.GetInt32(2),
                    reader.IsDBNull(3) ? "" : reader.GetString(3)));
            }
        }

        foreach (var group in rows.GroupBy(r => r.Email.Trim().ToLowerInvariant(), StringComparer.Ordinal))
        {
            if (group.Count() < 2)
                continue;

            var ranked = group
                .OrderByDescending(r => StatusRank(r.Status))
                .ThenByDescending(r => r.LoginCount)
                .ThenByDescending(r => r.LastSeenAt, StringComparer.Ordinal)
                .ToList();
            var keeper = ranked[0];
            var canonical = PlanUserIdentity.ValidateAndNormalize(keeper.Email) ?? keeper.Email.Trim().ToLowerInvariant();

            // Renombrar el keeper a minúsculas si hace falta (y no choca con otro).
            if (!string.Equals(keeper.Email, canonical, StringComparison.Ordinal))
            {
                var clash = rows.Any(r =>
                    string.Equals(r.Email, canonical, StringComparison.Ordinal)
                    && !string.Equals(r.Email, keeper.Email, StringComparison.Ordinal));
                if (!clash)
                {
                    using var rename = conn.CreateCommand();
                    rename.CommandText = """
                        UPDATE app_access SET email = $next WHERE email = $prev
                        """;
                    rename.Parameters.AddWithValue("$next", canonical);
                    rename.Parameters.AddWithValue("$prev", keeper.Email);
                    rename.ExecuteNonQuery();
                    keeper = (canonical, keeper.Status, keeper.LoginCount, keeper.LastSeenAt);
                }
            }

            foreach (var dup in ranked.Skip(1))
            {
                using (var hist = conn.CreateCommand())
                {
                    hist.CommandText = "DELETE FROM app_access_client_history WHERE email = $email";
                    hist.Parameters.AddWithValue("$email", dup.Email);
                    hist.ExecuteNonQuery();
                }

                using (var del = conn.CreateCommand())
                {
                    del.CommandText = "DELETE FROM app_access WHERE email = $email";
                    del.Parameters.AddWithValue("$email", dup.Email);
                    removed += del.ExecuteNonQuery();
                }
            }
        }

        if (removed > 0)
            _logger.LogWarning("Merge de emails duplicados por casing: {Count} fila(s) eliminada(s)", removed);

        return removed;
    }

    private static int StatusRank(string status) => status switch
    {
        StatusApproved => 3,
        StatusPending => 2,
        StatusRejected => 1,
        _ => 0,
    };

    public int DeleteByEmail(string email)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;

        using var conn = Open();
        using (var hist = conn.CreateCommand())
        {
            hist.CommandText = "DELETE FROM app_access_client_history WHERE lower(email) = lower($email)";
            hist.Parameters.AddWithValue("$email", email.Trim());
            hist.ExecuteNonQuery();
        }

        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM app_access WHERE lower(email) = lower($email)";
        cmd.Parameters.AddWithValue("$email", email.Trim());
        return cmd.ExecuteNonQuery();
    }

    public int UpdateDisplayName(string email, string? displayName)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;

        var value = string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET display_name = $name
            WHERE lower(email) = lower($email)
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        cmd.Parameters.AddWithValue("$name", (object?)value ?? DBNull.Value);
        return cmd.ExecuteNonQuery();
    }

    /// <summary>Cumpleaños como MM-DD (ej. 08-25). Null limpia.</summary>
    public int UpdateBirthday(string email, string? birthdayMmDd)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;

        var value = NormalizeBirthday(birthdayMmDd);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET birthday_mmdd = $bday
            WHERE lower(email) = lower($email)
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        cmd.Parameters.AddWithValue("$bday", (object?)value ?? DBNull.Value);
        return cmd.ExecuteNonQuery();
    }

    /// <summary>Huevo propio del perfil (no el de cumpleaños). 1 = visible.</summary>
    public int SetFunEggEnabled(string email, bool enabled)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET fun_egg_enabled = $on
            WHERE lower(email) = lower($email)
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        cmd.Parameters.AddWithValue("$on", enabled ? 1 : 0);
        return cmd.ExecuteNonQuery();
    }

    public static string? NormalizeBirthday(string? raw)
    {
        var v = (raw ?? "").Trim();
        if (v.Length == 0) return null;
        // DD/MM o MM-DD
        var dmy = System.Text.RegularExpressions.Regex.Match(v, @"^(\d{1,2})[/\-.](\d{1,2})$");
        if (!dmy.Success) return null;
        if (!int.TryParse(dmy.Groups[1].Value, out var a) || !int.TryParse(dmy.Groups[2].Value, out var b))
            return null;
        int day;
        int month;
        // Si el primero > 12, es día; si el segundo > 12, es mes/día invertido raro → inválido
        if (a > 12)
        {
            day = a;
            month = b;
        }
        else if (b > 12)
        {
            month = a;
            day = b;
        }
        else
        {
            // Preferimos DD/MM (AR)
            day = a;
            month = b;
        }
        if (month is < 1 or > 12 || day is < 1 or > 31) return null;
        return $"{month:00}-{day:00}";
    }

    public static string? FormatBirthdayDisplay(string? mmDd)
    {
        var m = System.Text.RegularExpressions.Regex.Match(mmDd ?? "", @"^(\d{2})-(\d{2})$");
        if (!m.Success) return null;
        return $"{m.Groups[2].Value}/{m.Groups[1].Value}";
    }

    public const string StatusPending = "pending";
    public const string StatusApproved = "approved";
    public const string StatusRejected = "rejected";

    public bool IsApprovedForApp(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
            return false;
        if (St2SuperAdmin.Is(email))
            return true;
        var rec = Find(email);
        return rec is not null
            && string.Equals(rec.Status, StatusApproved, StringComparison.OrdinalIgnoreCase);
    }

    public AppAccessRecordDto? Find(string email)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return null;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT email, first_seen_at, last_seen_at, login_count, display_name, last_login_at, status, birthday_mmdd,
                   last_client_ip, last_client_host, last_client_hint, last_user_agent, last_client_device, fun_egg_enabled
            FROM app_access
            WHERE lower(email) = lower($email)
            LIMIT 1
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRecord(reader) : null;
    }

    public string RequestAccess(string email)
    {
        if (!StorageReady || AppAccessExclusions.IsExcluded(email))
            return StatusRejected;

        var existing = Find(email);
        if (existing is not null)
        {
            if (existing.Status is StatusApproved)
                return StatusApproved;

            if (existing.Status is StatusRejected)
            {
                // Queda rechazado: no reabrir pending solo por reintentar el login.
                return StatusRejected;
            }

            TouchActivity(email);
            return StatusPending;
        }

        var nowIso = UtcNowIso();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO app_access (email, first_seen_at, last_seen_at, login_count, last_login_at, status)
            VALUES ($email, $now, $now, 0, NULL, $status)
            """;
        cmd.Parameters.AddWithValue("$email", email);
        cmd.Parameters.AddWithValue("$now", nowIso);
        cmd.Parameters.AddWithValue("$status", StatusPending);
        cmd.ExecuteNonQuery();
        return StatusPending;
    }

    public void EnsureApproved(string email)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return;

        var existing = Find(email);
        if (existing is null)
        {
            var nowIso = UtcNowIso();
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT INTO app_access (email, first_seen_at, last_seen_at, login_count, last_login_at, status)
                VALUES ($email, $now, $now, 0, NULL, $status)
                """;
            cmd.Parameters.AddWithValue("$email", email);
            cmd.Parameters.AddWithValue("$now", nowIso);
            cmd.Parameters.AddWithValue("$status", StatusApproved);
            cmd.ExecuteNonQuery();
            return;
        }

        if (!string.Equals(existing.Status, StatusApproved, StringComparison.OrdinalIgnoreCase))
            SetStatus(email, StatusApproved);
    }

    public void UpdateClientPresence(string email, HttpContext? ctx, string? clientHint = null, string? deviceId = null)
    {
        if (!StorageReady || AppAccessExclusions.IsExcluded(email))
            return;

        var ip = ctx is null ? null : AppAccessClientInfo.GetClientIp(ctx);
        var userAgent = ctx is null ? null : AppAccessClientInfo.GetUserAgent(ctx);
        var hint = AppAccessClientInfo.NormalizeClientHint(clientHint);
        var device = AppAccessClientInfo.ResolveStableDeviceId(ctx, deviceId, hint);
        // Solo DNS reverso real; no rellenar con el hint (antes Host y Cliente salían iguales).
        var host = AppAccessClientInfo.TryResolveHost(ip);
        var browser = AppAccessClientInfo.SummarizeBrowser(userAgent);
        var nowIso = UtcNowIso();

        using var conn = Open();
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = """
                UPDATE app_access
                SET last_client_ip = $ip,
                    last_client_host = $host,
                    last_client_hint = COALESCE($hint, last_client_hint),
                    last_client_device = COALESCE($device, last_client_device),
                    last_user_agent = COALESCE($ua, last_user_agent)
                WHERE lower(email) = lower($email)
                """;
            cmd.Parameters.AddWithValue("$email", email.Trim());
            cmd.Parameters.AddWithValue("$ip", (object?)ip ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$host", (object?)host ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$hint", (object?)hint ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$device", (object?)device ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$ua", (object?)userAgent ?? DBNull.Value);
            cmd.ExecuteNonQuery();
        }

        if (!string.IsNullOrWhiteSpace(device))
            UpsertClientHistory(conn, email.Trim(), device!, hint, userAgent, browser, ip, host, nowIso);
    }

    private static void UpsertClientHistory(
        SqliteConnection conn,
        string email,
        string deviceId,
        string? hint,
        string? userAgent,
        string? browser,
        string? ip,
        string? host,
        string nowIso)
    {
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = """
                INSERT INTO app_access_client_history (
                    email, device_id, client_hint, user_agent, browser, client_ip, client_host, first_seen_at, last_seen_at)
                VALUES ($email, $device, $hint, $ua, $browser, $ip, $host, $now, $now)
                ON CONFLICT(email, device_id) DO UPDATE SET
                    client_hint = COALESCE(excluded.client_hint, app_access_client_history.client_hint),
                    user_agent = COALESCE(excluded.user_agent, app_access_client_history.user_agent),
                    browser = COALESCE(excluded.browser, app_access_client_history.browser),
                    client_ip = COALESCE(excluded.client_ip, app_access_client_history.client_ip),
                    client_host = COALESCE(excluded.client_host, app_access_client_history.client_host),
                    last_seen_at = excluded.last_seen_at
                """;
            cmd.Parameters.AddWithValue("$email", email.ToLowerInvariant());
            cmd.Parameters.AddWithValue("$device", deviceId);
            cmd.Parameters.AddWithValue("$hint", (object?)hint ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$ua", (object?)userAgent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$browser", (object?)browser ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$ip", (object?)ip ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$host", (object?)host ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$now", nowIso);
            cmd.ExecuteNonQuery();
        }

        // Mantener solo las 5 identidades más recientes por correo.
        using (var trim = conn.CreateCommand())
        {
            trim.CommandText = """
                DELETE FROM app_access_client_history
                WHERE lower(email) = lower($email)
                  AND id NOT IN (
                    SELECT id FROM app_access_client_history
                    WHERE lower(email) = lower($email)
                    ORDER BY last_seen_at DESC, id DESC
                    LIMIT 5
                  )
                """;
            trim.Parameters.AddWithValue("$email", email);
            trim.ExecuteNonQuery();
        }
    }

    public IReadOnlyDictionary<string, IReadOnlyList<AppAccessClientHistoryDto>> ListClientHistoryByEmail(
        IEnumerable<string> emails,
        int perEmail = 5)
    {
        var result = new Dictionary<string, IReadOnlyList<AppAccessClientHistoryDto>>(StringComparer.OrdinalIgnoreCase);
        if (!StorageReady)
            return result;

        var targets = emails
            .Select(e => (e ?? "").Trim().ToLowerInvariant())
            .Where(e => e.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (targets.Count == 0)
            return result;

        var take = Math.Clamp(perEmail, 1, 10);
        using var conn = Open();
        foreach (var email in targets)
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT device_id, client_hint, user_agent, browser, client_ip, client_host, first_seen_at, last_seen_at
                FROM app_access_client_history
                WHERE lower(email) = lower($email)
                ORDER BY last_seen_at DESC, id DESC
                LIMIT $limit
                """;
            cmd.Parameters.AddWithValue("$email", email);
            cmd.Parameters.AddWithValue("$limit", take);
            var rows = new List<AppAccessClientHistoryDto>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var device = reader.IsDBNull(0) ? "" : reader.GetString(0);
                var hint = reader.IsDBNull(1) ? null : reader.GetString(1);
                var ua = reader.IsDBNull(2) ? null : reader.GetString(2);
                var browser = reader.IsDBNull(3) ? null : reader.GetString(3);
                browser ??= AppAccessClientInfo.SummarizeBrowser(ua);
                rows.Add(new AppAccessClientHistoryDto
                {
                    DeviceId = device,
                    ClientHint = hint,
                    UserAgent = ua,
                    Browser = browser,
                    ClientIp = reader.IsDBNull(4) ? null : reader.GetString(4),
                    ClientHost = reader.IsDBNull(5) ? null : reader.GetString(5),
                    FirstSeenAt = reader.IsDBNull(6) ? "" : reader.GetString(6),
                    LastSeenAt = reader.IsDBNull(7) ? "" : reader.GetString(7),
                    Label = AppAccessClientInfo.BuildDisplayLabel(
                        reader.IsDBNull(5) ? null : reader.GetString(5),
                        hint,
                        reader.IsDBNull(4) ? null : reader.GetString(4),
                        device,
                        browser) ?? "—",
                });
            }

            if (rows.Count > 0)
                result[email] = rows;
        }

        return result;
    }

    /// <summary>Correos con 2+ device ids distintos activos dentro de la ventana.</summary>
    public IReadOnlySet<string> ListConcurrentSessionEmails(TimeSpan activeWindow)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (!StorageReady)
            return set;

        var since = DateTime.UtcNow.Subtract(activeWindow).ToString("O", CultureInfo.InvariantCulture);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT lower(email)
            FROM app_access_client_history
            WHERE last_seen_at >= $since
            GROUP BY lower(email)
            HAVING COUNT(DISTINCT device_id) >= 2
            """;
        cmd.Parameters.AddWithValue("$since", since);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            if (!reader.IsDBNull(0))
                set.Add(reader.GetString(0));
        }

        return set;
    }

    public void AddAudit(string actorEmail, string action, string targetEmail, string? detail = null)
    {
        if (!StorageReady) return;
        var actor = (actorEmail ?? "").Trim().ToLowerInvariant();
        var target = (targetEmail ?? "").Trim().ToLowerInvariant();
        var act = (action ?? "").Trim().ToLowerInvariant();
        if (actor.Length == 0 || target.Length == 0 || act.Length == 0) return;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO app_access_audit (created_at, actor_email, action, target_email, detail)
            VALUES ($created, $actor, $action, $target, $detail)
            """;
        cmd.Parameters.AddWithValue("$created", UtcNowIso());
        cmd.Parameters.AddWithValue("$actor", actor);
        cmd.Parameters.AddWithValue("$action", act);
        cmd.Parameters.AddWithValue("$target", target);
        cmd.Parameters.AddWithValue("$detail", (object?)detail ?? DBNull.Value);
        cmd.ExecuteNonQuery();
    }

    public IReadOnlyList<AppAccessAuditDto> ListRecentAudit(int limit = 40, bool todayOnly = false)
    {
        if (!StorageReady) return Array.Empty<AppAccessAuditDto>();
        var take = Math.Clamp(limit, 1, 100);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        if (todayOnly)
        {
            var nowLocal = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ArgentinaTimeZone);
            var startLocal = nowLocal.Date;
            var startUtc = TimeZoneInfo.ConvertTimeToUtc(startLocal, ArgentinaTimeZone);
            cmd.CommandText = """
                SELECT id, created_at, actor_email, action, target_email, detail
                FROM app_access_audit
                WHERE created_at >= $since
                ORDER BY created_at DESC, id DESC
                LIMIT $limit
                """;
            cmd.Parameters.AddWithValue("$since", startUtc.ToString("O", CultureInfo.InvariantCulture));
        }
        else
        {
            cmd.CommandText = """
                SELECT id, created_at, actor_email, action, target_email, detail
                FROM app_access_audit
                ORDER BY created_at DESC, id DESC
                LIMIT $limit
                """;
        }

        cmd.Parameters.AddWithValue("$limit", take);
        var list = new List<AppAccessAuditDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new AppAccessAuditDto
            {
                Id = reader.GetInt32(0),
                CreatedAt = reader.IsDBNull(1) ? "" : reader.GetString(1),
                ActorEmail = reader.IsDBNull(2) ? "" : reader.GetString(2),
                Action = reader.IsDBNull(3) ? "" : reader.GetString(3),
                TargetEmail = reader.IsDBNull(4) ? "" : reader.GetString(4),
                Detail = reader.IsDBNull(5) ? null : reader.GetString(5),
            });
        }

        return list;
    }

    public AppAccessRecordDto CreatePresetProfile(
        string email,
        string? displayName,
        string? birthdayMmDd,
        bool clearBirthday)
    {
        if (!StorageReady)
            throw new InvalidOperationException("El almacenamiento de accesos no está disponible.");

        var normalized = PlanUserIdentity.ValidateAndNormalize(email)
            ?? throw new ArgumentException("Correo inválido.");

        EnsureApproved(normalized);

        if (!string.IsNullOrWhiteSpace(displayName))
            UpdateDisplayName(normalized, displayName.Trim());

        if (clearBirthday)
            UpdateBirthday(normalized, null);
        else if (!string.IsNullOrWhiteSpace(birthdayMmDd))
        {
            var bday = NormalizeBirthday(birthdayMmDd);
            if (bday is null)
                throw new ArgumentException("Cumpleaños inválido. Usá DD/MM.");
            UpdateBirthday(normalized, bday);
        }

        return Find(normalized) ?? throw new InvalidOperationException("No se pudo crear el perfil precargado.");
    }

    public int SetStatus(string email, string status)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;

        var normalized = status.Trim().ToLowerInvariant();
        if (normalized is not StatusPending and not StatusApproved and not StatusRejected)
            return 0;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET status = $status
            WHERE lower(email) = lower($email)
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        cmd.Parameters.AddWithValue("$status", normalized);
        return cmd.ExecuteNonQuery();
    }

    public void RecordAccess(string email)
    {
        if (!StorageReady || AppAccessExclusions.IsExcluded(email))
            return;

        var now = DateTime.UtcNow;
        var nowIso = now.ToString("O", CultureInfo.InvariantCulture);

        using var conn = Open();
        using var tx = conn.BeginTransaction();

        string? lastLoginAt = null;
        string? firstSeenAt = null;
        string status = StatusApproved;
        var exists = false;
        using (var sel = conn.CreateCommand())
        {
            sel.Transaction = tx;
            sel.CommandText = """
                SELECT last_login_at, first_seen_at, status
                FROM app_access
                WHERE lower(email) = lower($email)
                """;
            sel.Parameters.AddWithValue("$email", email);
            using var reader = sel.ExecuteReader();
            if (reader.Read())
            {
                exists = true;
                lastLoginAt = reader.IsDBNull(0) ? null : reader.GetString(0);
                firstSeenAt = reader.IsDBNull(1) ? null : reader.GetString(1);
                status = reader.IsDBNull(2) || string.IsNullOrWhiteSpace(reader.GetString(2))
                    ? StatusApproved
                    : reader.GetString(2);
            }
        }

        if (!exists)
            return;

        if (!string.Equals(status, StatusApproved, StringComparison.OrdinalIgnoreCase))
        {
            using var seen = conn.CreateCommand();
            seen.Transaction = tx;
            seen.CommandText = """
                UPDATE app_access
                SET last_seen_at = $now
                WHERE lower(email) = lower($email)
                """;
            seen.Parameters.AddWithValue("$email", email);
            seen.Parameters.AddWithValue("$now", nowIso);
            seen.ExecuteNonQuery();
            tx.Commit();
            return;
        }

        var previousIso = lastLoginAt ?? firstSeenAt;
        var increment = lastLoginAt is null
            || !TryParseUtc(previousIso, out var previousUtc)
            || ArgentinaDate(previousUtc) != ArgentinaDate(now);

        using var upd = conn.CreateCommand();
        upd.Transaction = tx;
        upd.CommandText = increment
            ? """
                UPDATE app_access
                SET last_seen_at = $now,
                    last_login_at = $now,
                    login_count = login_count + 1
                WHERE lower(email) = lower($email)
                """
            : """
                UPDATE app_access
                SET last_seen_at = $now,
                    last_login_at = COALESCE(last_login_at, $now)
                WHERE lower(email) = lower($email)
                """;
        upd.Parameters.AddWithValue("$email", email);
        upd.Parameters.AddWithValue("$now", nowIso);
        upd.ExecuteNonQuery();
        tx.Commit();
    }

    public void TouchActivity(string email)
    {
        if (!StorageReady || AppAccessExclusions.IsExcluded(email))
            return;

        var now = UtcNowIso();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET last_seen_at = $now
            WHERE email = $email
              AND (
                julianday($now) - julianday(last_seen_at)
              ) * 86400 >= 45
            """;
        cmd.Parameters.AddWithValue("$email", email);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
    }

    private static readonly TimeZoneInfo ArgentinaTimeZone = ResolveArgentinaTimeZone();

    public static bool IsRecentlyActive(string? lastSeenAtIso, TimeSpan window)
    {
        if (!TryParseUtc(lastSeenAtIso, out var instant))
            return false;

        return DateTime.UtcNow - instant <= window;
    }

    public static bool IsRegisteredToday(string? firstSeenAtIso)
    {
        if (!TryParseUtc(firstSeenAtIso, out var instant))
            return false;

        var local = TimeZoneInfo.ConvertTimeFromUtc(instant, ArgentinaTimeZone);
        var nowLocal = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ArgentinaTimeZone);
        return local.Date == nowLocal.Date;
    }

    /// <summary>
    /// Primer día de acceso (zona Argentina), independientemente de cuántas veces ingresó hoy.
    /// </summary>
    public static bool IsNewTodayRegistration(string? firstSeenAtIso, int loginCount = 0)
    {
        _ = loginCount;
        return IsRegisteredToday(firstSeenAtIso);
    }

    public static bool IsLoggedInToday(string? lastLoginAtIso)
    {
        if (!TryParseUtc(lastLoginAtIso, out var instant))
            return false;

        var local = TimeZoneInfo.ConvertTimeFromUtc(instant, ArgentinaTimeZone);
        var nowLocal = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ArgentinaTimeZone);
        return local.Date == nowLocal.Date;
    }

    public AccessSummaryDto BuildSummary(IReadOnlyList<AppAccessRecordDto> items, TimeSpan activeWindow)
    {
        var newToday = 0;
        var active = 0;
        var pending = 0;
        var loggedInToday = 0;

        foreach (var item in items)
        {
            if (string.Equals(item.Status, StatusPending, StringComparison.OrdinalIgnoreCase))
                pending++;
            if (IsNewTodayRegistration(item.FirstSeenAt))
                newToday++;
            if (IsRecentlyActive(item.LastSeenAt, activeWindow))
                active++;
            if (IsLoggedInToday(item.LastLoginAt))
                loggedInToday++;
        }

        return new AccessSummaryDto
        {
            Total = items.Count,
            ActiveCount = active,
            NewTodayCount = newToday,
            PendingCount = pending,
            LoggedInTodayCount = loggedInToday,
            ActiveWindowMinutes = (int)activeWindow.TotalMinutes,
        };
    }

    private static bool TryParseUtc(string? iso, out DateTime instant)
    {
        instant = default;
        if (string.IsNullOrWhiteSpace(iso))
            return false;

        if (!DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var parsed))
            return false;

        instant = parsed.ToUniversalTime();
        return true;
    }

    private static TimeZoneInfo ResolveArgentinaTimeZone()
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
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone("ART", TimeSpan.FromHours(-3), "Argentina", "Argentina");
    }

    public IReadOnlyList<AppAccessRecordDto> ListAll()
    {
        var list = new List<AppAccessRecordDto>();
        if (!StorageReady)
            return list;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT email, first_seen_at, last_seen_at, login_count, display_name, last_login_at, status, birthday_mmdd,
                   last_client_ip, last_client_host, last_client_hint, last_user_agent, last_client_device, fun_egg_enabled
            FROM app_access
            ORDER BY last_seen_at DESC
            """;
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var item = ReadRecord(reader);
            if (AppAccessExclusions.IsExcluded(item.Email))
                continue;
            list.Add(item);
        }

        return list;
    }

    public IReadOnlyList<AppAccessRecordDto> ListPending() =>
        ListAll()
            .Where(item => string.Equals(item.Status, StatusPending, StringComparison.OrdinalIgnoreCase))
            .ToList();

    public IReadOnlyList<AppAccessRecordDto> ListDirectory()
    {
        var list = new List<AppAccessRecordDto>();
        if (!StorageReady)
            return list;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT email, first_seen_at, last_seen_at, login_count, display_name, last_login_at, status, birthday_mmdd,
                   last_client_ip, last_client_host, last_client_hint, last_user_agent, last_client_device, fun_egg_enabled
            FROM app_access
            ORDER BY email COLLATE NOCASE
            """;
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadRecord(reader));

        return list;
    }

    private void EnsureSchema()
    {
        using var conn = Open();
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = """
                CREATE TABLE IF NOT EXISTS app_access (
                    email TEXT PRIMARY KEY,
                    first_seen_at TEXT NOT NULL,
                    last_seen_at TEXT NOT NULL,
                    login_count INTEGER NOT NULL DEFAULT 1,
                    display_name TEXT NULL
                )
                """;
            cmd.ExecuteNonQuery();
        }

        EnsureColumn(conn, "app_access", "display_name", "TEXT NULL");
        EnsureColumn(conn, "app_access", "last_login_at", "TEXT NULL");
        EnsureColumn(conn, "app_access", "status", "TEXT NOT NULL DEFAULT 'approved'");
        EnsureColumn(conn, "app_access", "is_st2_admin", "INTEGER NOT NULL DEFAULT 0");
        EnsureColumn(conn, "app_access", "birthday_mmdd", "TEXT NULL");
        EnsureColumn(conn, "app_access", "fun_egg_enabled", "INTEGER NOT NULL DEFAULT 1");
        EnsureColumn(conn, "app_access", "last_client_ip", "TEXT NULL");
        EnsureColumn(conn, "app_access", "last_client_host", "TEXT NULL");
        EnsureColumn(conn, "app_access", "last_client_hint", "TEXT NULL");
        EnsureColumn(conn, "app_access", "last_user_agent", "TEXT NULL");
        EnsureColumn(conn, "app_access", "last_client_device", "TEXT NULL");
        using (var flags = conn.CreateCommand())
        {
            flags.CommandText = """
                CREATE TABLE IF NOT EXISTS app_runtime_flags (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """;
            flags.ExecuteNonQuery();
        }
        using (var notices = conn.CreateCommand())
        {
            notices.CommandText = """
                CREATE TABLE IF NOT EXISTS app_access_owner_notices (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    kind TEXT NOT NULL,
                    target_email TEXT NOT NULL,
                    actor_email TEXT NOT NULL,
                    message TEXT NULL,
                    created_at TEXT NOT NULL,
                    seen INTEGER NOT NULL DEFAULT 0
                )
                """;
            notices.ExecuteNonQuery();
        }
        using (var idx = conn.CreateCommand())
        {
            idx.CommandText = """
                CREATE INDEX IF NOT EXISTS idx_app_access_owner_notices_seen
                ON app_access_owner_notices (seen, created_at)
                """;
            idx.ExecuteNonQuery();
        }
        using (var hist = conn.CreateCommand())
        {
            hist.CommandText = """
                CREATE TABLE IF NOT EXISTS app_access_client_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL,
                    device_id TEXT NOT NULL,
                    client_hint TEXT NULL,
                    user_agent TEXT NULL,
                    browser TEXT NULL,
                    client_ip TEXT NULL,
                    client_host TEXT NULL,
                    first_seen_at TEXT NOT NULL,
                    last_seen_at TEXT NOT NULL,
                    UNIQUE(email, device_id)
                )
                """;
            hist.ExecuteNonQuery();
        }
        using (var histIdx = conn.CreateCommand())
        {
            histIdx.CommandText = """
                CREATE INDEX IF NOT EXISTS idx_app_access_client_history_email_last
                ON app_access_client_history (email, last_seen_at DESC)
                """;
            histIdx.ExecuteNonQuery();
        }
        using (var audit = conn.CreateCommand())
        {
            audit.CommandText = """
                CREATE TABLE IF NOT EXISTS app_access_audit (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    actor_email TEXT NOT NULL,
                    action TEXT NOT NULL,
                    target_email TEXT NOT NULL,
                    detail TEXT NULL
                )
                """;
            audit.ExecuteNonQuery();
        }
        using (var auditIdx = conn.CreateCommand())
        {
            auditIdx.CommandText = """
                CREATE INDEX IF NOT EXISTS idx_app_access_audit_created
                ON app_access_audit (created_at DESC, id DESC)
                """;
            auditIdx.ExecuteNonQuery();
        }
        using (var usage = conn.CreateCommand())
        {
            usage.CommandText = """
                CREATE TABLE IF NOT EXISTS app_access_usage (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    day_ar TEXT NOT NULL,
                    email TEXT NOT NULL,
                    module TEXT NOT NULL,
                    hits INTEGER NOT NULL DEFAULT 1,
                    first_at TEXT NOT NULL,
                    last_at TEXT NOT NULL,
                    UNIQUE(day_ar, email, module)
                )
                """;
            usage.ExecuteNonQuery();
        }
        using (var usageIdx = conn.CreateCommand())
        {
            usageIdx.CommandText = """
                CREATE INDEX IF NOT EXISTS idx_app_access_usage_day
                ON app_access_usage (day_ar, last_at DESC)
                """;
            usageIdx.ExecuteNonQuery();
        }
        using (var backfill = conn.CreateCommand())
        {
            backfill.CommandText = """
                UPDATE app_access
                SET status = 'approved'
                WHERE status IS NULL OR trim(status) = ''
                """;
            backfill.ExecuteNonQuery();
        }

        ResetClientTrackingOnce(conn);
    }

    /// <summary>
    /// Borrado de una sola vez de los datos de equipos (navegador, id, IP, host) del panel: los
    /// registros viejos contaban como equipo nuevo cada navegador con el almacenamiento borrado.
    /// Desde acá se cuenta con la cookie estable. No toca usuarios, permisos ni días de ingreso.
    /// Para volver a limpiar en el futuro, cambiar la clave.
    /// </summary>
    private static void ResetClientTrackingOnce(SqliteConnection conn)
    {
        const string flagKey = "client_tracking_reset_2026_12_03";
        using (var check = conn.CreateCommand())
        {
            check.CommandText = "SELECT 1 FROM app_runtime_flags WHERE key = $k LIMIT 1";
            check.Parameters.AddWithValue("$k", flagKey);
            if (check.ExecuteScalar() is not null)
                return;
        }

        using var tx = conn.BeginTransaction();
        using (var cmd = conn.CreateCommand())
        {
            cmd.Transaction = tx;
            cmd.CommandText = """
                DELETE FROM app_access_client_history;
                UPDATE app_access
                SET last_client_ip = NULL,
                    last_client_host = NULL,
                    last_client_hint = NULL,
                    last_user_agent = NULL,
                    last_client_device = NULL;
                INSERT INTO app_runtime_flags (key, value) VALUES ($k, $now);
                """;
            cmd.Parameters.AddWithValue("$k", flagKey);
            cmd.Parameters.AddWithValue("$now", UtcNowIso());
            cmd.ExecuteNonQuery();
        }
        tx.Commit();
    }

    /// <summary>Día calendario argentino, para agrupar el uso diario.</summary>
    private static string ArgentinaDayKey() =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ArgentinaTimeZone)
            .ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>Suma una apertura de módulo al contador del día (no guarda historial por clic).</summary>
    public void RecordModuleUsage(string email, string module)
    {
        if (!StorageReady) return;
        var mail = PlanUserIdentity.ValidateAndNormalize(email);
        var mod = (module ?? "").Trim().ToLowerInvariant();
        if (mail is null || mod.Length == 0 || mod.Length > 60) return;
        // El dueño no se cuenta a sí mismo en el panel de uso.
        if (St2SuperAdmin.Is(mail)) return;

        var now = UtcNowIso();
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO app_access_usage (day_ar, email, module, hits, first_at, last_at)
            VALUES ($day, $email, $module, 1, $now, $now)
            ON CONFLICT(day_ar, email, module) DO UPDATE SET
                hits = hits + 1,
                last_at = $now
            """;
        cmd.Parameters.AddWithValue("$day", ArgentinaDayKey());
        cmd.Parameters.AddWithValue("$email", mail);
        cmd.Parameters.AddWithValue("$module", mod);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
        // Sin purge: el historial de uso se conserva para comparar meses / años.
    }

    /// <summary>
    /// Borra el uso del dueño. Se registró antes de excluirlo, y mezclado
    /// con el resto ensucia el panel.
    /// </summary>
    public int PurgeOwnerUsage()
    {
        if (!StorageReady) return 0;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM app_access_usage WHERE lower(email) = lower($email)";
        cmd.Parameters.AddWithValue("$email", St2SuperAdmin.PrimaryEmail);
        var removed = cmd.ExecuteNonQuery();
        if (removed > 0)
            _logger.LogInformation("Uso del dueño purgado: {Count} fila(s)", removed);
        return removed;
    }

    /// <summary>0 = todo el historial; 1/3/7/15/30 = ventana corta.</summary>
    public const int UsageAllDays = 0;

    /// <summary>Rangos del panel: todo + hoy, 3, 7, 15 y 30 días calendario AR.</summary>
    public static readonly int[] UsageRangeDays = [0, 1, 3, 7, 15, 30];

    /// <summary>Acepta solo los chips del panel; cualquier otro valor cae a todo.</summary>
    public static int NormalizeUsageDays(int days) =>
        Array.IndexOf(UsageRangeDays, days) >= 0 ? days : UsageAllDays;

    /// <summary>Primer día incluido; null = sin corte (todo el historial).</summary>
    private static string? UsageCutoffDay(int days)
    {
        var span = NormalizeUsageDays(days);
        if (span == UsageAllDays) return null;
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ArgentinaTimeZone)
            .Date.AddDays(-(span - 1))
            .ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// Uso agregado por persona y módulo. days=0 → historial completo.
    /// </summary>
    public IReadOnlyList<AppAccessUsageDto> ListUsage(int days, int limit = 800)
    {
        if (!StorageReady) return Array.Empty<AppAccessUsageDto>();
        var take = Math.Clamp(limit, 1, 2000);
        var cutoff = UsageCutoffDay(days);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = cutoff is null
            ? """
                SELECT email, module, SUM(hits) AS hits, MIN(first_at) AS first_at, MAX(last_at) AS last_at
                FROM app_access_usage
                WHERE lower(email) <> lower($owner)
                GROUP BY email, module
                ORDER BY MAX(last_at) DESC
                LIMIT $limit
                """
            : """
                SELECT email, module, SUM(hits) AS hits, MIN(first_at) AS first_at, MAX(last_at) AS last_at
                FROM app_access_usage
                WHERE day_ar >= $cutoff AND lower(email) <> lower($owner)
                GROUP BY email, module
                ORDER BY MAX(last_at) DESC
                LIMIT $limit
                """;
        if (cutoff is not null)
            cmd.Parameters.AddWithValue("$cutoff", cutoff);
        cmd.Parameters.AddWithValue("$owner", St2SuperAdmin.PrimaryEmail);
        cmd.Parameters.AddWithValue("$limit", take);

        var list = new List<AppAccessUsageDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new AppAccessUsageDto
            {
                Email = reader.IsDBNull(0) ? "" : reader.GetString(0),
                Module = reader.IsDBNull(1) ? "" : reader.GetString(1),
                Hits = reader.IsDBNull(2) ? 0 : reader.GetInt32(2),
                FirstAt = reader.IsDBNull(3) ? "" : reader.GetString(3),
                LastAt = reader.IsDBNull(4) ? "" : reader.GetString(4),
            });
        }

        return list;
    }

    /// <summary>
    /// Días distintos con actividad por persona en la ventana.
    /// </summary>
    public IReadOnlyDictionary<string, int> ListUsageActiveDays(int days)
    {
        var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        if (!StorageReady) return map;

        var cutoff = UsageCutoffDay(days);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = cutoff is null
            ? """
                SELECT email, COUNT(DISTINCT day_ar)
                FROM app_access_usage
                WHERE lower(email) <> lower($owner)
                GROUP BY email
                """
            : """
                SELECT email, COUNT(DISTINCT day_ar)
                FROM app_access_usage
                WHERE day_ar >= $cutoff AND lower(email) <> lower($owner)
                GROUP BY email
                """;
        if (cutoff is not null)
            cmd.Parameters.AddWithValue("$cutoff", cutoff);
        cmd.Parameters.AddWithValue("$owner", St2SuperAdmin.PrimaryEmail);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            if (reader.IsDBNull(0)) continue;
            map[reader.GetString(0)] = reader.IsDBNull(1) ? 0 : reader.GetInt32(1);
        }

        return map;
    }

    /// <summary>Totales por mes calendario AR (yyyy-MM), más reciente primero.</summary>
    public IReadOnlyList<AppAccessUsageMonthDto> ListUsageByMonth(int days = 0)
    {
        if (!StorageReady) return Array.Empty<AppAccessUsageMonthDto>();
        var cutoff = UsageCutoffDay(days);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = cutoff is null
            ? """
                SELECT substr(day_ar, 1, 7) AS month,
                       SUM(hits) AS hits,
                       COUNT(DISTINCT email) AS people,
                       COUNT(DISTINCT module) AS modules
                FROM app_access_usage
                WHERE lower(email) <> lower($owner)
                GROUP BY substr(day_ar, 1, 7)
                ORDER BY month DESC
                """
            : """
                SELECT substr(day_ar, 1, 7) AS month,
                       SUM(hits) AS hits,
                       COUNT(DISTINCT email) AS people,
                       COUNT(DISTINCT module) AS modules
                FROM app_access_usage
                WHERE day_ar >= $cutoff AND lower(email) <> lower($owner)
                GROUP BY substr(day_ar, 1, 7)
                ORDER BY month DESC
                """;
        if (cutoff is not null)
            cmd.Parameters.AddWithValue("$cutoff", cutoff);
        cmd.Parameters.AddWithValue("$owner", St2SuperAdmin.PrimaryEmail);

        var list = new List<AppAccessUsageMonthDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new AppAccessUsageMonthDto
            {
                Month = reader.IsDBNull(0) ? "" : reader.GetString(0),
                Hits = reader.IsDBNull(1) ? 0 : reader.GetInt32(1),
                People = reader.IsDBNull(2) ? 0 : reader.GetInt32(2),
                Modules = reader.IsDBNull(3) ? 0 : reader.GetInt32(3),
            });
        }

        return list;
    }

    /// <summary>Detalle módulo×mes para el desglose del historial.</summary>
    public IReadOnlyList<AppAccessUsageMonthModuleDto> ListUsageModulesByMonth(int days = 0)
    {
        if (!StorageReady) return Array.Empty<AppAccessUsageMonthModuleDto>();
        var cutoff = UsageCutoffDay(days);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = cutoff is null
            ? """
                SELECT substr(day_ar, 1, 7) AS month, module, SUM(hits) AS hits, COUNT(DISTINCT email) AS people
                FROM app_access_usage
                WHERE lower(email) <> lower($owner)
                GROUP BY substr(day_ar, 1, 7), module
                ORDER BY month DESC, hits DESC
                """
            : """
                SELECT substr(day_ar, 1, 7) AS month, module, SUM(hits) AS hits, COUNT(DISTINCT email) AS people
                FROM app_access_usage
                WHERE day_ar >= $cutoff AND lower(email) <> lower($owner)
                GROUP BY substr(day_ar, 1, 7), module
                ORDER BY month DESC, hits DESC
                """;
        if (cutoff is not null)
            cmd.Parameters.AddWithValue("$cutoff", cutoff);
        cmd.Parameters.AddWithValue("$owner", St2SuperAdmin.PrimaryEmail);

        var list = new List<AppAccessUsageMonthModuleDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new AppAccessUsageMonthModuleDto
            {
                Month = reader.IsDBNull(0) ? "" : reader.GetString(0),
                Module = reader.IsDBNull(1) ? "" : reader.GetString(1),
                Hits = reader.IsDBNull(2) ? 0 : reader.GetInt32(2),
                People = reader.IsDBNull(3) ? 0 : reader.GetInt32(3),
            });
        }

        return list;
    }

    public void AddOwnerNotice(string kind, string targetEmail, string actorEmail, string? message = null)
    {
        if (!StorageReady) return;
        var target = PlanUserIdentity.ValidateAndNormalize(targetEmail);
        var actor = PlanUserIdentity.ValidateAndNormalize(actorEmail);
        if (target is null || actor is null) return;
        var kindNorm = string.IsNullOrWhiteSpace(kind) ? "preset_created" : kind.Trim().ToLowerInvariant();

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO app_access_owner_notices (kind, target_email, actor_email, message, created_at, seen)
            VALUES ($kind, $target, $actor, $msg, $created, 0)
            """;
        cmd.Parameters.AddWithValue("$kind", kindNorm);
        cmd.Parameters.AddWithValue("$target", target);
        cmd.Parameters.AddWithValue("$actor", actor);
        cmd.Parameters.AddWithValue("$msg", (object?)message ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$created", DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture));
        cmd.ExecuteNonQuery();
    }

    public IReadOnlyList<AppAccessOwnerNoticeDto> ListUnseenOwnerNotices(int limit = 40)
    {
        if (!StorageReady) return Array.Empty<AppAccessOwnerNoticeDto>();
        var take = Math.Clamp(limit, 1, 100);
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT id, kind, target_email, actor_email, message, created_at
            FROM app_access_owner_notices
            WHERE seen = 0
            ORDER BY created_at DESC, id DESC
            LIMIT $limit
            """;
        cmd.Parameters.AddWithValue("$limit", take);
        var list = new List<AppAccessOwnerNoticeDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new AppAccessOwnerNoticeDto
            {
                Id = reader.GetInt32(0),
                Kind = reader.IsDBNull(1) ? "" : reader.GetString(1),
                TargetEmail = reader.IsDBNull(2) ? "" : reader.GetString(2),
                ActorEmail = reader.IsDBNull(3) ? "" : reader.GetString(3),
                Message = reader.IsDBNull(4) ? null : reader.GetString(4),
                CreatedAt = reader.IsDBNull(5) ? "" : reader.GetString(5),
            });
        }
        return list;
    }

    public int MarkOwnerNoticesSeen(IEnumerable<int>? ids = null)
    {
        if (!StorageReady) return 0;
        using var conn = Open();
        var idList = ids?.Where(id => id > 0).Distinct().ToList();
        using var cmd = conn.CreateCommand();
        if (idList is { Count: > 0 })
        {
            var placeholders = string.Join(",", idList.Select((_, i) => $"$id{i}"));
            cmd.CommandText = $"UPDATE app_access_owner_notices SET seen = 1 WHERE seen = 0 AND id IN ({placeholders})";
            for (var i = 0; i < idList.Count; i++)
                cmd.Parameters.AddWithValue($"$id{i}", idList[i]);
        }
        else
        {
            cmd.CommandText = "UPDATE app_access_owner_notices SET seen = 1 WHERE seen = 0";
        }
        return cmd.ExecuteNonQuery();
    }

    public bool IsSt2Admin(string? email)
    {
        if (St2SuperAdmin.Is(email))
            return true;
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return false;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT is_st2_admin FROM app_access
            WHERE lower(email) = lower($email)
            LIMIT 1
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        var raw = cmd.ExecuteScalar();
        if (raw is null || raw is DBNull)
            return false;
        return Convert.ToInt32(raw, CultureInfo.InvariantCulture) != 0;
    }

    public int SetSt2Admin(string email, bool isAdmin)
    {
        if (!StorageReady || string.IsNullOrWhiteSpace(email))
            return 0;
        if (St2SuperAdmin.Is(email))
            return 0;

        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE app_access
            SET is_st2_admin = $admin
            WHERE lower(email) = lower($email)
            """;
        cmd.Parameters.AddWithValue("$email", email.Trim());
        cmd.Parameters.AddWithValue("$admin", isAdmin ? 1 : 0);
        return cmd.ExecuteNonQuery();
    }

    public bool AreEasterEggsEnabled()
    {
        try
        {
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT value FROM app_runtime_flags WHERE key = 'easter_eggs' LIMIT 1";
            var raw = cmd.ExecuteScalar() as string;
            return !string.Equals(raw, "0", StringComparison.Ordinal);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "No se pudo leer el flag de easter eggs");
            return true;
        }
    }

    public void SetEasterEggsEnabled(bool enabled)
    {
        using var conn = Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO app_runtime_flags (key, value) VALUES ('easter_eggs', $v)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """;
        cmd.Parameters.AddWithValue("$v", enabled ? "1" : "0");
        cmd.ExecuteNonQuery();
    }

    private static AppAccessRecordDto ReadRecord(SqliteDataReader reader)
    {
        var status = reader.FieldCount > 6 && !reader.IsDBNull(6) ? reader.GetString(6) : StatusApproved;
        if (string.IsNullOrWhiteSpace(status))
            status = StatusApproved;

        return new AppAccessRecordDto
        {
            Email = reader.GetString(0),
            FirstSeenAt = reader.GetString(1),
            LastSeenAt = reader.GetString(2),
            LoginCount = reader.GetInt32(3),
            DisplayName = reader.IsDBNull(4) ? null : reader.GetString(4),
            LastLoginAt = reader.FieldCount > 5 && !reader.IsDBNull(5) ? reader.GetString(5) : null,
            Status = status.Trim().ToLowerInvariant(),
            // Lo cargado en ADMIN manda; si no hay, la lista base de cumpleaños del equipo.
            BirthdayMmDd = reader.FieldCount > 7 && !reader.IsDBNull(7) && !string.IsNullOrWhiteSpace(reader.GetString(7))
                ? reader.GetString(7)
                : St2Birthdays.MmDdFor(reader.GetString(0)),
            LastClientIp = reader.FieldCount > 8 && !reader.IsDBNull(8) ? reader.GetString(8) : null,
            LastClientHost = reader.FieldCount > 9 && !reader.IsDBNull(9) ? reader.GetString(9) : null,
            LastClientHint = reader.FieldCount > 10 && !reader.IsDBNull(10) ? reader.GetString(10) : null,
            LastUserAgent = reader.FieldCount > 11 && !reader.IsDBNull(11) ? reader.GetString(11) : null,
            LastClientDevice = reader.FieldCount > 12 && !reader.IsDBNull(12) ? reader.GetString(12) : null,
            FunEggEnabled = reader.FieldCount <= 13 || reader.IsDBNull(13) || reader.GetInt32(13) != 0,
        };
    }

    private static void EnsureColumn(SqliteConnection conn, string table, string column, string typeSql)
    {
        using var check = conn.CreateCommand();
        check.CommandText = $"PRAGMA table_info({table})";
        using var reader = check.ExecuteReader();
        while (reader.Read())
        {
            if (string.Equals(reader.GetString(1), column, StringComparison.OrdinalIgnoreCase))
                return;
        }

        reader.Close();
        using var alter = conn.CreateCommand();
        alter.CommandText = $"ALTER TABLE {table} ADD COLUMN {column} {typeSql}";
        alter.ExecuteNonQuery();
    }

    private void EnsureWritable(string dir)
    {
        try
        {
            var probe = Path.Combine(dir, ".write-test-access");
            File.WriteAllText(probe, DateTime.UtcNow.ToString(CultureInfo.InvariantCulture));
            File.Delete(probe);
            StorageReady = true;
        }
        catch (Exception ex)
        {
            StorageReady = false;
            _logger.LogError(ex, "Sin permiso de escritura en {Dir}", dir);
        }
    }

    private SqliteConnection Open()
    {
        var conn = new SqliteConnection($"Data Source={_dbPath}");
        conn.Open();
        using (var pragma = conn.CreateCommand())
        {
            pragma.CommandText = "PRAGMA journal_mode=WAL;";
            pragma.ExecuteNonQuery();
        }

        return conn;
    }

    private static DateTime ArgentinaDate(DateTime utc)
    {
        var instant = DateTime.SpecifyKind(utc, DateTimeKind.Utc);
        return TimeZoneInfo.ConvertTimeFromUtc(instant, ArgentinaTimeZone).Date;
    }

    private static string UtcNowIso() =>
        DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture);
}

public sealed class AppAccessRecordDto
{
    public string Email { get; init; } = "";
    public string FirstSeenAt { get; init; } = "";
    public string LastSeenAt { get; init; } = "";
    public int LoginCount { get; init; }
    public string? DisplayName { get; init; }
    public string? LastLoginAt { get; init; }
    public string Status { get; init; } = AppAccessRepository.StatusApproved;
    /// <summary>MM-DD opcional (calendario Argentina para cumpleaños).</summary>
    public string? BirthdayMmDd { get; init; }
    public string? LastClientIp { get; init; }
    public string? LastClientHost { get; init; }
    public string? LastClientHint { get; init; }
    public string? LastUserAgent { get; init; }
    public string? LastClientDevice { get; init; }
    /// <summary>Huevo visual propio. El de cumpleaños no depende de esto.</summary>
    public bool FunEggEnabled { get; init; } = true;
}

public sealed class AppAccessClientHistoryDto
{
    public string DeviceId { get; init; } = "";
    public string? ClientHint { get; init; }
    public string? UserAgent { get; init; }
    public string? Browser { get; init; }
    public string? ClientIp { get; init; }
    public string? ClientHost { get; init; }
    public string FirstSeenAt { get; init; } = "";
    public string LastSeenAt { get; init; } = "";
    public string Label { get; init; } = "";
}

public sealed class AppAccessAuditDto
{
    public int Id { get; init; }
    public string CreatedAt { get; init; } = "";
    public string ActorEmail { get; init; } = "";
    public string Action { get; init; } = "";
    public string TargetEmail { get; init; } = "";
    public string? Detail { get; init; }
}

public sealed class AppAccessUsageDto
{
    public string Email { get; init; } = "";
    public string Module { get; init; } = "";
    public int Hits { get; init; }
    public string FirstAt { get; init; } = "";
    public string LastAt { get; init; } = "";
}

public sealed class AppAccessUsageMonthDto
{
    public string Month { get; init; } = "";
    public int Hits { get; init; }
    public int People { get; init; }
    public int Modules { get; init; }
}

public sealed class AppAccessUsageMonthModuleDto
{
    public string Month { get; init; } = "";
    public string Module { get; init; } = "";
    public int Hits { get; init; }
    public int People { get; init; }
}

public sealed class AccessSummaryDto
{
    public int Total { get; init; }
    public int ActiveCount { get; init; }
    public int NewTodayCount { get; init; }
    public int PendingCount { get; init; }
    public int LoggedInTodayCount { get; init; }
    public int ActiveWindowMinutes { get; init; }
}

public sealed class AccessDecisionRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("email")]
    public string Email { get; set; } = "";

    [System.Text.Json.Serialization.JsonPropertyName("action")]
    public string Action { get; set; } = "";
}

public sealed class AccessPresetRequest
{
    public string Email { get; set; } = "";
    public string? DisplayName { get; set; }
    public string? BirthdayMmDd { get; set; }
    public bool ClearBirthday { get; set; }
    public bool? Oportunidad { get; set; }
    public bool? PdfPortal { get; set; }
    public bool? Blanqueo { get; set; }
    public bool? BlanqueoConfirm { get; set; }
    public bool? BlanqueoLoad { get; set; }
    public bool? BorradoBases { get; set; }
    public bool? BorradoBasesConfirm { get; set; }
    public bool? BorradoBasesLoad { get; set; }
    public bool? PlanillasSqlOnvio { get; set; }
    public bool? PlanillasTransferencia { get; set; }
    public bool? PlanillasReferral { get; set; }
    public bool? PlanillasLeia { get; set; }
    public bool? PlanillasBukowski { get; set; }
    public bool? PlanillasLegal { get; set; }
    public bool? LegalFirm { get; set; }
    public bool? LegalHighq { get; set; }
    public bool? LegalWestlaw { get; set; }
    public bool? LegalCocounsel { get; set; }
    public bool? PlanillasChile { get; set; }
    public bool? ChileTransferencia { get; set; }
    public bool? ChileReferral { get; set; }
    public bool? ChileSaad { get; set; }
    public bool? ChileHr { get; set; }
    public bool? ChileWiki { get; set; }
    public bool? ChileLp { get; set; }
    public bool? ChilePowerapps { get; set; }
    public bool? St2Admin { get; set; }
}

public sealed class AccessDisplayNameRequest
{
    public string Email { get; set; } = "";
    public string? DisplayName { get; set; }
    /// <summary>DD/MM o MM-DD. Enviar vacío + ClearBirthday para borrar.</summary>
    public string? BirthdayMmDd { get; set; }
    public bool ClearBirthday { get; set; }
    /// <summary>Null = no cambiar. Solo el huevo propio, no el de cumpleaños.</summary>
    public bool? FunEggEnabled { get; set; }
}

public sealed class OwnerNoticesSeenRequest
{
    public List<int>? Ids { get; set; }
}

public sealed class AppAccessOwnerNoticeDto
{
    public int Id { get; set; }
    public string Kind { get; set; } = "";
    public string TargetEmail { get; set; } = "";
    public string ActorEmail { get; set; } = "";
    public string? Message { get; set; }
    public string CreatedAt { get; set; } = "";
}
