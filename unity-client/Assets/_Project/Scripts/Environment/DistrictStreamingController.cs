using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Environment
{
    public sealed class DistrictStreamingController : MonoBehaviour
    {
        [Header("District Registry")]
        [SerializeField] private List<DistrictDataSO> districts = new List<DistrictDataSO>();
        [SerializeField] private float checkIntervalSeconds = 0.75f;
        [SerializeField] private float hysteresisMargin = 14f;

        private readonly HashSet<string> _loadedDistrictScenes = new HashSet<string>();
        private Transform _trackedTarget;
        private DistrictDataSO _activeDistrict;
        private float _nextCheckTime;
        private bool _isStreaming;

        public DistrictDataSO ActiveDistrict => _activeDistrict;

        public void SetTrackedPlayer(Transform playerTransform)
        {
            _trackedTarget = playerTransform;
        }

        private void Update()
        {
            if (_trackedTarget == null || Time.time < _nextCheckTime || _isStreaming) return;
            _nextCheckTime = Time.time + checkIntervalSeconds;
            EvaluateStreaming(_trackedTarget.position);
        }

        private async void EvaluateStreaming(Vector3 playerPos)
        {
            _isStreaming = true;
            try
            {
                DistrictDataSO closest = FindClosestDistrict(playerPos);
                if (closest != null && closest != _activeDistrict)
                {
                    _activeDistrict = closest;
                    GameEvents.RaiseDistrictChanged(closest.districtId);
                    if (AudioManager.Instance != null && closest.ambientMusicClip != null)
                    {
                        AudioManager.Instance.CrossfadeDistrictMusic(closest.ambientMusicClip);
                    }
                }

                if (AddressableAssetLoader.Instance == null) return;

                for (int i = 0; i < districts.Count; i++)
                {
                    DistrictDataSO d = districts[i];
                    if (d == null || string.IsNullOrEmpty(d.addressableSceneKey)) continue;

                    float dist = Vector3.Distance(playerPos, d.worldCenter);
                    bool shouldLoad = dist <= d.streamingRadius;
                    bool shouldUnload = dist > d.streamingRadius + hysteresisMargin;

                    if (shouldLoad && !_loadedDistrictScenes.Contains(d.districtId))
                    {
                        _loadedDistrictScenes.Add(d.districtId);
                        await AddressableAssetLoader.Instance.LoadAdditiveSceneAsync(d.addressableSceneKey);
                    }
                    else if (shouldUnload && _loadedDistrictScenes.Contains(d.districtId))
                    {
                        _loadedDistrictScenes.Remove(d.districtId);
                        await AddressableAssetLoader.Instance.UnloadAdditiveSceneAsync(d.addressableSceneKey);
                    }
                }
            }
            finally
            {
                _isStreaming = false;
            }
        }

        public DistrictDataSO FindClosestDistrict(Vector3 worldPos)
        {
            DistrictDataSO best = null;
            float bestDistSq = float.MaxValue;
            for (int i = 0; i < districts.Count; i++)
            {
                DistrictDataSO d = districts[i];
                if (d == null) continue;
                float dSq = (worldPos - d.worldCenter).sqrMagnitude;
                if (dSq < bestDistSq)
                {
                    bestDistSq = dSq;
                    best = d;
                }
            }
            return best;
        }
    }
}
