using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.EnhancedTouch;
using Touch = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace Viceverse.Player
{
    public sealed class TouchCameraController : MonoBehaviour
    {
        [SerializeField] private float lookSensitivity = 0.22f;
        [SerializeField] private float pinchZoomSpeed = 0.015f;
        [SerializeField] private float minRightHalfScreenRatio = 0.38f;

        private int _activeCameraFingerId = -1;
        public Vector2 LookDelta { get; private set; }
        public float ZoomDelta { get; private set; }

        private void OnEnable()
        {
            EnhancedTouchSupport.Enable();
        }

        private void Update()
        {
            LookDelta = Vector2.zero;
            ZoomDelta = 0f;

            var touches = Touch.activeTouches;
            if (touches.Count == 0)
            {
                _activeCameraFingerId = -1;
                return;
            }

            // Two-finger pinch zoom
            if (touches.Count >= 2)
            {
                Touch t0 = touches[0];
                Touch t1 = touches[1];
                Vector2 prev0 = t0.screenPosition - t0.delta;
                Vector2 prev1 = t1.screenPosition - t1.delta;
                float prevDist = Vector2.Distance(prev0, prev1);
                float currDist = Vector2.Distance(t0.screenPosition, t1.screenPosition);
                ZoomDelta = (prevDist - currDist) * pinchZoomSpeed;
                return;
            }

            Touch touch = touches[0];
            if (touch.phase == UnityEngine.InputSystem.TouchPhase.Began)
            {
                bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject(touch.touchId);
                bool inLookRegion = touch.screenPosition.x >= Screen.width * minRightHalfScreenRatio;
                if (!overUi && inLookRegion)
                {
                    _activeCameraFingerId = touch.touchId;
                }
            }

            if (touch.touchId == _activeCameraFingerId)
            {
                if (touch.phase == UnityEngine.InputSystem.TouchPhase.Moved)
                {
                    LookDelta = touch.delta * lookSensitivity;
                }
                else if (touch.phase == UnityEngine.InputSystem.TouchPhase.Ended ||
                         touch.phase == UnityEngine.InputSystem.TouchPhase.Canceled)
                {
                    _activeCameraFingerId = -1;
                }
            }
        }
    }
}
