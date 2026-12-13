using System.Collections.Generic;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Vehicles
{
    public sealed class VehiclePoolManager : MonoBehaviour
    {
        [System.Serializable]
        private sealed class PoolConfig
        {
            public string vehicleId;
            public VehicleController prefab;
            public int prewarmCount = 2;
            public int maxSize = 12;
        }

        [SerializeField] private List<PoolConfig> vehiclePools = new List<PoolConfig>();
        private readonly Dictionary<string, ObjectPool<VehicleController>> _pools = new Dictionary<string, ObjectPool<VehicleController>>();

        private void Awake()
        {
            for (int i = 0; i < vehiclePools.Count; i++)
            {
                PoolConfig cfg = vehiclePools[i];
                if (cfg.prefab == null || string.IsNullOrEmpty(cfg.vehicleId)) continue;
                _pools[cfg.vehicleId] = new ObjectPool<VehicleController>(cfg.prefab, cfg.prewarmCount, cfg.maxSize, transform);
            }
        }

        public VehicleController SpawnVehicle(string vehicleId, Vector3 pos, Quaternion rot)
        {
            if (_pools.TryGetValue(vehicleId, out var pool))
            {
                VehicleController vc = pool.Get(pos, rot);
                vc.SetVehicleId(vehicleId);
                return vc;
            }
            return null;
        }

        public void ReleaseVehicle(VehicleController vehicle)
        {
            if (vehicle == null) return;
            if (_pools.TryGetValue(vehicle.VehicleId, out var pool))
            {
                pool.Release(vehicle);
            }
            else
            {
                Destroy(vehicle.gameObject);
            }
        }
    }
}
