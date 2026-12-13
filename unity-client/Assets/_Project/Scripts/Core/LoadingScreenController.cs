using System.Collections;
using TMPro;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace Viceverse.Core
{
    public sealed class LoadingScreenController : MonoBehaviour
    {
        [SerializeField] private Slider progressSlider;
        [SerializeField] private TMP_Text statusText;

        private void Start()
        {
            StartCoroutine(LoadCitySceneRoutine());
        }

        private IEnumerator LoadCitySceneRoutine()
        {
            string targetScene = string.IsNullOrEmpty(BootstrapFlowController.PendingTargetScene)
                ? "ViceCityBay"
                : BootstrapFlowController.PendingTargetScene;

            if (statusText != null)
            {
                statusText.text = $"Streaming {BootstrapFlowController.PendingDistrictId.Replace('_', ' ')}...";
            }

            AsyncOperation op = SceneManager.LoadSceneAsync(targetScene, LoadSceneMode.Single);
            if (op == null) yield break;

            op.allowSceneActivation = false;
            while (!op.isDone)
            {
                float progress = Mathf.Clamp01(op.progress / 0.9f);
                if (progressSlider != null) progressSlider.value = progress;

                if (op.progress >= 0.9f)
                {
                    if (statusText != null) statusText.text = "Connecting to district shard...";
                    op.allowSceneActivation = true;
                }
                yield return null;
            }
        }
    }
}
