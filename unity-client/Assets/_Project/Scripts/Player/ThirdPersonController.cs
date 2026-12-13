using UnityEngine;
using UnityEngine.InputSystem;

namespace Viceverse.Player
{
    [RequireComponent(typeof(CharacterController))]
    public sealed class ThirdPersonController : MonoBehaviour
    {
        [Header("Locomotion")]
        [SerializeField] private float walkSpeed = 4.6f;
        [SerializeField] private float sprintSpeed = 8.2f;
        [SerializeField] private float rotationSmoothTime = 0.09f;
        [SerializeField] private float jumpHeight = 1.35f;
        [SerializeField] private float gravity = -22f;
        [SerializeField] private float coyoteTime = 0.14f;

        [Header("References")]
        [SerializeField] private MobileVirtualJoystick virtualJoystick;
        [SerializeField] private Transform cameraTransform;
        [SerializeField] private CharacterAnimationController animationController;

        private CharacterController _cc;
        private float _verticalVelocity;
        private float _turnVelocity;
        private float _lastGroundedTime;
        private bool _movementLocked;

        public float CurrentPlanarSpeed { get; private set; }
        public bool IsGrounded => _cc != null && _cc.isGrounded;

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
            if (cameraTransform == null && Camera.main != null)
            {
                cameraTransform = Camera.main.transform;
            }
        }

        public void SetMovementLocked(bool locked)
        {
            _movementLocked = locked;
            if (locked)
            {
                CurrentPlanarSpeed = 0f;
                if (animationController != null) animationController.UpdateLocomotion(0f, true);
            }
        }

        public void ApplyMovementTick(Vector2 moveInput, bool sprint, bool jumpPressed, float cameraYawDeg, float deltaTime)
        {
            if (_movementLocked || _cc == null || !_cc.enabled) return;

            if (_cc.isGrounded)
            {
                _lastGroundedTime = Time.time;
                if (_verticalVelocity < 0f) _verticalVelocity = -2f;
            }

            if (jumpPressed && (Time.time - _lastGroundedTime <= coyoteTime))
            {
                _verticalVelocity = Mathf.Sqrt(jumpHeight * -2f * gravity);
                _lastGroundedTime = -10f;
                if (animationController != null) animationController.TriggerJump();
            }

            _verticalVelocity += gravity * deltaTime;

            Vector3 inputDir = new Vector3(moveInput.x, 0f, moveInput.y);
            float inputMag = Mathf.Clamp01(inputDir.magnitude);
            float targetSpeed = inputMag > 0.05f ? (sprint ? sprintSpeed : walkSpeed) * inputMag : 0f;

            Vector3 worldMove = Vector3.zero;
            if (inputMag > 0.05f)
            {
                float targetAngle = Mathf.Atan2(inputDir.x, inputDir.z) * Mathf.Rad2Deg + cameraYawDeg;
                float smoothAngle = Mathf.SmoothDampAngle(transform.eulerAngles.y, targetAngle, ref _turnVelocity, rotationSmoothTime);
                transform.rotation = Quaternion.Euler(0f, smoothAngle, 0f);
                worldMove = (Quaternion.Euler(0f, targetAngle, 0f) * Vector3.forward) * targetSpeed;
            }

            Vector3 velocity = worldMove + new Vector3(0f, _verticalVelocity, 0f);
            _cc.Move(velocity * deltaTime);

            CurrentPlanarSpeed = targetSpeed;
            if (animationController != null)
            {
                animationController.UpdateLocomotion(targetSpeed / sprintSpeed, _cc.isGrounded);
            }
        }

        // Local preview fallback when offline / testing without Fusion network runner
        public void TickLocalInput()
        {
            Vector2 move = virtualJoystick != null ? virtualJoystick.InputVector : Vector2.zero;
            bool sprint = virtualJoystick != null && virtualJoystick.IsSprintEngaged;
            bool jump = false;

            if (Keyboard.current != null)
            {
                if (Keyboard.current.wKey.isPressed) move.y += 1f;
                if (Keyboard.current.sKey.isPressed) move.y -= 1f;
                if (Keyboard.current.dKey.isPressed) move.x += 1f;
                if (Keyboard.current.aKey.isPressed) move.x -= 1f;
                if (Keyboard.current.leftShiftKey.isPressed) sprint = true;
                jump = Keyboard.current.spaceKey.wasPressedThisFrame;
            }

            float yaw = cameraTransform != null ? cameraTransform.eulerAngles.y : 0f;
            ApplyMovementTick(Vector2.ClampMagnitude(move, 1f), sprint, jump, yaw, Time.deltaTime);
        }
    }
}
