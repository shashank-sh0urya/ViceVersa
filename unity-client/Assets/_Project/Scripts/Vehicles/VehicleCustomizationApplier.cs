using System.Collections.Generic;
using TMPro;
using UnityEngine;

namespace Viceverse.Vehicles
{
    public sealed class VehicleCustomizationApplier : MonoBehaviour
    {
        [SerializeField] private List<Renderer> bodyPaintRenderers = new List<Renderer>();
        [SerializeField] private List<Renderer> neonUnderglowRenderers = new List<Renderer>();
        [SerializeField] private TMP_Text licensePlateText;

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");
        private MaterialPropertyBlock _mpb;

        private void Awake()
        {
            _mpb = new MaterialPropertyBlock();
        }

        public void ApplyPaintColor(Color color)
        {
            if (_mpb == null) _mpb = new MaterialPropertyBlock();
            for (int i = 0; i < bodyPaintRenderers.Count; i++)
            {
                Renderer r = bodyPaintRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_mpb);
                _mpb.SetColor(BaseColorId, color);
                r.SetPropertyBlock(_mpb);
            }
        }

        public void ApplyNeonUnderglow(Color glowColor, float intensity = 2.4f)
        {
            if (_mpb == null) _mpb = new MaterialPropertyBlock();
            Color hdr = glowColor * intensity;
            for (int i = 0; i < neonUnderglowRenderers.Count; i++)
            {
                Renderer r = neonUnderglowRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_mpb);
                _mpb.SetColor(EmissionColorId, hdr);
                r.SetPropertyBlock(_mpb);
            }
        }

        public void ApplyLicensePlate(string plate)
        {
            if (licensePlateText != null && !string.IsNullOrWhiteSpace(plate))
            {
                licensePlateText.text = plate.ToUpperInvariant();
            }
        }
    }
}
