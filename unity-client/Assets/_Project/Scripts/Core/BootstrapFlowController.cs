using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Viceverse.Core
{
    public sealed class BootstrapFlowController : MonoBehaviour
    {
        [SerializeField] private string mainMenuSceneName = "MainMenu";
        [SerializeField] private string loadingSceneName = "Loading";

        private static string _pendingTargetScene = "ViceCityBay";
        private static string _pendingDistrictId = "ocean_blvd";

        public static string PendingTargetScene => _pendingTargetScene;
        public static string PendingDistrictId => _pendingDistrictId;

        private async void Start()
        {
            DontDestroyOnLoad(gameObject);
            // Allow singletons (QualitySettingsManager, AudioManager, AddressableAssetLoader) to initialize
            await Task.Yield();
            if (SceneManager.GetActiveScene().name == "Bootstrap")
            {
                SceneManager.LoadScene(mainMenuSceneName, LoadSceneMode.Single);
            }
        }

        public static void RequestWorldTransition(string targetSceneName, string districtId)
        {
            _pendingTargetScene = targetSceneName;
            _pendingDistrictId = districtId;
            SceneManager.LoadScene("Loading", LoadSceneMode.Single);
        }

        public static void ReturnToMainMenu()
        {
            SceneManager.LoadScene("MainMenu", LoadSceneMode.Single);
        }
    }
}
