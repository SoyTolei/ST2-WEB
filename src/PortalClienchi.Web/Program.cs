using System.Text.Json.Serialization;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using PortalClienchi.Core.Configuration;
using PortalClienchi.Core.Models;
using PortalClienchi.Core.Services;
using PortalClienchi.Core.Utilities;
using PortalClienchi.Web;
using PortalClienchi.Web.Planillas;
using PortalClienchi.Web.PortalPdf;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    // Imágenes + 1 video de hasta 100 MB.
    options.Limits.MaxRequestBodySize = 120 * 1024 * 1024;
});

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 120 * 1024 * 1024;
    // Evita spulear multipart a /tmp del contenedor (falla con archivos > ~64 KB).
    options.MemoryBufferThreshold = 120 * 1024 * 1024;
    options.ValueLengthLimit = 120 * 1024 * 1024;
});

PlanillasFeatureFlags.LegalEnabled = builder.Configuration.GetValue("Planillas:LegalEnabled", false);

var appSettings = WebSettingsLoader.Load(builder.Configuration, builder.Environment.ContentRootPath);
var thomEmbedConfig = await ThomEmbedResolver.ResolveAsync(appSettings, builder.Configuration);

builder.Services.AddSingleton(appSettings);
builder.Services.AddSingleton(thomEmbedConfig);
builder.Services.AddSingleton<PortalRegistry>();
builder.Services.AddSingleton<EmbedSiteProxy>();
builder.Services.AddSingleton<LocalCapturaStore>();
builder.Services.AddSingleton<TransferenciaService>();
builder.Services.AddSingleton<ReferralIdService>();
builder.Services.AddSingleton<OportunidadRepository>();
builder.Services.AddSingleton<OportunidadService>();
builder.Services.AddSingleton<BlanqueoRepository>();
builder.Services.AddSingleton<BorradoBasesRepository>();
builder.Services.AddSingleton<AppAccessRepository>();
builder.Services.AddSingleton<ModuleAccessRepository>();
builder.Services.AddSingleton<DailyCrypticRepository>();
builder.Services.AddSingleton<TitleHeroRankingRepository>();
builder.Services.AddSingleton<St2ToolsStore>();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    // Capturas + paquetes de herramientas (ST2.SQL / ST2.BAT) hasta ~120 MB
    options.MultipartBodyLengthLimit = 120 * 1024 * 1024;
    options.MemoryBufferThreshold = 120 * 1024 * 1024;
    options.ValueLengthLimit = 120 * 1024 * 1024;
    options.MultipartHeadersLengthLimit = 64 * 1024;
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
});

// Temp del proceso en el volume (multipart / IO intermedio).
try
{
    var dataTmp = Path.Combine(St2Paths.GetDataDirectory(), "tmp");
    Directory.CreateDirectory(dataTmp);
    Environment.SetEnvironmentVariable("TMPDIR", dataTmp);
    Environment.SetEnvironmentVariable("TMP", dataTmp);
    Environment.SetEnvironmentVariable("TEMP", dataTmp);
}
catch
{
    // Si el volume aún no montó, Kestrel usa el temp del SO.
}

var app = builder.Build();

try
{
    app.Services.GetRequiredService<LocalCapturaStore>().PurgeExpired();
}
catch (Exception ex)
{
    app.Logger.LogWarning(ex, "No se pudo purgar capturas vencidas al iniciar");
}

try
{
    var env = app.Services.GetRequiredService<IWebHostEnvironment>();
    if (!string.IsNullOrEmpty(env.WebRootPath))
    {
        PortalPdfLogoGenerator.EnsureFilesWritten(env.WebRootPath);
    }
    var tools = app.Services.GetRequiredService<St2ToolsStore>();
    tools.SetBundledRoots(AppContext.BaseDirectory, env.ContentRootPath);
    app.Logger.LogInformation(
        "ST2 tools bundled roots: {Roots}",
        string.Join(" | ", tools.BundledPackageRoots.DefaultIfEmpty("(ninguno)")));
    // No copiar el .exe de ~70MB al volume en el arranque: se sirve directo desde la imagen.
}
catch (Exception ex)
{
    app.Logger.LogWarning(ex, "No se pudieron registrar tools-packages");
}

