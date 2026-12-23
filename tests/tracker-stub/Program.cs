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
    // May only be shown inside a frame on the same site (the /core/tracker page).
    ctx.Response.Headers.ContentSecurityPolicy =
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'";
    await next();
});

app.UseAntiforgery();
app.MapGet("/health", () => "ok"); // the website asks this before it shows the frame
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
