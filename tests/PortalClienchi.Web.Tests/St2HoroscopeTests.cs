using Xunit;

namespace PortalClienchi.Web.Tests;

public sealed class St2HoroscopeTests
{
    [Fact]
    public void Keeps_whole_sentences_within_the_limit()
    {
        const string text = "Things are looking up at work. You may receive recognition. This is also a good time to plan.";
        Assert.Equal("Things are looking up at work. You may receive recognition.", St2InfoEndpoints.FirstSentences(text, 70));
        Assert.Equal(text, St2InfoEndpoints.FirstSentences(text, 500));
    }

    [Fact]
    public void Long_first_sentence_is_kept_whole()
    {
        var first = new string('a', 300) + ".";
        Assert.Equal(first, St2InfoEndpoints.FirstSentences(first + " Second.", 220));
        Assert.Equal("", St2InfoEndpoints.FirstSentences("   ", 220));
    }
}
