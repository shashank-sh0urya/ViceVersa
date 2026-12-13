using Fusion;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Vehicles
{
    [RequireComponent(typeof(VehicleController))]
    public sealed class NetworkVehicle : NetworkBehaviour, IInteractable
    {
        [Header("Seating & Customization")]
        [SerializeField] private Transform driverSeatAnchor;
        [SerializeField] private Transform passengerSeatAnchor;
        [SerializeField] private Transform dismountLeftAnchor;
        [SerializeField] private Transform dismountRightAnchor;
        [SerializeField] private VehicleCustomizationApplier customizationApplier;

        [Networked] public NetworkString<_32> VehicleItemId { get; set; }
        [Networked] public NetworkString<_16> PaintColorHex { get; set; }
        [Networked] public PlayerRef DriverPlayer { get; set; }
        [Networked] public PlayerRef PassengerPlayer { get; set; }
        [Networked] public NetworkBool HeadlightsOn { get; set; }

        private VehicleController _controller;
        private ChangeDetector _changes;

        public string InteractionPrompt => DriverPlayer == PlayerRef.None
            ? "Drive Vehicle"
            : PassengerPlayer == PlayerRef.None ? "Ride as Passenger" : "Vehicle Full";

        public Transform InteractionAnchor => driverSeatAnchor != null ? driverSeatAnchor : transform;

        private void Awake()
        {
            _controller = GetComponent<VehicleController>();
        }

        public override void Spawned()
        {
            _changes = GetChangeDetector(ChangeDetector.Source.SimulationState);
            ApplyCustomization();
        }

        public bool CanInteract(GameObject actor)
        {
            return DriverPlayer == PlayerRef.None || PassengerPlayer == PlayerRef.None;
        }

        public void Interact(GameObject actor)
        {
            if (actor != null && actor.TryGetComponent<VehicleEnterExitHandler>(out var handler))
            {
                handler.RequestBoardVehicle(this);
            }
        }

        [Rpc(RpcSources.All, RpcTargets.StateAuthority)]
        public void RpcRequestBoard(PlayerRef player, string playerUserId, RpcInfo info = default)
        {
            if (!Object.HasStateAuthority) return;

            if (DriverPlayer == PlayerRef.None)
            {
                DriverPlayer = player;
                Object.AssignInputAuthority(player);
                RpcNotifyBoarded(player, true);
            }
            else if (PassengerPlayer == PlayerRef.None && DriverPlayer != player)
            {
                PassengerPlayer = player;
                RpcNotifyBoarded(player, false);
            }
        }

        [Rpc(RpcSources.All, RpcTargets.StateAuthority)]
        public void RpcRequestExit(PlayerRef player)
        {
            if (!Object.HasStateAuthority) return;
            if (DriverPlayer == player)
            {
                DriverPlayer = PlayerRef.None;
                Object.RemoveInputAuthority();
                RpcNotifyExited(player);
            }
            else if (PassengerPlayer == player)
            {
                PassengerPlayer = PlayerRef.None;
                RpcNotifyExited(player);
            }
        }

        [Rpc(RpcSources.StateAuthority, RpcTargets.All)]
        private void RpcNotifyBoarded(PlayerRef target, bool asDriver)
        {
            if (Runner.LocalPlayer == target)
            {
                GameEvents.RaiseVehicleDrivingStateChanged(true);
            }
        }

        [Rpc(RpcSources.StateAuthority, RpcTargets.All)]
        private void RpcNotifyExited(PlayerRef target)
        {
            if (Runner.LocalPlayer == target)
            {
                GameEvents.RaiseVehicleDrivingStateChanged(false);
            }
        }

        public Vector3 GetSafeDismountPosition(bool driverSide)
        {
            Transform anchor = driverSide
                ? (dismountLeftAnchor != null ? dismountLeftAnchor : transform)
                : (dismountRightAnchor != null ? dismountRightAnchor : transform);
            return anchor.position + Vector3.up * 0.25f;
        }

        public Transform GetSeatAnchor(bool isDriver) => isDriver ? driverSeatAnchor : passengerSeatAnchor;

        public override void FixedUpdateNetwork()
        {
            if (DriverPlayer != PlayerRef.None && GetInput(out NetworkInputData input))
            {
                _controller.SimulateVehicleTick(input.MoveDirection.y, input.MoveDirection.x, input.Jump, Runner.DeltaTime);
            }
            else if (Object.HasStateAuthority)
            {
                _controller.SimulateVehicleTick(0f, 0f, true, Runner.DeltaTime);
            }
        }

        public override void Render()
        {
            foreach (string change in _changes.DetectChanges(this))
            {
                if (change == nameof(PaintColorHex) || change == nameof(VehicleItemId))
                {
                    ApplyCustomization();
                }
            }
        }

        private void ApplyCustomization()
        {
            if (customizationApplier != null && ColorUtility.TryParseHtmlString(PaintColorHex.ToString(), out Color color))
            {
                customizationApplier.ApplyPaintColor(color);
            }
        }
    }
}
