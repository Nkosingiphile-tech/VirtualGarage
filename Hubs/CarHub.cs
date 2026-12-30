using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.SignalR;
using VirtualGarage.Services;

namespace VirtualGarage.Hubs
{
    public sealed class CarHub : Hub
    {
        private readonly GarageStateService _garage;

        public CarHub(GarageStateService garage)
        {
            _garage = garage;
        }

        public async Task RegisterClient(string role)
        {
            if (string.Equals(role, "remote", StringComparison.OrdinalIgnoreCase))
            {
                await _garage.RegisterRemoteAsync(Context.ConnectionId);
            }

            await Clients.Caller.SendAsync("StateUpdated", _garage.GetSnapshot());
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            await _garage.UnregisterConnectionAsync(Context.ConnectionId);
            await base.OnDisconnectedAsync(exception);
        }

        public Task SelectCar(string carId) => _garage.SelectCarAsync(carId);
        public Task<object> ToggleEngine() => WrapToggleAsync();
        public Task ToggleLock() => _garage.ToggleLockAsync();
        public Task ToggleHeadlights() => _garage.ToggleHeadlightsAsync();
        public Task ToggleHazards() => _garage.ToggleHazardsAsync();
        public Task SetDriveMode(string mode) => _garage.SetDriveModeAsync(mode);
        public Task SetThrottle(double level) => _garage.SetThrottleAsync(level);
        public Task TriggerHorn() => _garage.TriggerHornAsync();

        private async Task<object> WrapToggleAsync()
        {
            var (ok, message) = await _garage.ToggleEngineAsync();
            return new { ok, message };
        }
    }
}