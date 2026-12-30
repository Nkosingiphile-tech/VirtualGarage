using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.DependencyInjection;
using VirtualGarage.Hubs;
using VirtualGarage.Services;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://0.0.0.0:5000");

builder.Services.AddSignalR();
builder.Services.AddSingleton<GarageStateService>();
builder.Services.AddHostedService<TelemetryLoopService>();

var app = builder.Build();

// Register 3D model (.glb / .gltf) and Draco (.wasm) MIME types
var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".glb"] = "model/gltf-binary";
contentTypes.Mappings[".gltf"] = "model/gltf+json";
contentTypes.Mappings[".wasm"] = "application/wasm";

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypes
});

app.MapHub<CarHub>("/carHub");

app.MapGet("/remote", () => Results.File(
    Path.Combine(app.Environment.WebRootPath, "remote.html"),
    "text/html"));

app.MapGet("/api/network", () =>
{
    string ip = GetLocalIpv4();
    return Results.Ok(new
    {
        ip,
        showroomUrl = $"http://localhost:5000",
        remoteUrl = $"http://{ip}:5000/remote"
    });
});

string localIp = GetLocalIpv4();
Console.WriteLine("=====================================================");
Console.WriteLine("  Mbatha's TechSolutions — 3D Virtual Garage Server  ");
Console.WriteLine("  Laptop Showroom : http://localhost:5000            ");
Console.WriteLine($"  Phone Key Fob   : http://{localIp}:5000/remote     ");
Console.WriteLine("=====================================================");

app.Run();

static string GetLocalIpv4()
{
    foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
    {
        if (ni.OperationalStatus != OperationalStatus.Up) continue;
        if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
        string desc = ni.Description.ToLowerInvariant();
        if (desc.Contains("virtual") || desc.Contains("vmware") || desc.Contains("hyper-v")) continue;

        var addr = ni.GetIPProperties().UnicastAddresses
            .FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a.Address));

        if (addr != null)
        {
            return addr.Address.ToString();
        }
    }
    return "127.0.0.1";
}