app.UseForwardedHeaders();

app.Use(async (ctx, next) =>
{
    var path = ctx.Request.Path.Value ?? "/";
    if (EmbedSiteProxy.ShouldMirrorThomPath(ctx.Request.Path)
        || path.StartsWith("/embed/", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Response.OnStarting(() =>
        {
            ctx.Response.Headers.Remove("X-Frame-Options");
            ctx.Response.Headers.ContentSecurityPolicy = "frame-ancestors *";
            return Task.CompletedTask;
        });
    }

    await next(ctx).ConfigureAwait(false);
});

// Juego ST² Bejermancia (archivos en wwwroot/TitleHero). Se juega en /Bejermancia/; /Bejermancia,
// /bejermancia, /TitleHero y /TitleHero/ (la dirección vieja) redirigen ahí. Lo que pide la página
// bajo /Bejermancia/... se sirve desde la carpeta TitleHero (archivos relativos, mismo caché).
app.Use(async (ctx, next) =>
{
    var gamePath = ctx.Request.Path.Value ?? "";
    var bare = gamePath.TrimEnd('/');
    if ((HttpMethods.IsGet(ctx.Request.Method) || HttpMethods.IsHead(ctx.Request.Method))
        && (bare.Equals("/TitleHero", StringComparison.OrdinalIgnoreCase) || bare.Equals("/Bejermancia", StringComparison.OrdinalIgnoreCase))
        && gamePath != "/Bejermancia/")
    {
        ctx.Response.Redirect("/Bejermancia/" + ctx.Request.QueryString.Value);
        return;
    }

    // La portada del juego es su index.html. El ruteo ya había elegido el fallback de la app
    // (la dirección termina en carpeta), así que se limpia para que lo sirvan los estáticos.
    if (gamePath == "/Bejermancia/")
    {
        ctx.Request.Path = "/TitleHero/index.html";
        ctx.SetEndpoint(null);
    }
    else if (gamePath.StartsWith("/Bejermancia/", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Request.Path = "/TitleHero/" + gamePath["/Bejermancia/".Length..];
        ctx.SetEndpoint(null);
    }

    await next(ctx).ConfigureAwait(false);
});

app.Use(async (ctx, next) =>
{
    if (HttpMethods.IsGet(ctx.Request.Method)
        && St2AppRoutes.IsAppShell(ctx.Request.Path))
    {
        var env = ctx.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var html = await St2IndexHtml.LoadAsync(env, ctx.RequestAborted).ConfigureAwait(false);
        ctx.Response.ContentType = "text/html; charset=utf-8";
        // El shell lleva el build inyectado: si un CDN/proxy lo cachea, el cliente
        // queda con HTML viejo y cree que hay update para siempre.
        St2HttpCache.NoStore(ctx);
        await ctx.Response.WriteAsync(html, ctx.RequestAborted).ConfigureAwait(false);
        return;
    }

    await next(ctx).ConfigureAwait(false);
});

app.UseDefaultFiles();
var staticTypes = new FileExtensionContentTypeProvider();
staticTypes.Mappings[".webm"] = "video/webm";
// Archivos de juegos web (Godot/Unity) que el servidor no conoce de fábrica.
staticTypes.Mappings[".pck"] = "application/octet-stream";
staticTypes.Mappings[".data"] = "application/octet-stream";
staticTypes.Mappings[".wasm"] = "application/wasm";
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = staticTypes,
    OnPrepareResponse = ctx =>
    {
        var file = ctx.File.Name;
        // JS/CSS pedidos con la versión del deploy vivo (?v=<commit>, la pone el import map): no cambian nunca, se
        // guardan un año. Antes iban sin caché y cada F5 volvía a pedir todos los módulos; unas pocas recargas seguidas
        // pasaban el límite de pedidos de Cloudflare (error 1015). Otra versión (vieja) o sin versión: sin caché.
        if ((file.EndsWith(".js", StringComparison.OrdinalIgnoreCase) || file.EndsWith(".css", StringComparison.OrdinalIgnoreCase))
            && ctx.Context.Request.Query.TryGetValue("v", out var reqVersion)
            && string.Equals(reqVersion.ToString(), St2WebBuild.GetShortBuild(), StringComparison.Ordinal)   // el HTML usa los primeros 7 caracteres del commit
            && !string.Equals(reqVersion.ToString(), "local", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        }
        else if (file.EndsWith(".html", StringComparison.OrdinalIgnoreCase)
            || file.EndsWith(".js", StringComparison.OrdinalIgnoreCase)
            || file.EndsWith(".css", StringComparison.OrdinalIgnoreCase)
            || file.EndsWith(".ico", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "no-cache, no-store, must-revalidate";
            ctx.Context.Response.Headers.Pragma = "no-cache";
            ctx.Context.Response.Headers.Expires = "0";
        }
        else if (ctx.Context.Request.Path.StartsWithSegments("/TitleHero/assets"))
        {
            // Arte del juego: con ?v= (versión) no cambia nunca; sin versión, un día. Así el navegador y Cloudflare
            // no lo vuelven a pedir en cada visita (el juego carga muchas imágenes y Cloudflare corta con 429).
            ctx.Context.Response.Headers.CacheControl = ctx.Context.Request.Query.ContainsKey("v")
                ? "public, max-age=31536000, immutable"
                : "public, max-age=86400";
        }
    },
});

app.UseSt2AccessGate();

static IResult CredentialsMissing(string? portalId = null)
{
    var portalHint = string.IsNullOrWhiteSpace(portalId) ? "" : $" ({portalId})";
    return Results.Problem(
        detail: "Faltan credenciales del portal" + portalHint + ". Copiá appsettings.local.json.example a appsettings.local.json " +
                "en la carpeta del proyecto, o usá el mismo archivo en %LOCALAPPDATA%\\ST2\\appsettings.local.json (como ST2 de escritorio). " +
                "En Railway podés usar Portals__Bejerman__Email, Portals__Legal__Email, etc.",
        title: "Credenciales no configuradas",
        statusCode: StatusCodes.Status503ServiceUnavailable);
}

app.MapGet("/api/live", () => Results.Ok(new { ok = true, service = "st2-web" }));

app.MapGet("/api/version", (HttpContext ctx) =>
{
    St2HttpCache.NoStore(ctx);
    return Results.Ok(new
    {
        build = St2WebBuild.GetBuild(),
        shortBuild = St2WebBuild.GetShortBuild(),
        buildAt = St2WebBuild.GetBuildStamp(),
        updatedLabel = St2WebBuild.GetUpdatedLabel(),
    });
});

app.MapGet("/api/health", async (PortalRegistry registry, string? portal, CancellationToken ct) =>
{
    async Task<object> CheckOne(string id)
    {
        var runtime = registry.Resolve(id);
        if (!registry.HasCredentials(id))
        {
            return new
            {
                id = runtime.Info.Id,
                label = runtime.Info.Label,
                connected = false,
                credentialsConfigured = false,
                message = "Faltan Email/Password en la configuración.",
            };
        }

        try
        {
            await runtime.Search.EnsureConnectedAsync(ct);
            return new
            {
                id = runtime.Info.Id,
                label = runtime.Info.Label,
                connected = true,
                credentialsConfigured = true,
                message = "Conectado al portal.",
            };
        }
        catch (Exception ex)
        {
            return new
            {
                id = runtime.Info.Id,
                label = runtime.Info.Label,
                connected = false,
                credentialsConfigured = true,
                message = ex.Message,
            };
        }
    }

    if (!string.IsNullOrWhiteSpace(portal))
    {
        var single = await CheckOne(portal);
        return Results.Ok(single);
    }

    var statuses = new List<object>();
    foreach (var info in registry.List())
        statuses.Add(await CheckOne(info.Id));

    return Results.Ok(new { portals = statuses });
});

app.MapGet("/api/app-config", (HttpContext ctx, AppSettings settings, PortalRegistry registry, ThomEmbedConfig thomEmbed) =>
{
    St2HttpCache.NoStore(ctx);
    return Results.Ok(new
{
    settings.ThomTapUrl,
    settings.ThomLegalUrl,
    settings.ThomChileUrl,
    settings.AiPlatformUrl,
    settings.OrpenUrl,
    settings.PortalBaseUrl,
    defaultPortalId = registry.DefaultId,
    portals = registry.List().Select(p =>
    {
        var runtime = registry.Resolve(p.Id);
        var portalBase = runtime.Settings.PortalBaseUrl?.TrimEnd('/') ?? "";
        return new
        {
            id = p.Id,
            label = p.Label,
            portalBaseUrl = portalBase,
            loginUrl = string.IsNullOrEmpty(portalBase) ? "" : $"{portalBase}/auth/login",
        };
    }),
    thomZoomFactor = settings.ThomZoomFactor,
    aiPlatformZoomFactor = settings.AiPlatformZoomFactor,
    thomAutoCloseHelpPanel = settings.ThomAutoCloseHelpPanel,
    thomEmbedMode = thomEmbed.Mode,
    thomFrameUrl = thomEmbed.FrameUrl,
    thomProxyReachable = thomEmbed.ProxyReachable,
    webBuild = St2WebBuild.GetBuild(),
    webBuildAt = St2WebBuild.GetBuildStamp(),
    webVersionLabel = St2WebBuild.GetVersionLabel(),
    webUpdatedLabel = St2WebBuild.GetUpdatedLabel(),
    });
});

app.MapGet("/api/types", () =>
    Enum.GetValues<KnowledgeType>()
        .Select(t => new { key = t.ToFilterKey(), label = t.ToDisplayName() })
        .Prepend(new { key = "", label = "Todos los tipos" }));

app.MapPost("/api/organize", (List<SearchResult> results) =>
    Results.Ok(new { displayItems = SearchResultOrganizer.Organize(results) }));

app.MapGet("/api/media-proxy", async (string url, string? portal, PortalRegistry registry, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(url))
        return Results.BadRequest(new { error = "URL requerida." });

    var runtime = !string.IsNullOrWhiteSpace(portal)
        ? registry.Resolve(portal)
        : registry.ResolveByMediaUrl(url);

    try
    {
        var result = await runtime.Media.FetchAsync(url, ct);
        if (result is null)
            return Results.BadRequest(new { error = "URL no permitida." });

        return Results.File(result.Value.Data, result.Value.ContentType);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "No se pudo cargar el archivo");
    }
});

