using System;

namespace Viceverse.Core
{
    public static class GameEvents
    {
        public static event Action<string> OnDistrictChanged;
        public static event Action<float> OnTimeOfDayUpdated;
        public static event Action<GraphicsQualityTier> OnQualityTierApplied;
        public static event Action<long> OnWalletBalanceChanged;
        public static event Action<string> OnToastNotification;
        public static event Action<bool> OnVehicleDrivingStateChanged;
        public static event Action<string, string> OnRelationshipUpdated;

        public static void RaiseDistrictChanged(string districtId) => OnDistrictChanged?.Invoke(districtId);
        public static void RaiseTimeOfDayUpdated(float normalizedHour) => OnTimeOfDayUpdated?.Invoke(normalizedHour);
        public static void RaiseQualityTierApplied(GraphicsQualityTier tier) => OnQualityTierApplied?.Invoke(tier);
        public static void RaiseWalletBalanceChanged(long viceCoins) => OnWalletBalanceChanged?.Invoke(viceCoins);
        public static void RaiseToastNotification(string message) => OnToastNotification?.Invoke(message);
        public static void RaiseVehicleDrivingStateChanged(bool isDriving) => OnVehicleDrivingStateChanged?.Invoke(isDriving);
        public static void RaiseRelationshipUpdated(string partnerId, string stage) => OnRelationshipUpdated?.Invoke(partnerId, stage);
    }
}
