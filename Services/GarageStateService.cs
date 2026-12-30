using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Hosting;
using VirtualGarage.Hubs;

namespace VirtualGarage.Services
{
    public sealed record CarSpec(
        string Id,
        string Brand,
        string Name,
        string Engine,
        string AccentHex,
        string BodyHex,
        string ModelPath,
        int IdleRpm,
        int RedlineRpm);

    public sealed record GarageSnapshot(
        string ActiveCarId,
        CarSpec ActiveCar,
        IReadOnlyList<CarSpec> Cars,
        bool IsLocked,
        string IgnitionState,   // "Off", "Cranking", "Running"
        string DriveMode,       // "Comfort", "Sport", "Track"
        bool HeadlightsOn,
        bool HazardsOn,
        int Rpm,
        double Throttle,
        int ConnectedRemotes,
        string LastEvent);

    public sealed class GarageStateService
    {
        private readonly IHubContext<CarHub> _hub;
        private readonly object _lock = new();
        private readonly HashSet<string> _remoteConnections = new();
        private readonly Dictionary<string, CarSpec> _cars;
        private readonly IReadOnlyList<CarSpec> _carList;
        private readonly Random _rng = new();

        private string _activeCarId = "bmw-m4";
        private bool _isLocked = false;
        private string _ignitionState = "Off";
        private string _driveMode = "Comfort";
        private bool _headlightsOn = true;
        private bool _hazardsOn = false;
        private double _currentRpm = 0;
        private double _throttle = 0;
        private string _lastEvent = "Showroom Ready";
        private long _crankSessionId = 0;

        public GarageStateService(IHubContext<CarHub> hub)
        {
            _hub = hub;

            _carList = new List<CarSpec>
            {
                new(
                    Id: "bmw-m4",
                    Brand: "BMW",
                    Name: "BMW M4 Competition",
                    Engine: "3.0L Twin-Turbo Inline-6 • 503 HP",
                    AccentHex: "#3b82f6",
                    BodyHex: "#1c4e80",
                    ModelPath: "/models/bmw_m4.glb",
                    IdleRpm: 850,
                    RedlineRpm: 7200),
                new(
                    Id: "mercedes-c63",
                    Brand: "Mercedes-Benz",
                    Name: "Mercedes-AMG C63 S",
                    Engine: "AMG Performance Hybrid • 671 HP",
                    AccentHex: "#f0c954",
                    BodyHex: "#374151",
                    ModelPath: "/models/mercedes_c63.glb",
                    IdleRpm: 780,
                    RedlineRpm: 7000),
                new(
                    Id: "audi-r8",
                    Brand: "Audi",
                    Name: "Audi R8 V10 Performance",
                    Engine: "5.2L Naturally Aspirated V10 • 602 HP",
                    AccentHex: "#ef4444",
                    BodyHex: "#8c1d24",
                    ModelPath: "/models/audi_r8.glb",
                    IdleRpm: 950,
                    RedlineRpm: 8700)
            };

            _cars = new Dictionary<string, CarSpec>(StringComparer.OrdinalIgnoreCase);
            foreach (CarSpec car in _carList)
            {
                _cars[car.Id] = car;
            }
        }

        public GarageSnapshot GetSnapshot()
        {
            lock (_lock)
            {
                return new GarageSnapshot(
                    _activeCarId,
                    _cars[_activeCarId],
                    _carList,
                    _isLocked,
                    _ignitionState,
                    _driveMode,
                    _headlightsOn,
                    _hazardsOn,
                    (int)Math.Round(_currentRpm),
                    Math.Round(_throttle, 2),
                    _remoteConnections.Count,
                    _lastEvent);
            }
        }

        public async Task RegisterRemoteAsync(string connectionId)
        {
            lock (_lock)
            {
                _remoteConnections.Add(connectionId);
                _lastEvent = "Phone Remote Connected";
            }
            await BroadcastAsync();
        }

        public async Task UnregisterConnectionAsync(string connectionId)
        {
            bool changed;
            lock (_lock)
            {
                changed = _remoteConnections.Remove(connectionId);
                if (changed && _remoteConnections.Count == 0)
                {
                    _throttle = 0;
                    _lastEvent = "Phone Disconnected";
                }
            }
            if (changed)
            {
                await BroadcastAsync();
            }
        }

        public async Task SelectCarAsync(string carId)
        {
            bool changed = false;
            lock (_lock)
            {
                if (_cars.TryGetValue(carId, out CarSpec? spec) && _activeCarId != spec.Id)
                {
                    _activeCarId = spec.Id;
                    _ignitionState = "Off";
                    _currentRpm = 0;
                    _throttle = 0;
                    _crankSessionId++;
                    _lastEvent = $"Loaded {spec.Name}";
                    changed = true;
                }
            }

            if (changed)
            {
                await _hub.Clients.All.SendAsync("CarEvent", "stop");
                await BroadcastAsync();
            }
        }