app.MapGet("/api/search", async (
    string q,
    string? type,
    string? portal,
    PortalRegistry registry,
    CancellationToken ct) =>
{
    var runtime = registry.Resolve(portal);
    if (!registry.HasCredentials(runtime.Info.Id))
        return CredentialsMissing(runtime.Info.Id);

    var query = (q ?? "").Trim();
    if (query.Length < 2)
    {
        return Results.BadRequest(new { error = "Escribí al menos 2 letras para buscar." });
    }

    try
    {
        var results = (await runtime.Search.SearchAsync(query, type, ct)).ToList();
        var displayItems = SearchResultOrganizer.Organize(results);
        var years = results
            .Select(r => r.SortYear)
            .Where(TopicYearHelper.IsPlausibleYear)
            .Distinct()
            .OrderByDescending(y => y)
            .ToList();
        var hasUndated = results.Any(r => r.SortYear == 0);

        return Results.Ok(new
        {
            portalId = runtime.Info.Id,
            results,
            displayItems,
            years,
            hasUndated,
            total = results.Count,
        });
    }
    catch (OperationCanceledException)
    {
        return Results.StatusCode(499);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Error al buscar");
    }
});

app.MapGet("/api/knowledge/{id:int}/preview", async (
    int id,
    string? type,
    string? portal,
    PortalRegistry registry,
    HttpContext http,
    CancellationToken ct) =>
{
    var runtime = registry.Resolve(portal);
    if (!registry.HasCredentials(runtime.Info.Id))
        return CredentialsMissing(runtime.Info.Id);

    if (!Enum.TryParse<KnowledgeType>(type, true, out var knowledgeType))
        knowledgeType = KnowledgeType.Faq;

    try
    {
        var item = await runtime.Search.GetDetailAsync(id, knowledgeType, ct);
        var typeLabel = item.Type.ToDisplayName();
        var media = MediaContentResolver.Resolve(item, runtime.Settings);
        var html = WebPreviewBuilder.Build(
            item,
            typeLabel,
            media,
            runtime.Settings,
            WebPreviewBuilder.GetPageOrigin(http.Request));

        return Results.Content(html, "text/html; charset=utf-8");
    }
    catch (OperationCanceledException)
    {
        return Results.StatusCode(499);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Error al cargar vista previa");
    }
});

