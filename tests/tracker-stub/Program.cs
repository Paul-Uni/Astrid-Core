// Tracker stub: a bare Blazor Server app that stands in for CAstrid.Web while
// testing the Caddy route (docs/CORE.md, "Apps inside /core"). Only what the
// real app needs to copy: path base, shared-secret check, user from a header,
// its own CSP, and the core:activity message.
using TrackerStub.Components;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents();

var app = builder.Build();
var secret = Environment.GetEnvironmentVariable("CORE_APP_SECRET");
if (string.IsNullOrEmpty(secret)) throw new InvalidOperationException("CORE_APP_SECRET is not set");

// The app lives under /core/tracker/app. Caddy forwards the full path, so the
// app strips this prefix itself and writes it back into every link it makes.
app.UsePathBase("/core/tracker/app");

// The desktop app's address: comes without the login and without any X-Core header.
// Shows what arrived, so the tests can see that Caddy removed the rest.
app.Map("/core/tracker/api", api => api.Run(ctx => ctx.Response.WriteAsync(
    $"{ctx.Request.PathBase}{ctx.Request.Path}\n" + string.Join("\n", ctx.Request.Headers.Select(h => $"{h.Key}: {h.Value}")))));

app.Use(async (ctx, next) =>
{
    // Only Caddy knows the secret. Anything else (another container, a forged
    // request) gets nothing, and X-Core-User is only trusted together with it.
    if (ctx.Request.Headers["X-Core-Secret"] != secret)
    {
        ctx.Response.StatusCode = 403;
        return;
    }
    ctx.Items["CoreUser"] = ctx.Request.Headers["X-Core-User"].ToString();
    ctx.Items["CoreUserId"] = ctx.Request.Headers["X-Core-User-Id"].ToString();
    // May only be shown inside a frame on the same site (the /core/tracker page).
    ctx.Response.Headers.ContentSecurityPolicy =
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'";
    await next();
});

// What core:delete asks before it deletes a website user (docs/CONNECT-AN-APP.md).
// PathBase is only empty for a request that didn't come through Caddy.
app.MapDelete("/internal/users/{id:long}", (long id, string? name, HttpContext ctx) =>
{
    if (ctx.Request.PathBase.HasValue) return Results.NotFound();
    app.Logger.LogInformation("Stub: would delete the data of user {Id} ({Name})", id, name);
    return Results.NoContent();
});

// Who the gate says you are, as plain text
app.MapGet("/whoami", (HttpContext ctx) => $"{ctx.Items["CoreUserId"]} {ctx.Items["CoreUser"]}");

app.UseAntiforgery();
app.MapGet("/health", () => "ok"); // the website asks this before it shows the frame
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
