using System.Collections.Generic;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Environment
{
    public sealed class EnvironmentLightingController : MonoBehaviour
    {
        [Header("Lights & Sky")]
        [SerializeField] private Light sunLight;
        [SerializeField] private Material proceduralSkyboxMaterial;
        [SerializeField] private Gradient sunColorOverDay;
        [SerializeField] private Gradient ambientSkyColorOverDay;
        [SerializeField] private Gradient fogColorOverDay;
        [SerializeField] private AnimationCurve sunIntensityCurve = AnimationCurve.EaseInOut(0f, 0.1f, 0.5f, 1.35f);

        [Header("Neon City Facades")]
        [SerializeField] private List<Renderer> neonSignRenderers = new List<Renderer>();
        [SerializeField] private Color neonEmissionTint = new Color(0.95f, 0.25f, 0.72f);
        [SerializeField] private float nightNeonMultiplier = 3.2f;

        private static readonly int EmissionColorProp = Shader.PropertyToID("_EmissionColor");
        private MaterialPropertyBlock _mpb;

        private void Awake()
        {
            _mpb = new MaterialPropertyBlock();
        }

        private void OnEnable()
        {
            GameEvents.OnTimeOfDayUpdated += HandleTimeOfDayUpdated;
        }

        private void OnDisable()
        {
            GameEvents.OnTimeOfDayUpdated -= HandleTimeOfDayUpdated;
        }

        private void HandleTimeOfDayUpdated(float hour24)
        {
            float t = Mathf.Clamp01(hour24 / 24f);
            float sunAngle = (t * 360f) - 90f;

            if (sunLight != null)
            {
                sunLight.transform.rotation = Quaternion.Euler(sunAngle, 155f, 0f);
                sunLight.color = sunColorOverDay.Evaluate(t);
                sunLight.intensity = sunIntensityCurve.Evaluate(t);
            }

            RenderSettings.ambientSkyColor = ambientSkyColorOverDay.Evaluate(t);
            RenderSettings.fogColor = fogColorOverDay.Evaluate(t);

            if (proceduralSkyboxMaterial != null && RenderSettings.skybox != proceduralSkyboxMaterial)
            {
                RenderSettings.skybox = proceduralSkyboxMaterial;
            }

            bool night = hour24 >= 18.2f || hour24 <= 6.2f;
            float neonPower = night ? nightNeonMultiplier : 0.35f;
            Color finalEmission = neonEmissionTint * neonPower;

            for (int i = 0; i < neonSignRenderers.Count; i++)
            {
                Renderer r = neonSignRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_mpb);
                _mpb.SetColor(EmissionColorProp, finalEmission);
                r.SetPropertyBlock(_mpb);
            }
        }
    }
}