app.MapGet("/api/knowledge/{id:int}", async (
    int id,
    string? type,
    string? portal,
    PortalRegistry registry,
    HttpContext http,
    CancellationToken ct) =>
{
    var runtime = registry.Resolve(portal);
    if (!registry.HasCredentials(runtime.Info.Id))
        return CredentialsMissing(runtime.Info.Id);

    if (!Enum.TryParse<KnowledgeType>(type, true, out var knowledgeType))
        knowledgeType = KnowledgeType.Faq;

    try
    {
        var item = await runtime.Search.GetDetailAsync(id, knowledgeType, ct);
        var typeLabel = item.Type.ToDisplayName();
        var media = MediaContentResolver.Resolve(item, runtime.Settings);
        var previewHtml = WebPreviewBuilder.Build(
            item,
            typeLabel,
            media,
            runtime.Settings,
            WebPreviewBuilder.GetPageOrigin(http.Request));
        var portalParam = $"portal={Uri.EscapeDataString(runtime.Info.Id)}&";
        var previewUrl =
            $"/api/knowledge/{id}/preview?{portalParam}type={Uri.EscapeDataString(knowledgeType.ToString().ToLowerInvariant())}";

        return Results.Ok(new
        {
            portalId = runtime.Info.Id,
            item,
            typeLabel,
            previewHtml,
            previewUrl,
            canExportPdf = item.Type is KnowledgeType.Faq or KnowledgeType.Manual or KnowledgeType.News or KnowledgeType.Link,
            media = media is null
                ? null
                : new
                {
                    kind = media.Kind.ToString(),
                    media.Url,
                    media.SuggestedFileName,
                    downloadFilter = media.DownloadFilter,
                },
        });
    }
    catch (OperationCanceledException)
    {
        return Results.StatusCode(499);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Error al cargar detalle");
    }
});

