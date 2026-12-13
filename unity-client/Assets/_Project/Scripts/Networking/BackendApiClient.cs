using System;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.Networking;
using Viceverse.Core;

namespace Viceverse.Networking
{
    public sealed class BackendApiClient : MonoBehaviour
    {
        public static BackendApiClient Instance { get; private set; }

        [Header("Endpoint Configuration")]
        [SerializeField] private string baseUrl = "http://localhost:4000";
        [SerializeField] private float requestTimeoutSeconds = 12f;

        private string _accessToken;
        private string _refreshToken;
        private string _currentUserId;
        private readonly SemaphoreSlim _refreshLock = new SemaphoreSlim(1, 1);

        public string CurrentUserId => _currentUserId;
        public string AccessToken => _accessToken;
        public string BaseUrl => baseUrl;
        public bool IsAuthenticated => !string.IsNullOrEmpty(_accessToken);

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        public void ConfigureBaseUrl(string url)
        {
            if (!string.IsNullOrWhiteSpace(url))
            {
                baseUrl = url.TrimEnd('/');
            }
        }

        public void SetTokens(AuthTokensResponse auth)
        {
            _accessToken = auth.accessToken;
            _refreshToken = auth.refreshToken;
            _currentUserId = auth.user != null ? auth.user.id : string.Empty;
        }

        public async Task<AuthTokensResponse> LoginAsync(string email, string password, string deviceId)
        {
            var payload = new { email, password, deviceId };
            var res = await SendJsonAsync<AuthTokensResponse>("POST", "/api/v1/auth/login", payload, requiresAuth: false);
            SetTokens(res);
            return res;
        }

        public async Task<WorldEnterResponse> EnterDistrictAsync(string districtId, string preferredShardId = null)
        {
            var payload = string.IsNullOrEmpty(preferredShardId)
                ? (object)new { districtId }
                : new { districtId, preferredShardId };
            return await SendJsonAsync<WorldEnterResponse>("POST", "/api/v1/world/enter", payload);
        }

        public async Task<WorldEnterResponse> TransferDistrictAsync(string targetDistrictId, string fromShardId)
        {
            return await SendJsonAsync<WorldEnterResponse>("POST", "/api/v1/world/transfer", new
            {
                targetDistrictId,
                fromShardId
            });
        }

        public Task<T> GetAsync<T>(string path) => SendJsonAsync<T>("GET", path, null, requiresAuth: true);

        public Task<T> PostAsync<T>(string path, object body, string idempotencyKey = null) =>
            SendJsonAsync<T>("POST", path, body, requiresAuth: true, idempotencyKey: idempotencyKey);

        public Task<T> PatchAsync<T>(string path, object body) =>
            SendJsonAsync<T>("PATCH", path, body, requiresAuth: true);

        public Task<T> DeleteAsync<T>(string path) =>
            SendJsonAsync<T>("DELETE", path, null, requiresAuth: true);

        public async Task<T> SendServerInternalAsync<T>(string path, object body, string serverSecret)
        {
            string url = $"{baseUrl}{path}";
            string json = body != null ? JsonConvert.SerializeObject(body) : "{}";
            using var req = new UnityWebRequest(url, "POST");
            byte[] raw = Encoding.UTF8.GetBytes(json);
            req.uploadHandler = new UploadHandlerRaw(raw);
            req.downloadHandler = new DownloadHandlerBuffer();
            req.timeout = (int)requestTimeoutSeconds;
            req.SetRequestHeader("Content-Type", "application/json");
            req.SetRequestHeader("X-Fusion-Server-Secret", serverSecret);

            var op = req.SendWebRequest();
            while (!op.isDone) await Task.Yield();

            if (req.result != UnityWebRequest.Result.Success)
            {
                throw new InvalidOperationException($"S2S {path} failed ({req.responseCode}): {req.downloadHandler.text}");
            }
            return JsonConvert.DeserializeObject<T>(req.downloadHandler.text);
        }

        private async Task<T> SendJsonAsync<T>(
            string method,
            string path,
            object body,
            bool requiresAuth = true,
            string idempotencyKey = null,
            bool isRetryAfterRefresh = false)
        {
            string url = $"{baseUrl}{path}";
            using var req = new UnityWebRequest(url, method);
            if (body != null)
            {
                string json = JsonConvert.SerializeObject(body);
                req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
            }
            req.downloadHandler = new DownloadHandlerBuffer();
            req.timeout = (int)requestTimeoutSeconds;
            req.SetRequestHeader("Content-Type", "application/json");

            if (requiresAuth && !string.IsNullOrEmpty(_accessToken))
            {
                req.SetRequestHeader("Authorization", $"Bearer {_accessToken}");
            }
            if (!string.IsNullOrEmpty(idempotencyKey))
            {
                req.SetRequestHeader("Idempotency-Key", idempotencyKey);
            }

            var op = req.SendWebRequest();
            while (!op.isDone) await Task.Yield();

            if (req.responseCode == 401 && requiresAuth && !isRetryAfterRefresh && !string.IsNullOrEmpty(_refreshToken))
            {
                bool refreshed = await TryRefreshAccessTokenAsync();
                if (refreshed)
                {
                    return await SendJsonAsync<T>(method, path, body, requiresAuth, idempotencyKey, true);
                }
            }

            if (req.result != UnityWebRequest.Result.Success)
            {
                throw new InvalidOperationException($"HTTP {method} {path} failed ({req.responseCode}): {req.downloadHandler.text}");
            }

            return JsonConvert.DeserializeObject<T>(req.downloadHandler.text);
        }

        private async Task<bool> TryRefreshAccessTokenAsync()
        {
            await _refreshLock.WaitAsync();
            try
            {
                var refreshed = await SendJsonAsync<AuthTokensResponse>(
                    "POST",
                    "/api/v1/auth/refresh",
                    new { refreshToken = _refreshToken, deviceId = SystemInfo.deviceUniqueIdentifier },
                    requiresAuth: false,
                    isRetryAfterRefresh: true);
                SetTokens(refreshed);
                return true;
            }
            catch
            {
                _accessToken = null;
                _refreshToken = null;
                return false;
            }
            finally
            {
                _refreshLock.Release();
            }
        }
    }
}
