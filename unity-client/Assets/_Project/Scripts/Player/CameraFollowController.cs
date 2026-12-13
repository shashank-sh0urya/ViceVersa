using UnityEngine;
using UnityEngine.InputSystem;

namespace Viceverse.Player
{
    public sealed class CameraFollowController : MonoBehaviour
    {
        [Header("Targets & Controllers")]
        [SerializeField] private Transform followTarget;
        [SerializeField] private TouchCameraController touchCamera;
        [SerializeField] private LayerMask occlusionMask = ~0;

        [Header("Framing & Damping")]
        [SerializeField] private Vector3 pivotOffset = new Vector3(0f, 1.55f, 0f);
        [SerializeField] private float defaultDistance = 5.2f;
        [SerializeField] private float vehicleDistance = 8.4f;
        [SerializeField] private float minDistance = 2.6f;
        [SerializeField] private float maxDistance = 12.0f;
        [SerializeField] private float minPitch = -18f;
        [SerializeField] private float maxPitch = 62f;
        [SerializeField] private float positionSmoothTime = 0.08f;
        [SerializeField] private float collisionMargin = 0.28f;

        private float _yaw;
        private float _pitch = 16f;
        private float _currentDistance;
        private float _targetDistance;
        private Vector3 _smoothedPivot;
        private Vector3 _pivotVelocity;

        private void Awake()
        {
            _targetDistance = defaultDistance;
            _currentDistance = defaultDistance;
            if (followTarget != null)
            {
                _smoothedPivot = followTarget.position + pivotOffset;
            }
        }

        public void SetFollowTarget(Transform target, bool isVehicle = false)
        {
            followTarget = target;
            _targetDistance = isVehicle ? vehicleDistance : defaultDistance;
            if (target != null)
            {
                _smoothedPivot = target.position + pivotOffset;
            }
        }

        private void LateUpdate()
        {
            if (followTarget == null) return;

            Vector2 look = touchCamera != null ? touchCamera.LookDelta : Vector2.zero;
            float zoom = touchCamera != null ? touchCamera.ZoomDelta : 0f;

            // Optional desktop/editor mouse fallback
            if (Mouse.current != null && Mouse.current.rightButton.isPressed)
            {
                look += Mouse.current.delta.ReadValue() * 0.14f;
            }
            if (Mouse.current != null)
            {
                zoom -= Mouse.current.scroll.ReadValue().y * 0.004f;
            }

            _yaw += look.x;
            _pitch = Mathf.Clamp(_pitch - look.y, minPitch, maxPitch);
            _targetDistance = Mathf.Clamp(_targetDistance + zoom, minDistance, maxDistance);

            Vector3 desiredPivot = followTarget.position + pivotOffset;
            _smoothedPivot = Vector3.SmoothDamp(_smoothedPivot, desiredPivot, ref _pivotVelocity, positionSmoothTime);

            Quaternion rot = Quaternion.Euler(_pitch, _yaw, 0f);
            Vector3 desiredCamPos = _smoothedPivot - (rot * Vector3.forward * _targetDistance);

            Vector3 dir = desiredCamPos - _smoothedPivot;
            float dist = dir.magnitude;
            if (dist > 0.01f && Physics.SphereCast(_smoothedPivot, collisionMargin, dir.normalized, out RaycastHit hit, dist, occlusionMask, QueryTriggerInteraction.Ignore))
            {
                _currentDistance = Mathf.Max(1.1f, hit.distance - collisionMargin);
            }
            else
            {
                _currentDistance = Mathf.Lerp(_currentDistance, _targetDistance, Time.deltaTime * 10f);
            }

            transform.position = _smoothedPivot - (rot * Vector3.forward * _currentDistance);
            transform.LookAt(_smoothedPivot);
        }
    }
}
