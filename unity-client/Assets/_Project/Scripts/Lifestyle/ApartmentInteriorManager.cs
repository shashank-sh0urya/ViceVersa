using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Lifestyle
{
    public sealed class ApartmentInteriorManager : MonoBehaviour
    {
        [SerializeField] private Transform interiorRoot;
        [SerializeField] private Transform furnitureContainer;

        private readonly List<GameObject> _spawnedFurniture = new List<GameObject>();
        private ApartmentDto _activeApartment;

        public ApartmentDto ActiveApartment => _activeApartment;

        [Serializable]
        private sealed class PropertyDetailResponse
        {
            public ApartmentDto apartment;
            public List<FurniturePlacementDto> furniture;
        }

        public async Task LoadApartmentInteriorAsync(string apartmentId)
        {
            if (BackendApiClient.Instance == null || !BackendApiClient.Instance.IsAuthenticated) return;

            ClearFurnitureInstances();
            PropertyDetailResponse detail = await BackendApiClient.Instance.GetAsync<PropertyDetailResponse>(
                $"/api/v1/properties/{apartmentId}");

            if (detail == null || detail.apartment == null) return;
            _activeApartment = detail.apartment;

            if (detail.furniture != null && AddressableAssetLoader.Instance != null)
            {
                for (int i = 0; i < detail.furniture.Count; i++)
                {
                    FurniturePlacementDto item = detail.furniture[i];
                    GameObject prefab = await AddressableAssetLoader.Instance.LoadAssetAsync<GameObject>(
                        $"Furniture_{item.furniture_item_id}");
                    if (prefab == null) continue;

                    Vector3 pos = new Vector3(item.pos_x, item.pos_y, item.pos_z);
                    Quaternion rot = Quaternion.Euler(0f, item.rot_y, 0f);
                    GameObject inst = Instantiate(prefab, pos, rot, furnitureContainer != null ? furnitureContainer : interiorRoot);
                    inst.name = item.id;
                    _spawnedFurniture.Add(inst);
                }
            }
        }

        public async Task UpdateThemeAsync(string newTheme)
        {
            if (_activeApartment == null || BackendApiClient.Instance == null) return;
            await BackendApiClient.Instance.PatchAsync<ApartmentDto>(
                $"/api/v1/properties/{_activeApartment.id}",
                new { interiorTheme = newTheme });
            _activeApartment.interior_theme = newTheme;
            GameEvents.RaiseToastNotification($"Apartment theme updated to {newTheme.Replace('_', ' ')}");
        }

        private void ClearFurnitureInstances()
        {
            for (int i = 0; i < _spawnedFurniture.Count; i++)
            {
                if (_spawnedFurniture[i] != null) Destroy(_spawnedFurniture[i]);
            }
            _spawnedFurniture.Clear();
        }
    }
}
