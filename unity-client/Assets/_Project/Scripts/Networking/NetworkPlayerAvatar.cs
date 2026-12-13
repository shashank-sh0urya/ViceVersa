using Fusion;
using TMPro;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Player;

namespace Viceverse.Networking
{
    [RequireComponent(typeof(ThirdPersonController))]
    public sealed class NetworkPlayerAvatar : NetworkBehaviour
    {
        [Header("Local Components")]
        [SerializeField] private ThirdPersonController controller;
        [SerializeField] private CharacterAnimationController animationController;
        [SerializeField] private TMP_Text overheadNameLabel;

        [Networked] public NetworkString<_32> PlayerUserId { get; set; }
        [Networked] public NetworkString<_32> Username { get; set; }
        [Networked] public NetworkString<_32> EquippedVehicleId { get; set; }
        [Networked] public NetworkString<_16> EquippedVehicleColor { get; set; }
        [Networked] public float NormalizedSpeed { get; set; }
        [Networked] public PlayerPresenceState Presence { get; set; }
        [Networked] public NetworkBool IsDrivingVehicle { get; set; }

        private ChangeDetector _changes;

        public void ServerInitializeIdentity(string userId, string username, string vehicleId, string vehicleColor)
        {
            if (!Object.HasStateAuthority) return;
            PlayerUserId = userId;
            Username = username;
            EquippedVehicleId = vehicleId;
            EquippedVehicleColor = vehicleColor;
            Presence = PlayerPresenceState.Online;
        }

        public override void Spawned()
        {
            _changes = GetChangeDetector(ChangeDetector.Source.SimulationState);
            if (controller == null) controller = GetComponent<ThirdPersonController>();

            UpdateOverheadLabel();

            if (Object.HasInputAuthority && FusionConnectionManager.Instance != null)
            {
                FusionConnectionManager.Instance.BindLocalAvatarCamera(transform);
            }
        }

        public override void FixedUpdateNetwork()
        {
            if (IsDrivingVehicle) return;

            if (GetInput(out NetworkInputData input))
            {
                controller.ApplyMovementTick(
                    Vector2.ClampMagnitude(input.MoveDirection, 1f),
                    input.Sprint,
                    input.Jump,
                    input.CameraYaw,
                    Runner.DeltaTime);

                if (Object.HasStateAuthority)
                {
                    NormalizedSpeed = controller.CurrentPlanarSpeed / 8.2f;
                }
            }
        }

        public override void Render()
        {
            foreach (string change in _changes.DetectChanges(this))
            {
                if (change == nameof(Username) || change == nameof(Presence))
                {
                    UpdateOverheadLabel();
                }
            }

            if (!Object.HasInputAuthority && animationController != null)
            {
                animationController.UpdateLocomotion(NormalizedSpeed, true);
                animationController.SetDrivingState(IsDrivingVehicle);
            }
        }

        private void UpdateOverheadLabel()
        {
            if (overheadNameLabel == null) return;
            string tag = Presence == PlayerPresenceState.Idle ? " (Idle)" : string.Empty;
            overheadNameLabel.text = $"{Username}{tag}";
        }
    }
}
