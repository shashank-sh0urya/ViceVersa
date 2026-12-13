using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Fusion;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Networking
{
    public sealed class ProximityDiscoveryService : MonoBehaviour
    {
        [SerializeField] private float spatialAoiRadius = 42f;
        [SerializeField] private float backendRefreshInterval = 6f;

        private readonly List<NetworkPlayerAvatar> _nearbyAvatars = new List<NetworkPlayerAvatar>();
        private readonly List<NearbyPlayerDto> _directoryPlayers = new List<NearbyPlayerDto>();
        private float _nextBackendRefresh;

        public IReadOnlyList<NetworkPlayerAvatar> NearbyAvatars => _nearbyAvatars;
        public IReadOnlyList<NearbyPlayerDto> DirectoryPlayers => _directoryPlayers;
        public event Action OnNearbyPlayersUpdated;

        private void Update()
        {
            if (Time.time < _nextBackendRefresh) return;
            _nextBackendRefresh = Time.time + backendRefreshInterval;
            _ = RefreshNearbyPlayersAsync();
        }

        public async Task RefreshNearbyPlayersAsync()
        {
            UpdateSpatialAoiList();

            if (BackendApiClient.Instance != null && BackendApiClient.Instance.IsAuthenticated)
            {
                try
                {
                    string districtId = FusionConnectionManager.Instance != null
                        ? FusionConnectionManager.Instance.ActiveDistrictId
                        : "ocean_blvd";
                    var list = await BackendApiClient.Instance.GetAsync<List<NearbyPlayerDto>>(
                        $"/api/v1/social/nearby?districtId={districtId}&limit=30");
                    if (list != null)
                    {
                        _directoryPlayers.Clear();
                        _directoryPlayers.AddRange(list);
                    }
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[ProximityDiscovery] Backend sync skipped: {ex.Message}");
                }
            }

            OnNearbyPlayersUpdated?.Invoke();
        }

        public void UpdateSpatialAoiList()
        {
            _nearbyAvatars.Clear();
            NetworkRunner runner = FusionConnectionManager.Instance != null ? FusionConnectionManager.Instance.Runner : null;
            if (runner == null || !runner.TryGetPlayerObject(runner.LocalPlayer, out NetworkObject localObj))
            {
                return;
            }

            Vector3 origin = localObj.transform.position;
            float maxDistSq = spatialAoiRadius * spatialAoiRadius;

            foreach (PlayerRef p in runner.ActivePlayers)
            {
                if (p == runner.LocalPlayer) continue;
                if (runner.TryGetPlayerObject(p, out NetworkObject peerObj) && peerObj != null)
                {
                    if ((peerObj.transform.position - origin).sqrMagnitude <= maxDistSq &&
                        peerObj.TryGetComponent<NetworkPlayerAvatar>(out var avatar))
                    {
                        _nearbyAvatars.Add(avatar);
                    }
                }
            }
        }
    }
}
