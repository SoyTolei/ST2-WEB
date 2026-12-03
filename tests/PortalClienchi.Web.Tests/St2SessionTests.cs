using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using PortalClienchi.Web.Planillas;
using Xunit;

namespace PortalClienchi.Web.Tests;

public sealed class St2SessionTests
{
    private const string Email = "ana.perez@thomsonreuters.com";

    private static DefaultHttpContext ContextWithCookie(string? cookieHeader)
    {
        var ctx = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        if (cookieHeader is not null)
            ctx.Request.Headers.Cookie = cookieHeader;
        return ctx;
    }

    private static string SetCookieHeader(HttpContext ctx) => ctx.Response.Headers.SetCookie.ToString();

    private static string CookieExpiringIn(TimeSpan left)
    {
        var exp = DateTimeOffset.UtcNow.Add(left).ToUnixTimeSeconds();
        return $"{PlanUserIdentity.CookieName}=v1.x.{exp}.sig";
    }

    [Fact]
    public void Session_is_renewed_when_older_than_a_day()
    {
        // Le quedan 60 días (entró hace 30): se le da un pase nuevo de 90.
        var ctx = ContextWithCookie(CookieExpiringIn(TimeSpan.FromDays(60)));
        PlanUserIdentity.RefreshCookieIfAging(ctx, Email);

        var header = SetCookieHeader(ctx);
        Assert.Contains(PlanUserIdentity.CookieName + "=", header);
        // El pase nuevo es válido (firma y vencimiento) para el mismo correo.
        var next = ContextWithCookie(header.Split(';')[0]);
        Assert.Equal(Email, PlanUserIdentity.GetFromRequest(next));
    }

    [Fact]
    public void Fresh_session_is_not_rewritten_on_every_request()
    {
        var ctx = ContextWithCookie(CookieExpiringIn(TimeSpan.FromDays(89.5)));
        PlanUserIdentity.RefreshCookieIfAging(ctx, Email);
        Assert.Equal("", SetCookieHeader(ctx));
    }

    [Fact]
    public void Without_session_cookie_nothing_is_issued()
    {
        var ctx = ContextWithCookie(null);
        PlanUserIdentity.RefreshCookieIfAging(ctx, Email);
        Assert.Equal("", SetCookieHeader(ctx));
    }

    [Fact]
    public void Device_id_from_server_cookie_wins_over_browser_storage()
    {
        // El Edge de siempre, pero con el almacenamiento local borrado (id nuevo): sigue siendo el mismo.
        var ctx = ContextWithCookie($"{AppAccessClientInfo.DeviceCookieName}=abc123def456");
        Assert.Equal("abc123def456", AppAccessClientInfo.ResolveStableDeviceId(ctx, "zzz999yyy888", null));
    }

    [Fact]
    public void Browser_id_is_adopted_and_saved_when_there_is_no_cookie()
    {
        var ctx = ContextWithCookie(null);
        Assert.Equal("abc123def456", AppAccessClientInfo.ResolveStableDeviceId(ctx, "abc123def456", null));
        Assert.Contains($"{AppAccessClientInfo.DeviceCookieName}=abc123def456", SetCookieHeader(ctx));
    }

    [Fact]
    public void No_id_is_invented_without_cookie_or_browser_id()
    {
        var ctx = ContextWithCookie(null);
        Assert.Null(AppAccessClientInfo.ResolveStableDeviceId(ctx, null, null));
        Assert.Equal("", SetCookieHeader(ctx));
    }
}
