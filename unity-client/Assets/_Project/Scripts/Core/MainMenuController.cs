using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace Viceverse.Core
{
    public sealed class MainMenuController : MonoBehaviour
    {
        [Header("UI References")]
        [SerializeField] private TMP_Dropdown districtDropdown;
        [SerializeField] private TMP_Dropdown qualityDropdown;
        [SerializeField] private Button enterCityButton;
        [SerializeField] private TMP_Text statusLabel;

        private static readonly string[] DistrictIds =
        {
            "ocean_blvd", "downtown_skyline", "neon_district", "sunset_beach",
            "marina_harbor", "racing_circuit", "luxury_hills", "romance_island"
        };

        private void OnEnable()
        {
            if (enterCityButton != null)
            {
                enterCityButton.onClick.AddListener(HandleEnterCityClicked);
            }
            if (qualityDropdown != null)
            {
                qualityDropdown.value = QualitySettingsManager.Instance != null
                    ? (int)QualitySettingsManager.Instance.ActiveTier
                    : 1;
                qualityDropdown.onValueChanged.AddListener(HandleQualityChanged);
            }
        }

        private void OnDisable()
        {
            if (enterCityButton != null) enterCityButton.onClick.RemoveListener(HandleEnterCityClicked);
            if (qualityDropdown != null) qualityDropdown.onValueChanged.RemoveListener(HandleQualityChanged);
        }

        private void HandleQualityChanged(int index)
        {
            if (QualitySettingsManager.Instance != null)
            {
                QualitySettingsManager.Instance.ApplyQualityTier((GraphicsQualityTier)index);
            }
        }

        private void HandleEnterCityClicked()
        {
            int idx = districtDropdown != null ? Mathf.Clamp(districtDropdown.value, 0, DistrictIds.Length - 1) : 0;
            if (statusLabel != null) statusLabel.text = "Preparing Vice City Bay session...";
            BootstrapFlowController.RequestWorldTransition("ViceCityBay", DistrictIds[idx]);
        }
    }
}
