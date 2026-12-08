using PortalClienchi.Web.Planillas;

namespace PortalClienchi.Web;

public static class St2AccessMiddleware
{
    public static bool IsSessionExempt(PathString path, string method)
    {
        if (path.Equals("/api/planillas/session", StringComparison.OrdinalIgnoreCase))
        {
            return HttpMethods.IsGet(method)
                || HttpMethods.IsPost(method)
                || HttpMethods.IsDelete(method);
        }

        // Solo registrado en Development; debe ser público para poder crear la cookie local.
        if (path.Equals("/api/planillas/session/local-dev", StringComparison.OrdinalIgnoreCase)
            && HttpMethods.IsPost(method))
        {
            return true;
        }

        if (path.Equals("/api/access/admin/session", StringComparison.OrdinalIgnoreCase))
        {
            return HttpMethods.IsGet(method)
                || HttpMethods.IsPost(method)
                || HttpMethods.IsDelete(method);
        }

        return false;
    }

    public static bool IsPublicPath(PathString path, string method)
    {
        if (IsSessionExempt(path, method))
            return true;

        if (path.Equals("/api/health", StringComparison.OrdinalIgnoreCase) && HttpMethods.IsGet(method))
            return true;

        if (path.Equals("/api/live", StringComparison.OrdinalIgnoreCase) && HttpMethods.IsGet(method))
            return true;

        var cryptic = path.Value ?? "";
        if (cryptic.Equals("/api/cryptic/status", StringComparison.OrdinalIgnoreCase) && HttpMethods.IsGet(method))
            return true;
        if ((cryptic.Equals("/api/cryptic/attempt", StringComparison.OrdinalIgnoreCase)
                || cryptic.Equals("/api/cryptic/hint", StringComparison.OrdinalIgnoreCase))
            && HttpMethods.IsPost(method))
            return true;

        // Juego Title Hero: público (los invitados juegan y entran al ranking sin cuenta de ST²).
        if (cryptic.StartsWith("/api/titlehero/", StringComparison.OrdinalIgnoreCase)
            && (HttpMethods.IsGet(method) || HttpMethods.IsPost(method)))
            return true;

        // Capturas públicas (links en TXT de planillas); token opaco.
        var value = path.Value ?? "";
        if (!HttpMethods.IsGet(method))
            return false;

        return value.StartsWith("/api/health", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("/api/capturas/status", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("/c/", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("/media/capturas/", StringComparison.OrdinalIgnoreCase);
    }

    public static bool RequiresAuthenticatedUser(PathString path, string method)
    {
        var value = path.Value ?? "";
        if (IsPublicPath(path, method))
            return false;

        return value.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("/embed/", StringComparison.OrdinalIgnoreCase);
    }

    public static IApplicationBuilder UseSt2AccessGate(this IApplicationBuilder app) =>
        app.Use(async (ctx, next) =>
        {
            if (!RequiresAuthenticatedUser(ctx.Request.Path, ctx.Request.Method))
            {
                await next(ctx).ConfigureAwait(false);
                return;
            }

            var email = PlanUserIdentity.GetFromRequest(ctx);
            if (email is null)
            {
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await ctx.Response.WriteAsJsonAsync(new
                {
                    error = "Identificá tu usuario para continuar.",
                }).ConfigureAwait(false);
                return;
            }

            var accessRepo = ctx.RequestServices.GetService<AppAccessRepository>();
            if (accessRepo is not null && !accessRepo.IsApprovedForApp(email))
            {
                PlanUserIdentity.ClearCookie(ctx);
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new
                {
                    error = "Tu acceso todavía no está habilitado.",
                    status = AppAccessRepository.StatusPending,
                }).ConfigureAwait(false);
                return;
            }

            accessRepo?.TouchActivity(email);
            await next(ctx).ConfigureAwait(false);
        });
}
