using PortalClienchi.Web.Planillas;
using Xunit;

namespace PortalClienchi.Web.Tests;

public sealed class TitleHeroRankingTests
{
    [Theory]
    [InlineData(0, "Sin stages")]
    [InlineData(1, "Normal 1-1")]
    [InlineData(10, "Normal 1-10")]
    [InlineData(11, "Normal 2-1")]
    [InlineData(40, "Normal 4-10")]
    [InlineData(41, "Normal 5-1")]
    [InlineData(50, "Normal 5-10")]
    [InlineData(60, "Normal 6-10")]
    [InlineData(61, "Pesadilla 1-1")]
    [InlineData(240, "Tormento 6-10")]
    [InlineData(999, "Tormento 6-10")]
    public void Stage_label_matches_the_game(int cleared, string expected) =>
        Assert.Equal(expected, TitleHeroRankingRepository.StageLabel(cleared));

    [Theory]
    [InlineData("  Ana   Pérez ", "Ana Pérez")]
    [InlineData("<b>Leo</b>", "bLeo/b")]
    [InlineData("x", null)]
    [InlineData("", null)]
    [InlineData("Un nombre larguísimo que no entra", "Un nombre larguísimo que")]
    public void Guest_names_are_cleaned(string raw, string? expected) =>
        Assert.Equal(expected, TitleHeroRankingRepository.CleanName(raw));
}
