using UnityEngine;
using UnityEngine.EventSystems;

namespace Viceverse.Player
{
    public sealed class MobileVirtualJoystick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        [SerializeField] private RectTransform backgroundRing;
        [SerializeField] private RectTransform handleKnob;
        [SerializeField] private float maxRadius = 64f;
        [SerializeField] private float deadZone = 0.08f;

        private Vector2 _inputVector;
        private Camera _uiCamera;

        public Vector2 InputVector => _inputVector;
        public bool IsSprintEngaged => _inputVector.magnitude > 0.85f;

        private void Awake()
        {
            Canvas canvas = GetComponentInParent<Canvas>();
            if (canvas != null && canvas.renderMode != RenderMode.ScreenSpaceOverlay)
            {
                _uiCamera = canvas.worldCamera;
            }
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            OnDrag(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (backgroundRing == null || handleKnob == null) return;

            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(
                backgroundRing, eventData.position, _uiCamera, out Vector2 localPos))
            {
                return;
            }

            Vector2 normalized = localPos / Mathf.Max(1f, maxRadius);
            if (normalized.magnitude > 1f)
            {
                normalized.Normalize();
            }

            handleKnob.anchoredPosition = normalized * maxRadius;
            _inputVector = normalized.magnitude < deadZone ? Vector2.zero : normalized;
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            _inputVector = Vector2.zero;
            if (handleKnob != null)
            {
                handleKnob.anchoredPosition = Vector2.zero;
            }
        }
    }
}