app.MapMethods("/embed/{site}/{**path}", new[] { "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS" },
    async (HttpContext ctx, string site, string? path, EmbedSiteProxy proxy, CancellationToken ct) =>
        await proxy.HandleAsync(ctx, site, path ?? "", ct));

app.MapMethods("/embed/{site}", new[] { "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS" },
    async (HttpContext ctx, string site, EmbedSiteProxy proxy, CancellationToken ct) =>
        await proxy.HandleAsync(ctx, site, "", ct));

app.MapPlanillasEndpoints();

// Bypass de splash/login SOLO en Development + host local (no existe en producción).
if (app.Environment.IsDevelopment())
{
    app.MapPost("/api/planillas/session/local-dev", (
        HttpContext ctx,
        AppAccessRepository accessRepo,
        ModuleAccessRepository modules,
        BlanqueoRepository blanqueoRepo) =>
    {
        if (!St2LocalDevAccess.IsLocalHost(ctx))
        {
            return Results.Json(new { error = "Solo localhost." }, statusCode: StatusCodes.Status403Forbidden);
        }

        var email = St2LocalDevAccess.DevEmail;
        accessRepo.EnsureApproved(email);
        modules.Upsert(new ModuleAccessUpdateRequest
        {
            Email = email,
            Oportunidad = true,
            PdfPortal = true,
            Blanqueo = true,
            BlanqueoConfirm = true,
            BlanqueoLoad = true,
            BorradoBases = true,
            BorradoBasesConfirm = true,
            BorradoBasesLoad = true,
            PlanillasSqlOnvio = true,
            PlanillasTransferencia = true,
            PlanillasReferral = true,
            PlanillasLeia = true,
            PlanillasBukowski = true,
            PlanillasLegal = true,
            LegalFirm = true,
            LegalHighq = true,
            LegalWestlaw = true,
            LegalCocounsel = true,
            PlanillasChile = true,
            ChileTransferencia = true,
            ChileReferral = true,
            ChileSaad = true,
            ChileHr = true,
            ChileWiki = true,
            ChileLp = true,
            ChilePowerapps = true,
        });
        PlanUserIdentity.SetCookie(ctx, email);
        accessRepo.RecordAccess(email);
        blanqueoRepo.AssociatePendingRequester(email);
        accessRepo.UpdateClientPresence(email, ctx, "local-dev", "localdev");
        var rec = accessRepo.Find(email);
        return Results.Ok(new
        {
            email,
            status = "ok",
            displayName = string.IsNullOrWhiteSpace(rec?.DisplayName) ? "Local Dev" : rec!.DisplayName!.Trim(),
            birthdayMmDd = rec?.BirthdayMmDd,
            birthdayDisplay = AppAccessRepository.FormatBirthdayDisplay(rec?.BirthdayMmDd),
            funEggEnabled = rec?.FunEggEnabled ?? true,
            localDev = true,
        });
    });
}

