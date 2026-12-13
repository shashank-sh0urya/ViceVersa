using System;
using System.Collections.Generic;
using UnityEngine;

namespace Viceverse.Core
{
    [Serializable]
    public sealed class VehicleSpecEntry
    {
        public string vehicleId = "breeze_cabrio";
        public string displayName = "Solstice Cabrio";
        public VehicleClass vehicleClass = VehicleClass.Convertible;
        public float maxSpeedMetersPerSec = 30f;
        public float acceleration = 20f;
        public float steeringResponsiveness = 2.8f;
        public float brakeDeceleration = 32f;
        public float driftGripFactor = 0.88f;
        public int seatCount = 2;
        public Color defaultPaintColor = new Color(0.02f, 0.71f, 0.83f);
        public string addressablePrefabKey = "Vehicle_SolsticeCabrio";
    }

    [CreateAssetMenu(fileName = "VehicleCatalog", menuName = "VICEVERSE/Vehicles/Vehicle Catalog")]
    public sealed class VehicleCatalogSO : ScriptableObject
    {
        public List<VehicleSpecEntry> vehicles = new List<VehicleSpecEntry>();

        public VehicleSpecEntry GetSpec(string vehicleId)
        {
            for (int i = 0; i < vehicles.Count; i++)
            {
                if (string.Equals(vehicles[i].vehicleId, vehicleId, StringComparison.OrdinalIgnoreCase))
                {
                    return vehicles[i];
                }
            }
            return vehicles.Count > 0 ? vehicles[0] : null;
        }
    }
}
