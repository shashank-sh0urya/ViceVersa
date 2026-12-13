using UnityEngine;
using UnityEngine.Rendering.Universal;

namespace Viceverse.Core
{
    [CreateAssetMenu(fileName = "QualityPreset", menuName = "VICEVERSE/Config/Mobile Quality Preset")]
    public sealed class QualityPresetSO : ScriptableObject
    {
        public GraphicsQualityTier tier = GraphicsQualityTier.Medium;

        [Header("Frame Pacing & Resolution")]
        [Range(30, 60)] public int targetFrameRate = 30;
        [Range(0.55f, 1.0f)] public float renderScale = 0.85f;
        public MsaaQuality msaaQuality = MsaaQuality._2x;
        public bool enablePostProcessing = true;

        [Header("Shadows & Lighting")]
        public bool enableMainLightShadows = true;
        [Range(25f, 140f)] public float shadowDistance = 55f;
        [Range(1, 4)] public int shadowCascades = 2;

        [Header("Culling, LOD & Instancing")]
        [Range(0.4f, 1.5f)] public float lodBias = 0.85f;
        [Range(60f, 350f)] public float cameraFarClipPlane = 180f;
        public bool gpuInstancingEnabled = true;
        public UniversalRenderPipelineAsset urpAssetOverride;
    }
}
