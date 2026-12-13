using System;
using System.Threading.Tasks;
using Fusion;
using UnityEngine;

namespace Viceverse.Networking
{
    [Serializable]
    public sealed class InteractionValidationResult
    {
        public bool allowed;
        public string reason;
    }

    public sealed class ServerInteractionValidator : MonoBehaviour
    {
        [SerializeField] private float heartbeatIntervalSeconds = 15f;

        private string _serverSecret;
        private float _nextHeartbeat;

        private void Awake()
        {
            _serverSecret = System.Environment.GetEnvironmentVariable("FUSION_TICKET_SECRET") ?? string.Empty;
        }

        private void Update()
        {
            if (!Application.isBatchMode && (FusionConnectionManager.Instance?.Runner == null || !FusionConnectionManager.Instance.Runner.IsServer))
            {
                return;
            }
            if (Time.time < _nextHeartbeat) return;
            _nextHeartbeat = Time.time + heartbeatIntervalSeconds;
            _ = PublishHeartbeatAsync();
        }

        private async Task PublishHeartbeatAsync()
        {
            if (BackendApiClient.Instance == null || string.IsNullOrEmpty(_serverSecret)) return;
            var mgr = FusionConnectionManager.Instance;
            if (mgr == null || mgr.Runner == null || !mgr.Runner.IsServer) return;

            try
            {
                await BackendApiClient.Instance.SendServerInternalAsync<object>(
                    "/api/v1/world/internal/heartbeat",
                    new
                    {
                        shardId = mgr.ActiveShardId,
                        districtId = mgr.ActiveDistrictId,
                        sessionName = $"vv-{mgr.ActiveShardId}",
                        playerCount = mgr.ActivePlayerCount,
                        maxPlayers = 80,
                        region = System.Environment.GetEnvironmentVariable("FUSION_REGION") ?? "us-east"
                    },
                    _serverSecret);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[ServerValidator] Heartbeat failed: {ex.Message}");
            }
        }

        public async Task<InteractionValidationResult> ValidateInteractionAsync(
            string actorUserId,
            string action,
            string targetId = null,
            string peerUserId = null)
        {
            if (BackendApiClient.Instance == null || string.IsNullOrEmpty(_serverSecret))
            {
                return new InteractionValidationResult { allowed = false, reason = "Server S2S credentials unconfigured" };
            }

            try
            {
                return await BackendApiClient.Instance.SendServerInternalAsync<InteractionValidationResult>(
                    "/api/v1/world/internal/validate-interaction",
                    new
                    {
                        actorUserId,
                        action,
                        targetId,
                        peerUserId
                    },
                    _serverSecret);
            }
            catch (Exception ex)
            {
                Debug.LogError($"[ServerValidator] Validation error: {ex.Message}");
                return new InteractionValidationResult { allowed = false, reason = "Validation unavailable" };
            }
        }
    }
}
