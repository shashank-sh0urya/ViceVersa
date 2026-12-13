using System;
using System.Security.Cryptography;
using System.Text;
using NUnit.Framework;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Lifestyle;
using Viceverse.Networking;

namespace Viceverse.Tests.EditMode
{
    public sealed class ViceverseArchitectureTests
    {
        [Test]
        public void ObjectPool_PrewarmsAndReusesInstances()
        {
            var prefabGo = new GameObject("PoolDummy");
            var dummyComp = prefabGo.AddComponent<BoxCollider>();
            var parentGo = new GameObject("PoolContainer");

            var pool = new ObjectPool<BoxCollider>(dummyComp, prewarmCount: 3, maxSize: 8, parentGo.transform);
            Assert.AreEqual(3, pool.AvailableCount);

            BoxCollider item = pool.Get(Vector3.one, Quaternion.identity);
            Assert.IsTrue(item.gameObject.activeSelf);
            Assert.AreEqual(2, pool.AvailableCount);

            pool.Release(item);
            Assert.IsFalse(item.gameObject.activeSelf);
            Assert.AreEqual(3, pool.AvailableCount);

            UnityEngine.Object.DestroyImmediate(parentGo);
            UnityEngine.Object.DestroyImmediate(prefabGo);
        }

        [Test]
        public void FusionJoinToken_VerifiesValidHmacAndRejectsTamperedPayload()
        {
            const string secret = "unit-test-fusion-secret-123456";
            System.Environment.SetEnvironmentVariable("FUSION_TICKET_SECRET", secret);

            var go = new GameObject("FusionMgr");
            var mgr = go.AddComponent<FusionConnectionManager>();

            long exp = DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 120;
            string json = $"{{\"uid\":\"user-1\",\"username\":\"Alex\",\"districtId\":\"ocean_blvd\",\"shardId\":\"ocean_blvd_us-east_01\",\"sessionName\":\"vv-ocean\",\"exp\":{exp}}}";
            string payloadB64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(json)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

            string sigB64;
            using (var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret)))
            {
                sigB64 = Convert.ToBase64String(hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64))).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            }

            string validToken = $"{payloadB64}.{sigB64}";
            Assert.IsTrue(mgr.TryVerifyFusionJoinToken(validToken, out FusionTicketPayload parsed));
            Assert.AreEqual("user-1", parsed.uid);
            Assert.AreEqual("ocean_blvd", parsed.districtId);

            string tamperedToken = $"{payloadB64}.tamperedSignatureValue";
            Assert.IsFalse(mgr.TryVerifyFusionJoinToken(tamperedToken, out _));

            UnityEngine.Object.DestroyImmediate(go);
        }

        [Test]
        public void FurniturePlacement_SnapsAndClampsToInteriorBounds()
        {
            var go = new GameObject("FurnPlacer");
            var placer = go.AddComponent<FurniturePlacementController>();

            Vector3 result = placer.SnapAndClampPosition(new Vector3(44.2f, 0.2f, -31.8f));
            Assert.AreEqual(12f, result.x, 0.01f);
            Assert.AreEqual(-10f, result.z, 0.01f);

            UnityEngine.Object.DestroyImmediate(go);
        }

        [Test]
        public void VehicleCatalogSO_ReturnsRequestedVehicleSpec()
        {
            var catalog = ScriptableObject.CreateInstance<VehicleCatalogSO>();
            catalog.vehicles.Add(new VehicleSpecEntry { vehicleId = "solaris_gt", displayName = "Valkyrie GT", maxSpeedMetersPerSec = 38f });

            var found = catalog.GetSpec("solaris_gt");
            Assert.IsNotNull(found);
            Assert.AreEqual(38f, found.maxSpeedMetersPerSec, 0.01f);

            UnityEngine.Object.DestroyImmediate(catalog);
        }
    }
}