app.MapDailyCrypticEndpoints();
app.MapTitleHeroEndpoints();
app.MapBlanqueoEndpoints();
app.MapBorradoBasesEndpoints();
app.MapPortalPdfEndpoints();
app.MapSt2ToolsEndpoints();
app.MapSt2InfoEndpoints();

app.MapWhen(
    ctx => EmbedSiteProxy.ShouldMirrorThomPath(ctx.Request.Path),
    branch => branch.Run(async ctx =>
    {
        var proxy = ctx.RequestServices.GetRequiredService<EmbedSiteProxy>();
        await proxy.HandleMirrorAsync(ctx, ctx.RequestAborted);
    }));

// Capturas públicas (ANTES del fallback SPA).
// Importante: /c/ y /api/portal-pdf/ también están en EmbedSiteProxy (rutas ST2)
// para que el mirror de THOM no robe la ruta (eso causaba HTTP 500).
app.MapGet("/c/{id}", (string id, LocalCapturaStore store) =>
{
    try
    {
        if (!store.TryOpenById(id, out LocalMediaOpen? open) || open is null)
            return Results.NotFound(new { error = "Archivo no encontrado.", id });

        var bytes = File.ReadAllBytes(open.FullPath);
        if (open.ForceDownload)
            return Results.File(bytes, open.ContentType, fileDownloadName: open.DownloadFileName ?? "traza");

        return Results.File(bytes, open.ContentType);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Error al abrir archivo", statusCode: 500);
    }
});

app.MapGet("/media/capturas/{fileName}", (string fileName, LocalCapturaStore store) =>
{
    try
    {
        if (!store.TryOpen(fileName, out LocalMediaOpen? open) || open is null)
            return Results.NotFound(new { error = "Archivo no encontrado.", fileName });

        var bytes = File.ReadAllBytes(open.FullPath);
        if (open.ForceDownload)
            return Results.File(bytes, open.ContentType, fileDownloadName: open.DownloadFileName ?? "traza");

        return Results.File(bytes, open.ContentType);
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Error al abrir archivo", statusCode: 500);
    }
});

app.MapGet("/api/capturas/status", (LocalCapturaStore store) =>
{
    try
    {
        var root = store.RootPath;
        var exists = Directory.Exists(root);
        var count = exists ? Directory.GetFiles(root).Length : 0;
        return Results.Ok(new
        {
            ok = true,
            root,
            exists,
            files = count,
            provider = "Local",
        });
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "capturas status");
    }
});

app.MapGet("/criptico", ServePublicCryptic);

static Task ServePublicCryptic(HttpContext ctx, IWebHostEnvironment env)
{
    var path = Path.Combine(env.WebRootPath, "criptico.html");
    ctx.Response.ContentType = "text/html; charset=utf-8";
    St2HttpCache.NoStore(ctx);
    return ctx.Response.SendFileAsync(path, ctx.RequestAborted);
}

// Fallback SPA: mismo HTML inyectado (nunca el index crudo sin meta st2-build).
app.MapFallback(async (HttpContext ctx, IWebHostEnvironment env) =>
{
    if (!HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method))
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    var html = await St2IndexHtml.LoadAsync(env, ctx.RequestAborted).ConfigureAwait(false);
    ctx.Response.ContentType = "text/html; charset=utf-8";
    St2HttpCache.NoStore(ctx);
    await ctx.Response.WriteAsync(html, ctx.RequestAborted).ConfigureAwait(false);
});

app.Run();
