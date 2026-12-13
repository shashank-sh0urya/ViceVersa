using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Fusion;
using Fusion.Sockets;
using Newtonsoft.Json;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Environment;
using Viceverse.Player;

namespace Viceverse.Networking
{
    public struct NetworkInputData : INetworkInput
    {
        public Vector2 MoveDirection;
        public float CameraYaw;
        public NetworkBool Sprint;
        public NetworkBool Jump;
        public NetworkBool Interact;
    }

    public sealed class FusionConnectionManager : MonoBehaviour, INetworkRunnerCallbacks
    {
        public static FusionConnectionManager Instance { get; private set; }

        [Header("Prefabs & Scene Dependencies")]
        [SerializeField] private NetworkRunner runnerPrefab;
        [SerializeField] private NetworkPrefabRef playerAvatarPrefab;
        [SerializeField] private DistrictStreamingController districtStreaming;
        [SerializeField] private CameraFollowController cameraFollow;
        [SerializeField] private MobileVirtualJoystick virtualJoystick;
        [SerializeField] private int defaultMaxPlayers = 80;

        [Header("Dedicated Server Settings")]
        [SerializeField] private string fusionTicketSecretEnvKey = "FUSION_TICKET_SECRET";
        [SerializeField] private bool autoStartDedicatedServerOnHeadless = true;

        private NetworkRunner _runner;
        private readonly Dictionary<PlayerRef, NetworkObject> _spawnedPlayers = new Dictionary<PlayerRef, NetworkObject>();
        private readonly Dictionary<PlayerRef, FusionTicketPayload> _verifiedSessions = new Dictionary<PlayerRef, FusionTicketPayload>();

        private WorldEnterResponse _lastEnterResponse;
        private int _reconnectAttempts;
        private bool _isReconnecting;

        public NetworkRunner Runner => _runner;
        public int ActivePlayerCount => _spawnedPlayers.Count;
        public string ActiveShardId => _lastEnterResponse?.shard?.shardId ?? "offline";
        public string ActiveDistrictId => _lastEnterResponse?.district?.id ?? "ocean_blvd";

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        private async void Start()
        {
            if (autoStartDedicatedServerOnHeadless && Application.isBatchMode)
            {
                string district = System.Environment.GetEnvironmentVariable("VICEVERSE_DISTRICT_ID") ?? "ocean_blvd";
                string shardId = System.Environment.GetEnvironmentVariable("VICEVERSE_SHARD_ID") ?? $"{district}_us-east_01";
                await StartDedicatedServerAsync(district, shardId, $"vv-{shardId}");
            }
        }

        public async Task<bool> StartDedicatedServerAsync(string districtId, string shardId, string sessionName)
        {
            CleanupRunner();
            _runner = Instantiate(runnerPrefab);
            _runner.name = $"FusionServer_{shardId}";
            _runner.ProvideInput = false;
            _runner.AddCallbacks(this);

            var customProps = new Dictionary<string, SessionProperty>
            {
                { "districtId", districtId },
                { "shardId", shardId }
            };

            var result = await _runner.StartGame(new StartGameArgs
            {
                GameMode = GameMode.Server,
                SessionName = sessionName,
                PlayerCount = defaultMaxPlayers,
                SessionProperties = customProps,
                SceneManager = _runner.GetComponent<INetworkSceneManager>() ?? _runner.gameObject.AddComponent<NetworkSceneManagerDefault>()
            });

            LogStructured(result.Ok ? "INFO" : "ERROR", "fusion.server.start", new
            {
                ok = result.Ok,
                shardId,
                districtId,
                sessionName,
                maxPlayers = defaultMaxPlayers,
                reason = result.ShutdownReason.ToString()
            });
            return result.Ok;
        }

        public async Task<bool> ConnectClientWithTicketAsync(WorldEnterResponse enterResponse)
        {
            _lastEnterResponse = enterResponse;
            CleanupRunner();

            _runner = Instantiate(runnerPrefab);
            _runner.name = $"FusionClient_{enterResponse.shard.shardId}";
            _runner.ProvideInput = true;
            _runner.AddCallbacks(this);

            var authValues = new AuthenticationValues();
            authValues.UserId = BackendApiClient.Instance != null ? BackendApiClient.Instance.CurrentUserId : Guid.NewGuid().ToString();
            authValues.SetAuthPostData(Encoding.UTF8.GetBytes(enterResponse.fusionJoinToken));

            var result = await _runner.StartGame(new StartGameArgs
            {
                GameMode = GameMode.Client,
                SessionName = enterResponse.shard.sessionName,
                PlayerCount = enterResponse.shard.maxPlayers,
                AuthValues = authValues,
                ConnectionToken = Encoding.UTF8.GetBytes(enterResponse.fusionJoinToken),
                SceneManager = _runner.GetComponent<INetworkSceneManager>() ?? _runner.gameObject.AddComponent<NetworkSceneManagerDefault>()
            });

            if (result.Ok)
            {
                _reconnectAttempts = 0;
                GameEvents.RaiseDistrictChanged(enterResponse.district.id);
            }
            else
            {
                Debug.LogWarning($"[FusionClient] Connection failed: {result.ShutdownReason}");
            }
            return result.Ok;
        }

