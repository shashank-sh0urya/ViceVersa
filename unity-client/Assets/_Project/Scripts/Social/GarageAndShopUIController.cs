using System;
using System.Threading.Tasks;
using TMPro;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Social
{
    public sealed class GarageAndShopUIController : MonoBehaviour
    {
        [SerializeField] private TMP_Text walletBalanceText;

        [Serializable]
        private sealed class PurchaseResultDto
        {
            public bool idempotentReplay;
            public string itemId;
            public long viceCoins;
        }

        public async Task PurchaseCatalogItemAsync(string itemId)
        {
            if (BackendApiClient.Instance == null || !BackendApiClient.Instance.IsAuthenticated) return;
            string idempotencyKey = Guid.NewGuid().ToString("N");

            var res = await BackendApiClient.Instance.PostAsync<PurchaseResultDto>(
                "/api/v1/economy/purchase",
                new { itemId },
                idempotencyKey);

            if (res != null)
            {
                if (walletBalanceText != null) walletBalanceText.text = $"{res.viceCoins:N0} VC";
                GameEvents.RaiseWalletBalanceChanged(res.viceCoins);
                GameEvents.RaiseToastNotification($"Unlocked {res.itemId.Replace('_', ' ')}!");
            }
        }

        public async Task EquipAndPaintVehicleAsync(string vehicleId, string colorHex)
        {
            if (BackendApiClient.Instance == null || !BackendApiClient.Instance.IsAuthenticated) return;
            await BackendApiClient.Instance.PatchAsync<object>($"/api/v1/vehicles/{vehicleId}/customize", new { paintHex = colorHex });
            await BackendApiClient.Instance.PostAsync<object>($"/api/v1/vehicles/{vehicleId}/equip", new { colorHex });
            GameEvents.RaiseToastNotification($"Equipped {vehicleId.Replace('_', ' ')}");
        }
    }
}
