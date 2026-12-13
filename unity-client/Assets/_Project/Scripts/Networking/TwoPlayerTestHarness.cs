using System.Threading.Tasks;
using Fusion;
using UnityEngine;

namespace Viceverse.Networking
{
    public sealed class TwoPlayerTestHarness : MonoBehaviour
    {
        [SerializeField] private NetworkRunner runnerPrefab;
        [SerializeField] private NetworkPrefabRef avatarPrefab;
        [SerializeField] private string testSessionName = "vv-local-2p-test";

        public bool ServerStarted { get; private set; }
        public bool PlayerAConnected { get; private set; }
        public bool PlayerBConnected { get; private set; }

        [ContextMenu("Run 2-Player Local Authoritative Test")]
        public async void RunTwoPlayerScenario()
        {
            await ExecuteTwoPlayerVerificationAsync();
        }

        public async Task<bool> ExecuteTwoPlayerVerificationAsync()
        {
            if (runnerPrefab == null)
            {
                Debug.LogError("[TwoPlayerTestHarness] Assign runnerPrefab to run PlayMode simulation.");
                return false;
            }

            NetworkRunner server = Instantiate(runnerPrefab);
            server.name = "Harness_Server";
            server.ProvideInput = false;
            var srvRes = await server.StartGame(new StartGameArgs
            {
                GameMode = GameMode.Server,
                SessionName = testSessionName,
                PlayerCount = 8,
                SceneManager = server.gameObject.AddComponent<NetworkSceneManagerDefault>()
            });
            ServerStarted = srvRes.Ok;
            if (!ServerStarted) return false;

            NetworkRunner clientA = Instantiate(runnerPrefab);
            clientA.name = "Harness_ClientA";
            clientA.ProvideInput = true;
            var resA = await clientA.StartGame(new StartGameArgs
            {
                GameMode = GameMode.Client,
                SessionName = testSessionName,
                SceneManager = clientA.gameObject.AddComponent<NetworkSceneManagerDefault>()
            });
            PlayerAConnected = resA.Ok;

            NetworkRunner clientB = Instantiate(runnerPrefab);
            clientB.name = "Harness_ClientB";
            clientB.ProvideInput = true;
            var resB = await clientB.StartGame(new StartGameArgs
            {
                GameMode = GameMode.Client,
                SessionName = testSessionName,
                SceneManager = clientB.gameObject.AddComponent<NetworkSceneManagerDefault>()
            });
            PlayerBConnected = resB.Ok;

            bool success = ServerStarted && PlayerAConnected && PlayerBConnected;
            Debug.Log($"[TwoPlayerTestHarness] Completed. Server={ServerStarted}, ClientA={PlayerAConnected}, ClientB={PlayerBConnected}");
            return success;
        }
    }
}