        public async Task<(bool Ok, string Message)> ToggleEngineAsync()
        {
            long session = 0;
            bool starting = false;

            lock (_lock)
            {
                if (_ignitionState == "Running" || _ignitionState == "Cranking")
                {
                    _crankSessionId++;
                    _ignitionState = "Off";
                    _currentRpm = 0;
                    _throttle = 0;
                    _lastEvent = "Engine Stopped";
                }
                else
                {
                    if (_isLocked)
                    {
                        _lastEvent = "Unlock vehicle before starting";
                        return (false, "Vehicle is locked. Unlock first.");
                    }

                    _ignitionState = "Cranking";
                    _currentRpm = 420;
                    _headlightsOn = true;
                    _lastEvent = $"Cranking {_cars[_activeCarId].Name}...";
                    session = ++_crankSessionId;
                    starting = true;
                }
            }

            if (!starting)
            {
                await _hub.Clients.All.SendAsync("CarEvent", "stop");
                await BroadcastAsync();
                return (true, "Engine Stopped");
            }

            await _hub.Clients.All.SendAsync("CarEvent", "crank");
            await BroadcastAsync();

            _ = Task.Run(async () =>
            {
                await Task.Delay(400);
                bool transitioned = false;

                lock (_lock)
                {
                    if (_crankSessionId == session && _ignitionState == "Cranking")
                    {
                        _ignitionState = "Running";
                        _currentRpm = 2400; // Cold-start flare
                        _lastEvent = $"{_cars[_activeCarId].Name} Running";
                        transitioned = true;
                    }
                }

                if (transitioned)
                {
                    await _hub.Clients.All.SendAsync("CarEvent", "start");
                    await BroadcastAsync();
                }
            });

            return (true, "Cranking Engine");
        }

        public async Task ToggleLockAsync()
        {
            bool locked;
            lock (_lock)
            {
                _isLocked = !_isLocked;
                locked = _isLocked;
                if (_isLocked && _ignitionState != "Off")
                {
                    _crankSessionId++;
                    _ignitionState = "Off";
                    _currentRpm = 0;
                    _throttle = 0;
                }
                _lastEvent = locked ? "Vehicle Locked" : "Vehicle Unlocked";
            }

            await _hub.Clients.All.SendAsync("CarEvent", locked ? "lock" : "unlock");
            await BroadcastAsync();
        }

        public async Task ToggleHeadlightsAsync()
        {
            lock (_lock)
            {
                _headlightsOn = !_headlightsOn;
                _lastEvent = _headlightsOn ? "Headlights ON" : "Headlights OFF";
            }
            await BroadcastAsync();
        }

        public async Task ToggleHazardsAsync()
        {
            lock (_lock)
            {
                _hazardsOn = !_hazardsOn;
                _lastEvent = _hazardsOn ? "Hazards Active" : "Hazards Off";
            }
            await BroadcastAsync();
        }

        public async Task SetDriveModeAsync(string mode)
        {
            if (mode != "Comfort" && mode != "Sport" && mode != "Track") return;
            lock (_lock)
            {
                _driveMode = mode;
                _lastEvent = $"Drive Mode: {mode}";
            }
            await BroadcastAsync();
        }

        public async Task SetThrottleAsync(double level)
        {
            bool sendNow = false;
            int rpmNow = 0;
            double throttleNow = 0;

            lock (_lock)
            {
                if (_ignitionState == "Running")
                {
                    CarSpec car = _cars[_activeCarId];
                    _throttle = Math.Clamp(level, 0.0, 1.0);
                    if (_throttle > 0.05)
                    {
                        _currentRpm = Math.Min(car.RedlineRpm, _currentRpm + 450);
                    }
                    rpmNow = (int)Math.Round(_currentRpm);
                    throttleNow = Math.Round(_throttle, 2);
                    sendNow = true;
                }
                else
                {
                    _throttle = 0.0;
                }
            }

            if (sendNow)
            {
                await _hub.Clients.All.SendAsync("RpmUpdated", rpmNow, throttleNow);
            }
        }

        public async Task TriggerHornAsync()
        {
            lock (_lock)
            {
                _lastEvent = "Horn Honked";
            }
            await _hub.Clients.All.SendAsync("CarEvent", "horn");
            await BroadcastAsync();
        }

        public async Task StepTelemetryAsync()
        {
            bool shouldSend = false;
            int rpmNow = 0;
            double throttleNow = 0;

            lock (_lock)
            {
                if (_ignitionState == "Running")
                {
                    CarSpec car = _cars[_activeCarId];
                    int modeOffset = _driveMode switch
                    {
                        "Sport" => 220,
                        "Track" => 450,
                        _ => 0
                    };

                    double baseIdle = car.IdleRpm + modeOffset;
                    double target = baseIdle + (_throttle * (car.RedlineRpm - baseIdle));
                    double jitter = (_rng.NextDouble() - 0.5) * (_throttle > 0.05 ? 70 : 24);

                    double lerp = target > _currentRpm ? 0.42 : 0.18;
                    _currentRpm += (target - _currentRpm) * lerp + jitter;
                    _currentRpm = Math.Clamp(_currentRpm, car.IdleRpm - 40, car.RedlineRpm + 80);

                    rpmNow = (int)Math.Round(_currentRpm);
                    throttleNow = Math.Round(_throttle, 2);
                    shouldSend = true;
                }
            }

            if (shouldSend)
            {
                await _hub.Clients.All.SendAsync("RpmUpdated", rpmNow, throttleNow);
            }
        }

        private Task BroadcastAsync()
        {
            return _hub.Clients.All.SendAsync("StateUpdated", GetSnapshot());
        }
    }

    public sealed class TelemetryLoopService : BackgroundService
    {
        private readonly GarageStateService _garage;

        public TelemetryLoopService(GarageStateService garage)
        {
            _garage = garage;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(65));
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await _garage.StepTelemetryAsync();
            }
        }
    }
}