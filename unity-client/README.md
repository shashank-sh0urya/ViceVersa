# VICEVERSE Unity 6 Client & Photon Fusion 2 Dedicated Server

Production-ready Unity 6 (`6000.0.28f1`) URP mobile open-world social game foundation for Android, iOS, and Linux Dedicated Authoritative Servers.

## Project Structure

```text
unity-client/
├── Packages/manifest.json              # URP, Cinemachine 3, Input System, Addressables, Test Framework
├── ProjectSettings/ProjectVersion.txt  # Unity 6000.0.28f1
└── Assets/_Project/
    ├── Scripts/
    │   ├── Core/                       # Bootstrap/Menu/Loading flow, QualityPresets, ObjectPool, Addressables, Audio, Events
    │   ├── Environment/                # Additive District Streaming, Day/Night UTC Cycle, URP Lighting & Neon Emission
    │   ├── Player/                     # ThirdPersonController, Animator bridge, CameraFollow, VirtualJoystick, TouchCamera, InteractionSystem
    │   ├── Networking/                 # BackendApiClient, SocialWebSocketClient, FusionConnectionManager, NetworkPlayerAvatar, AOI, ServerValidator
    │   ├── Vehicles/                   # Arcade-Sim VehicleController (Sports/Sedan/Moto), NetworkVehicle, VehiclePool, Enter/Exit, Paint/Underglow
    │   ├── Lifestyle/                  # ApartmentInteriorManager, grid-snapped FurniturePlacementController
    │   └── Social/                     # Consent Invites, Relationship Progression, Chat + Gemini Icebreakers, Garage/Shop UI
    └── Tests/EditMode/                 # NUnit architecture & HMAC validation tests
```

## Setup Instructions

1. Open `unity-client/` in **Unity 6 (6000.0.28f1)**.
2. Import **Photon Fusion 2 SDK** (ensure `Fusion.Runtime.asmdef` is active so `Viceverse.Networking` and `Viceverse.Vehicles` resolve cleanly).
3. Create 4 Scenes in `Assets/_Project/Scenes/`:
   - `Bootstrap.unity` (contains `BootstrapFlowController`, `QualitySettingsManager`, `AudioManager`, `AddressableAssetLoader`, `BackendApiClient`, `SocialWebSocketClient`)
   - `MainMenu.unity` (contains `MainMenuController`, auth login panel, district & graphics preset selectors)
   - `Loading.unity` (contains `LoadingScreenController` with async slider)
   - `ViceCityBay.unity` (root persistent open-world scene with `DayNightCycleController`, `EnvironmentLightingController`, `DistrictStreamingController`, `FusionConnectionManager`, `ProximityDiscoveryService`, `ServerInteractionValidator`)
4. Configure Addressable groups for the 8 District additive scenes (`District_OceanBlvd`, `District_DowntownSkyline`, `District_NeonDistrict`, `District_SunsetBeach`, `District_MarinaHarbor`, `District_RacingCircuit`, `District_LuxuryHills`, `District_RomanceIsland`) and Furniture prefabs (`Furniture_velvet_sofa`, etc.).

## Mobile Graphics Optimization (30 FPS Baseline Target)

- **Rendering**: Universal Render Pipeline (URP) forward renderer with SRP Batcher & GPU Instancing enabled (`MaterialPropertyBlock` used for vehicle paint, neon signage, and underglow).
- **Textures**: ASTC 6x6 compression on Android & iOS; baked lightmaps for static towers/apartments + single real-time directional sun shadow caster.
- **Presets (`QualityPresetSO` + `QualitySettingsManager`)**:
  - **Low**: 30 FPS cap, `0.70` render scale, no MSAA, `35m` shadows, `0.55` LOD bias.
  - **Medium** (Default): 30 FPS cap, `0.85` render scale, 2x MSAA, `55m` shadows, `0.85` LOD bias.
  - **High**: 60 FPS cap, `1.0` render scale, 4x MSAA, `100m` shadows, `1.2` LOD bias.
- **Android Build**: IL2CPP, ARM64 only, Vulkan (with OpenGL ES 3.2 fallback), Target API 35.
- **iOS Build**: IL2CPP, Metal API, ProMotion/30FPS adaptive target via `Application.targetFrameRate`.

## Dedicated Authoritative Server (GKE + Agones)

1. Build Unity **Dedicated Server (Linux x86_64)** target with `-batchmode -nographics`.
2. Inject runtime environment variables per pod:
   - `VICEVERSE_DISTRICT_ID=ocean_blvd`
   - `VICEVERSE_SHARD_ID=ocean_blvd_us-east_01`
   - `FUSION_TICKET_SECRET=<matches backend FUSION_TICKET_SECRET>`
   - `FUSION_REGION=us-east`
3. Flow:
   - Client logs into NestJS (`/api/v1/auth/login`) -> calls `POST /api/v1/world/enter` -> receives signed HMAC-SHA256 `fusionJoinToken`.
   - Client connects to Photon Fusion 2 passing `fusionJoinToken` in `ConnectionToken`.
   - Dedicated Server verifies signature + expiry in `OnConnectRequest` & `OnPlayerJoined`, spawns `NetworkPlayerAvatar`, and reports shard population every 15s to `POST /api/v1/world/internal/heartbeat`.
   - Server validates ownership/block/relationship rules via `POST /api/v1/world/internal/validate-interaction` before authorizing vehicle boarding or apartment entry.

## 2-Player Verification Scenario

1. Attach `TwoPlayerTestHarness` in a PlayMode test scene with `NetworkRunner` and `NetworkPlayerAvatar` prefabs assigned.
2. Invoke `Run 2-Player Local Authoritative Test` from the component context menu (or PlayMode test).
3. Verify:
   - `ServerStarted == true`, `PlayerAConnected == true`, `PlayerBConnected == true`.
   - Both players spawn on the authoritative server, move independently via `NetworkInputData`, appear in `ProximityDiscoveryService`, and can board `NetworkVehicle` as Driver + Passenger.