        public bool TryVerifyFusionJoinToken(string rawToken, out FusionTicketPayload payload)
        {
            payload = null;
            if (string.IsNullOrWhiteSpace(rawToken)) return false;

            string[] parts = rawToken.Split('.');
            if (parts.Length != 2) return false;

            string secret = System.Environment.GetEnvironmentVariable(fusionTicketSecretEnvKey);
            if (string.IsNullOrEmpty(secret)) return false;

            byte[] expectedSigBytes;
            using (var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret)))
            {
                expectedSigBytes = hmac.ComputeHash(Encoding.UTF8.GetBytes(parts[0]));
            }
            string expectedBase64Url = Convert.ToBase64String(expectedSigBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            if (!CryptographicEquals(expectedBase64Url, parts[1]))
            {
                return false;
            }

            string padded = parts[0].Replace('-', '+').Replace('_', '/');
            switch (padded.Length % 4)
            {
                case 2: padded += "=="; break;
                case 3: padded += "="; break;
            }

            string json = Encoding.UTF8.GetString(Convert.FromBase64String(padded));
            payload = JsonConvert.DeserializeObject<FusionTicketPayload>(json);
            if (payload == null) return false;

            long nowUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            return payload.exp > nowUnix;
        }

        private static bool CryptographicEquals(string a, string b)
        {
            if (a == null || b == null || a.Length != b.Length) return false;
            int diff = 0;
            for (int i = 0; i < a.Length; i++) diff |= a[i] ^ b[i];
            return diff == 0;
        }

        public void OnPlayerJoined(NetworkRunner runner, PlayerRef player)
        {
            if (!runner.IsServer) return;

            if (_spawnedPlayers.Count >= defaultMaxPlayers)
            {
                LogStructured("WARN", "fusion.player.rejected_capacity", new { playerId = player.PlayerId, maxPlayers = defaultMaxPlayers });
                runner.Disconnect(player);
                return;
            }

            byte[] tokenBytes = runner.GetPlayerConnectionToken(player);
            if (tokenBytes != null && TryVerifyFusionJoinToken(Encoding.UTF8.GetString(tokenBytes), out FusionTicketPayload verified))
            {
                _verifiedSessions[player] = verified;
            }

            Vector3 spawnPos = _lastEnterResponse != null
                ? _lastEnterResponse.district.spawnPosition
                : new Vector3(UnityEngine.Random.Range(-4f, 4f), 0.5f, -24f);

            NetworkObject avatar = runner.Spawn(playerAvatarPrefab, spawnPos, Quaternion.identity, player, (r, obj) =>
            {
                if (_verifiedSessions.TryGetValue(player, out FusionTicketPayload ticket) &&
                    obj.TryGetComponent<NetworkPlayerAvatar>(out var behaviour))
                {
                    behaviour.ServerInitializeIdentity(ticket.uid, ticket.username, ticket.equippedVehicleId, ticket.equippedVehicleColor);
                }
            });

            _spawnedPlayers[player] = avatar;
            runner.SetPlayerObject(player, avatar);

            LogStructured("INFO", "fusion.player.joined", new { playerId = player.PlayerId, totalPlayers = _spawnedPlayers.Count });
        }

        public void OnPlayerLeft(NetworkRunner runner, PlayerRef player)
        {
            if (!runner.IsServer) return;
            if (_spawnedPlayers.TryGetValue(player, out NetworkObject obj) && obj != null)
            {
                runner.Despawn(obj);
            }
            _spawnedPlayers.Remove(player);
            _verifiedSessions.Remove(player);
            LogStructured("INFO", "fusion.player.left", new { playerId = player.PlayerId, totalPlayers = _spawnedPlayers.Count });
        }

