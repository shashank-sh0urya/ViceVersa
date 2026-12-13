using System.Collections.Generic;
using UnityEngine;

namespace Viceverse.Core
{
    [CreateAssetMenu(fileName = "DistrictData", menuName = "VICEVERSE/World/District Data")]
    public sealed class DistrictDataSO : ScriptableObject
    {
        [Header("Identity")]
        public string districtId = "ocean_blvd";
        public string displayName = "Ocean Boulevard";
        [TextArea] public string vibeDescription;

        [Header("Scene & Streaming")]
        public string addressableSceneKey = "District_OceanBlvd";
        public Vector3 worldCenter;
        public float streamingRadius = 180f;
        public Vector3 defaultSpawnPoint = new Vector3(0f, 0.5f, -24f);
        public float defaultSpawnYaw;

        [Header("Atmosphere & Audio")]
        public Color neonAccentColor = new Color(0.02f, 0.71f, 0.83f);
        public AudioClip ambientMusicClip;
        public List<string> venueIds = new List<string>();
    }
}
