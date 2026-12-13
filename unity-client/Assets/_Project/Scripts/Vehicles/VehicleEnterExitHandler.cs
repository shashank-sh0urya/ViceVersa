using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;
using Viceverse.Player;

namespace Viceverse.Vehicles
{
    public sealed class VehicleEnterExitHandler : MonoBehaviour
    {
        [SerializeField] private ThirdPersonController thirdPersonController;
        [SerializeField] private CharacterController characterController;
        [SerializeField] private CameraFollowController cameraFollow;
        [SerializeField] private NetworkPlayerAvatar playerAvatar;

        private NetworkVehicle _currentVehicle;
        private bool _isDriver;

        public bool IsInsideVehicle => _currentVehicle != null;

        public async void RequestBoardVehicle(NetworkVehicle vehicle)
        {
            if (vehicle == null || _currentVehicle != null) return;

            var validator = FindFirstObjectByType<ServerInteractionValidator>();
            if (validator != null && playerAvatar != null && playerAvatar.Runner != null && playerAvatar.Runner.IsServer)
            {
                string action = vehicle.DriverPlayer == Fusion.PlayerRef.None ? "vehicle_enter" : "vehicle_passenger";
                var check = await validator.ValidateInteractionAsync(
                    playerAvatar.PlayerUserId.ToString(),
                    action,
                    vehicle.VehicleItemId.ToString());
                if (!check.allowed)
                {
                    GameEvents.RaiseToastNotification(check.reason);
                    return;
                }
            }

            _currentVehicle = vehicle;
            _isDriver = vehicle.DriverPlayer == Fusion.PlayerRef.None;

            if (characterController != null) characterController.enabled = false;
            if (thirdPersonController != null) thirdPersonController.SetMovementLocked(true);

            Transform seat = vehicle.GetSeatAnchor(_isDriver);
            if (seat != null)
            {
                transform.SetParent(seat, false);
                transform.localPosition = Vector3.zero;
                transform.localRotation = Quaternion.identity;
            }

            if (cameraFollow != null) cameraFollow.SetFollowTarget(vehicle.transform, true);

            if (playerAvatar != null && playerAvatar.Runner != null)
            {
                vehicle.RpcRequestBoard(playerAvatar.Runner.LocalPlayer, BackendApiClient.Instance?.CurrentUserId ?? string.Empty);
            }
        }

        public void RequestExitVehicle()
        {
            if (_currentVehicle == null) return;

            Vector3 dismountPos = _currentVehicle.GetSafeDismountPosition(_isDriver);
            transform.SetParent(null, true);
            transform.position = dismountPos;

            if (characterController != null) characterController.enabled = true;
            if (thirdPersonController != null) thirdPersonController.SetMovementLocked(false);
            if (cameraFollow != null) cameraFollow.SetFollowTarget(transform, false);

            if (playerAvatar != null && playerAvatar.Runner != null)
            {
                _currentVehicle.RpcRequestExit(playerAvatar.Runner.LocalPlayer);
            }
            _currentVehicle = null;
        }
    }
}