        public void OnInput(NetworkRunner runner, NetworkInput input)
        {
            var data = new NetworkInputData();
            if (virtualJoystick != null)
            {
                data.MoveDirection = virtualJoystick.InputVector;
                data.Sprint = virtualJoystick.IsSprintEngaged;
            }
            if (Camera.main != null)
            {
                data.CameraYaw = Camera.main.transform.eulerAngles.y;
            }
            input.Set(data);
        }

        public async void OnDisconnectedFromServer(NetworkRunner runner, NetDisconnectReason reason)
        {
            if (runner.IsServer || _isReconnecting || _lastEnterResponse == null) return;
            await AttemptReconnectWithBackoffAsync();
        }

        private async Task AttemptReconnectWithBackoffAsync()
        {
            _isReconnecting = true;
            try
            {
                while (_reconnectAttempts < 4)
                {
                    _reconnectAttempts++;
                    int delayMs = (int)Mathf.Pow(2, _reconnectAttempts) * 1000;
                    GameEvents.RaiseToastNotification($"Reconnecting to city shard ({_reconnectAttempts}/4)...");
                    await Task.Delay(delayMs);

                    if (BackendApiClient.Instance != null && BackendApiClient.Instance.IsAuthenticated)
                    {
                        _lastEnterResponse = await BackendApiClient.Instance.EnterDistrictAsync(ActiveDistrictId);
                    }
                    bool ok = await ConnectClientWithTicketAsync(_lastEnterResponse);
                    if (ok)
                    {
                        GameEvents.RaiseToastNotification("Reconnected to Vice City Bay.");
                        return;
                    }
                }
                GameEvents.RaiseToastNotification("Connection lost. Returning to Main Menu.");
                BootstrapFlowController.ReturnToMainMenu();
            }
            finally
            {
                _isReconnecting = false;
            }
        }

        public void BindLocalAvatarCamera(Transform avatarTransform)
        {
            if (cameraFollow != null) cameraFollow.SetFollowTarget(avatarTransform, false);
            if (districtStreaming != null) districtStreaming.SetTrackedPlayer(avatarTransform);
        }

        public void CleanupRunner()
        {
            if (_runner != null)
            {
                _runner.Shutdown();
                Destroy(_runner.gameObject);
                _runner = null;
            }
            _spawnedPlayers.Clear();
        }

        private static void LogStructured(string level, string eventName, object data)
        {
            Debug.Log(JsonConvert.SerializeObject(new
            {
                ts = DateTime.UtcNow.ToString("O"),
                level,
                eventName,
                data
            }));
        }

        // Required INetworkRunnerCallbacks stubs
        public void OnConnectedToServer(NetworkRunner runner) { }
        public void OnConnectFailed(NetworkRunner runner, NetAddress remoteAddress, NetConnectFailedReason reason) { }
        public void OnConnectRequest(NetworkRunner runner, NetworkRunnerCallbackArgs.ConnectRequest request, byte[] token)
        {
            if (!runner.IsServer) return;
            string raw = token != null ? Encoding.UTF8.GetString(token) : string.Empty;
            if (TryVerifyFusionJoinToken(raw, out FusionTicketPayload payload))
            {
                request.Accept();
            }
            else
            {
                LogStructured("WARN", "fusion.connect.rejected_invalid_token", new { remoteAddress = remoteAddress.ToString() });
                request.Refuse();
            }
        }
        public void OnCustomAuthenticationResponse(NetworkRunner runner, Dictionary<string, object> data) { }
        public void OnHostMigration(NetworkRunner runner, HostMigrationToken hostMigrationToken) { }
        public void OnInputMissing(NetworkRunner runner, PlayerRef player, NetworkInput input) { }
        public void OnObjectEnterAOI(NetworkRunner runner, NetworkObject obj, PlayerRef player) { }
        public void OnObjectExitAOI(NetworkRunner runner, NetworkObject obj, PlayerRef player) { }
        public void OnReliableDataProgress(NetworkRunner runner, PlayerRef player, ReliableKey key, float progress) { }
        public void OnReliableDataReceived(NetworkRunner runner, PlayerRef player, ReliableKey key, ArraySegment<byte> data) { }
        public void OnSceneLoadDone(NetworkRunner runner) { }
        public void OnSceneLoadStart(NetworkRunner runner) { }
        public void OnSessionListUpdated(NetworkRunner runner, List<SessionInfo> sessionList) { }
        public void OnShutdown(NetworkRunner runner, ShutdownReason shutdownReason) { }
        public void OnUserSimulationMessage(NetworkRunner runner, SimulationMessagePtr message) { }
    }
}
