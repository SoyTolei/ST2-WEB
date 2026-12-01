using PortalClienchi.Web.Planillas;
using Xunit;

namespace PortalClienchi.Web.Tests;

public sealed class St2BirthdaysTests
{
    [Fact]
    public void List_is_day_month_and_emails_are_lowercase()
    {
        // DD/MM (Argentina): 03/12 es 3 de diciembre, no 12 de marzo.
        Assert.Equal("12-03", St2Birthdays.MmDdFor("eleana.blanco@thomsonreuters.com"));
        Assert.Equal("02-26", St2Birthdays.MmDdFor("belen.foschiatti@thomsonreuters.com"));
        // Correo con mayúsculas en la lista original: se encuentra igual.
        Assert.Equal("05-22", St2Birthdays.MmDdFor("Roselba.delV.BenitezdeRuiz@thomsonreuters.com"));
        Assert.All(St2Birthdays.All, e => Assert.Equal(e.Email, e.Email.ToLowerInvariant()));
        Assert.Equal(St2Birthdays.All.Count, St2Birthdays.All.Select(e => e.Email).Distinct().Count());
    }

    [Fact]
    public void Unknown_email_has_no_birthday()
    {
        Assert.Null(St2Birthdays.MmDdFor("nadie@thomsonreuters.com"));
        Assert.Null(St2Birthdays.MmDdFor(null));
    }
}
