using System.Threading.Tasks;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Lifestyle
{
    public sealed class FurniturePlacementController : MonoBehaviour
    {
        [SerializeField] private ApartmentInteriorManager interiorManager;
        [SerializeField] private float gridSnapSize = 0.5f;
        [SerializeField] private Vector2 interiorHalfBounds = new Vector2(12f, 10f);

        public Vector3 SnapAndClampPosition(Vector3 rawPos)
        {
            float snappedX = Mathf.Round(rawPos.x / gridSnapSize) * gridSnapSize;
            float snappedZ = Mathf.Round(rawPos.z / gridSnapSize) * gridSnapSize;
            return new Vector3(
                Mathf.Clamp(snappedX, -interiorHalfBounds.x, interiorHalfBounds.x),
                Mathf.Clamp(rawPos.y, -1f, 6f),
                Mathf.Clamp(snappedZ, -interiorHalfBounds.y, interiorHalfBounds.y));
        }

        public async Task<FurniturePlacementDto> PlaceFurnitureAsync(
            string furnitureItemId,
            Vector3 worldPos,
            float rotY,
            string colorHex = "#ffffff")
        {
            if (interiorManager == null || interiorManager.ActiveApartment == null || BackendApiClient.Instance == null)
            {
                return null;
            }

            Vector3 clamped = SnapAndClampPosition(worldPos);
            var created = await BackendApiClient.Instance.PostAsync<FurniturePlacementDto>(
                $"/api/v1/properties/{interiorManager.ActiveApartment.id}/furniture",
                new
                {
                    furnitureItemId,
                    posX = clamped.x,
                    posY = clamped.y,
                    posZ = clamped.z,
                    rotY,
                    colorHex
                });

            await interiorManager.LoadApartmentInteriorAsync(interiorManager.ActiveApartment.id);
            return created;
        }

        public async Task RemoveFurnitureAsync(string placementId)
        {
            if (interiorManager == null || interiorManager.ActiveApartment == null || BackendApiClient.Instance == null)
            {
                return;
            }
            await BackendApiClient.Instance.DeleteAsync<object>(
                $"/api/v1/properties/{interiorManager.ActiveApartment.id}/furniture/{placementId}");
            await interiorManager.LoadApartmentInteriorAsync(interiorManager.ActiveApartment.id);
        }
    }
}
