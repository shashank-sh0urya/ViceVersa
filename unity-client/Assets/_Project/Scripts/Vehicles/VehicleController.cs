using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Vehicles
{
    [RequireComponent(typeof(Rigidbody))]
    public sealed class VehicleController : MonoBehaviour, IPoolable
    {
        [Header("Specs")]
        [SerializeField] private VehicleCatalogSO catalog;
        [SerializeField] private string vehicleId = "breeze_cabrio";
        [SerializeField] private Transform[] wheelVisuals;
        [SerializeField] private Transform chassisVisual;

        private Rigidbody _rb;
        private VehicleSpecEntry _spec;
        private float _currentSpeed;
        private float _steerAngleVisual;

        public string VehicleId => vehicleId;
        public float CurrentSpeedMetersPerSec => _currentSpeed;

        private void Awake()
        {
            _rb = GetComponent<Rigidbody>();
            _rb.centerOfMass = new Vector3(0f, -0.45f, 0f);
            _rb.interpolation = RigidbodyInterpolation.Interpolate;
            ResolveSpecs();
        }

        public void SetVehicleId(string id)
        {
            vehicleId = id;
            ResolveSpecs();
        }

        private void ResolveSpecs()
        {
            _spec = catalog != null ? catalog.GetSpec(vehicleId) : null;
        }

        public void SimulateVehicleTick(float throttle01, float steer01, bool handbrake, float deltaTime)
        {
            if (_rb == null) return;

            float maxSpeed = _spec != null ? _spec.maxSpeedMetersPerSec : 30f;
            float accel = _spec != null ? _spec.acceleration : 20f;
            float steerResp = _spec != null ? _spec.steeringResponsiveness : 2.8f;
            float brakeDecel = _spec != null ? _spec.brakeDeceleration : 32f;

            if (Mathf.Abs(throttle01) > 0.04f)
            {
                float target = throttle01 * maxSpeed;
                float rate = throttle01 >= 0f ? accel : brakeDecel;
                _currentSpeed = Mathf.MoveTowards(_currentSpeed, target, rate * deltaTime);
            }
            else
            {
                _currentSpeed = Mathf.MoveTowards(_currentSpeed, 0f, 9.5f * deltaTime);
            }

            if (handbrake)
            {
                _currentSpeed = Mathf.MoveTowards(_currentSpeed, 0f, brakeDecel * 1.4f * deltaTime);
            }

            float speedFactor = Mathf.Clamp01(Mathf.Abs(_currentSpeed) / 6f);
            float turnDirection = _currentSpeed >= -0.2f ? 1f : -1f;
            float yawStep = steer01 * steerResp * 45f * speedFactor * turnDirection * deltaTime;

            Quaternion nextRot = _rb.rotation * Quaternion.Euler(0f, yawStep, 0f);
            Vector3 forwardVel = (nextRot * Vector3.forward) * _currentSpeed;

            _rb.MoveRotation(nextRot);
            _rb.linearVelocity = new Vector3(forwardVel.x, _rb.linearVelocity.y, forwardVel.z);

            UpdateVisuals(steer01, deltaTime);
        }

        private void UpdateVisuals(float steer01, float deltaTime)
        {
            if (wheelVisuals != null)
            {
                float wheelSpinDeg = (_currentSpeed * deltaTime / 0.35f) * Mathf.Rad2Deg;
                _steerAngleVisual = Mathf.Lerp(_steerAngleVisual, steer01 * 28f, deltaTime * 10f);
                for (int i = 0; i < wheelVisuals.Length; i++)
                {
                    if (wheelVisuals[i] == null) continue;
                    wheelVisuals[i].Rotate(Vector3.right, wheelSpinDeg, Space.Self);
                }
            }

            // Motorcycle dynamic lean angle vs subtle body roll for cars
            if (chassisVisual != null && _spec != null)
            {
                float maxLean = _spec.vehicleClass == VehicleClass.Motorcycle ? 28f : 3.5f;
                float targetRoll = -steer01 * maxLean * Mathf.Clamp01(Mathf.Abs(_currentSpeed) / 14f);
                Vector3 euler = chassisVisual.localEulerAngles;
                float z = Mathf.LerpAngle(euler.z, targetRoll, deltaTime * 8f);
                chassisVisual.localEulerAngles = new Vector3(euler.x, euler.y, z);
            }
        }

        public void OnSpawnedFromPool()
        {
            _currentSpeed = 0f;
            if (_rb != null)
            {
                _rb.linearVelocity = Vector3.zero;
                _rb.angularVelocity = Vector3.zero;
            }
        }

        public void OnReturnedToPool()
        {
            _currentSpeed = 0f;
        }
    }
}
