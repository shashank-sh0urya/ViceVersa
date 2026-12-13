using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Environment
{
    public sealed class DayNightCycleController : MonoBehaviour
    {
        [Header("Cycle Settings")]
        [SerializeField, Range(0f, 24f)] private float currentHour = 17.5f;
        [SerializeField] private float fullDayDurationSeconds = 960f; // 16 real minutes per cycle
        [SerializeField] private bool synchronizeWithUtcServerClock = true;

        public float CurrentHour => currentHour;
        public bool IsNight => currentHour >= 19.2f || currentHour < 5.8f;

        private void Update()
        {
            if (synchronizeWithUtcServerClock && fullDayDurationSeconds > 0f)
            {
                double utcSeconds = (System.DateTime.UtcNow - System.DateTime.UnixEpoch).TotalSeconds;
                float cycleProgress = (float)((utcSeconds % fullDayDurationSeconds) / fullDayDurationSeconds);
                currentHour = cycleProgress * 24f;
            }
            else if (fullDayDurationSeconds > 0f)
            {
                currentHour = (currentHour + (Time.deltaTime / fullDayDurationSeconds) * 24f) % 24f;
            }

            GameEvents.RaiseTimeOfDayUpdated(currentHour);
        }

        public void SetHourOverride(float hour24)
        {
            synchronizeWithUtcServerClock = false;
            currentHour = Mathf.Repeat(hour24, 24f);
            GameEvents.RaiseTimeOfDayUpdated(currentHour);
        }
    }
}
