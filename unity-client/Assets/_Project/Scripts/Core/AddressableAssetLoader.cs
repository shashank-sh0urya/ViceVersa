using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

namespace Viceverse.Core
{
    public sealed class AddressableAssetLoader : MonoBehaviour
    {
        public static AddressableAssetLoader Instance { get; private set; }

        private readonly Dictionary<string, AsyncOperationHandle> _assetHandles = new Dictionary<string, AsyncOperationHandle>();
        private readonly Dictionary<string, int> _refCounts = new Dictionary<string, int>();
        private readonly Dictionary<string, AsyncOperationHandle<SceneInstance>> _loadedScenes = new Dictionary<string, AsyncOperationHandle<SceneInstance>>();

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

        public async Task<T> LoadAssetAsync<T>(string address, CancellationToken ct = default) where T : UnityEngine.Object
        {
            if (string.IsNullOrWhiteSpace(address))
            {
                throw new ArgumentException("Addressable key cannot be empty", nameof(address));
            }

            if (_assetHandles.TryGetValue(address, out var existing))
            {
                _refCounts[address] = _refCounts.TryGetValue(address, out int c) ? c + 1 : 1;
                if (!existing.IsDone)
                {
                    await existing.Task;
                }
                return existing.Result as T;
            }

            var handle = Addressables.LoadAssetAsync<T>(address);
            _assetHandles[address] = handle;
            _refCounts[address] = 1;

            await handle.Task;
            if (ct.IsCancellationRequested || handle.Status != AsyncOperationStatus.Succeeded)
            {
                ReleaseAsset(address);
                throw new InvalidOperationException($"Failed to load Addressable asset '{address}'");
            }
            return handle.Result;
        }

        public void ReleaseAsset(string address)
        {
            if (!_refCounts.TryGetValue(address, out int count)) return;
            count--;
            if (count > 0)
            {
                _refCounts[address] = count;
                return;
            }

            _refCounts.Remove(address);
            if (_assetHandles.TryGetValue(address, out var handle))
            {
                _assetHandles.Remove(address);
                if (handle.IsValid())
                {
                    Addressables.Release(handle);
                }
            }
        }

        public async Task<SceneInstance> LoadAdditiveSceneAsync(string sceneKey, IProgress<float> progress = null)
        {
            if (_loadedScenes.TryGetValue(sceneKey, out var existing) && existing.IsValid())
            {
                return existing.Result;
            }

            var handle = Addressables.LoadSceneAsync(sceneKey, LoadSceneMode.Additive, activateOnLoad: true);
            while (!handle.IsDone)
            {
                progress?.Report(handle.PercentComplete);
                await Task.Yield();
            }

            if (handle.Status != AsyncOperationStatus.Succeeded)
            {
                throw new InvalidOperationException($"Failed to stream district scene '{sceneKey}'");
            }

            _loadedScenes[sceneKey] = handle;
            progress?.Report(1f);
            return handle.Result;
        }

        public async Task UnloadAdditiveSceneAsync(string sceneKey)
        {
            if (!_loadedScenes.TryGetValue(sceneKey, out var handle)) return;
            _loadedScenes.Remove(sceneKey);
            if (handle.IsValid())
            {
                await Addressables.UnloadSceneAsync(handle).Task;
            }
        }

        private void OnDestroy()
        {
            foreach (var handle in _assetHandles.Values)
            {
                if (handle.IsValid()) Addressables.Release(handle);
            }
            _assetHandles.Clear();
            _refCounts.Clear();
        }
    }
}
