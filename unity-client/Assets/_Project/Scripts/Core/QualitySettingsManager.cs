using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Viceverse.Core
{
    public sealed class QualitySettingsManager : MonoBehaviour
    {
        public static QualitySettingsManager Instance { get; private set; }

        [SerializeField] private List<QualityPresetSO> presets = new List<QualityPresetSO>();
        [SerializeField] private GraphicsQualityTier defaultTier = GraphicsQualityTier.Medium;

        private const string PrefKey = "viceverse_quality_tier";
        public GraphicsQualityTier ActiveTier { get; private set; }

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);

            var saved = (GraphicsQualityTier)PlayerPrefs.GetInt(PrefKey, (int)defaultTier);
            ApplyQualityTier(saved);
        }

        public void ApplyQualityTier(GraphicsQualityTier tier)
        {
            ActiveTier = tier;
            PlayerPrefs.SetInt(PrefKey, (int)tier);
            PlayerPrefs.Save();

            QualityPresetSO matched = FindPreset(tier);
            if (matched != null)
            {
                ApplyPresetValues(matched);
            }
            else
            {
                ApplyFallbackValues(tier);
            }

            GameEvents.RaiseQualityTierApplied(tier);
        }

        private QualityPresetSO FindPreset(GraphicsQualityTier tier)
        {
            for (int i = 0; i < presets.Count; i++)
            {
                if (presets[i] != null && presets[i].tier == tier)
                {
                    return presets[i];
                }
            }
            return null;
        }

        private static void ApplyPresetValues(QualityPresetSO preset)
        {
            if (preset.urpAssetOverride != null)
            {
                QualitySettings.SetQualityLevel((int)preset.tier, true);
                GraphicsSettings.defaultRenderPipeline = preset.urpAssetOverride;
            }

            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.renderScale = preset.renderScale;
                urp.msaaSampleCount = (int)preset.msaaQuality;
                urp.shadowDistance = preset.enableMainLightShadows ? preset.shadowDistance : 0f;
                urp.shadowCascadeCount = preset.shadowCascades;
            }

            Application.targetFrameRate = preset.targetFrameRate;
            QualitySettings.lodBias = preset.lodBias;
            QualitySettings.vSyncCount = 0;

            if (Camera.main != null)
            {
                Camera.main.farClipPlane = preset.cameraFarClipPlane;
                var urpCam = Camera.main.GetUniversalAdditionalCameraData();
                if (urpCam != null)
                {
                    urpCam.renderPostProcessing = preset.enablePostProcessing;
                }
            }
        }

        private static void ApplyFallbackValues(GraphicsQualityTier tier)
        {
            Application.targetFrameRate = tier == GraphicsQualityTier.High ? 60 : 30;
            QualitySettings.vSyncCount = 0;
            QualitySettings.lodBias = tier == GraphicsQualityTier.Low ? 0.55f : tier == GraphicsQualityTier.Medium ? 0.85f : 1.2f;

            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.renderScale = tier == GraphicsQualityTier.Low ? 0.70f : tier == GraphicsQualityTier.Medium ? 0.85f : 1.0f;
                urp.msaaSampleCount = tier == GraphicsQualityTier.Low ? 1 : tier == GraphicsQualityTier.Medium ? 2 : 4;
                urp.shadowDistance = tier == GraphicsQualityTier.Low ? 35f : tier == GraphicsQualityTier.Medium ? 55f : 100f;
            }
        }
    }
}
