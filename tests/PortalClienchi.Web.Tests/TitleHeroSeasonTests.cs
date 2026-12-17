using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Logging.Abstractions;
using PortalClienchi.Web.Planillas;
using Xunit;

namespace PortalClienchi.Web.Tests;

// Temporada nueva del ranking de Bejermancia: al arrancar se vacía una sola vez; bloqueados y nombres del admin quedan en cero.
public sealed class TitleHeroSeasonTests : IDisposable
{
    private readonly string _dataDir = Path.Combine(Path.GetTempPath(), "st2-titlehero-season", Guid.NewGuid().ToString("N"));

    public TitleHeroSeasonTests() => Environment.SetEnvironmentVariable("ST2_DATA_DIR", _dataDir);

    public void Dispose()
    {
        Environment.SetEnvironmentVariable("ST2_DATA_DIR", null);
        SqliteConnection.ClearAllPools();
        try { Directory.Delete(_dataDir, true); } catch (IOException) { }
    }

    private static TitleHeroRankingRepository NewRepo() => new(NullLogger<TitleHeroRankingRepository>.Instance);

    private void ForgetSeason()
    {
        using var conn = new SqliteConnection($"Data Source={Path.Combine(_dataDir, "title_hero.db")}");
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM title_hero_meta WHERE key = 'season'";
        cmd.ExecuteNonQuery();
    }

    [Fact]
    public void New_season_clears_the_ranking_once_and_keeps_blocked_players_at_zero()
    {
        var repo = NewRepo();
        repo.Submit("guest:a", false, "Ana", 80, 40, 5000);
        repo.Submit("guest:b", false, "Beto", 30, 20, 900);
        repo.SetBlocked("guest:b", true);
        ForgetSeason();   // como una base de la temporada anterior

        var fresh = NewRepo();
        var rows = fresh.Ranking(50, null, admin: true);
        Assert.DoesNotContain(rows, r => r.Name == "Ana");
        var beto = Assert.Single(rows);
        Assert.Equal(0, beto.Cleared);

        // ya en la temporada nueva, arrancar otra vez no borra nada
        fresh.Submit("guest:c", false, "Caro", 12, 8, 100);
        Assert.Contains(NewRepo().Ranking(50, null, admin: true), r => r.Name == "Caro");
    }

    [Fact]
    public void Restarting_the_server_does_not_change_anyones_progress()
    {
        // las migraciones de 4 a 5 y de 5 a 6 actos se repetían en cada arranque y multiplicaban el progreso
        var repo = NewRepo();
        repo.Submit("guest:a", false, "Ana", 100, 40, 5000);
        for (var i = 0; i < 5; i++) repo = NewRepo();
        Assert.Equal(100, Assert.Single(repo.Ranking(50, null)).Cleared);
    }
}
