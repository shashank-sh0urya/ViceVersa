using System.Threading.Tasks;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Networking
{
    public sealed class DistrictMigrationHandler : MonoBehaviour
    {
        private bool _isMigrating;

        public async Task<bool> MigrateToDistrictAsync(string targetDistrictId)
        {
            if (_isMigrating || BackendApiClient.Instance == null || !BackendApiClient.Instance.IsAuthenticated)
            {
                return false;
            }

            _isMigrating = true;
            try
            {
                string currentShard = FusionConnectionManager.Instance != null
                    ? FusionConnectionManager.Instance.ActiveShardId
                    : string.Empty;

                GameEvents.RaiseToastNotification($"Traveling to {targetDistrictId.Replace('_', ' ')}...");
                WorldEnterResponse nextSession = await BackendApiClient.Instance.TransferDistrictAsync(targetDistrictId, currentShard);

                if (FusionConnectionManager.Instance != null)
                {
                    return await FusionConnectionManager.Instance.ConnectClientWithTicketAsync(nextSession);
                }
                return false;
            }
            finally
            {
                _isMigrating = false;
            }
        }
    }
}
